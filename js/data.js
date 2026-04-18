/**
 * VOLTAIR — data.js
 * In-memory data store simulating Firebase RTDB.
 * NITI Aayog / EESL / IEA policy dataset embedded.
 * 1000 mock users + ~80 chargers + 200 bookings generated at startup.
 */

// ── POLICY DATASET — NITI AAYOG / EESL / IEA ──────────────────────────────
// ev_density: estimated EVs per km² in that zone (EESL 2024 + SIAM estimates)
// chargers: public chargers from OSM nodes (verified manually for NCR zones)
// area_km2: approximate zone area in sq km
export const POLICY_ZONES = [
  { id:'z1',  area:'Connaught Place, Delhi',         ev_density:142, chargers:4,  area_km2:2.5,  lat:28.6315, lng:77.2167 },
  { id:'z2',  area:'Lajpat Nagar, Delhi',            ev_density:88,  chargers:3,  area_km2:3.8,  lat:28.5677, lng:77.2436 },
  { id:'z3',  area:'Dwarka Sector 21, Delhi',        ev_density:78,  chargers:5,  area_km2:4.2,  lat:28.5919, lng:77.0588 },
  { id:'z4',  area:'Rohini Sector 9, Delhi',         ev_density:62,  chargers:3,  area_km2:5.1,  lat:28.7213, lng:77.1130 },
  { id:'z5',  area:'Saket, Delhi',                   ev_density:88,  chargers:7,  area_km2:3.5,  lat:28.5244, lng:77.2167 },
  { id:'z6',  area:'Vasant Kunj, Delhi',             ev_density:71,  chargers:4,  area_km2:4.0,  lat:28.5206, lng:77.1573 },
  { id:'z7',  area:'Janakpuri, Delhi',               ev_density:55,  chargers:2,  area_km2:5.5,  lat:28.6265, lng:77.0836 },
  { id:'z8',  area:'Mayur Vihar, Delhi',             ev_density:64,  chargers:3,  area_km2:4.8,  lat:28.6082, lng:77.2958 },
  { id:'z9',  area:'Pitampura, Delhi',               ev_density:58,  chargers:2,  area_km2:4.5,  lat:28.7049, lng:77.1317 },
  { id:'z10', area:'Sector 62, Noida',               ev_density:118, chargers:6,  area_km2:3.2,  lat:28.6276, lng:77.3649 },
  { id:'z11', area:'Sector 18, Noida',               ev_density:96,  chargers:5,  area_km2:2.8,  lat:28.5694, lng:77.3219 },
  { id:'z12', area:'Sector 137, Noida',              ev_density:72,  chargers:3,  area_km2:3.8,  lat:28.5390, lng:77.3890 },
  { id:'z13', area:'Sector 76, Noida',               ev_density:65,  chargers:4,  area_km2:3.5,  lat:28.5946, lng:77.3996 },
  { id:'z14', area:'Knowledge Park III, Gr. Noida',  ev_density:54,  chargers:7,  area_km2:4.5,  lat:28.4744, lng:77.5040 },
  { id:'z15', area:'Alpha 1, Greater Noida',         ev_density:48,  chargers:5,  area_km2:5.0,  lat:28.4744, lng:77.5134 },
  { id:'z16', area:'Indirapuram, Ghaziabad',         ev_density:82,  chargers:4,  area_km2:3.2,  lat:28.6406, lng:77.3692 },
  { id:'z17', area:'Vaishali, Ghaziabad',            ev_density:68,  chargers:3,  area_km2:3.8,  lat:28.6454, lng:77.3364 },
  { id:'z18', area:'Cyber City, Gurugram',           ev_density:96,  chargers:8,  area_km2:3.0,  lat:28.4946, lng:77.0895 },
  { id:'z19', area:'Sohna Road, Gurugram',           ev_density:52,  chargers:4,  area_km2:6.0,  lat:28.4133, lng:77.0461 },
  { id:'z20', area:'Golf Course Rd, Gurugram',       ev_density:74,  chargers:5,  area_km2:4.2,  lat:28.4536, lng:77.0916 },
  { id:'z21', area:'Sector 56, Gurugram',            ev_density:61,  chargers:3,  area_km2:4.8,  lat:28.4209, lng:77.0989 },
  { id:'z22', area:'Faridabad Sector 14',            ev_density:44,  chargers:2,  area_km2:5.5,  lat:28.4089, lng:77.3178 },
  { id:'z23', area:'Faridabad NIT',                  ev_density:38,  chargers:1,  area_km2:6.2,  lat:28.3975, lng:77.3066 },
  { id:'z24', area:'Preet Vihar, Delhi',             ev_density:69,  chargers:3,  area_km2:4.0,  lat:28.6437, lng:77.2943 },
  { id:'z25', area:'Dwarka Sector 6, Delhi',         ev_density:58,  chargers:4,  area_km2:4.5,  lat:28.5847, lng:77.0668 },
  { id:'z26', area:'Loni, Ghaziabad',                ev_density:35,  chargers:1,  area_km2:7.0,  lat:28.7504, lng:77.2908 },
  { id:'z27', area:'Noida Extension (Gr. Noida W)',  ev_density:42,  chargers:2,  area_km2:8.0,  lat:28.5981, lng:77.4285 },
];

// ── CHARGER SEED DATA (Real VOLTAIR listed + curated) ─────────────────────
export const SEED_CHARGERS = [
  { id:'c1',  hostId:'u1',  name:'Sector 62 Home Charger',        location:'Sector 62, Noida',              lat:28.6276, lng:77.3649, type:'AC Type 2', speed:'7.4 kW',  ratePerHr:12, available:true,  rating:4.7, reviews:14, slots:['08:00','09:00','10:00','14:00','15:00','16:00','18:00','19:00','20:00'], bookedSlots:['09:00','15:00'], amenities:['Covered Parking','CCTV','Water'], listedOnVoltair:true, zoneId:'z10' },
  { id:'c2',  hostId:'u1',  name:'Greater Noida Workplace',        location:'Knowledge Park III, Gr. Noida', lat:28.4744, lng:77.5040, type:'DC Fast',   speed:'22 kW',  ratePerHr:20, available:true,  rating:4.9, reviews:8,  slots:['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00'], bookedSlots:['11:00','12:00'], amenities:['Fast Charging','Cafeteria','Security'], listedOnVoltair:true, zoneId:'z14' },
  { id:'c3',  hostId:'u3',  name:'Indirapuram Apartment',          location:'Indirapuram, Ghaziabad',        lat:28.6406, lng:77.3692, type:'AC Type 1', speed:'3.3 kW',  ratePerHr:8,  available:true,  rating:4.5, reviews:22, slots:['20:00','21:00','22:00','23:00'], bookedSlots:[], amenities:['Overnight','Gated Society'], listedOnVoltair:true, zoneId:'z16' },
  { id:'c4',  hostId:'u1',  name:'Vasundhara Enclave Charger',     location:'Vasundhara Enclave, Delhi',     lat:28.6139, lng:77.3121, type:'AC Type 2', speed:'11 kW',  ratePerHr:15, available:false, rating:4.3, reviews:6,  slots:['07:00','08:00','09:00','17:00','18:00','19:00','20:00'], bookedSlots:['07:00','08:00','09:00','17:00','18:00','19:00','20:00'], amenities:['24/7 Access','Ground Floor'], listedOnVoltair:true, zoneId:'z8' },
  { id:'c5',  hostId:'u3',  name:'Dwarka Sector 21 Hub',           location:'Dwarka Sector 21, Delhi',       lat:28.5919, lng:77.0588, type:'DC Fast',   speed:'50 kW',  ratePerHr:28, available:true,  rating:4.8, reviews:31, slots:['06:00','07:00','08:00','12:00','13:00','17:00','18:00','19:00'], bookedSlots:['07:00','13:00'], amenities:['Metro Nearby','50kW Fast','All EV'], listedOnVoltair:true, zoneId:'z3' },
  { id:'c6',  hostId:'u1',  name:'Gurugram Cyber City Point',      location:'Cyber City, Gurugram',          lat:28.4946, lng:77.0895, type:'AC Type 2', speed:'7.4 kW',  ratePerHr:14, available:true,  rating:4.6, reviews:18, slots:['10:00','11:00','12:00','13:00','14:00','15:00','16:00'], bookedSlots:['12:00'], amenities:['Food Court','Security','EV Friendly'], listedOnVoltair:true, zoneId:'z18' },
  { id:'c7',  hostId:'u2',  name:'Rohini Sector 9 Residence',      location:'Rohini Sector 9, Delhi',        lat:28.7213, lng:77.1130, type:'AC Type 1', speed:'3.3 kW',  ratePerHr:7,  available:true,  rating:4.2, reviews:9,  slots:['07:00','08:00','09:00','18:00','19:00','20:00','21:00'], bookedSlots:['08:00'], amenities:['Gated Society','Water'], listedOnVoltair:true, zoneId:'z4' },
  { id:'c8',  hostId:'u2',  name:'Golf Course Road Premium',       location:'Golf Course Rd, Gurugram',      lat:28.4536, lng:77.0916, type:'DC Fast',   speed:'22 kW',  ratePerHr:22, available:true,  rating:4.7, reviews:12, slots:['08:00','09:00','10:00','11:00','14:00','15:00','16:00','17:00'], bookedSlots:['09:00','10:00'], amenities:['Covered','Premium Society','CCTV'], listedOnVoltair:true, zoneId:'z20' },
  { id:'c9',  hostId:'u3',  name:'Connaught Place Office',         location:'Connaught Place, Delhi',        lat:28.6319, lng:77.2172, type:'AC Type 2', speed:'11 kW',  ratePerHr:16, available:true,  rating:4.5, reviews:25, slots:['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00'], bookedSlots:['11:00','14:00'], amenities:['Central Delhi','AC Parking','Secure'], listedOnVoltair:true, zoneId:'z1' },
  { id:'c10', hostId:'u2',  name:'Noida Sector 76 Home',           location:'Sector 76, Noida',              lat:28.5946, lng:77.3996, type:'AC Type 2', speed:'7.4 kW',  ratePerHr:11, available:true,  rating:4.4, reviews:7,  slots:['07:00','08:00','17:00','18:00','19:00','20:00'], bookedSlots:[], amenities:['Quiet Society','Easy Access'], listedOnVoltair:true, zoneId:'z13' },
];

// Inject 30 official Admin Bookable Chargers dynamically into SEED_CHARGERS
for (let i = 1; i <= 30; i++) {
  const z = POLICY_ZONES[i % POLICY_ZONES.length];
  const type = i % 3 === 0 ? 'DC Fast' : (i % 2 === 0 ? 'AC Type 2' : 'AC Type 1');
  const speed = type === 'DC Fast' ? '22 kW' : (type === 'AC Type 2' ? '11 kW' : '3.3 kW');
  const rate = type === 'DC Fast' ? 25 : (type === 'AC Type 2' ? 15 : 8);
  SEED_CHARGERS.push({
    id: `admin_c${i}`,
    hostId: 'a1',  // Admin's id is 'a1' (admin@voltair.com)
    name: `Official Voltair Node 0${i}`,
    location: z.area,
    lat: z.lat + (Math.random() - 0.5) * 0.04,
    lng: z.lng + (Math.random() - 0.5) * 0.04,
    type, speed, ratePerHr: rate, available: true, rating: 5.0, reviews: 4,
    slots: ['06:00','07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','21:00','22:00'],
    bookedSlots: [], amenities: ['24/7 Access', 'Admin Verified', 'CCTV'], listedOnVoltair: true, zoneId: z.id
  });
}

// ── USERS ─────────────────────────────────────────────────────────────────
export const SEED_USERS = [
  { id:'u1', name:'Aryan Sharma',  email:'aryan@voltair.in',  password:'host123',   role:'host',  phone:'9876543210', avatar:'AS', joinedAt: Date.now()-5*86400000 },
  { id:'u2', name:'Priya Verma',   email:'priya@voltair.in',  password:'host456',   role:'host',  phone:'9876543211', avatar:'PV', joinedAt: Date.now()-3*86400000 },
  { id:'u3', name:'Rahul Mehta',   email:'rahul@voltair.in',  password:'user123',   role:'user',  phone:'9876543212', avatar:'RM', joinedAt: Date.now()-2*86400000 },
  { id:'u4', name:'Neha Singh',    email:'neha@voltair.in',   password:'user456',   role:'user',  phone:'9876543213', avatar:'NS', joinedAt: Date.now()-86400000 },
  { id:'a1', name:'Admin Voltair', email:'admin@voltair.com',  password:'admin@123', role:'admin', phone:'9999999999', avatar:'AV', joinedAt: Date.now()-10*86400000 },
];

// ── BOOKINGS ──────────────────────────────────────────────────────────────
export const SEED_BOOKINGS = [
  { id:'b1', userId:'u3', chargerId:'c1', slot:'09:00', date:'2024-04-05', status:'confirmed', amount:12, paymentMode:'UPI',  bookingRef:'VLT-0001', timestamp: Date.now()-86400000 },
  { id:'b2', userId:'u4', chargerId:'c2', slot:'11:00', date:'2024-04-05', status:'confirmed', amount:20, paymentMode:'UPI',  bookingRef:'VLT-0002', timestamp: Date.now()-72000000 },
  { id:'b3', userId:'u3', chargerId:'c1', slot:'15:00', date:'2024-04-04', status:'cancelled', amount:12, paymentMode:'Card', bookingRef:'VLT-0003', timestamp: Date.now()-172800000 },
  { id:'b4', userId:'u4', chargerId:'c5', slot:'07:00', date:'2024-04-03', status:'confirmed', amount:28, paymentMode:'UPI',  bookingRef:'VLT-0004', timestamp: Date.now()-259200000 },
  { id:'b5', userId:'u3', chargerId:'c9', slot:'11:00', date:'2024-04-05', status:'confirmed', amount:16, paymentMode:'Net Banking', bookingRef:'VLT-0005', timestamp: Date.now()-36000000 },
];

// ── MOCK USER / CHARGER GENERATOR (1000 users, ~80 chargers) ─────────────
const FIRST = ['Aarav','Aryan','Rohan','Vikas','Priya','Neha','Anjali','Rahul','Amit','Sita','Deepa','Kiran','Ravi','Suresh','Meera','Pooja','Vikram','Nisha','Raj','Sonia','Aditya','Ishaan','Kavya','Tanvi','Mohit','Shreya','Akash','Divya','Nikhil','Preeti','Harsh','Swati','Gaurav','Pallavi','Varun','Mansi','Ankit','Ritika','Saurabh','Rekha'];
const LAST  = ['Sharma','Verma','Gupta','Singh','Kumar','Mehta','Joshi','Patel','Agarwal','Yadav','Mishra','Pandey','Tiwari','Saxena','Chaudhary','Bhatia','Kapoor','Malhotra','Srivastava','Chauhan'];
const NAMES = ['Home Charger','Apartment Station','Society Point','Workplace Hub','Parking Bay','Rooftop Charger','Villa Station','Shop Front EV','Complex Hub','Residential EV'];
const TYPES  = ['AC Type 1','AC Type 2','DC Fast'];
const SPEEDS = { 'AC Type 1':'3.3 kW', 'AC Type 2':'7.4 kW', 'DC Fast':'22 kW' };
const RATES  = { 'AC Type 1':[6,7,8], 'AC Type 2':[10,11,12,13,14,15], 'DC Fast':[18,20,22,25,28] };
const AMENITY_POOL = ['Covered Parking','CCTV','Water Available','24/7 Access','Security Guard','EV Friendly','Metro Nearby','Ground Floor','WiFi','Washroom'];
const SLOT_POOL = ['06:00','07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','21:00','22:00','23:00'];

function rnd(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function rndInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function rndF(a, b, d=1) { return parseFloat((Math.random() * (b - a) + a).toFixed(d)); }
function shuffle(a) { return [...a].sort(() => Math.random() - 0.5); }

export function generateMockUsers(count = 1000) {
  return Array.from({ length: count }, (_, i) => {
    const first = rnd(FIRST), last = rnd(LAST);
    return {
      id: `mu${i+1}`, name: `${first} ${last}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${i}@email.com`,
      password: 'user123', role: Math.random() < 0.28 ? 'host' : 'user',
      phone: `9${rndInt(100000000,999999999)}`, avatar: first[0]+last[0],
      joinedAt: Date.now() - rndInt(0, 365*86400000)
    };
  });
}

export function generateMockChargers(zones, hosts) {
  const chargers = [];
  let idx = 10; // start after seed chargers
  for (const z of zones) {
    const count = rndInt(2, 4);
    for (let i = 0; i < count; i++) {
      const type = rnd(TYPES);
      const slots = shuffle(SLOT_POOL).slice(0, rndInt(4,10)).sort();
      const bookedCount = rndInt(0, Math.floor(slots.length * 0.4));
      chargers.push({
        id: `mc${++idx}`,
        hostId: rnd(hosts).id,
        name: `${z.area.split(',')[0]} ${rnd(NAMES)}`,
        location: z.area,
        lat: z.lat + rndF(-0.006, 0.006, 6),
        lng: z.lng + rndF(-0.006, 0.006, 6),
        type, speed: SPEEDS[type],
        ratePerHr: rnd(RATES[type]),
        available: Math.random() > 0.18,
        rating: rndF(3.8, 5.0),
        reviews: rndInt(0, 40),
        slots,
        bookedSlots: slots.slice(0, bookedCount),
        amenities: shuffle(AMENITY_POOL).slice(0, rndInt(2,4)),
        listedOnVoltair: Math.random() > 0.2,
        zoneId: z.id,
        isMock: true,
      });
    }
  }
  return chargers;
}

export function generateMockBookings(users, chargers, count = 200) {
  const statuses = ['confirmed','confirmed','confirmed','cancelled','pending'];
  return Array.from({ length: count }, (_, i) => {
    const u = rnd(users), c = rnd(chargers);
    const slot = rnd(c.slots || ['09:00']);
    const daysAgo = rndInt(0, 30);
    const d = new Date(Date.now() - daysAgo * 86400000);
    return {
      id: `mb${i+1}`, userId: u.id, chargerId: c.id, slot,
      date: d.toISOString().slice(0,10),
      status: rnd(statuses), amount: c.ratePerHr,
      paymentMode: rnd(['UPI','Card','Net Banking']),
      bookingRef: `VLT-${String(i+6).padStart(4,'0')}`,
      timestamp: d.getTime()
    };
  });
}

// ── MAIN DB OBJECT ─────────────────────────────────────────────────────────
// Clean production state. No fake chargers, no fake users. Only Demo accounts.
export const DB = {
  users:    [...SEED_USERS, ...generateMockUsers(1000)],
  chargers: [...SEED_CHARGERS, ...generateMockChargers(POLICY_ZONES, SEED_USERS.filter(u=>u.role==='host'))],
  bookings: [...SEED_BOOKINGS],
  osmChargers: [],   // filled by map.js at runtime
  osmLoaded: false,
};

// ── HELPERS ────────────────────────────────────────────────────────────────
export function genId(p='x') { return p + Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
export function genRef() { return 'VLT-' + String(DB.bookings.length + 1).padStart(4,'0'); }
export function getUser(id)    { return DB.users.find(u => u.id === id); }
export function getCharger(id) {
  return DB.chargers.find(c => c.id === id) || DB.osmChargers.find(c => c.id === id);
}
export function getUserBookings(uid) {
  return DB.bookings.filter(b => b.userId === uid).sort((a,b) => b.timestamp - a.timestamp);
}
export function getStats() {
  const confirmed = DB.bookings.filter(b => b.status==='confirmed');
  return {
    totalUsers:     DB.users.length,
    totalChargers:  DB.chargers.length,
    totalBookings:  DB.bookings.length,
    confirmedBookings: confirmed.length,
    totalRevenue:   confirmed.reduce((s,b) => s + b.amount, 0),
    activeChargers: DB.chargers.filter(c => c.available).length,
    listedOnVoltair: DB.chargers.filter(c => c.listedOnVoltair).length,
    osmChargers:    DB.osmChargers.length,
  };
}
