import { createStarterBoard, INK_COLORS } from '../data/starterSpread';
import {
  sanitizeCssColor,
  sanitizeFontFamily,
  sanitizeSafeImageSrc,
  sanitizeSafeWebUrl,
} from './canvasHelpers';
import { sanitizeFontDataUrl } from './fontLoader';

export const STORAGE_KEY = 'dotnote_boards_v3';
export const ACTIVE_BOARD_KEY = 'dotnote_active_board_v3';
export const TEXT_PREFS_KEY = 'dotnote_text_prefs_v1';

const DB_NAME = 'dotnote_db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const STATE_RECORD_KEY = 'state_v1';

const MAX_NOTEBOOK_DEPTH = 12;
const MAX_ITEMS_PER_BOARD = 2000;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_ITEM_TYPES = new Set([
  'image',
  'shape',
  'note',
  'text',
  'heading',
  'list',
  'todo',
  'comment',
  'link',
  'section',
  'notebook',
  'colorBox',
  'fontBox',
  'collage',
  'emoji',
  'arrow',
  'stroke',
]);

function stripDangerousKeysDeep(val, depth = 0) {
  if (depth > 18) return undefined;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((entry) => stripDangerousKeysDeep(entry, depth + 1));
  }
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (!FORBIDDEN_KEYS.has(k)) {
      const cleaned = stripDangerousKeysDeep(v, depth + 1);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
  }
  return out;
}

export function getDefaultTextPrefs() {
  return {
    inkColor: INK_COLORS[0].value,
    fontFamily: 'Caveat',
    fontSizePt: 18,
  };
}

/**
 * Validates and normalizes a board object loaded from storage or JSON import.
 */
export function normalizeBoardData(raw, { generateNewId = false, depth = 0 } = {}) {
  if (!raw || typeof raw !== 'object' || depth > MAX_NOTEBOOK_DEPTH) return null;

  const fallback = createStarterBoard();
  const safeCamera =
    raw.camera && typeof raw.camera === 'object'
      ? {
          panX: Number.isFinite(Number(raw.camera.panX)) ? Number(raw.camera.panX) : 0,
          panY: Number.isFinite(Number(raw.camera.panY)) ? Number(raw.camera.panY) : 0,
          zoom: Number.isFinite(Number(raw.camera.zoom))
            ? Math.max(0.25, Math.min(2.5, Number(raw.camera.zoom)))
            : 1,
        }
      : { panX: 40, panY: 40, zoom: 1 };

  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, MAX_ITEMS_PER_BOARD) : [];
  const cleanItems = rawItems
    .filter(
      (it) =>
        it &&
        typeof it === 'object' &&
        typeof it.type === 'string' &&
        VALID_ITEM_TYPES.has(it.type)
    )
    .map((it, idx) => {
      const stripped = stripDangerousKeysDeep(it);
      const base = {
        ...stripped,
        id:
          typeof it.id === 'string' && it.id
            ? it.id.slice(0, 120)
            : `item_${Date.now()}_${idx}`,
        x: Number.isFinite(Number(it.x)) ? Number(it.x) : 80,
        y: Number.isFinite(Number(it.y)) ? Number(it.y) : 80,
        width: Math.max(20, Math.min(8000, Number.isFinite(Number(it.width)) ? Number(it.width) : 160)),
        height: Math.max(20, Math.min(8000, Number.isFinite(Number(it.height)) ? Number(it.height) : 120)),
        rotation: Number.isFinite(Number(it.rotation)) ? Number(it.rotation) : 0,
        zIndex: Number.isFinite(Number(it.zIndex)) ? Number(it.zIndex) : idx + 1,
      };

      if (typeof base.name === 'string') base.name = base.name.slice(0, 160);
      if (typeof base.text === 'string') base.text = base.text.slice(0, 20000);
      if (typeof base.caption === 'string') base.caption = base.caption.slice(0, 500);
      if (typeof base.title === 'string') base.title = base.title.slice(0, 240);
      if (typeof base.emoji === 'string') base.emoji = base.emoji.slice(0, 32);
      if (base.bgColor) base.bgColor = sanitizeCssColor(base.bgColor, undefined);
      if (base.inkColor) base.inkColor = sanitizeCssColor(base.inkColor, '#1C1B18');
      if (base.color) base.color = sanitizeCssColor(base.color, '#2563EB');
      if (base.fillColor) base.fillColor = sanitizeCssColor(base.fillColor, 'transparent');
      if (base.strokeColor) base.strokeColor = sanitizeCssColor(base.strokeColor, '#1C1B18');
      if (base.captionColor) base.captionColor = sanitizeCssColor(base.captionColor, '#1C1B18');
      if (base.fontFamily) base.fontFamily = sanitizeFontFamily(base.fontFamily);
      if (base.fontDataUrl) base.fontDataUrl = sanitizeFontDataUrl(base.fontDataUrl);

      if (base.linkUrl) {
        const cleanAttached = sanitizeSafeWebUrl(base.linkUrl);
        if (cleanAttached) base.linkUrl = cleanAttached;
        else delete base.linkUrl;
      }

      if (base.type === 'link') {
        base.url = sanitizeSafeWebUrl(base.url);
        base.faviconUrl = base.faviconUrl ? sanitizeSafeWebUrl(base.faviconUrl) : null;
      }

      if (base.type === 'image') {
        base.src = sanitizeSafeImageSrc(base.src);
      }

      if (base.type === 'todo' && Array.isArray(base.todos)) {
        base.todos = base.todos
          .filter((td) => td && typeof td === 'object')
          .slice(0, 200)
          .map((td, tIdx) => ({
            id: typeof td.id === 'string' && td.id ? td.id.slice(0, 80) : `td_${idx}_${tIdx}`,
            text: typeof td.text === 'string' ? td.text.slice(0, 400) : '',
            done: Boolean(td.done),
          }));
      }

      if (base.type === 'arrow' && Array.isArray(base.bends)) {
        base.bends = base.bends
          .filter((b) => b && Number.isFinite(Number(b.nx)) && Number.isFinite(Number(b.ny)))
          .slice(0, 64)
          .map((b) => ({ nx: Number(b.nx), ny: Number(b.ny) }));
      }

      if (base.type === 'stroke' && Array.isArray(base.points)) {
        base.points = base.points
          .filter((p) => p && Number.isFinite(Number(p.nx)) && Number.isFinite(Number(p.ny)))
          .slice(0, 5000)
          .map((p) => ({ nx: Number(p.nx), ny: Number(p.ny) }));
      }

      if (base.type === 'collage' && Array.isArray(base.slots)) {
        base.slots = base.slots.slice(0, 24).map((slot) => {
          const cleanSlot = stripDangerousKeysDeep(slot);
          if (cleanSlot.src) {
            cleanSlot.src = sanitizeSafeImageSrc(cleanSlot.src) || null;
          }
          return cleanSlot;
        });
      }

      if (base.type === 'notebook' && base.childBoard && typeof base.childBoard === 'object') {
        base.childBoard = normalizeBoardData(base.childBoard, {
          generateNewId,
          depth: depth + 1,
        });
      }
      return base;
    });

  const id =
    generateNewId || typeof raw.id !== 'string' || !raw.id
      ? `board_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
      : raw.id.slice(0, 120);

  return {
    id,
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 80)
        : fallback.title,
    bgColor: sanitizeCssColor(raw.bgColor, '#FAF9F5'),
    bgPattern: typeof raw.bgPattern === 'string' && raw.bgPattern ? raw.bgPattern : 'dots',
    patternSize: Number.isFinite(Number(raw.patternSize)) ? Number(raw.patternSize) : 24,
    snapToGrid: Boolean(raw.snapToGrid),
    camera: safeCamera,
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    items: cleanItems,
  };
}

/**
 * Synchronous initial load from localStorage so the first paint has zero flash.
 */
export function loadSyncFallbackState() {
  let boards = null;
  let activeId = null;
  let textPrefs = getDefaultTextPrefs();

  try {
    const rawPrefs = localStorage.getItem(TEXT_PREFS_KEY);
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs);
      const parsedFontSize = Number(parsed?.fontSizePt);
      textPrefs = {
        inkColor: sanitizeCssColor(parsed?.inkColor, textPrefs.inkColor),
        fontFamily: sanitizeFontFamily(parsed?.fontFamily) || textPrefs.fontFamily,
        fontSizePt:
          Number.isFinite(parsedFontSize) && parsedFontSize >= 6 && parsedFontSize <= 200
            ? parsedFontSize
            : textPrefs.fontSizePt,
      };
    }
  } catch {
    // ignore preference parse errors
  }

  try {
    const rawBoards = localStorage.getItem(STORAGE_KEY);
    if (rawBoards) {
      const parsed = JSON.parse(rawBoards);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = parsed.map((b) => normalizeBoardData(b)).filter(Boolean);
        if (normalized.length > 0) {
          boards = normalized;
          const savedActive = localStorage.getItem(ACTIVE_BOARD_KEY);
          activeId = normalized.some((b) => b.id === savedActive)
            ? savedActive
            : normalized[0].id;
        }
      }
    }
  } catch {
    // ignore localStorage read errors
  }

  if (!boards) {
    const starter = createStarterBoard();
    boards = [starter];
    activeId = starter.id;
  }

  return { boards, activeId, textPrefs, fromStorage: Boolean(localStorage.getItem(STORAGE_KEY)) };
}

function openWorkspaceDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function readFromIndexedDb() {
  const db = await openWorkspaceDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(STATE_RECORD_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
    tx.oncomplete = () => db.close();
  });
}

async function writeToIndexedDb(payload) {
  const db = await openWorkspaceDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(payload, STATE_RECORD_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      const err = tx.error || new Error('IndexedDB write failed');
      db.close();
      reject(err);
    };
  });
}

/**
 * Loads full workspace from IndexedDB (supports large images) with localStorage fallback.
 */
export async function loadWorkspaceAsync() {
  try {
    const record = await readFromIndexedDb();
    if (record && Array.isArray(record.boards) && record.boards.length > 0) {
      const normalized = record.boards.map((b) => normalizeBoardData(b)).filter(Boolean);
      if (normalized.length > 0) {
        const activeId = normalized.some((b) => b.id === record.activeBoardId)
          ? record.activeBoardId
          : normalized[0].id;
        const defaults = getDefaultTextPrefs();
        const rawPrefs = record.textPrefs && typeof record.textPrefs === 'object' ? record.textPrefs : {};
        const parsedPt = Number(rawPrefs.fontSizePt);
        const textPrefs = {
          inkColor: sanitizeCssColor(rawPrefs.inkColor, defaults.inkColor),
          fontFamily: sanitizeFontFamily(rawPrefs.fontFamily) || defaults.fontFamily,
          fontSizePt:
            Number.isFinite(parsedPt) && parsedPt >= 6 && parsedPt <= 200
              ? parsedPt
              : defaults.fontSizePt,
        };
        return {
          boards: normalized,
          activeId,
          textPrefs,
          updatedAt: record.updatedAt || 0,
          source: 'indexeddb',
        };
      }
    }
  } catch {
    // Fall back silently to localStorage when IndexedDB is unavailable
  }

  return null;
}

/**
 * Persists workspace to IndexedDB (primary for large images) and mirrors to localStorage when within quota.
 */
export async function saveWorkspaceState({ boards, activeBoardId, textPrefs }) {
  const payload = {
    boards,
    activeBoardId,
    textPrefs,
    updatedAt: Date.now(),
  };

  let idbOk = false;
  let lsOk = false;
  let quotaExceeded = false;

  try {
    await writeToIndexedDb(payload);
    idbOk = true;
  } catch (err) {
    if (err && (err.name === 'QuotaExceededError' || /quota/i.test(String(err.message)))) {
      quotaExceeded = true;
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
    localStorage.setItem(ACTIVE_BOARD_KEY, activeBoardId);
    localStorage.setItem(TEXT_PREFS_KEY, JSON.stringify(textPrefs));
    lsOk = true;
  } catch (err) {
    if (err && (err.name === 'QuotaExceededError' || err.code === 22 || /quota/i.test(String(err.message)))) {
      // Only flag quota error if primary IndexedDB also failed
      if (!idbOk) quotaExceeded = true;
    }
  }

  return {
    ok: idbOk || lsOk,
    quotaExceeded: !idbOk && !lsOk && quotaExceeded,
    storage: idbOk ? 'indexeddb' : lsOk ? 'localstorage' : 'none',
  };
}
