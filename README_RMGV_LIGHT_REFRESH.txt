RMGV LIGHT / INSTAGRAM-INSPIRED UI REFRESH

MAIN WEBSITE FILE
- index.html is the main GitHub Pages app file.
- This update refreshes the visual styling toward a clean white + very light lavender, Instagram-inspired layout: story rings, simplified feed cards, cleaner profile/reels/search areas, bottom navigation and matching chat surfaces.
- Existing Firebase and Supabase logic in index.html has been retained; this package does not change credentials or backend configuration.

OTHER FILES
- app1.js, app2.js, app3.js, app4.js are preserved reference files from the latest source set. The current index.html keeps its application logic inline and does not load these split files.
- style.css is preserved as a reference file; current index.html uses its own inline styles.
- manifest.json is included for the PWA.
- firestore.rules is included as a backup/reference only. The user has already reported that Firestore Rules were successfully published; do not republish unless a new rules change is specifically requested.
- index.ts is the Supabase Edge Function source/reference only. Uploading it to GitHub does not deploy the Supabase function.

IMPORTANT TESTING LIMITS
- HTML parsing, inline JavaScript syntax, and manifest JSON were checked locally.
- No live Firebase/Supabase deployment or two-device tests were performed.
- Voice/video calling is NOT implemented in this package. The current call buttons still display the existing not-enabled message. Do not expect calls to work yet.
- Media upload, login, OTP, chat, and notifications still require live testing in the published app.

GITHUB
- Replace only index.html first to preview the refreshed design.
- Keep existing files and folders (including sw.js and any icons folder) unless explicitly told otherwise.
- Do not upload firestore.rules again; it is already published according to the user.
