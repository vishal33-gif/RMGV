RMGV — Instagram-inspired Home + Profile update (v10)

Included:
- index.html: updated single-file RMGV app.
- Home: Instagram-inspired top layout, horizontal story row, compact post composer, clean full-width feed posts.
- Profile: Instagram-inspired avatar/statistics header, name/handle/bio, Messages + Edit Profile actions, editable profile panel, 3-column post grid.
- Messages search: filters existing inbox conversations by member name; it no longer asks for a phone number.
- White + very light lavender visual theme retained.
- Existing Firebase/auth/content/chat handlers and element IDs are retained where needed.

GitHub update steps (Android):
1. Extract this ZIP on your phone.
2. Open the extracted folder and select index.html.
3. In GitHub, open vishal33-gif/RMGV, branch main.
4. Open the existing index.html and choose Edit or Add file > Upload files.
5. Replace only the repository's existing index.html with this updated index.html and commit.
6. Do not delete app1.js, app2.js, app3.js, app4.js, style.css, sw.js, manifest.json, or Firestore rules.
7. Do not upload this ZIP as the website file; upload the extracted index.html.

Important:
- This ZIP does not change Firebase rules, Supabase settings, secrets, or media storage configuration.
- The code passed a JavaScript syntax check and the ZIP integrity check.
- Live Firebase login, media upload, and two-device chat testing have not been performed here.
- Voice/video calling remains unavailable until a WebRTC signaling backend is implemented.
