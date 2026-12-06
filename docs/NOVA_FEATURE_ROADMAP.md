# XEVORIN AI — capability roadmap

This roadmap separates browser capabilities from features that require Android permissions, cloud services, or physical hardware. A feature is not considered complete merely because it appears in the interface; it must be implemented, tested, and described honestly.

## Implementation status (2026-12-03)

### Available in the browser app
- Multilingual Gemini text chat.
- Separate local chat history: new chat, restore, search, delete, export; active chat context restores after reload.
- Streaming text responses and multimodal image/video file attachments (up to 12 MB).
- Local workspace: user-managed tasks, notes, and saved memory; saved memory/open tasks are included as private context in later chat requests.
- Browser notifications for reminders while the page remains open.
- Text file import, edit, and download (up to 500 KB).
- Workspace JSON backup export and manual import/merge across devices.
- Existing browser speech-to-text dictation and spoken replies.

### Available limited integrations
- Specific public URL reading (web pages and PDFs) through Firebase URL Context; XEVORIN displays retrieved URLs as source links. Retrieved content counts toward model input tokens. This is not general Google Search.

### Experimental preview integration
- Live two-way voice using Firebase AI Logic Live API (gemini-3.1-flash-live-preview).
- Optional camera preview that sends discrete JPEG frames to the active Live session at approximately 1 FPS. This is not a normal high-frame-rate video call.
- Both Live API features are Public Preview, require user-granted microphone/camera permission, and must be tested in a real supported browser.

### Newly added web diagnostics foundation
- Runtime capability dashboard for browser support, local storage, configured Firebase web settings, local data counts, and honest labels for integrations not implemented.
- PWA manifest and service-worker cache for the static app shell; remote AI features still require internet.

### Not yet implemented
- Cloud account sign-in and cross-device sync.
- General Google Search grounding and automatic web discovery remain deferred because they can create additional usage charges; do not enable without a cost decision.
- Calendar integration, reliable background reminders, browser automation, full Office/PDF file editing, general-purpose agent tool execution, and cloud-backed memory.
- Android features still require installation, Firebase Console setup, and real-device permission/testing.
- Robotics and server-connected multi-device autonomy remain future hardware/server projects.
## Web foundation
1. Multilingual text conversation and language auto-detection.
2. Live, low-latency two-way voice conversation (not only speech-to-text and text-to-speech).
3. Separate conversation history, search, rename, delete, and export.
4. User-controlled memory with view, edit, delete, and clear controls.
5. Tasks, plans, checklists, reminders, and progress tracking.
6. Calendar integration and scheduling, with explicit account permissions.
7. Web search and source-grounded research.
8. Browser navigation and form assistance with user confirmation for consequential actions.
9. File upload, reading, creation, editing, and export.
10. Image understanding and image upload.
11. Video upload/frame analysis; live camera/video only after supported secure integration and explicit permission.
12. Voice settings, speech playback controls, and accessibility.
13. Personalization, preferences, and multilingual UI.
14. Secure sign-in and cross-device sync.
15. Privacy controls, data export/deletion, and clear permission management.

## Android capabilities
16. Accessibility-service integration for reading supported visible UI and performing explicitly requested actions.
17. App launching, navigation, text entry, and exact visible-label taps where Android permits.
18. Notifications, calls/messages handoff, and file access through Android permissions/intents.
19. Camera, microphone, screen and image analysis with clear foreground indicators and permission checks.
20. Device task execution with confirmation gates, action logs, and post-action verification.

## Agent intelligence and orchestration
21. Planning and task decomposition.
22. Tool selection and multi-step workflows.
23. Result verification, error diagnosis, retries, and recovery.
24. Multi-model/provider routing with cost and availability controls.
25. Learning from user-approved feedback and preference updates.
26. Capability proposals: identify missing abilities from failed tasks, draft a design, test in an isolated sandbox, and request approval before enabling.
27. Safe autonomy: scoped permissions, spending/time limits, allowlists, audit trail, pause/stop controls, and human approval for high-impact actions.
28. Knowledge and retrieval layer with citations and freshness checks.

## Cross-device and future physical systems
29. Secure server/device synchronization and remote access, only with authenticated pairing and revocable permissions.
30. Robotics/embodied-agent interfaces: perception, speech, navigation, manipulation, safety sensors, emergency stop, and hardware-specific validation. These are future hardware-dependent modules, not browser features.

## Delivery rules
- Implement in small, testable milestones; keep the current working app usable.
- Never expose private API keys or service-account credentials in browser code or Git history.
- Browser-local storage is not cloud sync. Browser reminders cannot reliably run after the page is closed.
- Android automation depends on Android version, accessibility support, and user-granted permissions; protected screens and sensitive actions remain user-controlled.
- Live voice/video, background autonomy, robot control, and cross-device sync must not be advertised until their complete integrations and tests exist.
- Each milestone needs automated checks plus real-device/browser checks where applicable.
