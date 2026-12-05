RMGV Email/Password Login Fix

Files:
- index.html: Email/Password account creation and login implemented.
- style.css: Original uploaded stylesheet, unchanged.
- sw.js: Cache version updated so the browser can fetch the new app files.

Publish:
1. Open the RMGV GitHub repository.
2. Replace the existing index.html with this package's index.html.
3. Replace sw.js too, so the old cached page is refreshed.
4. Keep style.css in the repository as it was; this package preserves your uploaded copy.
5. Commit the changes and wait for GitHub Pages to publish.

Notes:
- Phone OTP remains available as an alternative.
- Firebase Authentication must have the Email/Password provider enabled.
- No Firebase billing upgrade is needed for Email/Password authentication.
- Never share Firebase service-account JSON or Supabase service-role keys.
