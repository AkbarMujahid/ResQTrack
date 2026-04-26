# ResQtrack - Personal SOS & Guardian App

ResQtrack is a modern, AI-powered emergency response and safety monitoring application built with Next.js, Firebase, and Genkit.

## Features

- **One-Touch SOS**: Immediate emergency sequence with location sharing.
- **AI Diagnostics**: Real-time analysis of emergency situations with actionable advice.
- **Guardian Connect**: Share a unique referral code with trusted individuals so they can monitor your live location and alerts.
- **Safety Guides**: Interactive tutorials for car accidents, earthquakes, fires, and more.
- **Trusted Contacts**: Manage a list of contacts to be notified during an SOS.
- **Live Maps**: Real-time tracking of active emergency events.

## Local Development Setup

Once you have downloaded the project, follow these steps to run it on your machine:

### 1. Prerequisites
- Node.js (v18 or later)
- npm or yarn
- A Firebase project

### 2. Installation
```bash
npm install
```

### 3. Environment Variables
Create a `.env.local` file in the root directory and add your Firebase configuration:
```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_auth_domain
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_storage_bucket
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
GOOGLE_GENAI_API_KEY=your_gemini_api_key
```

### 4. Run the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### 5. AI Development (Genkit)
To start the Genkit developer UI:
```bash
npm run genkit:dev
```

## Tech Stack
- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **Database**: Firebase Firestore
- **Authentication**: Firebase Auth
- **AI**: Genkit with Google Gemini
- **Styling**: Tailwind CSS & ShadCN UI
- **Maps**: Leaflet
