# PulseChat

A real-time, PWA-enabled messaging web application built with **React**, **Vite**, **Tailwind CSS**, **Firebase Firestore**, **WebRTC**, and **Gemini AI**.

## Highlights

- **Real-Time 1-on-1 & Group Messaging:** Paginated Firestore listeners (`limitToLast`), live typing indicators, online/last-seen presence, real blue read receipts (`lastReadAt`), unread badges, replies, reactions, inline editing, pinning, and in-chat search.
- **Peer-to-Peer WebRTC Voice & Video Calls:** Direct 1-on-1 audio and video calling using Firestore collections for SDP offer/answer and ICE candidate signaling — no paid media server required.
- **AI "Catch Me Up" & Smart Replies:** Serverless `/api/summarize` endpoint powered by **Gemini 2.5 Flash** that condenses recent conversations into concise bullet points with one-tap smart reply chips (plus an automatic local recap fallback).
- **Interactive Media & Privacy:**
  - **Ghost Messages:** Server-synced 10-second self-destructing messages (`expiresAt`).
  - **In-Chat Neon Doodle Pad:** HTML5 canvas sketchbook with neon colors and brush sizing.
  - **24-Hour Moments:** Ephemeral status updates with photo and gradient cards.
  - **Live Polls & Voice Notes:** Real-time voting and browser MediaRecorder audio clips.
  - **Custom Backgrounds & Themes:** Per-chat synced wallpapers, custom home screen backgrounds, and 4 neon accent themes.
- **Spark-Plan Friendly Media Pipeline:** Supports Cloudinary unsigned CDN uploads when configured, with automatic client-side Canvas compression fallback so the entire app runs on Firebase's free Spark tier.
- **Installable PWA & Resilience:** Native service worker caching, desktop notifications, keyboard shortcuts (`Ctrl+K`, `Esc`), lazy-loaded modals, and a top-level React Error Boundary.

## Architecture

```text
React + Tailwind UI (Vite + PWA Service Worker)
   │
   ├── Firebase Auth (Google / Guest Anonymous / Phone OTP)
   ├── Cloud Firestore (Chats, Paginated Messages, Presence, Moments, WebRTC Signaling)
   ├── WebRTC RTCPeerConnection (P2P Audio/Video via Google STUN)
   ├── Media Pipeline (Cloudinary CDN → Canvas Compression Fallback)
   └── Vercel Serverless (/api/summarize) ──▶ Gemini 2.5 Flash API