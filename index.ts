import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from "npm:jose@5";

const PROJECT_ID = "rmgv-17d83";
const BUCKET = "Videos";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const SIGNED_URL_SECONDS = 180;
const corsHeaders = {
"Access-Control-Allow-Origin": "*",
"Access-Control-Allow-Methods": "POST, OPTIONS",
"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-firebase-token",
"Access-Control-Max-Age": "86400",
};
function json(data: unknown, status = 200): Response {
return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const firebaseServiceAccountRaw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
if (!supabaseUrl || !serviceRoleKey || !firebaseServiceAccountRaw) throw new Error("Missing required secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, FIREBASE_SERVICE_ACCOUNT_JSON");
const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
let serviceAccount: { client_email: string; private_key: string; project_id?: string };
try { serviceAccount = JSON.parse(firebaseServiceAccountRaw); } catch { throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON"); }
if (!serviceAccount.client_email || !serviceAccount.private_key || (serviceAccount.project_id && serviceAccount.project_id !== PROJECT_ID)) throw new Error("Firebase service account secret is invalid or belongs to another project");
const privateKeyPromise = importPKCS8(serviceAccount.private_key, "RS256");
let cachedGoogleToken: { value: string; expiresAt: number } | null = null;
async function googleAccessToken(): Promise<string> {
if (cachedGoogleToken && cachedGoogleToken.expiresAt > Date.now() + 60_000) return cachedGoogleToken.value;
const now = Math.floor(Date.now() / 1000);
const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/datastore" })
.setProtectedHeader({ alg: "RS256", typ: "JWT" }).setIssuer(serviceAccount.client_email)
.setAudience("https://oauth2.googleapis.com/token")
.setIssuedAt(now).setExpirationTime(now + 3600).sign(await privateKeyPromise);
const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }) });
const data = await response.json();
if (!response.ok || typeof data.access_token !== "string") throw new Error("Could not obtain Firebase service access token");
cachedGoogleToken = { value: data.access_token, expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000 };
return data.access_token;
}
async function firestoreGet(path: string): Promise<any | null> {
const token = await googleAccessToken();
const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}`;
const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
if (response.status === 404) return null;
if (!response.ok) throw new Error(`Firestore lookup failed (${response.status})`);
return await response.json();
}
function field(doc: any, name: string): any {
const f = doc?.fields?.[name];
if (!f) return undefined;
if (f.stringValue !== undefined) return f.stringValue;
if (f.booleanValue !== undefined) return f.booleanValue;
if (f.integerValue !== undefined) return Number(f.integerValue);
if (f.timestampValue !== undefined) return f.timestampValue;
if (f.arrayValue !== undefined) return (f.arrayValue.values || []).map((value: any) => value.stringValue ?? value.integerValue ?? value.booleanValue ?? null);
return undefined;
}
async function verifyFirebaseUser(req: Request): Promise<string> {
const token = req.headers.get("x-firebase-token");
if (!token) throw Object.assign(new Error("Missing Firebase token"), { status: 401 });
const { payload } = await jwtVerify(token, jwks, { issuer: `https://securetoken.google.com/${PROJECT_ID}`, audience: PROJECT_ID });
if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128) throw Object.assign(new Error("Invalid Firebase user"), { status: 401 });
return payload.sub;
}
function cleanFilename(value: string): string { return value.split(/[\\/]/).pop()!.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "upload.bin"; }
async function canViewOwner(viewerUid: string, ownerUid: string): Promise<boolean> {
if (viewerUid === ownerUid) return true;
const [viewerBlock, ownerBlock, owner] = await Promise.all([
firestoreGet(`users/${viewerUid}/blocked/${ownerUid}`),
firestoreGet(`users/${ownerUid}/blocked/${viewerUid}`),
firestoreGet(`users/${ownerUid}`),
]);
if (viewerBlock || ownerBlock || !owner) return false;
if ((field(owner, "privacy") || "public") !== "private") return true;
return !!(await firestoreGet(`users/${ownerUid}/followers/${viewerUid}`));
}

async function canUseChatMedia(viewerUid: string, chatId: string, ownerUid: string): Promise<boolean> {
const chat = await firestoreGet(`chats/${chatId}`);
const members = field(chat, "participants");
if (!Array.isArray(members) || members.length !== 2 || !members.includes(viewerUid) || !members.includes(ownerUid)) return false;
const otherUid = members.find((uid: string) => uid !== viewerUid);
if (typeof otherUid !== "string" || !otherUid) return false;
const [viewerBlock, otherBlock] = await Promise.all([
firestoreGet(`users/${viewerUid}/blocked/${otherUid}`),
firestoreGet(`users/${otherUid}/blocked/${viewerUid}`),
]);
return !viewerBlock && !otherBlock;
}

async function chatContainsMedia(chatId: string, mediaPath: string, ownerUid: string): Promise<boolean> {
const token = await googleAccessToken();
const parent = `projects/${PROJECT_ID}/databases/(default)/documents/chats/${chatId}`;
const url = `https://firestore.googleapis.com/v1/${parent}:runQuery`;
const query = { structuredQuery: { from: [{ collectionId: "messages" }], where: { fieldFilter: { field: { fieldPath: "mediaPath" }, op: "EQUAL", value: { stringValue: mediaPath } } }, limit: 5 } };
const response = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(query) });
if (!response.ok) return false;
const rows = await response.json();
return Array.isArray(rows) && rows.some((row: any) => !!row.document && field(row.document, "uid") === ownerUid);
}

async function mediaBelongsToOwner(ownerUid: string, mediaPath: string): Promise<boolean> {
const profile = await firestoreGet(`users/${ownerUid}`);
if (field(profile, "photo") === mediaPath) return true;
const token = await googleAccessToken();
const endpoint = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`;
for (const collectionId of ["posts", "stories", "reels", "videos"]) {
const query = { structuredQuery: { from: [{ collectionId }], where: { fieldFilter: { field: { fieldPath: "mediaPath" }, op: "EQUAL", value: { stringValue: mediaPath } } }, limit: 5 } };
const response = await fetch(endpoint, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(query) });
if (!response.ok) throw new Error(`Media ownership lookup failed (${response.status})`);
const rows = await response.json();
if (Array.isArray(rows) && rows.some((row: any) => {
if (!row.document || field(row.document, "uid") !== ownerUid) return false;
if (collectionId === "stories") {
const expiry = field(row.document, "expiresAt");
if (typeof expiry === "string" && Number.isFinite(Date.parse(expiry)) && Date.parse(expiry) <= Date.now()) return false;
}
return true;
})) return true;
}
return false;
}

async function signMedia(viewerUid: string, body: any): Promise<Response> {
const path = body?.path;
if (typeof path !== "string" || path.length > 500 || path.startsWith("/") || path.includes("..") || path.includes("\\")) return json({ success: false, error: "Invalid media path" }, 400);
const ownerUid = path.split("/")[0];
if (!ownerUid || ownerUid.length > 128) return json({ success: false, error: "Invalid media owner" }, 400);
const chatId = typeof body.chatId === "string" ? body.chatId : "";
let allowed = false;
if (chatId) {
allowed = await canUseChatMedia(viewerUid, chatId, ownerUid) && await chatContainsMedia(chatId, path, ownerUid);
} else {
allowed = await canViewOwner(viewerUid, ownerUid) && await mediaBelongsToOwner(ownerUid, path);
}
if (!allowed) return json({ success: false, error: "You do not have permission to view this media" }, 403);
const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
if (error || !data?.signedUrl) return json({ success: false, error: "Private media not found" }, 404);
return json({ success: true, url: data.signedUrl, expiresIn: SIGNED_URL_SECONDS });
}
async function lookupPhone(viewerUid: string, body: any): Promise<Response> {
const raw = typeof body?.phoneNumber === "string" ? body.phoneNumber : "";
let phone = raw.replace(/[\s()-]/g, "");
if (/^\d{10}$/.test(phone)) phone = "+91" + phone;
else if (/^91\d{10}$/.test(phone)) phone = "+" + phone;
if (!/^\+[1-9]\d{7,14}$/.test(phone)) return json({ success: false, error: "Enter a valid phone number with country code" }, 400);
const token = await googleAccessToken();
const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`;
const query = { structuredQuery: { from: [{ collectionId: "privateUsers" }], where: { fieldFilter: { field: { fieldPath: "phoneNumber" }, op: "EQUAL", value: { stringValue: phone } } }, limit: 2 } };
const response = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(query) });
if (!response.ok) return json({ success: false, error: "Member lookup unavailable" }, 503);
const rows = await response.json();
const doc = Array.isArray(rows) ? rows.find((x: any) => x.document)?.document : null;
if (!doc) return json({ success: false, error: "Member not found" }, 404);
const uid = String(doc.name || "").split("/").pop();
if (!uid || uid === viewerUid) return json({ success: false, error: "Member not found" }, 404);
const user = await firestoreGet(`users/${uid}`);
if (!user || !await canViewOwner(viewerUid, uid)) return json({ success: false, error: "Member not found" }, 404);
return json({ success: true, member: { uid, name: field(user, "name") || "RMGV Member", photo: field(user, "photo") || "" } });
}
Deno.serve(async (req: Request): Promise<Response> => {
if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
try {
const uid = await verifyFirebaseUser(req);
const contentType = req.headers.get("content-type") || "";
if (contentType.includes("application/json")) {
const body = await req.json();
if (body?.action === "sign") return await signMedia(uid, body);
if (body?.action === "lookup_phone") return await lookupPhone(uid, body);
return json({ success: false, error: "Unknown action" }, 400);
}
const contentLength = Number(req.headers.get("content-length") || 0);
if (contentLength > MAX_FILE_SIZE + 1024 * 1024) return json({ success: false, error: "Request too large (50 MB file maximum)" }, 413);
const { data: bucketInfo, error: bucketError } = await supabase.storage.getBucket(BUCKET);
if (bucketError || !bucketInfo) return json({ success: false, error: "Storage is not configured" }, 503);
if (bucketInfo.public) return json({ success: false, error: "Videos bucket must be private before uploads are enabled" }, 503);
const form = await req.formData();
const file = form.get("file");
const requestedName = form.get("filename");
if (!(file instanceof File)) return json({ success: false, error: "File missing. Send it using form field 'file'." }, 400);
if (!file.size) return json({ success: false, error: "The selected file is empty" }, 400);
if (file.size > MAX_FILE_SIZE) return json({ success: false, error: "File too large (50 MB maximum)" }, 413);
const mime = (file.type || "").toLowerCase();
if (!mime.startsWith("image/") && !mime.startsWith("video/")) return json({ success: false, error: "Only image and video files are allowed" }, 415);
const filename = cleanFilename(typeof requestedName === "string" && requestedName.trim() ? requestedName.trim() : file.name);
const path = `${uid}/${crypto.randomUUID()}-${filename}`;
const { data, error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: mime, cacheControl: "3600", upsert: false });
if (error || !data) return json({ success: false, error: "Upload failed" }, 400);
return json({ success: true, uid, path: data.path, bucket: BUCKET, visibility: "private" });
} catch (error) {
const status = Number((error as any)?.status) || (error instanceof Error && error.message.includes("Invalid") ? 401 : 500);
console.error("rmgv-upload error:", error instanceof Error ? error.message : "Unknown error");
return json({ success: false, error: status === 401 ? "Invalid or expired Firebase token" : (error instanceof Error ? error.message : "Request failed") }, status);
}
});
