RMGV — Connect Beyond
Reviewed package: 2026-12-08

PACKAGE CONTENTS
- index.html: single-file web app, including the existing UI and the new WebRTC call client.
- app1.js through app4.js: retained companion source files from the previous package; index.html is the active single-file deployment entry point.
- firestore.rules: existing rules plus participant-restricted /calls/{callId} and /candidates signaling rules.
- index.ts: existing Supabase upload Edge Function source (unchanged).
- style.css: retained companion stylesheet (index.html currently embeds its app styles).
- manifest.json and icons/: PWA manifest and referenced app icons.

VOICE / VIDEO CALL IMPLEMENTATION
- Uses browser WebRTC media capture and peer connection.
- Uses Firestore /calls documents for offers, answers, call state, and ICE candidate exchange.
- Includes incoming call prompt, accept, reject, end, mute, camera toggle, and a 45-second no-answer timeout.
- Calls require HTTPS, signed-in users, microphone/camera permission, and the updated Firestore rules to be deployed.
- The bundled ICE configuration contains public STUN servers only. Some mobile networks/NATs require a TURN relay for reliable calls. Configure a trusted TURN provider in RMGV_ICE_SERVERS before production use; do not put private TURN credentials in public source code.

DEPLOYMENT / TESTING REQUIRED
1. Review and publish firestore.rules in Firebase Console.
2. Deploy the updated index.html and package assets to the existing hosting location.
3. Test with two separate signed-in accounts/devices: voice call, video call, accept, reject, no-answer, mute, camera toggle, and hang-up.
4. Test on mobile data and Wi-Fi. If ICE fails on either network, configure TURN credentials and retest.
5. The Supabase Edge Function source is included unchanged; this package does not deploy it or change its secrets.

VALIDATION LIMITS
- Static JavaScript syntax, JSON manifest, ZIP integrity, and referenced icon files are checked.
- Firebase Rules have not been run through the Firebase Rules emulator/compiler in this environment.
- No live Firebase/Supabase deployment or two-device call test was possible here. Therefore this package is prepared for deployment/testing, not certified bug-free or confirmed live-working.
