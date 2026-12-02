/* ===== FIXES ===== */
const PH="https://placehold.co/80x80/26395f/ffffff?text=R",mediaCache=new Map(),itemStats=new Map(),contentCache=new Map(),ownersCache={t:0,p:null};
let lastFeedLoad=0;
const isUrl=p=>/^(https?:|data:|blob:)/.test(p||"");
function avAttrs(p){return isUrl(p)?`src="${esc(p)}"`:`src="${PH}"${p?` data-photo="${esc(p)}"`:""}`}
function resolveMedia(path){const c=mediaCache.get(path);if(c&&Date.now()-c.t<600000)return c.p;const p=getPrivateMediaUrl(path);mediaCache.set(path,{t:Date.now(),p});p.catch(()=>mediaCache.delete(path));return p}
function setAvatar(img,p){if(!img)return;if(isUrl(p)){img.src=p;return}img.src=PH;if(p)resolveMedia(p).then(u=>{img.src=u}).catch(()=>{})}
new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){if(n.nodeType!==1)continue;const l=n.matches("img[data-photo]")?[n]:[...n.querySelectorAll("img[data-photo]")];for(const i of l){const p=i.dataset.photo;i.removeAttribute("data-photo");setAvatar(i,p)}}}).observe(document.body,{childList:true,subtree:true});
function touchLastLogin(){db.collection("users").doc(me.uid).set({lastLoginAt:stamp()},{merge:true}).catch(()=>{})}
function refreshFeeds(){lastFeedLoad=Date.now();loadStories().catch(e=>{$("storyList").textContent="Stories unavailable: "+e.message});loadPosts();loadCollection("reels","reelFeed");loadCollection("reels","homeReels");loadCollection("videos","videoFeed");loadCollection("businessIdeas","ideaFeed")}
function getVisibleOwnerIds(){
 if(!me)return Promise.resolve([]);
 if(ownersCache.p&&Date.now()-ownersCache.t<60000)return ownersCache.p;
 ownersCache.t=Date.now();
 ownersCache.p=(async()=>{const [recent,following]=await Promise.all([db.collection("users").orderBy("lastLoginAt","desc").limit(80).get(),db.collection("users").doc(me.uid).collection("following").limit(150).get()]);const ids=new Set([me.uid]);recent.forEach(d=>{if(d.data().privacy!=="private")ids.add(d.id)});following.forEach(d=>ids.add(d.id));blockedUids.forEach(b=>ids.delete(b));ids.add(me.uid);return [...ids]})();
 ownersCache.p.catch(()=>{ownersCache.p=null});return ownersCache.p}
function fetchItems(col,per=15){
 const c=contentCache.get(col);if(c&&Date.now()-c.t<20000)return c.p;
 const p=(async()=>{const owners=await getVisibleOwnerIds(),out=[];
  for(let i=0;i<owners.length;i+=15){const part=await Promise.all(owners.slice(i,i+15).map(uid=>db.collection(col).where("uid","==",uid).limit(per).get().then(s=>s.docs).catch(()=>[])));out.push(...part.flat())}
  return out.sort((a,b)=>(b.data().createdAt?.toMillis?.()||0)-(a.data().createdAt?.toMillis?.()||0))})();
 contentCache.set(col,{t:Date.now(),p});p.catch(()=>contentCache.delete(col));return p}
function getVisibleContent(col,per=15){return fetchItems(col,per)}
async function subscribeVisibleContent(col,target){const docs=await fetchItems(col),box=$(target);box.innerHTML="";for(const d of docs.slice(0,60))box.append(postCard(d.id,d.data(),col));if(!docs.length)box.textContent="Nothing to show yet.";return()=>{}}
const itemRef=(col,id)=>db.collection(col).doc(id);
async function loadItemStats(col,id){const s=await itemRef(col,id).collection("likes").limit(500).get();const st={count:s.size,liked:!!me&&s.docs.some(d=>d.id===me.uid)};itemStats.set(col+"/"+id,st);return st}
function paintLike(card,st){const b=card.querySelector('[data-act="like"]');if(!b)return;b.textContent=st.liked?"♥":"♡";b.classList.toggle("liked",st.liked);card.querySelector(".like-count").textContent=st.count?st.count+(st.count>1?" likes":" like"):""}
function postCard(id,x,col="posts"){const d=document.createElement("article");d.className="panel";
 d.innerHTML=`<div class="posthead"><img class="avatar" ${avAttrs(x.photo)}><div><strong>${esc(x.name||"RMGV Member")}</strong><span class="muted small">${x.createdAt?.toDate?x.createdAt.toDate().toLocaleString():""}</span></div></div>${x.text?`<p class="post-text">${esc(x.text).replace(/\n/g,"<br>")}</p>`:""}${mediaHtml(x)}<div class="actions icon-actions"><button class="icon-action" data-act="like" aria-label="Like">♡</button><button class="icon-action" data-act="comment" aria-label="Comment">▢</button><button class="icon-action" data-act="share" aria-label="Share">➤</button><button class="icon-action" data-act="save" aria-label="Save">♧</button>${me&&x.uid===me.uid?'<button class="icon-action" data-act="delete" aria-label="Delete">🗑</button>':(me?'<button class="icon-action" data-act="block" aria-label="Block">⛔</button>':"")}<button class="icon-action extra-action" data-act="report" aria-label="Report">⋯</button></div><div class="muted small like-count"></div><div class="comments-box"></div>`;
 const on=(a,f)=>{d.querySelector(`[data-act="${a}"]`).onclick=f};
 on("like",()=>toggleLike(col,id,d));on("comment",()=>toggleComments(col,id,d));on("share",()=>shareItem(id));on("save",()=>saveItem(col,id));on("report",()=>reportPost(col,id));const dl=d.querySelector('[data-act="delete"]'),bk=d.querySelector('[data-act="block"]');if(dl)dl.onclick=()=>deletePostItem(col,id,d);if(bk)bk.onclick=()=>blockByUid(x.uid);
 const st=itemStats.get(col+"/"+id);if(st)paintLike(d,st);else loadItemStats(col,id).then(s=>paintLike(d,s)).catch(()=>{});
 hydratePrivateMedia(d);return d}
async function toggleLike(col,id,card){if(!me){openAuth();return}try{const r=itemRef(col,id).collection("likes").doc(me.uid);const st=itemStats.get(col+"/"+id)||await loadItemStats(col,id);if(st.liked){await r.delete();st.liked=false;st.count=Math.max(0,st.count-1)}else{await r.set({uid:me.uid,createdAt:stamp()});st.liked=true;st.count++;const it=await itemRef(col,id).get();if(it.exists)createNotification(it.data().uid,"like","liked your post",{postId:id}).catch(console.error)}paintLike(card,st)}catch(e){alert("Like failed: "+e.message)}}
async function toggleComments(col,id,card){
 const box=card.querySelector(".comments-box");
 if(box.dataset.open){box.replaceChildren();delete box.dataset.open;return}
 box.dataset.open="1";
 const list=document.createElement("div"),row=document.createElement("div"),inp=document.createElement("input"),btn=document.createElement("button");
 row.className="row";inp.className="field";inp.maxLength=500;inp.placeholder="Write a comment";btn.textContent="Send";row.append(inp,btn);list.textContent="Loading…";box.replaceChildren(list,row);
 const render=async()=>{try{const s=await itemRef(col,id).collection("comments").orderBy("createdAt","asc").limit(50).get();list.replaceChildren();if(s.empty)list.textContent="No comments yet.";s.forEach(c=>{const x=c.data(),p=document.createElement("div"),n=document.createElement("strong");p.className="small";p.style.margin="6px 0";n.textContent=(x.name||"Member")+" ";p.append(n,document.createTextNode(x.text||""));list.append(p)})}catch(e){list.textContent="Could not load comments: "+e.message}};
 btn.onclick=async()=>{if(!me){openAuth();return}const t=inp.value.trim();if(!t)return;btn.disabled=true;try{await itemRef(col,id).collection("comments").add({uid:me.uid,name:profile.name||me.displayName||"RMGV Member",text:t,createdAt:stamp()});inp.value="";const it=await itemRef(col,id).get();if(it.exists)createNotification(it.data().uid,"comment","commented on your post",{postId:id}).catch(console.error);await render()}catch(e){alert("Comment failed: "+e.message)}finally{btn.disabled=false}};
 await render()}
async function saveItem(col,id){if(!me){openAuth();return}try{await db.collection("users").doc(me.uid).collection("saved").doc(id).set({postId:id,col,createdAt:stamp()});alert("Saved")}catch(e){alert("Save failed: "+e.message)}}
async function loadSaved(){const s=await db.collection("users").doc(me.uid).collection("saved").get();$("savedFeed").innerHTML="";for(const d of s.docs){const col=d.data().col||"posts";try{const p=await db.collection(col).doc(d.id).get();if(p.exists)$("savedFeed").append(postCard(p.id,p.data(),col))}catch(e){console.warn("Saved item unavailable",e.message)}}}
async function reportPost(col,id){if(!me){openAuth();return}if(!id)return;const reason=prompt("Why are you reporting this?");if(!reason?.trim())return;try{await db.collection("reports").add({reporterUid:me.uid,postId:id,col,reason:reason.trim().slice(0,500),createdAt:stamp(),status:"new"});alert("Report submitted.")}catch(e){alert("Report failed: "+e.message)}}
async function openStory(x,id){
 const ov=document.createElement("div");ov.style.cssText="position:fixed;inset:0;z-index:100;background:#080c19f2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;text-align:center";
 const close=document.createElement("button"),body=document.createElement("div");close.className="ghost";close.textContent="✕ Close";close.onclick=()=>ov.remove();body.textContent="Loading…";ov.append(close,body);if(me&&id&&x.uid===me.uid){const del=document.createElement("button");del.className="danger";del.textContent="🗑 Delete story";del.onclick=async()=>{if(!confirm("Delete this story?"))return;try{await db.collection("stories").doc(id).delete();ov.remove();contentCache.delete("stories");loadStories()}catch(e){alert("Delete failed: "+e.message)}};ov.append(del)}document.body.append(ov);
 try{if(!x.mediaPath)throw Error("This story has no private media path. Older stories must be re-uploaded.");const url=await resolveMedia(x.mediaPath);const isV=(x.mediaType||"").startsWith("video");const m=document.createElement(isV?"video":"img");if(isV){m.controls=true;m.autoplay=true;m.playsInline=true}m.src=url;m.style.cssText="max-width:95vw;max-height:70vh";const cap=document.createElement("p");cap.textContent=x.caption||"";body.replaceChildren(m,cap)}catch(e){body.textContent="Could not open story: "+e.message}}

/* ===== FINAL ADDITIONS ===== */
let blockedUids=new Set();
async function loadBlocked(){try{const s=await db.collection("users").doc(me.uid).collection("blocked").get();blockedUids=new Set(s.docs.map(d=>d.id))}catch(e){blockedUids=new Set()}}
async function unblockMember(){if(!me){openAuth();return}const phone=$("blockEmail").value.trim().replace(/[\s()-]/g,"");if(!phone){msg("settingsMsg","Enter the member phone number first.");return}try{const m=await lookupMemberByPhone(phone);await db.collection("users").doc(me.uid).collection("blocked").doc(m.uid).delete();blockedUids.delete(m.uid);ownersCache.p=null;contentCache.clear();refreshFeeds();msg("settingsMsg","Member unblocked.")}catch(e){msg("settingsMsg",e.message)}}
async function deletePostItem(col,id,card){if(!confirm("Delete this permanently?"))return;try{await itemRef(col,id).delete();card.remove();contentCache.delete(col);itemStats.delete(col+"/"+id)}catch(e){alert("Delete failed: "+e.message)}}
async function deleteAccount(){
 if(!me)return;
 if(!confirm("Delete your account and all your posts permanently? This cannot be undone."))return;
 if(prompt("Type DELETE to confirm")!=="DELETE")return;
 const st=$("settingsMsg");st.textContent="Deleting your data…";
 try{
  const uid=me.uid,u=db.collection("users").doc(uid);
  for(const col of ["posts","reels","videos","businessIdeas","stories"]){const s=await db.collection(col).where("uid","==",uid).get();for(const d of s.docs)await d.ref.delete()}
  const fl=await u.collection("following").get();for(const d of fl.docs)await db.collection("users").doc(d.id).collection("followers").doc(uid).delete().catch(()=>{});
  const fr=await u.collection("followers").get();for(const d of fr.docs)await db.collection("users").doc(d.id).collection("following").doc(uid).delete().catch(()=>{});
  for(const sub of ["followers","following","saved","blocked","notifications","followRequests"]){const s=await u.collection(sub).get();for(const d of s.docs)await d.ref.delete()}
  await u.delete();await db.collection("privateUsers").doc(uid).delete().catch(()=>{});
  await me.delete();
  alert("Your account has been deleted.");
 }catch(e){st.textContent=e.code==="auth/requires-recent-login"?"For safety, log out, log in again, then tap Delete my account once more.":"Delete failed: "+e.message}}
if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
