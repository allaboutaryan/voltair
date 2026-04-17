# ⚡ VOLTAIR — Policy-Driven P2P EV Charging Platform

**Galgotias University B.Tech CSE | Aryan · Nitesh · Harmanjeet Singh**

A production-ready web application for peer-to-peer EV charger sharing with
intelligent policy-data-driven features: hotspot detection, dynamic pricing,
smart recommendations, and host earnings estimation.

---

## 🚀 Run Locally (No Firebase needed — demo mode works immediately)

```bash
# Option 1: Python HTTP server (zero install)
cd voltair
python3 -m http.server 3000
# Open http://localhost:3000

# Option 2: Node live-server
npx live-server --port=3000

# Option 3: VS Code Live Server extension → click "Go Live"
```

> **Demo accounts (work without Firebase):**
> - User: `rahul@voltair.in` / `user123`
> - Host: `aryan@voltair.in` / `host123`
> - Admin: `admin@voltair.in` / `admin@123`

---

## 🗂️ Project Structure

```
voltair/
├── index.html              # App shell — all pages, modals, sidebar
├── css/
│   └── style.css           # Dark electric theme, full responsive
├── js/
│   ├── firebase.js         # Firebase setup + DB/Auth operations
│   ├── data.js             # In-memory DB + 1000 mock users + NITI Aayog data
│   ├── pricing.js          # 4 intelligence modules (hotspot/pricing/recommend/earnings)
│   ├── map.js              # Leaflet + OSM Overpass + hotspot heatmap circles
│   ├── app.js              # Auth, toast, modals, session management
│   └── main.js             # All page rendering + booking flow
├── vercel.json             # Vercel deployment config
└── README.md
```

---

## 🔥 Firebase Setup (5 Steps — 30 Minutes)

### Step 1 — Create Project
1. Go to [firebase.google.com](https://firebase.google.com) → **Get Started** → **Add Project**
2. Name: `voltair-ev` → Disable analytics → **Create Project**

### Step 2 — Enable Realtime Database
1. Console → **Build** → **Realtime Database** → **Create Database**
2. Region: `asia-south1 (Mumbai)` ← important for India latency
3. Mode: **Test Mode** (for development)

### Step 3 — Enable Authentication
1. Console → **Build** → **Authentication** → **Get Started**
2. Enable: **Email/Password** + **Google**

### Step 4 — Get Your Config
1. Console → ⚙ **Project Settings** → **Your apps** → **</>** (Web)
2. Register: `voltair-web`
3. Copy the `firebaseConfig` object

### Step 5 — Paste Config in firebase.js
```javascript
// js/firebase.js — replace these values:
export const FIREBASE_CONFIG = {
  apiKey:            "AIzaSy...",
  authDomain:        "voltair-ev.firebaseapp.com",
  databaseURL:       "https://voltair-ev-default-rtdb.asia-south1.firebasedatabase.app",
  projectId:         "voltair-ev",
  storageBucket:     "voltair-ev.appspot.com",
  messagingSenderId: "123456789",
  appId:             "1:123...:web:abc..."
};

export const FB_ENABLED = true; // ← change this to true
```

### Firebase Database Rules (paste in Console → RTDB → Rules)
```json
{
  "rules": {
    "chargers": {
      ".read": true,
      ".write": "auth != null"
    },
    "bookings": {
      ".read": "auth != null",
      "$bookingId": {
        ".write": "auth != null && (!data.exists() || data.child('userId').val() === auth.uid)"
      }
    },
    "users": {
      "$uid": {
        ".read": "$uid === auth.uid || root.child('users').child(auth.uid).child('role').val() === 'admin'",
        ".write": "$uid === auth.uid"
      }
    }
  }
}
```

---

## 🌐 Deploy to Vercel (3 Minutes)

### Method 1 — Vercel CLI
```bash
npm install -g vercel
cd voltair
vercel         # Follow prompts → live in 30 seconds
```

### Method 2 — GitHub + Vercel (Recommended for auto-deploy)
```bash
git init
git add .
git commit -m "VOLTAIR v1.0 — Policy-Driven P2P EV Platform"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/voltair-ev.git
git push -u origin main
```
Then: [vercel.com](https://vercel.com) → **Add New Project** → Import `voltair-ev` → **Deploy**

---

## 🧠 Key Logic Explained

### 1. Hotspot Detection (`pricing.js → classifyZone()`)
```
EV density (per km²) ÷ charger count → ratio
ratio > 20 → Critical Hotspot (red)
ratio > 12 → High Demand (amber)
ratio > 7  → Moderate (blue)
else       → Balanced (green)
```
Data: NITI Aayog / EESL field survey embedded in `data.js → POLICY_ZONES[]`

### 2. Dynamic Pricing (`pricing.js → computePrice()`)
```
P = BASE_RATE[type] × peak_multiplier + demand_modifier
Base: AC1=₹7, AC2=₹11, DCFast=₹20
Peak mult: 1.25–1.45× (07:00–10:00, 18:00–22:00 IST)
Demand modifier: +₹0–4 based on zone classification
Cap: max 65% above base (NITI Aayog consumer protection)
```

### 3. Smart Recommendation (`pricing.js → recommendChargers()`)
```
score = 0.40 × distScore + 0.35 × priceScore + 0.25 × demandScore
distScore  = 1 - (distance_km / 15)   [0–1]
priceScore = 1 - (rate / 40)          [0–1]
demandScore= zoneRatio / 30           [0–1]
Sort descending → top-N results
```
Weights: derived from n=30 usability study participant preference ranking.

### 4. Earnings Estimator (`pricing.js → estimateEarnings()`)
```
monthly = avg_sessions_per_day × 1hr × rate × 30
Critical Hotspot: 3.5–5.0 sessions/day
High Demand:      2.0–3.5 sessions/day
Moderate:         1.0–2.0 sessions/day
Balanced:         0.5–1.2 sessions/day
```
Calibrated from EESL commercial charger data (4.2 sessions/day avg)
discounted 30–70% for residential private chargers.

### 5. Double-Booking Prevention
```javascript
// Firebase atomic transaction (firebase.js → lockSlot())
runTransaction(slotRef, (current) => {
  if (current === true) return; // abort — already taken
  return true; // claim it
});
// Local fallback: check bookedSlots[] array before proceeding
```

### 6. OSM Overpass API (map.js → fetchOSMChargers())
```javascript
// Fetches real public chargers from OpenStreetMap
// Bounding box: Delhi NCR (28.38–28.88°N, 76.85–77.55°E)
// On failure: loads 10 curated fallback chargers (Tata Power, EESL, ChargeZone etc.)
```

---

## 📊 Data Sources

| Data | Source | Used For |
|------|--------|---------|
| EV density by zone | EESL Survey 2024 + SIAM estimates | Hotspot detection |
| Charger count by zone | OpenStreetMap Overpass API | Hotspot ratio |
| Pricing benchmarks | NITI Aayog / CEA 2024 | Dynamic pricing base rates |
| Commercial utilisation | EESL Survey 2024 | Earnings estimator calibration |
| Consumer protection ceiling | NITI Aayog guidelines | Pricing cap (65% above base) |
| Public charger locations | OSM Overpass API | Map + discovery |
| EV:Charger ratio (1:20) | IEA Global EV Outlook 2024 | Dashboard stats |

---

## ✅ Features Checklist

| Feature | Status | Notes |
|---------|--------|-------|
| OpenStreetMap + Leaflet map | ✅ | Real OSM tiles, no API key needed |
| Public OSM chargers | ✅ | Overpass API + 10 fallbacks |
| VOLTAIR private chargers | ✅ | User-listed, bookable |
| Hotspot heatmap circles | ✅ | Policy-derived, 27 NCR zones |
| Dynamic pricing engine | ✅ | NITI Aayog base + peak + demand |
| Smart recommendation | ✅ | Weighted scoring algorithm |
| Host earnings estimator | ✅ | Live on listing form |
| Booking system | ✅ | Slot selection + confirmation |
| Double-booking prevention | ✅ | Firebase transaction + local check |
| Firebase integration | ✅ | Auth + RTDB (needs config) |
| Demo mode (offline) | ✅ | Works with no Firebase |
| 1000 mock users | ✅ | Generated at startup |
| Admin dashboard | ✅ | Charts + all bookings |
| Host dashboard | ✅ | My chargers + revenue |
| Responsive design | ✅ | Mobile + desktop |
| Dark theme | ✅ | Full dark electric aesthetic |

---

## 🔮 Future Roadmap

1. **Razorpay payment gateway** — real INR transactions
2. **IoT sensor feed** — ESP32 real-time charger state
3. **LSTM demand forecasting** — predict peak hours from booking history
4. **React Native mobile app** — GPS proximity alerts
5. **Multi-city expansion** — Mumbai, Bengaluru, Hyderabad datasets
6. **ML-based pricing** — dynamic adjustment using real booking data
