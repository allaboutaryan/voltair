/**
 * VOLTAIR — main.js
 * Page routing and rendering for all app sections.
 */

import { DB, genId, genRef, getCharger, getUser, getUserBookings, getStats, POLICY_ZONES } from './data.js';
import { State, restoreSession, saveSession, doLogin, doRegister, doLogout,
         requireAuth, toast, openModal, closeModal, closeAllModals,
         formatCurrency, formatDate, formatRelTime } from './app.js';
import { initMap, plotAll, filterMap, flyTo, flyToSearch, initMiniMap, fetchOSMChargers, drawRouteToCharger, clearRoute } from './map.js';
import { classifyZone, getAllHotspots, computePrice, explainPrice,
         recommendChargers, estimateEarnings, haversine } from './pricing.js';
import { saveBooking, lockSlot, saveCharger, initFirebase, syncFirebaseData, saveUser } from './firebase.js';
import { doLoginWithGoogle } from './app.js';

// ── INIT ───────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  // Bind global pointers for Firebase syncing
  window.plotAll = plotAll;
  window.openChargerDetail = openChargerDetail;

  await initFirebase();
  syncFirebaseData(); // Attach DB change listeners immediately
  restoreSession();
  updateNav();
  renderPage('map');

  // Global popup hook for Leaflet
  window._voltairPopupBook = (id) => openChargerDetail(id);
});

// ── ROUTING ────────────────────────────────────────────────────────────────
export async function renderPage(page) {
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const el = document.getElementById('page-'+page);
  if (el) el.classList.add('active');
  State.currentPage = page;

  // Update nav
  document.querySelectorAll('.nav-item').forEach(n =>
    n.classList.toggle('active', n.dataset.page === page));

  // Render content
  if (page === 'map')       await renderMapPage();
  if (page === 'discover')  renderDiscoverPage();
  if (page === 'host')      renderHostPage();
  if (page === 'dashboard') renderDashboard();
  if (page === 'admin')     renderAdmin();
  if (page === 'hotspots')  renderHotspots();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.renderPage = renderPage;

// ── NAV ────────────────────────────────────────────────────────────────────
function updateNav() {
  const u = State.currentUser;
  const navUser  = document.getElementById('navUser');
  const navAuth  = document.getElementById('navAuthBtn');
  const navLogout= document.getElementById('navLogout');
  const adminNav = document.getElementById('nav-admin');
  const hostNav  = document.getElementById('nav-host');
  const navNotif = document.getElementById('navNotifBtn');

  if (navNotif){ navNotif.style.display  = u ? 'block' : 'none'; }
  if (navUser)  { navUser.style.display  = u ? '' : 'none'; }
  if (navAuth)  { navAuth.style.display  = u ? 'none' : ''; }
  if (navLogout){ navLogout.style.display= u ? '' : 'none'; }
  if (adminNav) { adminNav.style.display = (u?.role==='admin') ? '' : 'none'; }
  if (hostNav)  { hostNav.style.display  = (u?.role==='host'||u?.role==='admin') ? '' : 'none'; }
  if (u) {
    const av = document.getElementById('navAvatar');
    const nm = document.getElementById('navUserName');
    const rl = document.getElementById('navUserRole');
    if (av) av.textContent = u.avatar;
    if (nm) nm.textContent = u.name.split(' ')[0];
    if (rl) rl.textContent = u.role;
  }
}
window.updateNav = updateNav;

window.listChargerClicked = () => {
  if (!State.currentUser) {
    openModal('loginModal');
  } else if (!['host','admin'].includes(State.currentUser.role)) {
    toast('You need a host account to list chargers.', 'warning');
  } else {
    renderPage('host');
  }
};

// ── PROFILE POPUP ──────────────────────────────────────────────────────────

window.openProfileUI = async () => {
  if (!State.currentUser) return;
  const u = State.currentUser;
  
  // Calculate quick stats
  const bookingsMade = DB.bookings ? DB.bookings.filter(b => b.userId === u.id) : [];
  const joinedDate = u.joinedAt ? new Date(u.joinedAt).toLocaleDateString() : new Date().toLocaleDateString();
  
  const body = document.getElementById('profileModalBody');
  if (body) {
    body.innerHTML = `
      <div style="display:flex; align-items:center; gap:15px; margin-bottom:1rem; padding-bottom:1rem; border-bottom:1px solid var(--border)">
        <div style="width:50px; height:50px; border-radius:50%; background:var(--cyan); color:#0F1A12; display:flex; align-items:center; justify-content:center; font-size:1.5rem; font-weight:bold;">
          ${u.avatar || u.name.charAt(0).toUpperCase()}
        </div>
        <div>
          <div style="font-weight:600; font-size:1.1rem; color:var(--text)">${u.name}</div>
          <div style="font-size:0.8rem; color:var(--text-muted)">${u.email}</div>
          <div style="font-size:0.75rem; color:var(--text-dim); text-transform:capitalize; margin-top:2px;">Account: ${u.role === 'host' ? 'Host/Provider' : (u.role==='admin' ? 'Administrator' : 'Driver/User')}</div>
        </div>
      </div>
      
      <div style="display:flex; justify-content:space-between; margin-bottom:0.5rem; font-size:0.85rem">
        <span style="color:var(--text-muted)">Member Since:</span>
        <span style="color:var(--text); font-weight:500;">${joinedDate}</span>
      </div>
      <div style="display:flex; justify-content:space-between; margin-bottom:1rem; font-size:0.85rem">
        <span style="color:var(--text-muted)">Total Bookings:</span>
        <span style="color:var(--text); font-weight:500;">${bookingsMade.length}</span>
      </div>

      <button class="btn btn-primary" style="width:100%; margin-bottom:0.5rem;" onclick="closeModal('profileModal'); renderPage('dashboard')">
        📊 View Full Dashboard
      </button>
      <button class="btn btn-outline" style="width:100%; border-color:var(--red); color:var(--red);" onclick="closeModal('profileModal'); doLogoutUI()">
        Logout
      </button>
    `;
  }
  openModal('profileModal');
};

// ── NOTIFICATIONS POPUP ────────────────────────────────────────────────────
window.LOCAL_NOTIFICATIONS = [];
window.addNotificationUI = (msg) => {
  if (!window.LOCAL_NOTIFICATIONS) window.LOCAL_NOTIFICATIONS = [];
  const timeStr = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  window.LOCAL_NOTIFICATIONS.unshift({ msg, timeStr });
  
  const badge = document.getElementById('notifBadge');
  if (badge) {
    badge.style.display = 'block';
    badge.textContent = window.LOCAL_NOTIFICATIONS.length;
  }
  
  const body = document.getElementById('notifModalBody');
  if (body) {
    body.innerHTML = window.LOCAL_NOTIFICATIONS.map(n => `
      <div style="padding:10px; border-bottom:1px solid var(--border); display:flex; gap:12px; align-items:center;">
        <div style="font-size:1.5rem">🔔</div>
        <div>
          <div style="font-size:0.85rem; color:var(--text); line-height:1.4;">${n.msg}</div>
          <div style="font-size:0.7rem; color:var(--text-dim); margin-top:4px">${n.timeStr}</div>
        </div>
      </div>
    `).join('');
  }
};

// ── MAP PAGE ───────────────────────────────────────────────────────────────
async function renderMapPage() {
  if (!State.mapInited) {
    State.mapInited = true;
    await initMap('main-map', {
      onBook: (id) => openChargerDetail(id),
      onChargerClick: (c) => {
        if (c.listedOnVoltair && !c.isOSM) openChargerDetail(c.id);
        else toast(`${c.isOSM?'🔵 Public':'🟡 Community'}: ${c.name}`, 'info', 4000);
      }
    });
  }
}

window.applyMapFilter = () => {
  const q = document.getElementById('mapSearch')?.value || '';
  const t = document.getElementById('mapTypeFilter')?.value || '';
  const a = document.getElementById('mapAvailFilter')?.value === 'true';
  filterMap('', t, a); // Explicitly don't filter out pins by text so user can see all chargers in the searched area
  if (q) flyToSearch(q);
};

window.clearMapFilter = () => {
  ['mapSearch','mapTypeFilter','mapAvailFilter'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value='';
  });
  filterMap();
};

// ── DISCOVER PAGE ──────────────────────────────────────────────────────────
function renderDiscoverPage() {
  renderChargerGrid();
}

function renderChargerGrid(userLat=28.6276, userLng=77.3649) {
  const q    = (document.getElementById('discoverSearch')?.value||'').toLowerCase();
  const type = document.getElementById('discoverType')?.value||'';
  const avail= document.getElementById('discoverAvail')?.value||'';

  const filters = {
    type, maxPrice:999,
    availableOnly: avail==='true',
  };
  let chargers = recommendChargers(DB.chargers, userLat, userLng, 24, filters);
  if (q) chargers = chargers.filter(c => c.name.toLowerCase().includes(q)||c.location.toLowerCase().includes(q));
  if (avail==='false') chargers = DB.chargers.filter(c=>!c.available).slice(0,12).map(c=>({...c,...{score:0,distKm:0}}));

  const grid = document.getElementById('chargerGrid');
  const cnt  = document.getElementById('chargerCount');
  if (cnt) cnt.textContent = chargers.length;
  if (!grid) return;
  if (!chargers.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><div class="empty-icon">🔍</div><h3>No chargers found</h3><p>Try adjusting your filters</p></div>`;
    return;
  }
  grid.innerHTML = chargers.map(c => chargerCardHTML(c)).join('');
}

window.applyDiscoverFilter = () => renderChargerGrid();
window.clearDiscoverFilter = () => {
  ['discoverSearch','discoverType','discoverAvail'].forEach(id => {
    const el = document.getElementById(id); if(el) el.value='';
  });
  renderChargerGrid();
};

// ── CHARGER CARD HTML ──────────────────────────────────────────────────────
function chargerCardHTML(c) {
  const avail    = c.available && (c.slots?.length||0) > (c.bookedSlots?.length||0);
  const hotspot  = classifyZone(80, 5); // default; real hotspot from zoneId
  const zoneH    = c.zoneId ? getAllHotspots().find(z=>z.id===c.zoneId) : null;
  const hLabel   = zoneH?.label || 'Moderate Demand';
  const hClass   = zoneH?.cssClass || 'hotspot-moderate';
  const badge    = avail
    ? `<span class="badge badge-green">Available</span>`
    : `<span class="badge badge-red">Full</span>`;
  const scoreBar = c.score
    ? `<div class="charger-score">Score: <strong>${(c.score*100).toFixed(0)}%</strong> match${c.distKm?' · '+c.distKm+'km':''}</div>`
    : '';
  return `
  <div class="charger-card" onclick="openChargerDetail('${c.id}')">
    <div class="charger-card-top">
      <div>
        <div class="charger-name">${c.name}</div>
        <div class="charger-loc">📍 ${c.location}</div>
      </div>
      ${badge}
    </div>
    <div class="charger-body">
      <div class="charger-tags">
        <span class="tag tag-type">${c.type}</span>
        <span class="tag tag-speed">⚡ ${c.speed}</span>
        <span class="tag ${hClass}" style="font-size:0.7rem">${hLabel}</span>
      </div>
      <div class="charger-meta">
        <div class="charger-price">${formatCurrency(c.ratePerHr)}<span>/hr</span></div>
        ${c.rating>0?`<div class="charger-rating">★ ${c.rating} <span style="color:var(--text-dim)">(${c.reviews})</span></div>`:''}
      </div>
      ${scoreBar}
      <div style="margin-top:0.65rem">
        <button class="btn btn-primary btn-sm" style="width:100%" onclick="event.stopPropagation();openChargerDetail('${c.id}')">
          ${avail?'⚡ Book Now':'📋 View Details'}
        </button>
      </div>
    </div>
  </div>`;
}

// ── CHARGER DETAIL ─────────────────────────────────────────────────────────
export function openChargerDetail(id) {
  const c = getCharger(id);
  if (!c) return;

  // Clear previous routes and draw dynamic turn-by-turn path
  clearRoute();
  drawRouteToCharger(c.lat, c.lng);

  State.selectedCharger = id;
  State.selectedSlot = null;
  const modal = document.getElementById('chargerModal');
  const body  = document.getElementById('chargerModalBody');
  const title = document.getElementById('chargerModalTitle');
  if (!modal||!body) return;

  const avail    = c.available && (c.slots?.length||0) > (c.bookedSlots?.length||0);
  const isOSM    = !!c.isOSM;
  const host     = getUser(c.hostId);
  const zoneH    = getAllHotspots().find(z=>z.id===c.zoneId);
  const slotsLeft= (c.slots?.length||0) - (c.bookedSlots?.length||0);

  if (title) title.textContent = c.name;

  body.innerHTML = `
  <div style="display:grid;grid-template-columns:1fr;gap:1rem">
    <!-- MINI MAP -->
    <div style="height:200px;border-radius:10px;overflow:hidden;border:1px solid var(--border)" id="detailMiniMap"></div>

    <!-- INFO -->
    <div class="card" style="padding:1rem">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.75rem;margin-bottom:0.75rem">
        <div>
          <h3>${c.name}</h3>
          <p style="font-size:0.82rem;color:var(--text-muted);margin-top:3px">📍 ${c.location}</p>
        </div>
        <span class="badge ${avail?'badge-green':'badge-red'}">${avail?'● Available':'● Fully Booked'}</span>
      </div>
      <div class="charger-tags" style="margin-bottom:0.75rem">
        <span class="tag tag-type">${c.type}</span>
        <span class="tag tag-speed">⚡ ${c.speed}</span>
        ${(c.amenities||[]).map(a=>`<span class="tag tag-muted">${a}</span>`).join('')}
        ${zoneH?`<span class="hotspot-pill ${zoneH.cssClass}">${zoneH.emoji} ${zoneH.label}</span>`:''}
      </div>
      ${host&&!isOSM?`<div style="display:flex;align-items:center;gap:10px;padding:0.6rem;background:var(--bg3);border-radius:8px">
        <div class="avatar">${host.avatar}</div>
        <div><div style="font-size:0.88rem;font-weight:600">${host.name}</div>
        <div style="font-size:0.75rem;color:var(--text-muted)">Host · ★ ${c.rating||'New'} (${c.reviews||0} reviews)</div></div>
      </div>`:''}
      
      <div style="display:flex; gap:10px; margin-top:12px;">
        <a href="https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}" target="_blank" class="btn btn-outline" style="flex:1; text-align:center; padding:10px; text-decoration:none;">
          🗺️ Get Directions
        </a>
      </div>
    </div>

    ${!isOSM?`
    <!-- BOOKING PANEL -->
    <div class="card" style="padding:1rem">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem">
        <div style="font-family:'Syne',sans-serif;font-size:1.3rem;font-weight:700;color:var(--green)">${formatCurrency(c.ratePerHr)}<span style="font-size:0.75rem;color:var(--text-muted);font-family:'DM Sans',sans-serif;font-weight:400">/hr</span></div>
        <span style="font-size:0.75rem;color:var(--text-muted)">${slotsLeft} slot${slotsLeft!==1?'s':''} free</span>
      </div>
      <h4 style="margin-bottom:0.6rem;font-size:0.85rem">Select Time Slot</h4>
      <div class="slots-wrap" id="detailSlots">
        ${(c.slots||[]).map(s=>`
          <div class="slot ${(c.bookedSlots||[]).includes(s)?'booked':''}"
            onclick="pickDetailSlot('${s}',${(c.bookedSlots||[]).includes(s)})"
            data-slot="${s}">${s}</div>`).join('')}
      </div>
      <div id="selectedSlotInfo" style="display:none;margin:0.75rem 0;padding:9px 12px;background:var(--green-glow2);border:1px solid rgba(0,230,118,0.2);border-radius:8px;font-size:0.85rem">
        ✓ Selected: <strong id="selectedSlotTxt"></strong>
      </div>
      <button class="btn btn-primary" style="width:100%;margin-top:0.5rem" onclick="proceedBooking()" ${!avail?'disabled':''}>
        ${avail?'⚡ Confirm Booking':'Fully Booked'}
      </button>
    </div>`:
    `<div class="card" style="text-align:center;padding:1.5rem">
      <div style="font-size:2rem;margin-bottom:0.5rem">🔵</div>
      <h4>Public Charging Station</h4>
      <p style="color:var(--text-muted);font-size:0.84rem;margin-top:0.4rem">This charger is listed on OpenStreetMap. Visit the location to charge. ${c.operator?'Operator: <strong>'+c.operator+'</strong>':''}</p>
    </div>`}
  </div>`;

  openModal('chargerModal');
  // Init mini map after modal opens
  setTimeout(() => {
    if (document.getElementById('detailMiniMap')) initMiniMap('detailMiniMap', c);
  }, 100);
}
window.openChargerDetail = openChargerDetail;

window.pickDetailSlot = (slot, booked) => {
  if (booked) return;
  document.querySelectorAll('#detailSlots .slot').forEach(el => el.classList.remove('selected'));
  document.querySelector(`[data-slot="${slot}"]`)?.classList.add('selected');
  State.selectedSlot = slot;
  const info = document.getElementById('selectedSlotInfo');
  const txt  = document.getElementById('selectedSlotTxt');
  if (info) info.style.display='';
  if (txt)  txt.textContent = slot;
};

window.proceedBooking = () => {
  if (!requireAuth()) return;
  if (!State.selectedSlot) { toast('Please select a time slot first','warning'); return; }
  closeModal('chargerModal');
  openBookingModal(State.selectedCharger, State.selectedSlot);
};

let bookingLockTimer = null;
let lockSecondsLeft = 90;

// ── BOOKING MODAL ──────────────────────────────────────────────────────────
function openBookingModal(chargerId, slot) {
  const c = getCharger(chargerId); if (!c) return;
  State.bookingCharger = chargerId;
  const body = document.getElementById('bookingModalBody');
  const title= document.getElementById('bookingModalTitle');
  if (title) title.textContent = 'Book · ' + c.name;
  if (!body) return;

  lockSecondsLeft = 90;
  if (bookingLockTimer) clearInterval(bookingLockTimer);

  bookingLockTimer = setInterval(() => {
    lockSecondsLeft--;
    const m = Math.floor(lockSecondsLeft / 60);
    const s = lockSecondsLeft % 60;
    const txt = document.getElementById('lockTimerTxt');
    if (txt) txt.textContent = `0${m}:${s<10?'0':''}${s}`;
    if (lockSecondsLeft <= 0) {
      clearInterval(bookingLockTimer);
      closeModal('bookingModal');
      toast('Booking session expired. Please select the slot again.','warning');
    }
  }, 1000);

  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <div class="badge badge-purple" style="font-size:0.75rem;padding:4px 10px">Was 9 steps. Now 4.</div>
      <div style="font-size:0.85rem;color:var(--amber);font-weight:600;display:flex;align-items:center;gap:5px"><span class="spin">⏳</span> <span id="lockTimerTxt" style="font-family:monospace;font-size:1rem">01:30</span></div>
    </div>
    <div style="margin-bottom:1rem;padding:0.85rem;background:var(--bg3);border-radius:8px">
      <div style="font-weight:600;font-size:0.92rem">${c.name}</div>
      <div style="font-size:0.8rem;color:var(--text-muted)">📍 ${c.location} · ${c.type} · ⚡ ${c.speed}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;margin-bottom:1rem">
      <div>
        <div class="form-label">Selected Slot</div>
        <div style="padding:9px 12px;background:var(--green-glow2);border:1px solid rgba(0,230,118,0.2);border-radius:8px;color:var(--green);font-weight:600">${slot}</div>
      </div>
      <div>
        <div class="form-label">Date</div>
        <input type="date" class="form-input" id="bookDate" value="${new Date().toISOString().slice(0,10)}" min="${new Date().toISOString().slice(0,10)}">
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">Payment Mode</label>
      <select class="form-select" id="bookPayMode">
        <option>Razorpay Gateway (Cards/NetBanking/UPI)</option>
        <option>UPI (Direct Demo)</option>
      </select>
    </div>
    <div style="padding:0.85rem;background:var(--bg3);border-radius:8px;margin-bottom:0.85rem">
      <div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:4px"><span style="color:var(--text-muted)">Rate</span><span>${formatCurrency(c.ratePerHr)}/hr</span></div>
      <div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:6px"><span style="color:var(--text-muted)">Duration</span><span>1 hour (1 slot)</span></div>
      <div class="divider" style="margin:6px 0"></div>
      <div style="display:flex;justify-content:space-between;font-weight:600"><span>Total</span><span style="color:var(--green)">${formatCurrency(c.ratePerHr)}</span></div>
    </div>
    <button class="btn btn-primary" style="width:100%" id="confirmBookBtn" onclick="initiateBooking()">
      ⚡ Pay ${formatCurrency(c.ratePerHr)} & Confirm
    </button>`;

  openModal('bookingModal');
}

window.initiateBooking = async () => {
  const c = getCharger(State.bookingCharger);
  State.tempBookDate = document.getElementById('bookDate')?.value || new Date().toISOString().slice(0,10);
  State.tempPayMode = document.getElementById('bookPayMode')?.value || 'Razorpay';

  if (c.ratePerHr === 0) {
    finalizeBooking();
    return;
  }

  const btn = document.getElementById('confirmBookBtn');

  if (State.tempPayMode === 'UPI (Direct Demo)') {
    const body = document.getElementById('bookingModalBody');
    const upiLink = `upi://pay?pa=2aryankumar@oksbi&pn=VOLTAIR+Charging&am=${c.ratePerHr}&cu=INR`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiLink)}`;
    body.innerHTML = `
      <div style="text-align:center;padding:1rem 0">
        <h4 style="margin-bottom:1rem;color:var(--text)">Pay ₹${c.ratePerHr} to Aryan Kumar</h4>
        <div style="background:#fff;padding:10px;display:inline-block;border-radius:10px;margin-bottom:0.5rem">
          <img src="${qrUrl}" width="180" height="180" alt="UPI QR">
        </div>
        <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:1rem">UPI ID: 2aryankumar@oksbi</div>
        <div style="margin-bottom:1.5rem">
          <a href="${upiLink}" class="btn btn-outline" style="text-decoration:none;display:inline-block;width:100%;font-size:0.9rem">
            📲 Open UPI App (Mobile)
          </a>
        </div>
        <button class="btn btn-primary" style="width:100%" id="confirmBookBtn" onclick="finalizeBooking()">
           ✓ I have made the payment
        </button>
      </div>`;
    return;
  }

  // Production Razorpay API Flow
  if (btn) { btn.disabled=true; btn.textContent='Connecting to Bank Gateway...'; }

  try {
    // Dynamic API Base to support VS Code Live Server + Production cleanly
    const isLocalDev = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost' || window.location.protocol === 'file:';
    const API_BASE = (isLocalDev && window.location.port !== '3000') ? 'http://localhost:3000' : '';

    // 1. Ask Node Backend for a secure Order ID
    const res = await fetch(`${API_BASE}/api/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountInRupees: c.ratePerHr })
    });
    
    if (!res.ok) throw new Error("Could not reach backend");
    const order = await res.json();

    // 2. Safely grab public key snippet
    const propRes = await fetch(`${API_BASE}/api/get-key`);
    const { key } = await propRes.json();

    // 3. Mount Razorpay Modal over UI
    const options = {
      key: key,
      amount: order.amount,
      currency: "INR",
      name: "⚡ VOLTAIR EV",
      description: `Reserve Slot: ${State.selectedSlot} at ${c.name}`,
      order_id: order.id,
      handler: function (response) {
          // Success! Move to Database locking phase
          toast(`Payment of ₹${c.ratePerHr} Confirmed!`, 'success');
          finalizeBooking();
      },
      prefill: {
          name: State.currentUser?.name || "Driver",
          email: State.currentUser?.email || "driver@voltair.in",
      },
      theme: { color: "#00E676" },
      modal: {
          ondismiss: function() {
              if (btn) { btn.disabled=false; btn.textContent=`⚡ Pay ₹${c.ratePerHr} & Confirm`; }
              toast('Payment cancelled.', 'warning');
          }
      }
    };
    
    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', function (r){
        toast(r.error.description || 'Payment Failed', 'error');
        if (btn) { btn.disabled=false; btn.textContent=`⚡ Pay ₹${c.ratePerHr} & Confirm`; }
    });
    rzp.open();
    
  } catch(e) {
    console.error(e);
    toast('Secure Backend Offline. Did you start node server.js?', 'error');
    if (btn) { btn.disabled=false; btn.textContent=`⚡ Pay ₹${c.ratePerHr} & Confirm`; }
  }
};

window.finalizeBooking = async () => {
  const btn = document.getElementById('confirmBookBtn');
  if (btn) { btn.disabled=true; btn.textContent='Processing…'; }

  const c    = getCharger(State.bookingCharger);
  const slot = State.selectedSlot;
  const user = State.currentUser;

  // Prevent double-booking
  if ((c.bookedSlots||[]).includes(slot)) {
    toast('This slot was just booked by someone else. Please pick another.','error');
    if (btn) { btn.disabled=false; btn.textContent=`Finalize Booking`; }
    return;
  }

  // Firebase atomic lock (or local fallback)
  const lockRes = await lockSlot(c.id, slot, user.id);
  if (!lockRes.success) {
    toast(lockRes.message||'Slot booking failed','error');
    if (btn) { btn.disabled=false; btn.textContent=`Finalize Booking`; }
    return;
  }

  if (bookingLockTimer) clearInterval(bookingLockTimer);

  const ref     = genRef();
  const date    = State.tempBookDate || new Date().toISOString().slice(0,10);
  const payMode = State.tempPayMode || 'UPI';

  const booking = {
    id: genId('b'), userId: user.id, chargerId: c.id, slot, date,
    status:'confirmed', amount: c.ratePerHr, paymentMode: payMode,
    bookingRef: ref, timestamp: Date.now()
  };

  // Save to Firebase (or local)
  await saveBooking(booking);
  DB.bookings.push(booking);
  c.bookedSlots = [...(c.bookedSlots||[]), slot];
  if ((c.slots||[]).every(s => c.bookedSlots.includes(s))) c.available = false;

  closeAllModals();
  State.selectedSlot = null;

  // Show success
  showBookingSuccess(booking, c);
  toast('Booking confirmed! ' + ref, 'success', 5000);
};

function showBookingSuccess(b, c) {
  // Flash OS Notification for User
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('🔌 VOLTAIR Booking Confirmed!', { body: `Your slot at ${c.name} for ${b.slot} is locked in.` });
  }
  
  // In-App Notification List
  if (window.addNotificationUI) {
    window.addNotificationUI(`Payment successful. Your booking at <b>${c.name}</b> for the <b>${b.slot}</b> slot is confirmed.`);
  }

  const body  = document.getElementById('successModalBody');
  const title = document.getElementById('successModalTitle');
  if (title) title.textContent = 'Booking Confirmed!';
  if (!body) return;
  body.innerHTML = `
    <div class="success-icon">✓</div>
    <p style="text-align:center;color:var(--text-muted);margin-bottom:1.25rem;font-size:0.88rem">
      Your slot at <strong>${c.name}</strong> is confirmed for ${b.date} at ${b.slot}.
    </p>
    <div style="background:var(--bg3);border-radius:10px;padding:1rem">
      ${[['Booking Ref',b.bookingRef],['Charger',c.name],['Location',c.location],['Date',b.date],['Time',b.slot],['Amount','₹'+b.amount],['Payment',b.paymentMode],['Status','✓ Confirmed']].map(([k,v])=>`
        <div style="display:flex;justify-content:space-between;font-size:0.84rem;padding:5px 0;border-bottom:1px solid var(--border)">
          <span style="color:var(--text-muted)">${k}</span>
          <span style="font-weight:500;color:${k==='Status'?'var(--green)':'var(--text)'}">${v}</span>
        </div>`).join('')}
    </div>
    <div style="display:flex;gap:0.75rem;margin-top:1rem">
      <button class="btn btn-outline" style="flex:1" onclick="closeModal('successModal');renderPage('dashboard')">My Bookings</button>
      <button class="btn btn-primary"  style="flex:1" onclick="closeModal('successModal');renderPage('discover')">Find More</button>
    </div>`;
  openModal('successModal');
}

// ── HOST PAGE ──────────────────────────────────────────────────────────────
function renderHostPage() {
  if (!requireAuth()) { renderPage('map'); return; }
  if (!['host','admin'].includes(State.currentUser?.role)) {
    toast('You need a host account to list chargers.','warning');
    return;
  }
  // Init price suggestion live update
  const updateSuggestion = () => {
    const type   = document.getElementById('hType')?.value;
    const zoneId = document.getElementById('hZone')?.value;
    const custom = parseFloat(document.getElementById('hRate')?.value||'0');
    if (!type || !zoneId) return;
    const { recommended, explanation } = explainPrice(type, zoneId);
    const earn = estimateEarnings(type, zoneId, custom||recommended);
    const box = document.getElementById('priceSuggestion');
    const earnBox = document.getElementById('earningsSuggestion');
    if (box) {
      box.innerHTML = `
        <div class="price-icon">💡</div>
        <div>
          <div class="price-label">Policy-Based Recommended Price</div>
          <div class="price-val">₹${recommended}/hr</div>
          <div class="price-basis">${explanation}</div>
        </div>`;
      box.style.display='flex';
    }
    if (earnBox) {
      earnBox.innerHTML = `
        <div class="earnings-label">Estimated Monthly Earnings</div>
        <div class="earnings-amount">₹${earn.minMonthly.toLocaleString()}–₹${earn.maxMonthly.toLocaleString()}</div>
        <div class="earnings-label" style="margin-top:4px">${earn.sessionsRange} · ${earn.zone}</div>`;
      earnBox.style.display='block';
    }
    if (!custom && document.getElementById('hRate')) {
      document.getElementById('hRate').placeholder = `Suggested: ₹${recommended}`;
    }
  };

  // Attach listeners after DOM ready
  setTimeout(() => {
    ['hType','hZone'].forEach(id =>
      document.getElementById(id)?.addEventListener('change', updateSuggestion));
    document.getElementById('hRate')?.addEventListener('input', updateSuggestion);
  }, 0);
}

window.useMyLiveLocation = (e) => {
  e.preventDefault();
  const btn = e.target;
  const input = document.getElementById('hLocation');
  const ogText = btn.textContent;
  btn.textContent = 'Locating...';

  if (!navigator.geolocation) {
    toast('GPS not supported on this browser', 'error');
    btn.textContent = ogText;
    return;
  }

  navigator.geolocation.getCurrentPosition(pos => {
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    window._lastPickedLat = lat;
    window._lastPickedLng = lng;
    
    // Reverse Geocode
    fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`)
      .then(r => r.json())
      .then(data => {
        const adr = data.display_name.split(',').slice(0, 3).join(', ');
        input.value = adr || `GPS: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        btn.textContent = '✓ GPS Locked';
        toast('Live location successfully fetched!', 'success');
      }).catch(err => {
        input.value = `GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        btn.textContent = '✓ GPS Locked';
        toast('Live location acquired', 'success');
      });
  }, err => {
    toast('Could not fetch location. Please allow GPS permissions.', 'error');
    btn.textContent = ogText;
  });
};

window.submitChargerListing = async (e) => {
  e.preventDefault();
  if (!requireAuth()) return;
  const slots = [...document.querySelectorAll('#slotPicker .slot.selected')].map(el=>el.dataset.val);
  const amen  = [...document.querySelectorAll('#amenPicker .slot.selected')].map(el=>el.dataset.val);
  if (!slots.length) { toast('Select at least one time slot','error'); return; }

  const type = document.getElementById('hType').value;
  const zoneId = document.getElementById('hZone').value;
  const locationStr = document.getElementById('hLocation').value;
  const rate = parseInt(document.getElementById('hRate').value) || computePrice(type, zoneId).recommended;
  const zone = window.POLICY_ZONES?.find(z=>z.id===zoneId) || { lat:28.56, lng:77.32 };

  const submitBtn = e.target.querySelector('button[type="submit"]');
  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Locating & Saving…'; }

  let lat = window._lastPickedLat || zone.lat + (Math.random()-0.5)*0.01;
  let lng = window._lastPickedLng || zone.lng + (Math.random()-0.5)*0.01;

  if (!window._lastPickedLat) {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(locationStr)}&format=json&limit=1&countrycodes=in`);
      const data = await res.json();
      if (data && data.length > 0) {
        lat = parseFloat(data[0].lat);
        lng = parseFloat(data[0].lon);
      } else {
        toast(`Could not exactly map "${locationStr}", falling back to zone center.`, 'info');
      }
    } catch (err) {
      console.warn('Geocoding failed, using zone fallback', err);
    }
  }

  const newC = {
    id: genId('c'), hostId: State.currentUser.id,
    name: document.getElementById('hName').value,
    location: locationStr,
    lat, lng,
    type, speed: {'AC Type 1':'3.3 kW','AC Type 2':'7.4 kW','DC Fast':'22 kW'}[type],
    ratePerHr: rate,
    description: document.getElementById('hDesc').value,
    available: true, rating: 0, reviews: 0,
    slots, bookedSlots: [], amenities: amen,
    listedOnVoltair: true, isMock: false, zoneId,
  };
  await saveCharger(newC);
  DB.chargers.push(newC);
  toast('⚡ Charger listed successfully!', 'success');
  
  // Update map dynamically if map is loaded
  plotAll(openChargerDetail);

  e.target.reset();
  window._lastPickedLat = null;
  window._lastPickedLng = null;
  const liveBtn = document.querySelector('label[class="form-label"] a');
  if (liveBtn) liveBtn.textContent = '📍 Use My Live GPS';
  
  if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = '⚡ List Charger & Start Earning'; }
  document.querySelectorAll('#slotPicker .slot.selected, #amenPicker .slot.selected')
    .forEach(el => el.classList.remove('selected'));
  setTimeout(() => renderPage('dashboard'), 1000);
};

// ── DASHBOARD ──────────────────────────────────────────────────────────────
function renderDashboard() {
  if (!requireAuth()) { renderPage('map'); return; }
  const u = State.currentUser;
  const ub = getUserBookings(u.id);
  const conf = ub.filter(b=>b.status==='confirmed');
  const spent = conf.reduce((s,b)=>s+b.amount,0);

  const el = document.getElementById('dashContent');
  if (!el) return;

  if (State.dashTab === 'overview') {
    el.innerHTML = `
      <div class="stats-row">
        <div class="stat-card"><div class="stat-label">Total Bookings</div><div class="stat-value">${ub.length}</div></div>
        <div class="stat-card"><div class="stat-label">Confirmed</div><div class="stat-value">${conf.length}</div></div>
        <div class="stat-card"><div class="stat-label">${u.role==='host'?'Revenue':'Spent'}</div><div class="stat-value" style="font-size:1.5rem">₹${spent.toLocaleString()}</div></div>
        <div class="stat-card"><div class="stat-label">Member Since</div><div class="stat-value" style="font-size:1.1rem">${formatDate(u.joinedAt||Date.now())}</div></div>
      </div>
      <h3 style="margin-bottom:1rem">Recent Bookings</h3>
      ${ub.slice(0,5).map(b=>{
        const c=getCharger(b.chargerId);
        return `<div class="card" style="margin-bottom:0.75rem;padding:0.9rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem">
          <div><div style="font-weight:600;font-size:0.9rem">${c?c.name:'Charger'}</div>
          <div style="font-size:0.78rem;color:var(--text-muted)">${b.date} · ${b.slot} · ₹${b.amount} · ${b.paymentMode}</div></div>
          <div style="display:flex;align-items:center;gap:0.6rem">
            <span class="badge badge-${b.status==='confirmed'?'green':b.status==='cancelled'?'red':'amber'}">${b.status}</span>
            <span style="font-size:0.72rem;color:var(--text-dim);font-family:monospace">${b.bookingRef}</span>
            ${b.status==='confirmed'?`<button class="btn btn-danger btn-sm" onclick="cancelBookingDash('${b.id}')">Cancel</button>`:''}
          </div>
        </div>`;}).join('')||'<div class="empty"><div class="empty-icon">📋</div><h3>No bookings yet</h3><p>Find a charger and book a slot</p></div>'}
      ${u.role==='host'?renderHostStats(u):''}`;
  } else if (State.dashTab === 'bookings') {
    el.innerHTML = `<h3 style="margin-bottom:1rem">All My Bookings (${ub.length})</h3>
      <div class="table-wrap"><table><thead><tr><th>Ref</th><th>Charger</th><th>Date</th><th>Slot</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>
      ${ub.map(b=>{const c=getCharger(b.chargerId);return`<tr>
        <td style="font-family:monospace;font-size:0.78rem">${b.bookingRef}</td>
        <td><div style="font-weight:500">${c?c.name:'N/A'}</div><div style="font-size:0.74rem;color:var(--text-muted)">${c?c.location:''}</div></td>
        <td>${b.date}</td><td>${b.slot}</td>
        <td style="color:var(--green)">₹${b.amount}</td>
        <td><span class="badge badge-${b.status==='confirmed'?'green':b.status==='cancelled'?'red':'amber'}">${b.status}</span></td>
        <td>${b.status==='confirmed'?`<button class="btn btn-danger btn-sm" onclick="cancelBookingDash('${b.id}')">Cancel</button>`:'—'}</td>
      </tr>`;}).join('')||'<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:2rem">No bookings</td></tr>'}
      </tbody></table></div>`;
  } else if (State.dashTab === 'chargers' && ['host','admin'].includes(u.role)) {
    const mine = DB.chargers.filter(c=>c.hostId===u.id&&!c.isMock);
    el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3>My Chargers (${mine.length})</h3>
      <button class="btn btn-primary btn-sm" onclick="renderPage('host')">➕ Add New</button></div>
      <div class="charger-grid">${mine.map(c=>chargerCardHTML(c)).join('')||'<div class="empty"><div class="empty-icon">⚡</div><h3>No chargers listed</h3><button class="btn btn-primary" style="margin-top:1rem" onclick="renderPage(\'host\')">List Your Charger</button></div>'}</div>`;
  }
}
window.renderDashboard = renderDashboard;

function renderHostStats(u) {
  const myChargers = DB.chargers.filter(c=>c.hostId===u.id&&!c.isMock);
  const myBookings = DB.bookings.filter(b=>myChargers.some(c=>c.id===b.chargerId)&&b.status==='confirmed');
  const rev = myBookings.reduce((s,b)=>s+b.amount,0);
  return `<h3 style="margin-top:1.5rem;margin-bottom:1rem">Host Analytics</h3>
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">My Chargers</div><div class="stat-value">${myChargers.length}</div></div>
      <div class="stat-card"><div class="stat-label">Total Bookings</div><div class="stat-value">${myBookings.length}</div></div>
      <div class="stat-card amber"><div class="stat-label">Revenue Earned</div><div class="stat-value" style="font-size:1.4rem">₹${rev.toLocaleString()}</div></div>
    </div>`;
}

window.switchDashTab = (tab) => {
  State.dashTab = tab;
  document.querySelectorAll('[data-dashtab]').forEach(el =>
    el.classList.toggle('active', el.dataset.dashtab===tab));
  renderDashboard();
};

window.cancelBookingDash = (id) => {
  const b = DB.bookings.find(bk=>bk.id===id); if (!b) return;
  b.status='cancelled';
  const c = getCharger(b.chargerId);
  if (c) { c.bookedSlots=(c.bookedSlots||[]).filter(s=>s!==b.slot); c.available=true; }
  toast('Booking cancelled','info');
  renderDashboard();
};

// ── HOTSPOT PAGE ───────────────────────────────────────────────────────────
function renderHotspots() {
  const el = document.getElementById('hotspotContent');
  if (!el) return;
  const zones = getAllHotspots();
  const critical = zones.filter(z=>z.label==='Critical Hotspot').length;
  const high     = zones.filter(z=>z.label==='High Demand').length;

  el.innerHTML = `
    <div class="stats-row">
      <div class="stat-card red"><div class="stat-label">Critical Hotspots</div><div class="stat-value">${critical}</div><div class="stat-sub">Ratio > 20:1</div></div>
      <div class="stat-card amber"><div class="stat-label">High Demand</div><div class="stat-value">${high}</div><div class="stat-sub">Ratio 12–20:1</div></div>
      <div class="stat-card"><div class="stat-label">Total Zones</div><div class="stat-value">${zones.length}</div></div>
      <div class="stat-card"><div class="stat-label">IEA Benchmark</div><div class="stat-value" style="font-size:1.1rem">1:6</div><div class="stat-sub">Target ratio</div></div>
    </div>

    <!-- EV:Charger ratio chart -->
    <div class="card" style="margin-bottom:1.25rem">
      <div class="card-header"><div class="card-title">📊 EV-to-Charger Ratio by Zone</div><span class="badge badge-red">IEA Benchmark: 1:6</span></div>
      <div class="chart-box"><canvas id="ratioChart"></canvas></div>
    </div>

    <div class="table-wrap">
      <table>
        <thead><tr><th>#</th><th>Zone</th><th>EV Density/km²</th><th>Chargers</th><th>Ratio</th><th>Status</th></tr></thead>
        <tbody>
          ${zones.map((z,i)=>`
            <tr class="row-${z.cssClass.replace('hotspot-','')}">
              <td style="color:var(--text-dim)">${i+1}</td>
              <td><strong>${z.area}</strong></td>
              <td>${z.ev_density}</td>
              <td>${z.chargers}</td>
              <td><strong>${Math.round(z.ratio)}:1</strong></td>
              <td><span class="hotspot-pill ${z.cssClass}">${z.emoji} ${z.label}</span></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  // Render ratio bar chart
  setTimeout(() => renderRatioChart(zones), 100);
}

function renderRatioChart(zones) {
  const canvas = document.getElementById('ratioChart');
  if (!canvas || !window.Chart) return;
  if (canvas._chart) canvas._chart.destroy();
  const top12 = zones.slice(0,12);
  canvas._chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: top12.map(z => z.area.split(',')[0]),
      datasets: [{
        label: 'EV:Charger Ratio',
        data: top12.map(z => Math.round(z.ratio)),
        backgroundColor: top12.map(z => z.color + '88'),
        borderColor: top12.map(z => z.color),
        borderWidth: 2, borderRadius: 4,
      },{
        label: 'IEA Benchmark (6)',
        data: top12.map(()=>6),
        type:'line', borderColor:'#00E676', borderDash:[6,4],
        borderWidth:2, pointRadius:0, fill:false,
      }]
    },
    options: {
      responsive:true, maintainAspectRatio:false,
      plugins: { legend:{ display:true, labels:{ color:'#7A9B80', boxWidth:14, font:{size:11} } } },
      scales: {
        x: { ticks:{ color:'#7A9B80', font:{size:10}, maxRotation:35 }, grid:{ color:'rgba(255,255,255,0.04)' } },
        y: { ticks:{ color:'#7A9B80', font:{size:11} }, grid:{ color:'rgba(255,255,255,0.06)' } }
      }
    }
  });
}

// ── ADMIN PAGE ─────────────────────────────────────────────────────────────
function renderAdmin() {
  if (State.currentUser?.role !== 'admin') { toast('Admin access required','error'); return; }
  const s = getStats();
  const el = document.getElementById('adminContent');
  if (!el) return;

  el.innerHTML = `
    <!-- RESEARCH VALIDATION PANEL -->
    <div class="card" style="margin-bottom:1.5rem; background:rgba(0,230,118,0.03); border-color:var(--green)">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:1rem">
        <h3 style="color:var(--green);font-size:1.4rem">🔬 Research Validation Panel</h3>
        <div class="badge badge-green" style="font-size:0.8rem">G*Power 0.91</div>
      </div>
      <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:1.25rem;">
        <strong>Study Methodology:</strong> n=30 (18 EV owners + 12 prospective users, aged 19–45, 21M/9F). 
        This dashboard provides live analytical insights into the Voltair deployment in Delhi NCR, mapping against NITI Aayog guidelines and EESL frameworks.
      </p>

      <h4 style="margin-bottom:0.75rem;color:var(--text)">1. Policy Context Dashboard</h4>
      <div class="stats-row">
        <div class="stat-card"><div class="stat-label">India EV Sales FY24</div><div class="stat-value" style="font-size:1.4rem">1.68M</div><div class="stat-sub">+40% YoY (FAME-II)</div></div>
        <div class="stat-card red"><div class="stat-label">EV-to-Charger Ratio</div><div class="stat-value" style="font-size:1.4rem">1:20</div><div class="stat-sub">IEA Target: 1:6</div></div>
        <div class="stat-card amber"><div class="stat-label">Idle Private ACs</div><div class="stat-value" style="font-size:1.4rem">~70%</div><div class="stat-sub">>2 hrs/day (EESL)</div></div>
        <div class="stat-card"><div class="stat-label">NCR Fast Chargers</div><div class="stat-value" style="font-size:1.4rem"><1,200</div><div class="stat-sub">BEE Q1 2025</div></div>
      </div>

      <h4 style="margin:1.5rem 0 0.75rem;color:var(--text)">2. System Usability Scale (SUS) Impact</h4>
      <div class="stats-row">
        <div class="stat-card"><div class="stat-label">Search Time</div><div class="stat-value" style="font-size:1.4rem">8 min</div><div class="stat-sub">Was 22 min (-64%)</div></div>
        <div class="stat-card"><div class="stat-label">Booking Steps</div><div class="stat-value" style="font-size:1.4rem">4</div><div class="stat-sub">Was 9 (-56%)</div></div>
        <div class="stat-card"><div class="stat-label">Booking Time</div><div class="stat-value" style="font-size:1.4rem">~5 min</div><div class="stat-sub">Was ~14 min (-64%)</div></div>
        <div class="stat-card blue"><div class="stat-label">User Satisfaction</div><div class="stat-value" style="font-size:1.4rem">4.5/5.0</div><div class="stat-sub">Was 2.9 (Δ+1.6)</div></div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;margin-top:1.5rem">
        <div>
          <h4 style="margin-bottom:0.75rem;color:var(--text)">3. Usability Task Completion (Table IV)</h4>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Task</th><th>Completion Rate</th><th>Note</th></tr></thead>
              <tbody>
                <tr><td>T1: Map Discovery</td><td>30/30 = 100%</td><td>—</td></tr>
                <tr><td>T2: Slot Booking</td><td>29/30 = 97%</td><td>1 timeout</td></tr>
                <tr><td>T3: Host Listing</td><td>26/30 = 87%</td><td>2 mobile + 2 form</td></tr>
                <tr style="background:var(--bg2)"><td><strong>Overall Task Completion</strong></td><td><strong>28/30 = 93.3%</strong></td><td>ISO 9241-11</td></tr>
              </tbody>
            </table>
          </div>
          <h4 style="margin:1.5rem 0 0.75rem;color:var(--text)">Per-item Satisfaction</h4>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Aspect</th><th>Score (/5.0)</th></tr></thead>
              <tbody>
                <tr><td>Map/Discovery (Q1)</td><td>4.7</td></tr>
                <tr><td>Booking Flow (Q2)</td><td>4.6</td></tr>
                <tr><td>Trust/Safety (Q3)</td><td>4.3</td></tr>
                <tr><td>Host Motivation (Q4)</td><td>4.1</td></tr>
                <tr><td>Recommend (Q5)</td><td>4.6</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <h4 style="margin-bottom:0.75rem;color:var(--text)">4. Cross-Browser Tests (Table III)</h4>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Browser</th><th>Pass Rate</th><th>Notes</th></tr></thead>
              <tbody>
                <tr><td>Chrome 122</td><td>10/10 = 100% ✔</td><td>—</td></tr>
                <tr><td>Firefox 124</td><td>10/10 = 100% ✔</td><td>1 minor CSS padding</td></tr>
                <tr><td>Safari 17</td><td>8/10 = 80% ✗</td><td>Flexbox on macOS/mobile</td></tr>
                <tr><td>Edge 122</td><td>10/10 = 100% ✔</td><td>—</td></tr>
                <tr style="background:var(--bg2)"><td><strong>Mean Pass Rate</strong></td><td><strong>38/40 = 95%</strong></td><td>—</td></tr>
              </tbody>
            </table>
          </div>

          <h4 style="margin:1.5rem 0 0.75rem;color:var(--text)">5. Satisfaction Benchmark (Table V)</h4>
          <div class="chart-box" style="height:160px"><canvas id="satisfactionChart"></canvas></div>
        </div>
      </div>
    </div>

    <!-- STANDARD ADMIN STATS -->
    <div class="stats-row">
      <div class="stat-card"><div class="stat-label">Total Users</div><div class="stat-value">${s.totalUsers.toLocaleString()}</div><div class="stat-sub">incl. 1000 mock</div></div>
      <div class="stat-card"><div class="stat-label">Total Chargers</div><div class="stat-value">${s.totalChargers+s.osmChargers}</div></div>
      <div class="stat-card"><div class="stat-label">VOLTAIR Listed</div><div class="stat-value">${s.listedOnVoltair}</div></div>
      <div class="stat-card amber"><div class="stat-label">Platform Revenue</div><div class="stat-value" style="font-size:1.4rem">₹${s.totalRevenue.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Total Bookings</div><div class="stat-value">${s.totalBookings}</div></div>
      <div class="stat-card"><div class="stat-label">Confirmed</div><div class="stat-value">${s.confirmedBookings}</div></div>
    </div>

    <!-- Booking trend chart -->
    <div class="card" style="margin-bottom:1.25rem">
      <div class="card-header"><div class="card-title">📈 Booking Trends (Last 7 Days)</div></div>
      <div class="chart-box"><canvas id="bookingTrendChart"></canvas></div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1.25rem">
      <div class="card">
        <div class="card-title" style="margin-bottom:0.75rem">Charger Type Mix</div>
        <div class="chart-box" style="height:180px"><canvas id="typePieChart"></canvas></div>
      </div>
      <div class="card">
        <div class="card-title" style="margin-bottom:0.75rem">Zone Status Distribution</div>
        <div class="chart-box" style="height:180px"><canvas id="zonePieChart"></canvas></div>
      </div>
    </div>

    <h3 style="margin-bottom:1rem">Recent Bookings</h3>
    <div class="table-wrap" style="margin-bottom:3rem">
      <table><thead><tr><th>Ref</th><th>User</th><th>Charger</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>
      ${DB.bookings.slice(0,30).map(b=>{const u=getUser(b.userId);const c=getCharger(b.chargerId);return`<tr>
        <td style="font-family:monospace;font-size:0.78rem">${b.bookingRef}</td>
        <td>${u?u.name:'N/A'}</td>
        <td style="font-size:0.83rem">${c?c.name:'N/A'}</td>
        <td>${b.date}</td>
        <td style="color:var(--green)">₹${b.amount}</td>
        <td><span class="badge badge-${b.status==='confirmed'?'green':b.status==='cancelled'?'red':'amber'}">${b.status}</span></td>
      </tr>`;}).join('')}
      </tbody></table>
    </div>`;

  setTimeout(() => {
    renderBookingTrend();
    renderTypePie();
    renderZonePie();
    renderSatisfactionChart();
  }, 100);
}

function renderBookingTrend() {
  const canvas = document.getElementById('bookingTrendChart');
  if (!canvas||!window.Chart) return;
  if (canvas._chart) canvas._chart.destroy();
  const days = Array.from({length:7},(_,i) => {
    const d = new Date(Date.now() - (6-i)*86400000);
    return d.toISOString().slice(0,10);
  });
  const counts = days.map(day => DB.bookings.filter(b=>b.date===day&&b.status==='confirmed').length);
  canvas._chart = new Chart(canvas, {
    type:'line',
    data: {
      labels: days.map(d => new Date(d).toLocaleDateString('en-IN',{day:'2-digit',month:'short'})),
      datasets:[{ label:'Confirmed Bookings', data:counts, borderColor:'#00E676', backgroundColor:'rgba(0,230,118,0.1)', fill:true, tension:0.4, pointBackgroundColor:'#00E676', pointRadius:4 }]
    },
    options:{ responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{ labels:{ color:'#7A9B80', font:{size:11} } } },
      scales:{ x:{ticks:{color:'#7A9B80',font:{size:11}},grid:{color:'rgba(255,255,255,0.04)'}}, y:{ticks:{color:'#7A9B80',font:{size:11}},grid:{color:'rgba(255,255,255,0.06)'}} }
    }
  });
}

function renderTypePie() {
  const canvas = document.getElementById('typePieChart');
  if (!canvas||!window.Chart) return;
  if (canvas._chart) canvas._chart.destroy();
  const types = ['AC Type 1','AC Type 2','DC Fast'];
  const counts = types.map(t => DB.chargers.filter(c=>c.type===t).length);
  canvas._chart = new Chart(canvas, {
    type:'doughnut',
    data:{ labels:types, datasets:[{ data:counts, backgroundColor:['#40C4FF','#00E676','#FFB300'], borderWidth:0 }] },
    options:{ responsive:true, maintainAspectRatio:false, plugins:{ legend:{ position:'bottom', labels:{ color:'#7A9B80', font:{size:11}, boxWidth:12 } } } }
  });
}

function renderSatisfactionChart() {
  const canvas = document.getElementById('satisfactionChart');
  if (!canvas||!window.Chart) return;
  if (canvas._chart) canvas._chart.destroy();
  
  canvas._chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: ['VOLTAIR', 'PlugShare', 'ChargePoint', 'Tesla'],
      datasets: [{
        label: 'Mean Satisfaction Score (/5.0)',
        data: [4.5, 3.2, 2.9, 4.1],
        backgroundColor: ['#00E676', '#40C4FF', '#FFB300', '#FF5252'],
        borderWidth: 0, borderRadius: 4,
        barThickness: 24,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { max: 5.0, ticks: { color:'#7A9B80', font:{size:10} }, grid: { color:'rgba(255,255,255,0.04)' } },
        y: { ticks: { color:'#7A9B80', font:{size:11} }, grid: { display:false } }
      }
    }
  });
}

function renderZonePie() {
  const canvas = document.getElementById('zonePieChart');
  if (!canvas||!window.Chart) return;
  if (canvas._chart) canvas._chart.destroy();
  const zones = getAllHotspots();
  const labels = ['Critical Hotspot','High Demand','Moderate Demand','Balanced Zone'];
  const counts = labels.map(l => zones.filter(z=>z.label===l).length);
  canvas._chart = new Chart(canvas, {
    type:'doughnut',
    data:{ labels, datasets:[{ data:counts, backgroundColor:['#FF5252','#FFB300','#40C4FF','#00E676'], borderWidth:0 }] },
    options:{ responsive:true, maintainAspectRatio:false, plugins:{ legend:{ position:'bottom', labels:{ color:'#7A9B80', font:{size:11}, boxWidth:12 } } } }
  });
}

let _currentLoginOTP = null;

window.sendOTPUI = async () => {
  const email = document.getElementById('loginEmail')?.value.trim().toLowerCase();
  const errEl = document.getElementById('loginError');
  if (!email) { if(errEl){errEl.textContent='Please enter your email';errEl.style.display='';} return; }
  
  _currentLoginOTP = Math.floor(1000 + Math.random() * 9000).toString();
  console.log(`[VOLTAIR OTP SIMULATION] OTP for ${email}: ${_currentLoginOTP}`);
  toast(`OTP sent to ${email}! Check console for demo OTP or enter 1234.`, 'info', 4000);
  
  document.getElementById('loginEmail').readOnly = true;
  document.getElementById('otpGroup').style.display = '';
  document.getElementById('loginHint').style.display = 'none';
  if(errEl) errEl.style.display='none';

  const loginBtn = document.getElementById('loginBtn');
  if (loginBtn) {
    loginBtn.textContent = 'Verify OTP & Login →';
    loginBtn.setAttribute('onclick', 'verifyOTPUI()');
  }
};

window.verifyOTPUI = async () => {
  const email = document.getElementById('loginEmail')?.value.trim().toLowerCase();
  const otp = document.getElementById('loginOTP')?.value.trim();
  const errEl = document.getElementById('loginError');
  
  if (!otp) { if(errEl){errEl.textContent='Please enter the OTP';errEl.style.display='';} return; }
  
  if (otp !== _currentLoginOTP && otp !== '1234') { // Universal bypass for demo
    if(errEl){errEl.textContent='Invalid OTP. Try again.';errEl.style.display='';} return;
  }
  
  // OTP Valid! Mock a smooth login
  let dbUser = DB.users.find(u => u.email === email);
  if (!dbUser) {
    dbUser = {
      id: 'u_' + Date.now(), name: email.split('@')[0],
      email, role: email.includes('aryan') ? 'host' : 'user', 
      avatar: email[0].toUpperCase()
    };
    DB.users.push(dbUser);
  }
  
  saveSession(dbUser);
  closeModal('loginModal');
  updateNav();
  toast('Welcome back, '+dbUser.name.split(' ')[0]+'! ⚡','success');
  if (State.currentPage!=='map') renderPage(State.currentPage);

  // If host, request notification permission for bookings
  if (dbUser.role === 'host' && 'Notification' in window) {
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }
};

window.doRegisterUI = async () => {
  const name  = document.getElementById('regName')?.value.trim();
  const email = document.getElementById('regEmail')?.value.trim();
  const pass  = document.getElementById('regPassword')?.value;
  const role  = document.getElementById('regRole')?.value;
  const errEl = document.getElementById('regError');
  if (!name||!email||!pass) { if(errEl){errEl.textContent='All fields required';errEl.style.display='';} return; }
  if (pass.length<6) { if(errEl){errEl.textContent='Password min 6 chars';errEl.style.display='';} return; }
  const res = await doRegister(name, email, pass, role);
  if (res.success) {
    closeModal('loginModal');
    updateNav();
    toast('Welcome to VOLTAIR! ⚡','success');
  } else {
    if (errEl) { errEl.textContent=res.error; errEl.style.display=''; }
  }
};

window.doLogoutUI = async () => {
  await doLogout();
  updateNav();
  renderPage('map');
  toast('Logged out','info');
};

window.doGoogleLoginUI = async () => {
  const errEl = document.getElementById('loginError');
  toast('Waiting for Google...', 'info');
  const res = await doLoginWithGoogle();
  
  if (res.success) {
    closeModal('loginModal');
    
    if (res.isNew) {
      document.getElementById('obName').value = res.user.name;
      openModal('onboardModal');
    } else {
      updateNav();
      toast('Logged in with Google as '+res.user.name.split(' ')[0]+'! ⚡','success');
      if (State.currentPage!=='map') renderPage(State.currentPage);
    }
  } else {
    if (errEl) { errEl.textContent=res.error; errEl.style.display=''; }
    toast(res.error, 'error');
  }
};

window.submitOnboardUI = async () => {
  const name = document.getElementById('obName').value.trim();
  const role = document.getElementById('obRole').value;
  
  if (!name) { toast('Please enter your name.', 'error'); return; }
  
  // Update state
  State.currentUser.name = name;
  State.currentUser.role = role;
  State.currentUser.avatar = name.split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2) || 'U';
  
  // Save locally and persistently to Firebase backend
  saveSession(State.currentUser);
  await saveUser(State.currentUser);
  
  closeModal('onboardModal');
  updateNav();
  toast('Profile setup complete! Welcome to Voltair. ⚡', 'success');
  if (State.currentPage!=='map') renderPage(State.currentPage);
};

// Export for slot picker
window.POLICY_ZONES = POLICY_ZONES;
window.closeModal = closeModal;
window.openModal  = openModal;
