/* RMGV CONFIG — browser-safe Firebase web config and Supabase publishable key */
const firebaseConfig = {
 apiKey:"AIzaSyBebBwT5qZdlQw3bjOSlNqcI2huGlEB3oU",
 authDomain:"rmgv-17d83.firebaseapp.com",
 projectId:"rmgv-17d83",
 storageBucket:"rmgv-17d83.firebasestorage.app",
 messagingSenderId:"552638811378",
 appId:"1:552638811378:web:b2bea99a5c054c4b3b946b",
 measurementId:"G-X1F6QE5Z2E"
};
const UPLOAD_FUNCTION_URL="https://qggzkveiwrrbgilwxkmx.supabase.co/functions/v1/rmgv-upload";
firebase.initializeApp(firebaseConfig);
const auth=firebase.auth(), db=firebase.firestore();
let me=null, profile={}, activeChatId=null, activeChatUser=null, chatUnsub=null, feedUnsub=null, confirmationResult=null, recaptchaVerifier=null, notificationUnsub=null;
const collectionUnsubs={};
function stopCollectionListeners(){Object.values(collectionUnsubs).forEach(unsub=>{try{unsub()}catch(e){console.warn("Listener cleanup",e)}});Object.keys(collectionUnsubs).forEach(key=>delete collectionUnsubs[key])}
const $=id=>document.getElementById(id);
const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
function msg(id,t){$(id).textContent=t}
async function createNotification(toUid,type,text,extra={}){
 if(!me||!toUid||toUid===me.uid)return;
 await db.collection("users").doc(toUid).collection("notifications").add({
  toUid,fromUid:me.uid,fromName:profile.name||me.displayName||me.phoneNumber||"RMGV Member",
  fromPhoto:profile.photo||"",type,text,read:false,createdAt:stamp(),...extra
 });
}
function listenNotifications(){
 if(notificationUnsub){notificationUnsub();notificationUnsub=null}
 if(!me){$("notificationFeed").textContent="Log in to see notifications.";$("notificationBadge").classList.add("hidden");return}
 notificationUnsub=db.collection("users").doc(me.uid).collection("notifications").orderBy("createdAt","desc").limit(60).onSnapshot(snap=>{
  const box=$("notificationFeed");box.innerHTML="";let unread=0;
  if(snap.empty){box.textContent="No notifications yet."}
  snap.forEach(d=>{const x=d.data();if(!x.read)unread++;const item=document.createElement("div");item.className="item";item.style.background=x.read?"transparent":"#1a2948";item.style.borderRadius="10px";item.style.padding="12px";
   const when=x.createdAt?.toDate?x.createdAt.toDate().toLocaleString():"";
   item.innerHTML=`<div class="posthead"><img class="avatar" ${avAttrs(x.fromPhoto)} alt=""><div><strong>${esc(x.fromName||"RMGV Member")}</strong><div>${esc(x.text||"New activity")}</div><span class="muted small">${esc(when)}</span></div>${x.read?'':'<span class="pill">New</span>'}</div>`;
   item.onclick=async()=>{if(!x.read)await d.ref.update({read:true});if(x.type==="message")showTab("messages");else if(x.postId)showTab("home")};box.append(item);
  });
  const badge=$("notificationBadge");badge.textContent=unread>99?"99+":String(unread);badge.classList.toggle("hidden",unread===0);
 },err=>{$("notificationFeed").textContent="Notifications error: "+err.message});
}
async function markAllNotificationsRead(){if(!me)return;try{const ref=db.collection("users").doc(me.uid).collection("notifications");const snap=await ref.where("read","==",false).limit(400).get();const batch=db.batch();snap.forEach(d=>batch.update(d.ref,{read:true}));await batch.commit()}catch(e){alert("Could not mark notifications read: "+e.message)}}
function showMoreMenu(){$("moreMenu").classList.toggle("hidden")}function hideMoreMenu(){$("moreMenu").classList.add("hidden")}function openAuth(){hideMoreMenu();$("authView").classList.remove("hidden");$("appView").classList.add("hidden")}
function showTab(tab){hideMoreMenu();if(me&&["home","reels","videos","business"].includes(tab)&&Date.now()-lastFeedLoad>30000)refreshFeeds();const target=$("tab-"+tab);if(!target){console.warn("Unknown tab",tab);return}document.querySelectorAll(".section").forEach(x=>x.classList.remove("active"));target.classList.add("active");document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));if(tab==="saved"&&me)loadSaved().catch(e=>msg("savedFeed","Saved posts error: "+e.message))}
function normalizedPhone(){let p=$("authPhone").value.trim().replace(/[\s()-]/g,"");if(/^\d{10}$/.test(p))p="+91"+p;if(!/^\+[1-9]\d{7,14}$/.test(p))throw new Error("Enter a valid phone number with country code, e.g. +919876543210.");return p}
function resetRecaptcha(){try{if(recaptchaVerifier){recaptchaVerifier.clear();recaptchaVerifier=null}}catch(e){console.warn("reCAPTCHA reset",e)}$("recaptcha-container").innerHTML="";recaptchaVerifier=new firebase.auth.RecaptchaVerifier("recaptcha-container",{size:"normal",callback:()=>msg("authMsg","reCAPTCHA verified. You can request the OTP."),"expired-callback":()=>msg("authMsg","reCAPTCHA expired. Please verify it again.")});return recaptchaVerifier.render()}
async function sendOTP(){const btn=$("sendOtpBtn");btn.disabled=true;try{const phone=normalizedPhone();if(!recaptchaVerifier)await resetRecaptcha();confirmationResult=await auth.signInWithPhoneNumber(phone,recaptchaVerifier);$("otpArea").classList.remove("hidden");msg("authMsg","OTP sent to "+phone+". Enter the 6-digit code.");$("authOtp").focus()}catch(e){msg("authMsg","OTP send failed: "+(e.code||e.message));try{if(recaptchaVerifier){recaptchaVerifier.clear();recaptchaVerifier=null}await resetRecaptcha()}catch(x){console.warn(x)}}finally{btn.disabled=false}}
async function verifyOTP(){const code=$("authOtp").value.trim();if(!confirmationResult){msg("authMsg","First tap Send OTP.");return}if(!/^\d{6}$/.test(code)){msg("authMsg","Enter the 6-digit OTP.");return}const btn=$("verifyOtpBtn");btn.disabled=true;try{const result=await confirmationResult.confirm(code);const user=result.user;const ref=db.collection("users").doc(user.uid);const snap=await ref.get();const enteredName=$("authName").value.trim();const name=(snap.exists&&snap.data().name)||enteredName||user.displayName||"RMGV Member";if(!user.displayName)await user.updateProfile({displayName:name});await db.collection("privateUsers").doc(user.uid).set({phoneNumber:user.phoneNumber||normalizedPhone(),email:user.email||"",updatedAt:stamp()},{merge:true});await ref.set({uid:user.uid,name,bio:snap.exists?(snap.data().bio||""):"",photo:snap.exists?(snap.data().photo||""):"",privacy:snap.exists?(snap.data().privacy||"public"):"public",createdAt:snap.exists?(snap.data().createdAt||stamp()):stamp(),lastLoginAt:stamp(),phoneNumber:firebase.firestore.FieldValue.delete(),email:firebase.firestore.FieldValue.delete()},{merge:true});confirmationResult=null;msg("authMsg","Phone verified. Welcome to RMGV!")}catch(e){msg("authMsg","OTP verification failed: "+(e.code||e.message))}finally{btn.disabled=false}}
async function signup(){msg("authMsg","Enter your name and phone number, then tap Send OTP.")}
async function login(){msg("authMsg","Enter your phone number, then tap Send OTP.")}
async function logout(){if(chatUnsub){chatUnsub();chatUnsub=null}if(feedUnsub){feedUnsub();feedUnsub=null}stopCollectionListeners();if(notificationUnsub){notificationUnsub();notificationUnsub=null}activeChatId=null;activeChatUser=null;await auth.signOut()}
function startAuthListener(){auth.onAuthStateChanged(async u=>{
 me=u;ownersCache.p=null;contentCache.clear();itemStats.clear();
 $("logout").classList.toggle("hidden",!u);
 $("settingsLogout").classList.toggle("hidden",!u);
 $("menuLogin").classList.toggle("hidden",!!u);
 $("who").textContent=u?(u.displayName||u.phoneNumber||"RMGV Member"):"";
 $("authView").classList.toggle("hidden",!!u);
 $("appView").classList.toggle("hidden",!u);
 if(!u){
  if(notificationUnsub){notificationUnsub();notificationUnsub=null}
  $("notificationFeed").textContent="Log in to see notifications.";$("notificationBadge").classList.add("hidden");
  profile={};
  if(chatUnsub){chatUnsub();chatUnsub=null}
  if(feedUnsub){feedUnsub();feedUnsub=null}
  stopCollectionListeners();activeChatId=null;activeChatUser=null;
  return;
 }
 try{await loadProfile()}catch(e){profile={};$("miniProfile").textContent="Profile error: "+e.message}
 listenNotifications();
 await loadBlocked();touchLastLogin();refreshFeeds();
});}
async function loadProfile(){const s=await db.collection("users").doc(me.uid).get();profile=s.exists?s.data():{};if(profile.phoneNumber||profile.email){await db.collection("privateUsers").doc(me.uid).set({phoneNumber:profile.phoneNumber||me.phoneNumber||"",email:profile.email||me.email||"",updatedAt:stamp()},{merge:true});await db.collection("users").doc(me.uid).update({phoneNumber:firebase.firestore.FieldValue.delete(),email:firebase.firestore.FieldValue.delete()});delete profile.phoneNumber;delete profile.email;}$("profileName").value=profile.name||me.displayName||"";$("profileBio").value=profile.bio||"";$("profilePrivacy").value=profile.privacy||"public";setAvatar($("profilePhotoPreview"),profile.photo);$("miniProfile").innerHTML=`<b>${esc(profile.name||me.displayName||"RMGV Member")}</b><p>${esc(profile.bio||"Add a short bio")}</p><span class="pill">${esc(profile.privacy||"public")}</span>`;await refreshMyFollowCounts()}
async function refreshMyFollowCounts(){if(!me)return;try{const base=db.collection("users").doc(me.uid);const [followers,following]=await Promise.all([base.collection("followers").get(),base.collection("following").get()]);$("myFollowersCount").textContent=followers.size;$("myFollowingCount").textContent=following.size}catch(e){console.warn("Follow counts",e.message)}}
