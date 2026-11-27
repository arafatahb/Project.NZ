PROJECT NZ — PART 1: PWA FOUNDATION
Build: 0.1.0
Cost: No paid dependency; static hosting and browser storage.

WHAT IS INCLUDED
- Responsive futuristic dashboard
- Animated NZ core
- Local chat interface and a few built-in commands
- Browser-local conversation storage
- PWA manifest and service worker for offline app-shell caching
- 192px and 512px app icons

IMPORTANT LIMITATIONS
This is a working interface foundation, NOT a connected AI assistant.
No online AI API, speech recognition, text-to-speech, camera analysis,
wake-word listener, native Android control, or cloud sync is included yet.
The local chat is stored in the browser on this device. Clearing browser
site data may remove it. Export/backup will be improved in a later phase.

PHONE-FIRST SETUP
1. Extract this ZIP on your Android phone.
2. Create a free GitHub account if you do not already have one.
3. In GitHub, create a new PUBLIC repository named project-nz.
4. Upload the CONTENTS of this folder (not the enclosing folder) to the
   repository root. Keep the icons folder and its two PNG files.
5. Open repository Settings > Pages.
6. Under Build and deployment, choose Deploy from a branch.
7. Choose branch main and folder /(root), then Save.
8. Wait for GitHub Pages to publish. Open the published HTTPS address.
9. In Chrome for Android, open the browser menu and choose
   "Install app" or "Add to Home screen" if available.
10. Open the installed app once while online. Then test it in airplane mode.

TESTS
- Send "help" in the chat.
- Send "system status".
- Send "what time is it".
- Reload the page and confirm the chat history remains.
- Load once, then enable airplane mode and reopen the app.
- Confirm the dashboard and cached app shell still load.

UPDATES
After changing files and uploading them to GitHub, close/reopen the PWA.
If an old version remains, wait briefly, reload twice, or clear the site's
cached data only if necessary. The service worker cache name can be changed
in sw.js when we publish a new build.

PRIVACY
Chat messages are processed locally by app.js and saved in localStorage.
Do not store passwords, payment details, or sensitive personal information
in this demo.
