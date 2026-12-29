# PulseChat — Real-Time Messaging Web App

A modern, full-stack real-time chatting application built with **React (Vite)**, **Tailwind CSS**, and **Firebase**. Designed with a dark glassmorphic UI, dynamic neon themes, and real-time synchronization across devices.

## Features

- **Phone OTP Authentication:** Secure phone-number sign-in powered by Firebase Auth & invisible reCAPTCHA.
- **1-on-1 & Group Messaging:** Instant real-time messaging via Cloud Firestore listeners.
- **Media & Voice Notes:** Share images and record/send in-browser voice notes using Firebase Storage and the MediaRecorder API.
- **Live Presence & Typing Indicators:** Real-time online/last-seen status and animated `typing...` indicators.
- **Interactive Messages:** Quoted message replies, quick emoji reactions (`❤️`, `😂`, `👍`, `🔥`, `😮`), and live in-chat polls with percentage bars.
- **Customizable UI:** 4 switchable neon accent themes and an in-app Profile Editor.

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Lucide Icons
- **Backend & Database:** Firebase Authentication, Cloud Firestore, Firebase Storage
- **Deployment:** Vercel

## Local Setup

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/AdWaIt101/pulsechat.git](https://github.com/AdWaIt101/pulsechat.git)
   cd pulsechat