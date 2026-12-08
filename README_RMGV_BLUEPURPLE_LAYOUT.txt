RMGV — Blue/Purple Instagram-style layout refresh

Package contents:
- index.html: updated single-file RMGV app page.

What changed:
- Home screen now has a social-app header, horizontal story rail, compact post composer, horizontal reels rail, and separate post feed.
- Bottom navigation is Home, Reels, Chats, Search, Profile.
- More features menu is available from the top-right three-dot button.
- Search has a dedicated discovery layout.
- Profile keeps the three-column post grid.
- Chat and conversation panels keep the blue/purple theme.

Backend handling:
- Existing Firebase configuration, Firestore calls, Supabase upload endpoint, auth, stories, posts, reels, profile, search, chat, likes, comments, save, follow, block and report handlers were retained in index.html.
- This package does not include or replace Firestore rules, Supabase Edge Function code, or other backend files.

GitHub upload:
1. Open the RMGV repository on GitHub.
2. Open the existing index.html file.
3. Replace its contents with this package's index.html, or upload index.html and choose the existing file replacement.
4. Commit the change to the main branch.
5. Do not delete app1.js–app4.js, style.css, manifest.json, sw.js, or firestore.rules.

Validation:
- Inline JavaScript passed Node syntax check.
- Required screen element IDs were checked for uniqueness.
- Live Firebase/Supabase operations and mobile browser behavior still need testing on the deployed site.
