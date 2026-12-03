# NOVA AI — capability roadmap

This roadmap separates browser capabilities from features that require Android permissions, cloud services, or physical hardware. A feature is not considered complete merely because it appears in the interface; it must be implemented, tested, and described honestly.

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
