/**
 * VOLTAIR — app.js
 * Authentication, session management, toast, modal utilities, routing.
 */

import { DB } from './data.js';
import { loginEmail, registerEmail, logoutUser, onAuthChange, loginGoogle } from './firebase.js';

// ── APP STATE ──────────────────────────────────────────────────────────────
export const State = {
  currentUser:    null,
  currentPage:    'map',
  selectedCharger:null,
  selectedSlot:   null,
  bookingCharger: null,
  prevPage:       'map',
  dashTab:        'overview',
  mapInited:      false,
};

// ── SESSION ────────────────────────────────────────────────────────────────
export function restoreSession() {
  try {
    const saved = sessionStorage.getItem('vlt_user');
    if (saved) {
      const u = JSON.parse(saved);
      const fresh = DB.users.find(x => x.id === u.id);
      if (fresh) { State.currentUser = fresh; return true; }
    }
  } catch {}
  return false;
}

export function saveSession(user) {
  State.currentUser = user;
  try { sessionStorage.setItem('vlt_user', JSON.stringify(user)); } catch {}
}

export function clearSession() {
  State.currentUser = null;
  try { sessionStorage.removeItem('vlt_user'); } catch {}
}

// ── AUTH ───────────────────────────────────────────────────────────────────
export async function doLogin(email, password) {
  // Try DB first (demo mode)
  const user = DB.users.find(u => u.email === email && u.password === password);
  if (user) { saveSession(user); return { success:true, user }; }
  // Try Firebase
  const res = await loginEmail(email, password);
  if (res.user) {
    const dbUser = DB.users.find(u => u.email === email) || {
      id: res.user.uid, name: res.user.displayName || email.split('@')[0],
      email, role:'user', avatar: email[0].toUpperCase()
    };
    saveSession(dbUser);
    return { success:true, user:dbUser };
  }
  return { success:false, error: res.error || 'Invalid credentials.' };
}

export async function doLoginWithGoogle() {
  const res = await loginGoogle();
  if (res.user) {
    const email = res.user.email;
    let dbUser = DB.users.find(u => u.email === email);
    let isNew = false;
    
    if (!dbUser) {
      dbUser = {
        id: res.user.uid, name: res.user.displayName || email.split('@')[0],
        email, role: 'user', avatar: email[0].toUpperCase()
      };
      DB.users.push(dbUser);
      isNew = true;
    }
    
    saveSession(dbUser);
    return { success: true, user: dbUser, isNew };
  }
  return { success: false, error: res.error || 'Google login failed.' };
}

export async function doRegister(name, email, password, role) {
  if (DB.users.find(u => u.email === email)) {
    return { success:false, error:'Email already registered.' };
  }
  const newUser = {
    id: 'u_'+Date.now(), name, email, password, role: role||'user',
    phone:'', avatar: name.split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2),
    joinedAt: Date.now()
  };
  DB.users.push(newUser);
  saveSession(newUser);
  return { success:true, user:newUser };
}

export async function doLogout() {
  await logoutUser();
  clearSession();
}

export function requireAuth() {
  if (State.currentUser) return true;
  openModal('loginModal');
  return false;
}

// ── TOAST ──────────────────────────────────────────────────────────────────
export function toast(msg, type='info', duration=3000) {
  const area = document.getElementById('toastArea');
  if (!area) return;
  const t = document.createElement('div');
  const icons = { success:'✓', error:'✕', info:'ℹ', warning:'⚠' };
  t.className = `toast ${type}`;
  t.innerHTML = `<span>${icons[type]||'ℹ'}</span><span>${msg}</span>`;
  area.appendChild(t);
  setTimeout(() => {
    t.style.opacity='0'; t.style.transform='translateX(20px)'; t.style.transition='all 0.3s';
    setTimeout(() => t.remove(), 320);
  }, duration);
}

// ── MODALS ─────────────────────────────────────────────────────────────────
export function openModal(id) {
  const el = document.getElementById(id);
  if (el) { el.classList.add('open'); document.body.style.overflow='hidden'; }
}
export function closeModal(id) {
  const el = document.getElementById(id);
  if (el) { el.classList.remove('open'); document.body.style.overflow=''; }
}
export function closeAllModals() {
  document.querySelectorAll('.modal-overlay.open').forEach(m => { m.classList.remove('open'); });
  document.body.style.overflow = '';
}

// ── FORMATTING ─────────────────────────────────────────────────────────────
export function formatCurrency(n)   { return '₹' + n; }
export function formatDate(ts)      { return new Date(ts).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}); }
export function formatRelTime(ts)   {
  const d = Date.now()-ts;
  if (d<60000) return 'Just now';
  if (d<3600000) return Math.floor(d/60000)+'m ago';
  if (d<86400000) return Math.floor(d/3600000)+'h ago';
  return Math.floor(d/86400000)+'d ago';
}
