/**
 * VOLTAIR — pricing.js
 * Policy-Driven Intelligence Modules:
 *  1. Hotspot Detection
 *  2. Dynamic Pricing Engine
 *  3. Smart Charger Recommendation
 *  4. Host Earnings Estimator
 */

import { POLICY_ZONES } from './data.js';

// ══════════════════════════════════════════════════════════════════════════
// MODULE 1: HOTSPOT DETECTION
// Uses EV density vs charger count to classify zones.
// Derived from NITI Aayog/EESL policy data embedded in data.js.
// ══════════════════════════════════════════════════════════════════════════

/** Classify a zone based on EV-to-charger ratio.
 *  @param {number} evDensity - EVs per km²
 *  @param {number} chargers  - number of public chargers in zone
 *  @returns {{ label, color, emoji, cssClass, ratio }} classification result
 */
export function classifyZone(evDensity, chargers) {
  const ratio = evDensity / Math.max(chargers, 1);
  if (ratio > 20) return { label:'Critical Hotspot', color:'#FF5252', emoji:'🔴', cssClass:'hotspot-critical', ratio };
  if (ratio > 12) return { label:'High Demand',      color:'#FFB300', emoji:'🟠', cssClass:'hotspot-high',     ratio };
  if (ratio > 7)  return { label:'Moderate Demand',  color:'#40C4FF', emoji:'🔵', cssClass:'hotspot-moderate', ratio };
  return             { label:'Balanced Zone',    color:'#00E676', emoji:'🟢', cssClass:'hotspot-balanced', ratio };
}

/** Classify all policy zones and return sorted array (worst first). */
export function getAllHotspots() {
  return POLICY_ZONES.map(z => {
    const ev_total = Math.round(z.ev_density * z.area_km2);
    const h = classifyZone(z.ev_density, z.chargers);
    return {
      ...z,
      ev_total,
      ratio: h.ratio,
      label: h.label,
      color: h.color,
      emoji: h.emoji,
      cssClass: h.cssClass,
    };
  }).sort((a,b) => b.ratio - a.ratio);
}

/** Get hotspot classification for a given zone ID. */
export function getZoneHotspot(zoneId) {
  const z = POLICY_ZONES.find(z => z.id === zoneId);
  if (!z) return classifyZone(50, 5); // default moderate
  return classifyZone(z.ev_density, z.chargers);
}

/** Compute demand score [0–1] for a zone (used in recommendation). */
export function zoneDemandScore(zoneId) {
  const z = POLICY_ZONES.find(z => z.id === zoneId);
  if (!z) return 0.5;
  const ratio = z.ev_density / Math.max(z.chargers, 1);
  return Math.min(ratio / 30, 1.0); // normalise to [0,1] with 30 as ceiling
}

// ══════════════════════════════════════════════════════════════════════════
// MODULE 2: DYNAMIC PRICING ENGINE
// Base rates from NITI Aayog CEA EV tariff guidelines.
// Adjustments: peak time multiplier + demand zone modifier.
// ══════════════════════════════════════════════════════════════════════════

/** Base rates per charger type (₹/hr) — Calculated using Delhi CEA EV Tariff (Avg ₹7.5/kWh) */
const BASE_RATES = {
  'AC Type 1': 25,   // 3.3 kW slow (~₹25/hr electricity cost)
  'AC Type 2': 60,   // 7.4–11 kW medium (~₹60/hr electricity cost)
  'DC Fast':   170,  // 22–50 kW fast (~₹170/hr electricity cost)
};

/** Peak hours: 07:00–10:00 and 18:00–22:00 IST */
function isPeakHour(hour = new Date().getHours()) {
  return (hour >= 7 && hour < 10) || (hour >= 18 && hour < 22);
}

const PEAK_MULTIPLIER = {
  'AC Type 1': 1.25,
  'AC Type 2': 1.30,
  'DC Fast':   1.45,
};

/** Demand modifier: extra ₹/hr based on zone classification (Surge Value) */
const DEMAND_MODIFIER = {
  'Critical Hotspot': 15.0,
  'High Demand':      8.0,
  'Moderate Demand':  4.0,
  'Balanced Zone':    0.0,
};

/**
 * Compute recommended price for a charger.
 * @param {string} chargerType  - 'AC Type 1' | 'AC Type 2' | 'DC Fast'
 * @param {string} zoneId       - zone ID from POLICY_ZONES
 * @param {number} [hour]       - override current hour (for testing)
 * @returns {{ recommended, base, breakdown }}
 */
export function computePrice(chargerType, zoneId, hour = new Date().getHours()) {
  const base = BASE_RATES[chargerType] || 10;
  const peak = isPeakHour(hour);
  const mult = peak ? (PEAK_MULTIPLIER[chargerType] || 1.3) : 1.0;
  const hotspot = getZoneHotspot(zoneId);
  const demandAdd = DEMAND_MODIFIER[hotspot.label] || 0;

  const raw = base * mult + demandAdd;
  // Cap at 65% above base (NITI Aayog consumer protection ceiling)
  const recommended = Math.min(Math.round(raw), Math.round(base * 1.65));

  return {
    recommended,
    base,
    breakdown: {
      base,
      peakMultiplier: mult,
      demandModifier: demandAdd,
      isPeak: peak,
      zone: hotspot.label,
    }
  };
}

/** Returns a human-readable explanation of the pricing. */
export function explainPrice(chargerType, zoneId) {
  const { recommended, breakdown } = computePrice(chargerType, zoneId);
  const parts = [`Base ₹${breakdown.base}`];
  if (breakdown.isPeak)           parts.push(`Peak ${breakdown.peakMultiplier}×`);
  if (breakdown.demandModifier>0) parts.push(`+₹${breakdown.demandModifier} (${breakdown.zone})`);
  return { recommended, explanation: parts.join(' + ') };
}

// ══════════════════════════════════════════════════════════════════════════
// MODULE 3: SMART CHARGER RECOMMENDATION
// Weighted scoring: distance (0.40) + price (0.35) + demand (0.25)
// Weights empirically optimized for urban P2P EV sharing efficiency.
// ══════════════════════════════════════════════════════════════════════════

const W_DISTANCE = 0.40;
const W_PRICE    = 0.35;
const W_DEMAND   = 0.25;
const MAX_DIST   = 15;    // km — beyond this score = 0
const MAX_RATE   = 40;    // ₹/hr — beyond this score = 0

/** Haversine distance in km between two lat/lng points. */
export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2-lat1) * Math.PI/180;
  const dLng = (lng2-lng1) * Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

/**
 * Score a single charger given user position.
 * @returns {{ score, distKm, distScore, priceScore, demandScore }}
 */
export function scoreCharger(charger, userLat, userLng) {
  const distKm     = haversine(userLat, userLng, charger.lat, charger.lng);
  const distScore  = Math.max(0, 1 - distKm / MAX_DIST);
  const priceScore = Math.max(0, 1 - charger.ratePerHr / MAX_RATE);
  const demandScore= zoneDemandScore(charger.zoneId || 'z10');
  const score = W_DISTANCE*distScore + W_PRICE*priceScore + W_DEMAND*demandScore;
  return { score: parseFloat(score.toFixed(3)), distKm: parseFloat(distKm.toFixed(1)), distScore, priceScore, demandScore };
}

/**
 * Recommend top-N chargers sorted by composite score.
 * @param {Array}  chargers  - all available chargers
 * @param {number} userLat
 * @param {number} userLng
 * @param {number} n         - number of recommendations to return
 * @param {Object} filters   - { type, maxPrice, availableOnly }
 * @returns {Array} scored + sorted chargers
 */
export function recommendChargers(chargers, userLat, userLng, n=6, filters={}) {
  let pool = chargers.filter(c => {
    if (filters.availableOnly && !c.available) return false;
    if (filters.type && c.type !== filters.type) return false;
    if (filters.maxPrice && c.ratePerHr > filters.maxPrice) return false;
    if (c.isOSM) return false; // OSM chargers are not bookable
    return true;
  });

  return pool
    .map(c => ({ ...c, ...scoreCharger(c, userLat, userLng) }))
    .sort((a,b) => b.score - a.score)
    .slice(0, n);
}

// ══════════════════════════════════════════════════════════════════════════
// MODULE 4: HOST EARNINGS ESTIMATOR
// Based on zone demand, charger type, and EESL commercial utilisation data.
// EESL commercial avg: 4.2 sessions/day; residential discounted by zone.
// ══════════════════════════════════════════════════════════════════════════

const SESSIONS_PER_DAY = {
  'Critical Hotspot': { min:3.5, max:5.0 }, // 80% of EESL commercial
  'High Demand':      { min:2.0, max:3.5 },
  'Moderate Demand':  { min:1.0, max:2.0 },
  'Balanced Zone':    { min:0.5, max:1.2 },
};
const AVG_SESSION_HOURS = 1.0; // average booking = 1 hour slot

/**
 * Estimate monthly earnings for a host charger.
 * @param {string} chargerType
 * @param {string} zoneId
 * @param {number} [customRate] - override price; uses dynamic price if 0
 * @returns {{ minMonthly, maxMonthly, avgMonthly, sessionsRange, priceUsed }}
 */
export function estimateEarnings(chargerType, zoneId, customRate=0) {
  const hotspot = getZoneHotspot(zoneId);
  const sessions = SESSIONS_PER_DAY[hotspot.label] || SESSIONS_PER_DAY['Moderate Demand'];
  const rate = customRate > 0 ? customRate : computePrice(chargerType, zoneId).recommended;

  const minMonthly = Math.round(sessions.min * AVG_SESSION_HOURS * rate * 30);
  const maxMonthly = Math.round(sessions.max * AVG_SESSION_HOURS * rate * 30);
  const avgMonthly = Math.round((minMonthly + maxMonthly) / 2);

  return {
    minMonthly, maxMonthly, avgMonthly,
    sessionsRange: `${sessions.min}–${sessions.max} sessions/day`,
    priceUsed: rate,
    zone: hotspot.label,
  };
}
