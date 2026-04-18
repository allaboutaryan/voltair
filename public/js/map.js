/**
 * VOLTAIR — map.js
 * Interactive map: OpenStreetMap + Leaflet.js
 *  - 🟢 VOLTAIR private chargers (bookable)
 *  - 🔵 Public OSM chargers (visit in person)
 *  - 🟡 Community/mock chargers
 *  - 🔴/🟠/🔵 Hotspot zone circles (policy heatmap)
 */

import { DB, getCharger } from './data.js';
import { getAllHotspots } from './pricing.js';
import { toast, State } from './app.js';

let _map          = null;
let _layers       = {};
let _routeLayer   = null;
let _hotspotLayer = null;
let _userMarker   = null;
let _initialized  = false;

// ── MARKER ICONS ──────────────────────────────────────────────────────────
function makeIcon(kind, available=true) {
  const cfg = {
    voltair: { color: available ? '#00E676' : '#FF5252', label:'V',  size:34 },
    osm:     { color: '#40C4FF',                          label:'⚡', size:30 },
    mock:    { color: available ? '#FFB300' : '#FF5252',  label:'P',  size:28 },
    user:    { color: '#CE93D8',                          label:'●',  size:18 },
  };
  const c = cfg[kind] || cfg.mock;
  const textColor = kind==='voltair' && available ? '#08100C' : '#ffffff';
  const html = kind==='user'
    ? `<div style="width:${c.size}px;height:${c.size}px;border-radius:50%;background:${c.color};border:3px solid #fff;box-shadow:0 0 12px rgba(206,147,216,0.5)"></div>`
    : `<div style="position:relative;width:${c.size}px;height:${c.size*1.25}px">
        <div style="width:${c.size}px;height:${c.size}px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
          background:${c.color};border:2.5px solid rgba(255,255,255,0.9);
          box-shadow:0 3px 10px rgba(0,0,0,0.45);
          display:flex;align-items:center;justify-content:center">
          <span style="transform:rotate(45deg);font-size:${c.size*0.38}px;font-weight:700;color:${textColor};font-family:'DM Sans',sans-serif">${c.label}</span>
        </div>
       </div>`;
  return L.divIcon({
    html, className: '',
    iconSize:   [c.size, c.size * (kind==='user' ? 1 : 1.25)],
    iconAnchor: [c.size/2, c.size * (kind==='user' ? 0.5 : 1.25)],
    popupAnchor:[0, kind==='user' ? -10 : -c.size*1.25]
  });
}

// ── POPUP HTML ────────────────────────────────────────────────────────────
function makePopup(c) {
  const avail = c.available && (c.slots?.length||0) > (c.bookedSlots?.length||0);
  const freeSlots = (c.slots?.length||0) - (c.bookedSlots?.length||0);
  const isV = c.listedOnVoltair && !c.isOSM;
  const badgeColor = avail ? '#00E676' : '#FF5252';
  const badgeTxt   = avail ? 'Available' : 'Full';
  const kind = c.isOSM ? '🔵 Public (OSM)' : c.isMock ? '🟡 Community' : '🟢 VOLTAIR';

  return `<div style="min-width:220px;font-family:'DM Sans',sans-serif;line-height:1.5">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:7px">
      <strong style="font-size:13px;flex:1">${c.name}</strong>
      <span style="background:${badgeColor}22;color:${badgeColor};border:1px solid ${badgeColor}44;
        padding:2px 8px;border-radius:100px;font-size:10px;white-space:nowrap;font-weight:600">${badgeTxt}</span>
    </div>
    <div style="font-size:11px;color:#7A9B80;margin-bottom:7px">📍 ${c.location}</div>
    <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px">
      <span style="padding:2px 8px;border-radius:100px;font-size:10px;background:#1a2e1e;color:#7A9B80">${kind}</span>
      <span style="padding:2px 8px;border-radius:100px;font-size:10px;background:#1a2e1e;color:#7A9B80">${c.type}</span>
      <span style="padding:2px 8px;border-radius:100px;font-size:10px;background:#1a2e1e;color:#7A9B80">⚡ ${c.speed}</span>
    </div>
    ${!c.isOSM
      ? `<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:9px">
           <span style="color:#7A9B80">Rate</span>
           <strong style="color:#00E676">₹${c.ratePerHr}/hr</strong>
         </div>
         ${avail ? `<div style="font-size:11px;color:#7A9B80;margin-bottom:9px">${freeSlots} slot${freeSlots!==1?'s':''} free today</div>` : ''}`
      : `<div style="font-size:11px;color:#7A9B80;margin-bottom:9px">Public — visit location directly</div>`}
    ${isV
      ? `<button onclick="window._voltairPopupBook('${c.id}')" style="width:100%;padding:8px;background:#00E676;color:#08100C;border:none;border-radius:7px;font-weight:700;font-size:12px;cursor:pointer;font-family:'DM Sans',sans-serif">
           ${avail ? '⚡ Book Now' : '📋 View Details'}
         </button>`
      : `<div style="padding:6px;background:#111e14;border-radius:6px;font-size:11px;text-align:center;color:#3D5C42;margin-bottom:6px">
           ${c.isOSM ? 'Visit in person to charge' : 'Community charger'}
         </div>
         <a href="https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}" target="_blank" style="display:block;width:100%;padding:8px;background:#4285F4;color:#FFFFFF;border:none;border-radius:7px;font-weight:700;font-size:12px;text-align:center;text-decoration:none;font-family:'DM Sans',sans-serif">
           🗺️ Get Directions on Google Maps
         </a>`}
  </div>`;
}

// ── OSM FETCH ─────────────────────────────────────────────────────────────
const OVERPASS_QUERY = `[out:json][timeout:25];(
  node["amenity"="charging_station"](28.20,76.70,29.00,77.60);
  way["amenity"="charging_station"](28.20,76.70,29.00,77.60);
);out center 2000;`;

const FALLBACK_OSM = [
  { id:'osm_f1', name:'Tata Power EZ — Connaught Place',  location:'Connaught Place, Delhi',  lat:28.6315, lng:77.2167, type:'DC Fast',   speed:'30 kW', ratePerHr:0, available:true,  isOSM:true, operator:'Tata Power EZ' },
  { id:'osm_f2', name:'EESL Hub — Dwarka Sector 21',      location:'Dwarka, Delhi',            lat:28.5976, lng:77.0674, type:'AC Type 2', speed:'7.4 kW',ratePerHr:0, available:true,  isOSM:true, operator:'EESL' },
  { id:'osm_f3', name:'ChargeZone — Noida Sector 18',     location:'Sector 18, Noida',         lat:28.5694, lng:77.3219, type:'DC Fast',   speed:'50 kW', ratePerHr:0, available:true,  isOSM:true, operator:'ChargeZone' },
  { id:'osm_f4', name:'Statiq — Gurugram Sector 29',      location:'Sector 29, Gurugram',      lat:28.4726, lng:77.0636, type:'AC Type 2', speed:'22 kW', ratePerHr:0, available:true,  isOSM:true, operator:'Statiq' },
  { id:'osm_f5', name:'Charge+Zone — Greater Noida West', location:'Greater Noida West',       lat:28.4972, lng:77.4898, type:'DC Fast',   speed:'25 kW', ratePerHr:0, available:false, isOSM:true, operator:'Charge+Zone' },
  { id:'osm_f6', name:'BSES EV Station — Rohini',         location:'Rohini, Delhi',            lat:28.7213, lng:77.1130, type:'AC Type 1', speed:'3.3 kW',ratePerHr:0, available:true,  isOSM:true, operator:'BSES' },
  { id:'osm_f7', name:'Delta Charger — Saket District',   location:'Saket, Delhi',             lat:28.5244, lng:77.2167, type:'DC Fast',   speed:'22 kW', ratePerHr:0, available:true,  isOSM:true, operator:'Delta' },
  { id:'osm_f8', name:'Tata Power — Faridabad NH',        location:'Faridabad',                lat:28.4089, lng:77.3178, type:'DC Fast',   speed:'50 kW', ratePerHr:0, available:true,  isOSM:true, operator:'Tata Power' },
  { id:'osm_f9', name:'MG Motor Hub — Vasant Kunj',       location:'Vasant Kunj, Delhi',       lat:28.5206, lng:77.1573, type:'DC Fast',   speed:'50 kW', ratePerHr:0, available:true,  isOSM:true, operator:'MG Motor' },
  { id:'osm_fa', name:'Tata Power — Lajpat Nagar',        location:'Lajpat Nagar, Delhi',      lat:28.5677, lng:77.2436, type:'AC Type 2', speed:'7.4 kW',ratePerHr:0, available:true,  isOSM:true, operator:'Tata Power' },
];

export async function fetchOSMChargers() {
  if (DB.osmLoaded) return DB.osmChargers;
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter'
  ];
  
  for (const ep of endpoints) {
    try {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 18000);
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(OVERPASS_QUERY),
        signal: controller.signal
      });
      clearTimeout(id);
      if (!res.ok) continue;
      const data = await res.json();
      DB.osmChargers = (data.elements||[])
        .map(el => {
          const lat = el.lat ?? el.center?.lat;
          const lng = el.lon ?? el.center?.lon;
          if (!lat || !lng) return null;
          return {
            id: 'osm_'+el.id,
            name: el.tags?.name || el.tags?.operator || 'Public EV Charger',
            location: [el.tags?.['addr:street'], el.tags?.['addr:city']||'Delhi NCR'].filter(Boolean).join(', '),
            lat, lng,
            type: el.tags?.['socket:type2'] ? 'AC Type 2' : el.tags?.['socket:chademo'] ? 'DC Fast' : 'AC Type 1',
            speed: el.tags?.['charging:speed'] || '7.4 kW',
            ratePerHr: 0, available: true,
            isOSM: true, listedOnVoltair: false,
            operator: el.tags?.operator || 'Public',
          };
        }).filter(Boolean);
      
      if (DB.osmChargers.length > 0) {
        DB.osmLoaded = true;
        return DB.osmChargers;
      }
    } catch (e) {
      console.warn('Overpass fetch failed for endpoint', ep);
    }
  }
  
  // Ultimate Fallback
  DB.osmChargers = FALLBACK_OSM;
  DB.osmLoaded = true;
  return DB.osmChargers;
}

// ── MAP INIT ──────────────────────────────────────────────────────────────
export async function initMap(containerId, opts = {}) {
  if (!window.L) { toast('Leaflet.js not loaded','error'); return; }
  if (_map) { _map.remove(); _map = null; _initialized = false; }

  _map = L.map(containerId, {
    center: [28.6139, 77.2090],
    zoom: 11,
    zoomControl: true,
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(_map);

  _layers.hotspot = L.layerGroup().addTo(_map);
  _layers.osm     = L.layerGroup().addTo(_map);
  _layers.voltair = L.layerGroup().addTo(_map);
  _layers.mock    = L.layerGroup().addTo(_map);
  _layers.user    = L.layerGroup().addTo(_map);

  L.control.layers(null, {
    '🔵 Public (OSM)':      _layers.osm,
    '🟢 VOLTAIR Listed':    _layers.voltair,
    '🟡 Community':         _layers.mock,
    '🔴 Hotspot Zones':     _layers.hotspot,
  }, { position:'topright', collapsed:true }).addTo(_map);

  // Global booking hook for popups
  window._voltairPopupBook = (id) => {
    if (opts.onBook) opts.onBook(id);
  };

  // Load OSM + plot
  showMapSpinner(containerId, true);
  await fetchOSMChargers();
  showMapSpinner(containerId, false);

  plotHotspots();
  plotAll(opts.onChargerClick);
  tryGeolocate();

  _initialized = true;
  return _map;
}

// ── HOTSPOT CIRCLES ───────────────────────────────────────────────────────
function plotHotspots() {
  _layers.hotspot.clearLayers();
  const zones = getAllHotspots();
  zones.forEach(z => {
    L.circle([z.lat, z.lng], {
      radius: z.area_km2 * 550, // proportional to zone area
      color: z.color, fillColor: z.color,
      fillOpacity: 0.06, weight: 1.5, dashArray: '6 4',
    }).bindTooltip(`<b>${z.emoji} ${z.label}</b><br>${z.area}<br>EV:Charger = ${Math.round(z.ratio)}:1`, {
      className: 'leaflet-tooltip-dark'
    }).addTo(_layers.hotspot);
  });
}

// ── PLOT ALL CHARGERS ─────────────────────────────────────────────────────
export function plotAll(onClickCb) {
  _layers.osm.clearLayers();
  _layers.voltair.clearLayers();
  _layers.mock.clearLayers();

  DB.osmChargers.forEach(c => {
    const m = L.marker([c.lat, c.lng], { icon: makeIcon('osm', c.available) })
      .bindPopup(makePopup(c), { maxWidth:260 });
    m.on('click', () => onClickCb && onClickCb(c.id));
    m.addTo(_layers.osm);
  });

  DB.chargers
    .filter(c => c.listedOnVoltair && !c.isMock)
    .forEach(c => {
      const m = L.marker([c.lat, c.lng], { icon: makeIcon('voltair', c.available) })
        .bindPopup(makePopup(c), { maxWidth:280 });
      m.on('click', () => onClickCb && onClickCb(c.id));
      m.addTo(_layers.voltair);
    });

  DB.chargers.filter(c => c.isMock).forEach(c => {
    const m = L.marker([c.lat, c.lng], { icon: makeIcon('mock', c.available) })
      .bindPopup(makePopup(c), { maxWidth:260 });
    m.on('click', () => onClickCb && onClickCb(c.id));
    m.addTo(_layers.mock);
  });
}

// ── FILTER MAP BY CRITERIA ────────────────────────────────────────────────
export function filterMap(query='', type='', availOnly=false) {
  const q = query.toLowerCase();
  const test = c => {
    if (q && !c.name.toLowerCase().includes(q) && !c.location.toLowerCase().includes(q)) return false;
    if (type && c.type !== type) return false;
    if (availOnly && !c.available) return false;
    return true;
  };
  _layers.osm.clearLayers();
  _layers.voltair.clearLayers();
  _layers.mock.clearLayers();

  DB.osmChargers.filter(test).forEach(c =>
    L.marker([c.lat,c.lng], { icon:makeIcon('osm',c.available) })
      .bindPopup(makePopup(c), { maxWidth:260 }).addTo(_layers.osm));

  DB.chargers.filter(c => c.listedOnVoltair && !c.isMock && test(c)).forEach(c =>
    L.marker([c.lat,c.lng], { icon:makeIcon('voltair',c.available) })
      .bindPopup(makePopup(c), { maxWidth:280 }).addTo(_layers.voltair));

  DB.chargers.filter(c => c.isMock && test(c)).forEach(c =>
    L.marker([c.lat,c.lng], { icon:makeIcon('mock',c.available) })
      .bindPopup(makePopup(c), { maxWidth:260 }).addTo(_layers.mock));
}

export function flyTo(lat, lng, zoom=15) {
  if (_map) _map.flyTo([lat,lng], zoom, { animate:true, duration:1.1 });
}

export function flyToSearch(query) {
  if (!_map || !query) return;
  // Use countrycodes=in and viewbox for Delhi NCR to aggressively bias correct local results
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=in&viewbox=76.70,29.00,77.60,28.20&bounded=0`;
  fetch(url)
    .then(r => r.json())
    .then(r => {
      if (r.length) {
        flyTo(parseFloat(r[0].lat), parseFloat(r[0].lon), 14);
        toast(`📍 Navigating to "${r[0].display_name.split(',')[0]}"`, 'info');
      } else {
        toast(`Could not find location "${query}"`, 'error');
      }
    }).catch(() => toast('Search failed. Check your connection.', 'error'));
}

function tryGeolocate() {
  if (!navigator.geolocation || !_map) return;
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude: lat, longitude: lng } = pos.coords;
    State.userLocation = { lat, lng };

    _layers.user.clearLayers();
    L.marker([lat,lng], { icon:makeIcon('user') })
      .bindPopup('<b>📍 Your location</b>').addTo(_layers.user);
    L.circle([lat,lng], { radius:800, color:'#CE93D8', fillColor:'#CE93D8', fillOpacity:0.05, weight:1 })
      .addTo(_layers.user);
    
    // Auto-center map if user is in NCR, else just mark them passively
    if (lat>28.2 && lat<29.1 && lng>76.8 && lng<77.7) {
      _map.setView([lat,lng], 13);
    }
  }, ()=>{});
}

// ── LIVE OSRM ROUTING ─────────────────────────────────────────────────────
export async function drawRouteToCharger(cLat, cLng) {
  if (!State.userLocation || !_map) return;
  if (!_routeLayer) { _routeLayer = L.layerGroup().addTo(_map); }
  _routeLayer.clearLayers();

  const origin = State.userLocation;
  // OSRM Free Routing API (GeoJSON output)
  const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${cLng},${cLat}?geometries=geojson`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    if(data.routes && data.routes[0]) {
      const coords = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
      
      // Draw a glowing animated cyon route line
      L.polyline(coords, { color: '#00d4ff', weight: 6, opacity: 0.8, dashArray: '1, 10' }).addTo(_routeLayer);
      
      // Pan camera to fit entire journey
      const bounds = L.polyline(coords).getBounds();
      _map.fitBounds(bounds, { padding: [40, 40], animate:true, duration:1.5 });
    }
  } catch(e) {
    console.warn("Routing failed:", e);
  }
}

export function clearRoute() {
  if (_routeLayer) _routeLayer.clearLayers();
}

// ── MINI MAP FOR CHARGER DETAIL ───────────────────────────────────────────
export function initMiniMap(containerId, c) {
  if (!window.L || !document.getElementById(containerId)) return;
  const mm = L.map(containerId, { scrollWheelZoom:false, zoomControl:true });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:'© OpenStreetMap', maxZoom:19
  }).addTo(mm);
  mm.setView([c.lat, c.lng], 15);
  const kind = c.isOSM ? 'osm' : c.isMock ? 'mock' : 'voltair';
  L.marker([c.lat,c.lng], { icon:makeIcon(kind, c.available) })
    .bindPopup(`<b>${c.name}</b>`).addTo(mm).openPopup();
}

function showMapSpinner(containerId, show) {
  const el = document.getElementById(containerId);
  const id = 'mapSpinner_'+containerId;
  if (show) {
    if (document.getElementById(id)) return;
    const s = document.createElement('div');
    s.id = id;
    s.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:1000;background:rgba(8,16,12,0.88);padding:10px 18px;border-radius:8px;color:#00E676;font-size:13px;display:flex;align-items:center;gap:8px;border:1px solid rgba(0,230,118,0.2);font-family:DM Sans,sans-serif';
    s.innerHTML = '<span style="display:inline-block;animation:spin 1s linear infinite">⟳</span> Loading chargers…';
    if (el) { el.style.position='relative'; el.appendChild(s); }
  } else {
    document.getElementById(id)?.remove();
  }
}

export { _map };
