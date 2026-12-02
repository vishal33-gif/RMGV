async function followUser(uid){
 if(!me){openAuth();return}
 if(!uid||uid===me.uid)return;
 const target=db.collection("users").doc(uid),mine=db.collection("users").doc(me.uid);
 try{
  const targetSnap=await target.get();
  if(!targetSnap.exists)throw Error("Member not found.");
  const targetData=targetSnap.data()||{};
  const followingRef=mine.collection("following").doc(uid);
  const followerRef=target.collection("followers").doc(me.uid);
  const requestRef=target.collection("followRequests").doc(me.uid);
  const [existing,request]=await Promise.all([followingRef.get(),requestRef.get()]);
  if(existing.exists){
   const batch=db.batch();batch.delete(followingRef);batch.delete(followerRef);batch.delete(requestRef);await batch.commit();
   await refreshMyFollowCounts();
   if($("searchQuery").value.trim())runSearch();
   return;
  }
  if(request.exists && request.data().status==="pending"){
   await requestRef.delete();
   if($("searchQuery").value.trim())runSearch();
   alert("Follow request cancelled.");
   return;
  }
  if(targetData.privacy==="private"){
   await requestRef.set({uid:me.uid,name:profile.name||me.displayName||"RMGV Member",photo:profile.photo||"",status:"pending",createdAt:stamp()});
   createNotification(uid,"follow_request","requested to follow you").catch(e=>console.warn("Follow request notification",e));
   if($("searchQuery").value.trim())runSearch();
   alert("Follow request sent.");
   return;
  }
  const batch=db.batch();
  batch.set(followingRef,{uid,createdAt:stamp()});
  batch.set(followerRef,{uid:me.uid,createdAt:stamp()});
  await batch.commit();
  await refreshMyFollowCounts();
  createNotification(uid,"follow","started following you").catch(e=>console.warn("Follow notification",e));
  if($("searchQuery").value.trim())runSearch();
 }catch(e){alert("Follow action failed: "+e.message)}
}
async function showFollowRequests(){
 if(!me)return;
 const box=$("followRequestsList");box.textContent="Loading follow requests…";
 try{
  const snap=await db.collection("users").doc(me.uid).collection("followRequests").orderBy("createdAt","desc").limit(50).get();
  const pending=snap.docs.filter(d=>d.data().status==="pending");
  const badge=$("followRequestBadge");badge.textContent=String(pending.length);badge.classList.toggle("hidden",pending.length===0);
  box.innerHTML="";
  if(!pending.length){box.textContent="No pending follow requests.";return}
  for(const d of pending){
   const x=d.data();const row=document.createElement("div");row.className="item";
   const title=document.createElement("strong");title.textContent=x.name||"RMGV Member";
   const actions=document.createElement("div");actions.className="actions";
   const accept=document.createElement("button");accept.textContent="Accept";accept.onclick=()=>respondFollowRequest(d.id,true);
   const decline=document.createElement("button");decline.className="ghost";decline.textContent="Decline";decline.onclick=()=>respondFollowRequest(d.id,false);
   row.append(title,actions);actions.append(accept,decline);box.append(row);
  }
 }catch(e){box.textContent="Could not load requests: "+e.message}
}
async function respondFollowRequest(requesterUid,accept){
 if(!me||!requesterUid)return;
 const mine=db.collection("users").doc(me.uid);
 const requestRef=mine.collection("followRequests").doc(requesterUid);
 try{
  if(!accept){await requestRef.delete();await showFollowRequests();return}
  await requestRef.update({status:"accepted",respondedAt:stamp()});
  const requester=db.collection("users").doc(requesterUid);
  const batch=db.batch();
  batch.set(mine.collection("followers").doc(requesterUid),{uid:requesterUid,createdAt:stamp()});
  batch.set(requester.collection("following").doc(me.uid),{uid:me.uid,createdAt:stamp()});
  await batch.commit();
  createNotification(requesterUid,"follow","accepted your follow request").catch(e=>console.warn("Follow accepted notification",e));
  await refreshMyFollowCounts();
  await showFollowRequests();
  alert("Follow request accepted.");
 }catch(e){alert("Could not update follow request: "+e.message)}
}
async function showFollowList(kind,uid,title){if(!me)return;showTab("community");$("communityTitle").textContent=title;const box=$("communityList");box.textContent="Loading…";try{const snap=await db.collection("users").doc(uid).collection(kind).limit(100).get();box.innerHTML="";if(snap.empty){box.textContent="No members yet.";return}for(const f of snap.docs){const person=await db.collection("users").doc(f.id).get();if(person.exists)await renderPersonCard(f.id,person.data(),box)} }catch(e){box.textContent="Could not load list: "+e.message}}
async function renderPersonCard(uid,data,parent){const card=document.createElement("div");card.className="panel";card.style.margin="8px 0";const head=document.createElement("div");head.className="posthead";const avatar=document.createElement("img");avatar.className="avatar";setAvatar(avatar,data.photo);const info=document.createElement("div");const name=document.createElement("strong");name.textContent=data.name||"RMGV Member";const bio=document.createElement("div");bio.className="muted small";bio.textContent=data.bio||"RMGV member";info.append(name,bio);head.append(avatar,info);card.append(head);const actions=document.createElement("div");actions.className="actions";if(uid!==me.uid){const btn=document.createElement("button");btn.className="ghost";btn.textContent="Checking…";btn.disabled=true;actions.append(btn);Promise.all([db.collection("users").doc(me.uid).collection("following").doc(uid).get(),db.collection("users").doc(uid).collection("followRequests").doc(me.uid).get()]).then(([s,r])=>{btn.disabled=false;btn.textContent=s.exists?"Following · Unfollow":(r.exists&&r.data().status==="pending"?"Requested · Cancel":"＋ Follow");btn.onclick=()=>followUser(uid)}).catch(e=>{btn.textContent="Follow status unavailable";console.warn(e)})}const followersBtn=document.createElement("button");followersBtn.className="ghost";followersBtn.textContent="Followers";followersBtn.onclick=()=>showFollowList("followers",uid,(data.name||"Member")+" · Followers");const followingBtn=document.createElement("button");followingBtn.className="ghost";followingBtn.textContent="Following";followingBtn.onclick=()=>showFollowList("following",uid,(data.name||"Member")+" · Following");actions.append(followersBtn,followingBtn);card.append(actions);parent.append(card)}
async function uploadToStorage(file,folder){
 if(!me||!auth.currentUser)throw Error("Please log in before uploading.");
 if(!file)throw Error("Choose a file first.");
 if(file.size===0)throw Error("The selected file is empty.");
 if(file.size>50*1024*1024)throw Error("File is larger than 50 MB.");
 const token=await auth.currentUser.getIdToken();
 const form=new FormData();form.append("file",file,file.name);form.append("filename",`${folder}_${file.name}`);
 const response=await fetch(UPLOAD_FUNCTION_URL,{method:"POST",headers:{"x-firebase-token":token},body:form});
 let result;try{result=await response.json()}catch(e){throw Error(`Upload server returned an unreadable response (HTTP ${response.status}).`)}
 if(!response.ok||!result.success)throw Error(result.error||`Upload failed (HTTP ${response.status}).`);
 if(!result.path)throw Error("Upload completed but the server did not return a private media path.");
 return result.path;
}
async function getPrivateMediaUrl(path,chatId=""){
 if(!path||!auth.currentUser)throw Error("Sign in to view this media.");
 const token=await auth.currentUser.getIdToken();
 const response=await fetch(UPLOAD_FUNCTION_URL,{method:"POST",headers:{"content-type":"application/json","x-firebase-token":token},body:JSON.stringify({action:"sign",path,...(chatId?{chatId}:{})})});
 let result;try{result=await response.json()}catch(e){throw Error("Media server returned an unreadable response.")}
 if(!response.ok||!result.success||!result.url)throw Error(result.error||"You do not have permission to view this media.");
 return result.url;
}
async function lookupMemberByPhone(phone){
 if(!auth.currentUser)throw Error("Sign in first.");
 const token=await auth.currentUser.getIdToken();
 const response=await fetch(UPLOAD_FUNCTION_URL,{method:"POST",headers:{"content-type":"application/json","x-firebase-token":token},body:JSON.stringify({action:"lookup_phone",phoneNumber:phone})});
 let result;try{result=await response.json()}catch(e){throw Error("Member lookup server returned an unreadable response.")}
 if(!response.ok||!result.success||!result.member)throw Error(result.error||"Member not found.");
 return result.member;
}
async function saveProfile(){if(!me){openAuth();return}try{let photo=profile.photo||"";const f=$("profilePhoto").files[0];if(f)photo=await uploadToStorage(f,"profile");const data={uid:me.uid,name:$("profileName").value.trim()||"RMGV Member",bio:$("profileBio").value.trim(),privacy:$("profilePrivacy").value==="private"?"private":"public",photo,updatedAt:stamp()};await db.collection("privateUsers").doc(me.uid).set({email:me.email||"",phoneNumber:me.phoneNumber||"",updatedAt:stamp()},{merge:true});await db.collection("users").doc(me.uid).set(data,{merge:true});await me.updateProfile({displayName:data.name});profile=data;setAvatar($("profilePhotoPreview"),photo);await loadProfile();msg("profileMsg","Profile saved.")}catch(e){msg("profileMsg","Save failed: "+e.message)}}
async function uploadStory(){const status=$("storyStatus");if(!me){status.textContent="Login first to upload a story.";openAuth();return}try{const f=$("storyFile").files[0];if(!f)throw Error("Choose a photo or video.");if(!f.type.startsWith("image/")&&!f.type.startsWith("video/"))throw Error("Only photo or video files are supported.");status.textContent="Uploading story…";const mediaPath=await uploadToStorage(f,"stories");await db.collection("stories").add({uid:me.uid,name:profile.name||me.displayName||"RMGV Member",photo:profile.photo||"",mediaPath,mediaType:f.type,caption:$("storyText").value.trim(),createdAt:stamp(),expiresAt:firebase.firestore.Timestamp.fromDate(new Date(Date.now()+86400000))});$("storyFile").value="";$("storyText").value="";status.textContent="Story uploaded.";contentCache.delete("stories");await loadStories()}catch(e){status.textContent="Upload failed: "+e.message;console.error("Story upload",e)}}
