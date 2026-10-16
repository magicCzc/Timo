// 苔米 Timo · 排片引擎（小程序版）
// 移植自 timo-app/src/schedule.ts
const lib = require('./library');
const { hashSeed, mulberry32, pickFrom, dayISO } = require('./model');

const DAY_START = 6 * 60 + 30;
const DAY_END = 21 * 60 + 30;
const MIN_GAP = 40;
const MIN_SLOTS = 8;
const MAX_SLOTS = 12;
const EXTRA_CANDIDATES = 3;
const CLIP_TTL = 24 * 60 * 60 * 1000;

function planDay(iso, characterId, opts) {
  opts = opts || {};
  const minSlots = opts.minSlots || MIN_SLOTS;
  const maxSlots = opts.maxSlots || MAX_SLOTS;
  const rnd = mulberry32(hashSeed(iso + '|' + characterId + '|timo-v1'));

  const span = DAY_END - DAY_START;
  const maxByGap = Math.max(1, Math.floor(span / MIN_GAP));
  const hi = Math.min(maxSlots, maxByGap);
  const lo = Math.min(minSlots, hi);
  const count = lo + Math.floor(rnd() * (hi - lo + 1));

  const total = count + EXTRA_CANDIDATES;
  const seg = span / total;
  const candidates = [];
  for (let i = 0; i < total; i++) {
    const room = Math.max(0, seg - MIN_GAP);
    const local = Math.floor(rnd() * (room + 1));
    candidates.push(Math.min(DAY_END - 1, DAY_START + Math.floor(i * seg) + local));
  }

  const base = startOfDay(iso);
  let prevId = '';
  const usedCaptions = {};
  const usedPlaces = {};
  const out = [];

  candidates.forEach((minute) => {
    if (out.length >= count) return;
    const period = periodOfMinutes(minute);
    const pool = lib.assetsForPeriod(period).filter((a) => a.id !== prevId);
    if (!pool.length) return;

    const asset = pickFrom(rnd, pool, lib.assetOf('drink'));
    prevId = asset.id;

    const freshCaptions = asset.captions.filter((c) => !usedCaptions[c]);
    const freshPlaces = asset.places.filter((p) => !usedPlaces[p]);
    const caption = pickFrom(rnd, freshCaptions, asset.captions[0] || asset.shot);
    const place = pickFrom(rnd, freshPlaces, asset.places[0] || '苔原');
    usedCaptions[caption] = true;
    usedPlaces[place] = true;

    const mood = asset.moods ? pickFrom(rnd, asset.moods, asset.baseMood) : asset.baseMood;
    const time = base + minute * 60 * 1000;
    out.push({
      id: iso + '#' + out.length,
      dayISO: iso,
      characterId,
      time,
      expiresAt: time + CLIP_TTL,
      clip: asset.id,
      caption,
      place,
      mood,
      duration: asset.durationSec,
      slot: out.length,
    });
  });

  return out.sort((a, b) => a.time - b.time);
}

function startOfDay(iso) {
  const parts = iso.split('-').map(Number);
  return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 0, 0, 0, 0).getTime();
}

function shiftDay(iso, n) {
  return dayISO(startOfDay(iso) + n * 24 * 60 * 60 * 1000);
}

function periodOfMinutes(min) {
  if (min < 6 * 60) return 'night';
  if (min < 11 * 60) return 'dawn';
  if (min < 17 * 60) return 'day';
  if (min < 21 * 60) return 'dusk';
  return 'night';
}

function todayAt(now, characterId, lookbackDays) {
  now = now || Date.now();
  lookbackDays = lookbackDays == null ? 1 : lookbackDays;
  const today = dayISO(now);
  const allOfToday = planDay(today, characterId);
  const visible = [];
  for (let back = 0; back <= lookbackDays; back++) {
    const iso = shiftDay(today, -back);
    planDay(iso, characterId).forEach((c) => {
      if (c.time <= now && c.expiresAt > now) visible.push(c);
    });
  }
  const next = allOfToday.find((c) => c.time > now);
  const remaining = allOfToday.filter((c) => c.time > now).length;
  return {
    visible: visible.sort((a, b) => b.time - a.time),
    next,
    remaining,
    total: allOfToday.length,
  };
}

function quietened(t) {
  return { visible: [], next: undefined, remaining: 0, total: 0 };
}

function derivedMood(clips, fallback) {
  if (!clips || !clips.length) return fallback;
  const recent = clips.slice(0, 3);
  const tally = {};
  recent.forEach((c) => { tally[c.mood] = (tally[c.mood] || 0) + 1; });
  let best = fallback, bestN = 0;
  Object.keys(tally).forEach((k) => {
    if (tally[k] > bestN) { bestN = tally[k]; best = k; }
  });
  return best;
}

function nextHint(c) {
  return lib.assetOf(c.clip).shot + ' · ' + c.mood;
}

function periodOfClip(c) {
  const d = new Date(c.time);
  return periodOfMinutes(d.getHours() * 60 + d.getMinutes());
}

module.exports = {
  CLIP_TTL,
  planDay, startOfDay, shiftDay, todayAt, quietened, derivedMood,
  nextHint, periodOfClip,
};
