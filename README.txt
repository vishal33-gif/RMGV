RMGV — Updated UI package

Main deployed app:
- index.html (single-file app; Firebase logic remains inline)
- manifest.json

The app1.js–app4.js files are included unchanged as the supplied project source/reference files.
The current index.html does not load these split files, style.css, or sw.js; it contains its own styles and scripts.

Changes:
- White + very light lavender theme.
- Bottom navigation: Home, Reels, Chats, Profile.
- Search moved to the More menu.
- Caption inputs removed from the visible upload UI while their hidden fields remain for compatibility with the existing upload functions.
- Added Message shortcut on member cards, using the existing chat collection structure.

No Firebase or Supabase credentials/secrets were changed.
Keep the existing style.css and sw.js in the GitHub repository; this package does not replace them.
