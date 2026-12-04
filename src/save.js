// Thin localStorage adapter. The stock schema lives in rules/stock.js; this
// module only (de)serializes and validates. Storage is injectable so the
// logic stays testable, with localStorage as the default.

import { createStock } from './rules/stock.js';

export const SAVE_KEY = 'bonebound.save.v1';

function defaultStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch { /* storage blocked */ }
  return null;
}

/**
 * Validate + normalize a parsed save. Returns a clean stock object, or null
 * when the shape is wrong (corrupt-save fallback).
 */
export function normalizeStock(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.version !== 1) return null;
  if (typeof data.bones !== 'number' || !Number.isFinite(data.bones) || data.bones < 0) return null;
  if (!Array.isArray(data.squad)) return null;
  for (const h of data.squad) {
    if (!h || typeof h !== 'object' || typeof h.id !== 'string') return null;
  }
  const banked = {};
  if (data.banked && typeof data.banked === 'object' && !Array.isArray(data.banked)) {
    for (const [id, n] of Object.entries(data.banked)) {
      if (typeof id !== 'string' || typeof n !== 'number' || !Number.isInteger(n) || n < 0) return null;
      if (n > 0) banked[id] = n;
    }
  } else if (data.banked != null) {
    return null;
  }
  if (data.recap != null && typeof data.recap !== 'object') return null;
  if (data.muted != null && typeof data.muted !== 'boolean') return null;
  if (data.raids != null && (!Number.isInteger(data.raids) || data.raids < 0)) return null;
  return {
    version: 1,
    bones: Math.floor(data.bones),
    squad: data.squad.map((h) => ({ id: h.id, kind: h.kind || 'grave-hound', raisedAt: h.raisedAt || 0 })),
    banked,
    recap: data.recap || null,
    muted: !!data.muted,
    raids: data.raids || 0,
  };
}

/** Load the stock from storage; null when absent or corrupt. */
export function loadStock(storage) {
  const s = storage || defaultStorage();
  if (!s) return null;
  let raw;
  try {
    raw = s.getItem(SAVE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    return normalizeStock(JSON.parse(raw));
  } catch {
    return null; // corrupt JSON: fall back to a fresh stock
  }
}

/** Boot helper: saved stock or a fresh one. */
export function stockOrFresh(storage) {
  return loadStock(storage) || createStock();
}

/** Persist the stock. Returns true on success (mute-safe: never throws). */
export function saveStock(stock, storage) {
  const s = storage || defaultStorage();
  if (!s) return false;
  try {
    s.setItem(SAVE_KEY, JSON.stringify(stock));
    return true;
  } catch {
    return false;
  }
}

/** Wipe the save (reset button on the title). */
export function clearSave(storage) {
  const s = storage || defaultStorage();
  if (!s) return;
  try {
    s.removeItem(SAVE_KEY);
  } catch { /* ignore */ }
}
