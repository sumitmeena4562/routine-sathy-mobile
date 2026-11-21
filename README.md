# Routine Sathy Mobile 🌅

<p align="center">
  <img src="./assets/branding/logo-light.png" alt="Routine Sathy Logo" width="120" />
</p>

<p align="center">
  <strong>Mindful Circadian Routine Tracking, Morning Anchor Alarm & Daily Performance System</strong>
</p>

<p align="center">
  <a href="https://expo.dev"><img src="https://img.shields.io/badge/Expo-SDK%2058-000020.svg?style=flat&logo=expo" alt="Expo SDK 58"></a>
  <a href="https://reactnative.dev"><img src="https://img.shields.io/badge/React%20Native-0.88-61DAFB.svg?style=flat&logo=react" alt="React Native 0.88"></a>
  <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-Strict-3178C6.svg?style=flat&logo=typescript" alt="TypeScript Strict"></a>
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React-19.3-61DAFB.svg?style=flat&logo=react" alt="React 19.3"></a>
  <a href="#license"><img src="https://img.shields.io/badge/License-Proprietary-0D5A3A.svg?style=flat" alt="License"></a>
  <a href="#platform-support"><img src="https://img.shields.io/badge/Platform-Android%20%7C%20iOS%20%7C%20Web-F59E0B.svg?style=flat" alt="Platforms"></a>
</p>

---

## 📖 Overview

**Routine Sathy** is a circadian-aligned mobile routine and habit application engineered for high performers, students, and wellness seekers. Unlike conventional checklist-based habit trackers that overwhelm users with endless tasks, Routine Sathy centers daily human potential around **3 Core Circadian Anchors**:

1. **Wake Anchor (30 pts)** — Anchoring the biological master clock with consistent morning light exposure and wake-up timing.
2. **Hydration Anchor (30 pts)** — Restoring cellular hydration immediately upon waking.
3. **Deep Focus & Study Anchor (40 pts)** — Dedicated cognitive output blocks aligned with peak cortisol cycles.

Combined with a scientific **100-Point Daily Performance Score**, offline-first native acoustic alarms, and real-time biometric synchrony, Routine Sathy empowers individuals to master their circadian rhythm.

---

## 🌟 Key Features

### 1. ⏰ Circadian Morning Anchor Alarm
* **Full-System Sound Architecture**: Bundles 4 local acoustic soundscapes (`sunrise-forest`, `ocean-waves`, `zen-bowl`, `energetic-dawn`) for guaranteed offline playback without network dependency.
* **Volume Crescendo Ramp**: Incremental crescendo curve (0m, 2m, or 5m) starting at gentle acoustic levels and rising to 100% wake volume to minimize cortisol shock.
* **Hardware & OS Priority**: Uses Android `AlarmManager.setAlarmClock()` (`delivery: 'alarmClock'`) and `AndroidImportance.MAX` to bypass OEM battery killers, Doze Mode, and Do Not Disturb (DND).
* **Awakening Missions**:
  * 💧 **Hydration Mission**: Requires drinking and logging 250ml water to dismiss the alarm, kickstarting metabolism.
  * 🧮 **Math Focus Mission**: Solves quick arithmetic problems to ensure cognitive activation before dismissal.
  * ☀️ **Standard Mission**: Clean swipe-to-dismiss that instantly timestamps morning anchor time.
* **Circadian Snooze Protection**: Strict 3-snooze maximum to prevent sleep inertia and circadian disruption.
* **REM Bedtime Calculator**: Computes reverse bedtimes based on 90-minute ultradian REM cycles (e.g. 5 full REM cycles = 7.5 hours of sleep + 15 min latency) and dispatches bedtime wind-down reminders.

### 2. 🎯 Daily 100-Point Score Formula
* **Continuous Mathematical Decay**: Wake-up scoring awards full 30 points if waking at or before target time, with a smooth continuous penalty over the next 4 hours.
* **Largest Remainder Method (Hamilton-Hare)**: Distributes fractional points across anchors so individual integer components always sum cleanly to the exact total score out of 100.
* **Zero-Latency Optimistic UI**: User mutations (water steppers, study hour counters, habit toggles) update the interface in **0ms** while debouncing cloud synchronization over 350ms.

### 3. 💾 Robust Tiered Storage & Offline Resilience
* **Two-Tier Storage Architecture**:
  * **Keychain / KeyStore (`expo-secure-store`)**: Exclusively reserved for cryptographic JWT access and refresh tokens.
  * **High-Capacity Cache (`AsyncStorage`)**: Used for 40-day routine histories, monthly heatmaps, custom habits, and UI preferences, completely bypassing SecureStore's 2048-byte limit.
* **Multi-Date Offline Queue (`offlineQueue.ts`)**: Persists pending routine mutations across multiple dates during network outages and automatically flushes them in chronological order when reconnected.
* **Session Lifecycle Guard**: Automatic refresh token rotation via Axios interceptors. When a session expires, an event bridge (`authEvents.onSessionExpired`) cleanly wipes state and redirects without app freezing.

### 4. 🎨 Design System & Visual Atmosphere
* **Forest & Sunrise Color Palette**: Canvas grounded in deep Forest Green (`#052418`), surfaces in Emerald Mist (`#07261B`), and accents in Sunrise Amber (`#FBBF24` / `#F59E0B`).
* **Automated CI Accessibility Verification**: Design tokens verified via `npm run tokens:verify` ensuring strict WCAG 2.1 AA/AAA contrast compliance (up to 16.5:1 ratio).
* **Ambient Lighting & Glassmorphism**: Translucent floating tab bar with backdrop blur (`expo-blur`), smooth spring dynamics (`react-native-reanimated`), and screen freezing (`react-native-screens`).

---

## 🏗 Tech Stack

| Category | Technology | Purpose |
| :--- | :--- | :--- |
| **Runtime & Core** | React Native 0.88, React 19.3 | Mobile runtime & concurrent rendering |
| **Framework** | Expo SDK 58 | Native modules, updates, asset pipeline |
| **Navigation** | Expo Router v58 (File-based) | Deep linking, typed routes, stack transitions |
| **Audio Engine** | `expo-audio` | Native background audio, silent mode playback |
| **Alarm & Push** | `expo-notifications` | Android Exact Alarms (`setAlarmClock`), lockscreen channels |
| **Animation & Gestures** | Reanimated 4.7, Gesture Handler 3.3 | 60/120 FPS UI-thread animations, spring feedback |
| **Storage** | `AsyncStorage` + `expo-secure-store` | Dual-tier secure credential & large-volume data persistence |
| **Networking** | Axios 1.20 | Request batching, JWT auto-refresh, retry resilience |
| **Typography** | `@expo-google-fonts/plus-jakarta-sans` | Geometric modern sans-serif typeface |
| **Haptics** | `expo-haptics` | Tactile feedback for habit checks, alarms, steppers |

---

## 📁 Project Structure

```
routine-sathy-mobile/
├── assets/
│   ├── branding/                 # Vector brand logos, badges, splash icons
│   ├── images/                   # App icons, background landscapes
│   └── sounds/                   # Local circadian audio tones (.wav)
├── design-tokens/
│   └── tokens.json               # Single source of truth for design tokens
├── scripts/
│   ├── build-tokens.mjs          # Compiles tokens.json -> TypeScript definitions
│   └── verify-design-system.mjs  # CI WCAG contrast checker
├── src/
│   ├── app/                      # Expo Router screens
│   │   ├── (tabs)/               # Bottom tab screens (Today, Progress, Profile)
│   │   │   ├── _layout.tsx       # Floating tab bar layout
│   │   │   ├── today.tsx         # Main dashboard, score ring, quick action steppers
│   │   │   ├── stats.tsx         # Streak hub, 40-day heatmap, metric trend charts
│   │   │   └── profile.tsx       # Circadian goals, reminders, security settings
│   │   ├── _layout.tsx           # Root navigation, GestureHandlerRootView, theme provider
│   │   ├── index.tsx             # Animated sunrise splash & auth routing switch
│   │   ├── login.tsx             # Secure user sign-in
│   │   ├── signup.tsx            # New member registration
│   │   ├── onboarding.tsx        # Circadian philosophy walkthrough
│   │   ├── add-routine.tsx       # Habit customization & catalog manager
│   │   └── forgot-password.tsx   # Password reset OTP flow
│   ├── components/
│   │   ├── ui/                   # Reusable UI primitives (Buttons, Cards, Steppers, Modals)
│   │   │   ├── AlarmCard.tsx     # Circadian countdown & alarm toggle card
│   │   │   ├── AlarmRingingModal.tsx # Wakeup mission modal with live clock
│   │   │   ├── FloatingTabBar.tsx# Blur capsule tab navigation
│   │   │   ├── HabitCheckControl.tsx # Tactile habit toggle control
│   │   │   ├── ScoreCard.tsx     # 100-point formula breakdown card
│   │   │   └── StreakPath.tsx    # 7-day visual consistency path
│   │   ├── illustrations/        # SVG Circadian landscapes & scene art
│   │   └── stats/                # Heatmaps, metric charts, day detail dialogs
│   ├── context/
│   ├── features/
│   │   └── today/                # Score formulas, wake picker, helper logic
│   ├── services/
│   │   ├── alarmAudio.ts         # Native audio player, crescendo volume fading
│   │   ├── alarmScheduler.ts     # Android alarm clock notifications & channels
│   │   ├── api.ts                # Axios instance, auto-refresh queue, auth events
│   │   ├── auth.ts               # Session persistence & user endpoints
│   │   └── routine.ts            # Daily routines, statistics & habits API
│   ├── theme/
│   │   └── tokens.generated.ts   # Auto-generated primitive & semantic design tokens
│   ├── types/                    # Domain models (Alarm, Routine, Auth, Stats)
│   └── utils/                    # Storage, multi-date offline queue, dateTime, haptics
├── app.json                      # Permissions, audio background modes, bundle config
├── eas.json                      # Expo Application Services build configurations
├── package.json
└── tsconfig.json
```

---

## ⚡ Quick Start

### Prerequisites
* **Node.js**: `v18.x` or `v20.x` LTS
* **Package Manager**: `npm` (v9+)
* **Mobile Development Environment**:
  * **Android**: Android Studio with SDK Platform 34+, Android Build-Tools, and an Android Virtual Device (AVD).
  * **iOS**: macOS with Xcode 15+ and CocoaPods installed.
* **Expo Go / Development Build**: EAS CLI installed globally (`npm install -g eas-cli`).

### 1. Installation

```bash
# Clone the repository
git clone https://github.com/your-username/routine-sathy-mobile.git

# Enter mobile directory
cd routine-sathy-mobile

# Install verified dependencies
npm install
```

### 2. Environment Configuration

Create a `.env` file in the root of `routine-sathy-mobile`:

```ini
# Production Cloud Backend (Default)
EXPO_PUBLIC_API_URL=https://routine-sathy.vercel.app/api

# For Local Full-Stack Development (optional):
# EXPO_PUBLIC_USE_LOCAL=true
# EXPO_PUBLIC_LOCAL_IP=192.168.1.100  # Your Mac/PC LAN IP
```

> **Note on Network Resolution**: Standalone production builds automatically enforce HTTPS connection to the production API. In `__DEV__` mode, if `EXPO_PUBLIC_USE_LOCAL=true` is set, the app dynamically routes to your machine's Metro IP or `10.0.2.2` (Android Emulator).

### 3. Running Locally

```bash
# Start Metro Bundler with clean cache
npx expo start -c

# Run on Android Device / Emulator
npx expo run:android

# Run on iOS Simulator (macOS only)
npx expo run:ios

# Run on Web (Development inspection)
npx expo start --web
```

---

## 🧪 Testing, Quality & Design System CI

Routine Sathy enforces strict zero-tolerance code hygiene:

```bash
# 1. Strict TypeScript Compile Check (Must exit with 0 errors)
npx tsc --noEmit

# 2. Strict ESLint Static Analysis (Must exit with 0 warnings)
npm run lint

# 3. Design Tokens Compilation
npm run tokens:build

# 4. WCAG 2.1 Accessibility & Color Contrast Verification
npm run tokens:verify
```

---

## 📦 Building for Production (EAS)

The project includes pre-configured profiles in [eas.json](file:///Users/sumitmeena/Development/Personal/Sathy%20App/routine-sathy-mobile/eas.json).

### Android Builds

```bash
# 1. Standalone APK (for direct device side-loading & testing)
eas build --platform android --profile preview

# 2. Google Play Production AAB (Android App Bundle)
eas build --platform android --profile production
```

### iOS Builds

```bash
# 1. iOS Simulator Build
eas build --platform ios --profile development

# 2. TestFlight / Apple App Store Release
eas build --platform ios --profile production
```

### Critical Permissions & Capabilities Configured

* **`SCHEDULE_EXACT_ALARM` & `USE_EXACT_ALARM`**: Ensures alarm fires at the exact minute even in Doze Mode.
* **`USE_FULL_SCREEN_INTENT`**: Launches alarm wake modal immediately on top of the lock screen.
* **`FOREGROUND_SERVICE` & `FOREGROUND_SERVICE_MEDIA_PLAYBACK`**: Uninterrupted acoustic audio playback on Android 14+.
* **`UIBackgroundModes: ["audio"]`**: Prevents iOS from killing background alarm audio when screen is locked.

---

## 🔒 Security & Privacy

* **Zero Plaintext Credentials**: Passwords and sensitive data are never stored in unencrypted memory.
* **Encrypted Token Vault**: Auth tokens are held strictly within iOS Keychain and Android KeyStore via `expo-secure-store`.
* **Idempotent Queueing**: Offline mutations use unique timestamps to prevent duplicate records or score corruption upon reconnect.
* **Payload Redaction**: Development logs automatically redact sensitive fields (`password`, tokens) before terminal output.

---

## 📄 License

Copyright © 2026 Routine Sathy. All Rights Reserved.  
Proprietary and confidential. Unauthorized copying, modification, or distribution is strictly prohibited.
