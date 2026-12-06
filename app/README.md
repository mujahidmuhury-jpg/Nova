# XEVORIN Browser App setup

The browser interface is implemented here. To activate Gemini replies:

1. Open https://console.firebase.google.com/ and select project **nova-34184**.
2. In Project settings, add a **Web app** named **XEVORIN Web** and copy its Firebase web configuration.
3. Replace the placeholders in `firebase-config.js` with that Web app configuration.
4. Open **AI Services → AI Logic**, click **Get started**, and enable the Gemini Developer API backend.
5. Register the web app with Firebase App Check and configure the recommended reCAPTCHA Enterprise provider for the hosted domain.

The Android app's `google-services.json` is not a substitute for Web app configuration. Never put a private Gemini API key or service-account key in browser code.

Current starter features: responsive browser chat UI, Firebase AI Logic chat wiring, browser speech-to-text where supported, spoken replies, and small text-file attachments. Camera/video, full-duplex Live voice, cloud-synced sign-in/memory, and Android system control are not enabled in this starter.


## Capability dashboard and installable web shell

The browser app includes a **System status** panel that checks browser APIs and local storage at runtime and labels integrations honestly as ready, experimental, local-only, planned, or Android-only. It does not claim to test Android permissions or Play Protect.

The app also includes a web app manifest and a service worker for caching the static app shell. This provides an installable shell and limited offline loading; Firebase AI requests and other remote services still require an internet connection. The service worker does not cache Firebase SDK responses or AI conversations.
