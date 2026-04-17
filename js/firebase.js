/**
 * VOLTAIR — firebase.js
 * Firebase Realtime Database + Authentication
 * Replace firebaseConfig with your actual credentials.
 * Until then, the app runs entirely on in-memory mock data.
 */

// ── FIREBASE CONFIG ────────────────────────────────────────────────────────
// The following config includes your real Voltair credentials
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCb_YYuKL9k07vHAo3v2V0L6QncB6NX1h0",
  authDomain: "voltair-22c91.firebaseapp.com",
  databaseURL: "https://voltair-22c91-default-rtdb.firebaseio.com",
  projectId: "voltair-22c91",
  storageBucket: "voltair-22c91.firebasestorage.app",
  messagingSenderId: "207327899191",
  appId: "1:207327899191:web:320e84f044d7bd899b99b2"
};

// Auto-enable Firebase only if the API key has been replaced
export const FB_ENABLED = FIREBASE_CONFIG.apiKey !== "YOUR_API_KEY";

// ── FIREBASE MODULES (lazy-loaded) ─────────────────────────────────────────
let _db = null;
let _auth = null;
let _ref, _push, _set, _get, _update, _remove, _onValue, _runTransaction;
let _signInWithEmailAndPassword, _createUserWithEmailAndPassword,
  _signOut, _onAuthStateChanged, _GoogleAuthProvider, _signInWithPopup;

export async function initFirebase() {
  if (!FB_ENABLED) return false;
  try {
    const app = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js');
    const db = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js');
    const au = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');

    const firebaseApp = app.initializeApp(FIREBASE_CONFIG);
    _db = db.getDatabase(firebaseApp);
    _auth = au.getAuth(firebaseApp);

    _ref = db.ref; _push = db.push; _set = db.set; _get = db.get;
    _update = db.update; _remove = db.remove; _onValue = db.onValue;
    _runTransaction = db.runTransaction;

    _signInWithEmailAndPassword = au.signInWithEmailAndPassword;
    _createUserWithEmailAndPassword = au.createUserWithEmailAndPassword;
    _signOut = au.signOut; _onAuthStateChanged = au.onAuthStateChanged;
    _GoogleAuthProvider = au.GoogleAuthProvider; _signInWithPopup = au.signInWithPopup;

    return true;
  } catch (e) {
    console.warn('[VOLTAIR] Firebase init failed:', e.message);
    return false;
  }
}

import { DB, SEED_USERS, SEED_CHARGERS, SEED_BOOKINGS, generateMockUsers, generateMockChargers, generateMockBookings, POLICY_ZONES } from './data.js';
import { State, toast } from './app.js';

export async function autoSeedFirebase() {
  if (!FB_ENABLED || !_db) return;
  const snap = await _get(_ref(_db, '/chargers'));
  if (snap.exists() && Object.keys(snap.val()).length > 5) return; // Already seeded

  console.log('[VOLTAIR] Auto-seeding Firebase with high-volume real data...');
  const users = [...SEED_USERS, ...generateMockUsers(1000)];
  const chargers = [...SEED_CHARGERS, ...generateMockChargers(POLICY_ZONES, users.filter(u=>u.role==='host').slice(0,80))];
  const bookings = [...SEED_BOOKINGS, ...generateMockBookings(users, chargers, 200)];

  const uMap = {}; users.forEach(u => uMap[u.id] = u);
  const cMap = {}; chargers.forEach(c => cMap[c.id] = c);
  const bMap = {}; bookings.forEach(b => bMap[b.id] = b);

  await _set(_ref(_db, '/users'), uMap);
  await _set(_ref(_db, '/chargers'), cMap);
  await _set(_ref(_db, '/bookings'), bMap);
  console.log('[VOLTAIR] Firebase Database successfully populated!');
}

// ── DB HELPERS ─────────────────────────────────────────────────────────────

/** Connect live listeners to continuously pull DB updates into local memory */
export function syncFirebaseData() {
  if (!FB_ENABLED || !_db) return;
  
  autoSeedFirebase();

  _onValue(_ref(_db, '/users'), snap => {
    if(snap.exists()) {
      DB.users = Object.entries(snap.val()).map(([id, v]) => ({id, ...v}));
    }
  });

  _onValue(_ref(_db, '/chargers'), snap => {
    if (snap.exists()) {
      DB.chargers = Object.entries(snap.val()).map(([id, v]) => ({ id, ...v }));
      if (window.plotAll) {
        // Redraw map with live data
        window.plotAll(window.openChargerDetail);
      }
    }
  });

  let _initialBookingsLoaded = false;
  _onValue(_ref(_db, '/bookings'), snap => {
    if (snap.exists()) {
      const data = snap.val();
      const newBookings = Object.entries(data).map(([id, v]) => ({ id, ...v }));
      
      // Push Notification Logic for receiving new bookings
      if (_initialBookingsLoaded && DB.bookings.length < newBookings.length && State?.currentUser?.role === 'host') {
        const lastBooking = newBookings[newBookings.length - 1]; // Assume latest appended
        const myCharger = DB.chargers.find(c => c.id === lastBooking.chargerId && c.hostId === State.currentUser.id);
        
        if (myCharger) {
          // Send Native Desktop Notification
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('🔌 VOLTAIR: New Booking Received!', {
              body: `Success! Someone just booked your ${myCharger.name} for the ${lastBooking.slot} slot!`,
              icon: 'https://cdn-icons-png.flaticon.com/512/3586/3586940.png'
            });
          }
          // Flash toast inside the app
          toast(`🔌 Target Acquired! Your charger ${myCharger.name} was successfully booked for ${lastBooking.slot}.`, 'success', 8000);
          
          // Add to Bell Dropdown Array
          if (window.addNotificationUI) {
            window.addNotificationUI(`Target Acquired! Your charger <b>${myCharger.name}</b> was successfully booked for the <b>${lastBooking.slot}</b> slot.`);
          }
        }
      }
      
      DB.bookings = newBookings;
      _initialBookingsLoaded = true;
    }
  });
}

/** Save a booking. Returns booking ID. */
export async function saveBooking(booking) {
  if (!FB_ENABLED || !_db) return 'local_' + Date.now();
  try {
    const r = _push(_ref(_db, '/bookings'));
    await _set(r, { ...booking, createdAt: Date.now() });
    return r.key;
  } catch (e) {
    console.warn('Booking save blocked by DB, falling back to local memory:', e);
    return 'local_' + Date.now();
  }
}

/** Atomically lock a slot to prevent double booking.
 *  Returns { success, message }
 */
export async function lockSlot(chargerId, slot, uid) {
  if (!FB_ENABLED || !_db) return { success: true }; // always OK in offline mode
  const chargerRef = _ref(_db, `/chargers/${chargerId}`);
  return new Promise(resolve => {
    _runTransaction(chargerRef, (data) => {
      if (!data) return; // abort: charger not found
      if (!data.bookedSlots) data.bookedSlots = [];
      if (data.bookedSlots.includes(slot)) return; // abort: slot taken
      data.bookedSlots.push(slot);
      return data;
    }).then(({ committed }) => {
      resolve(committed
        ? { success: true }
        : { success: false, message: 'Slot already taken by someone else' });
    }).catch(e => resolve({ success: false, message: e.message }));
  });
}

/** Save a charger listing. */
export async function saveCharger(charger) {
  if (!FB_ENABLED || !_db) return 'local_c_' + Date.now();
  try {
    const r = _push(_ref(_db, '/chargers'));
    await _set(r, charger);
    return r.key;
  } catch (e) {
    console.warn('Charger save blocked by DB, falling back to local memory:', e);
    return 'local_c_' + Date.now();
  }
}

/** Save or update a user profile. */
export async function saveUser(user) {
  if (!FB_ENABLED || !_db) return;
  try {
    await _set(_ref(_db, `/users/${user.id}`), user);
  } catch (e) {
    console.warn('User save blocked by DB, falling back to local memory:', e);
  }
}

/** Fetch all bookings for a user. */
export async function getUserBookings(userId) {
  if (!FB_ENABLED || !_db) return [];
  const snap = await _get(_ref(_db, '/bookings'));
  if (!snap.exists()) return [];
  return Object.entries(snap.val())
    .filter(([, v]) => v.userId === userId)
    .map(([id, v]) => ({ id, ...v }));
}

// ── AUTH HELPERS ───────────────────────────────────────────────────────────

export async function loginEmail(email, password) {
  if (!FB_ENABLED) return { error: 'Firebase not configured. Running in demo mode.' };
  try {
    const uc = await _signInWithEmailAndPassword(_auth, email, password);
    return { user: uc.user };
  } catch (e) { return { error: e.message }; }
}

export async function registerEmail(email, password) {
  if (!FB_ENABLED) return { error: 'Firebase not configured. Running in demo mode.' };
  try {
    const uc = await _createUserWithEmailAndPassword(_auth, email, password);
    return { user: uc.user };
  } catch (e) { return { error: e.message }; }
}

export async function loginGoogle() {
  if (!FB_ENABLED) return { error: 'Firebase not configured.' };
  try {
    const provider = new _GoogleAuthProvider();
    const uc = await _signInWithPopup(_auth, provider);
    return { user: uc.user };
  } catch (e) { return { error: e.message }; }
}

export async function logoutUser() {
  if (!FB_ENABLED || !_auth) return;
  await _signOut(_auth);
}

export function onAuthChange(callback) {
  if (!FB_ENABLED || !_auth) return;
  _onAuthStateChanged(_auth, callback);
}
