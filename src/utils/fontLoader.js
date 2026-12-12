import { readFileAsDataUrl, sanitizeFontFamily } from './canvasHelpers';

const registeredFonts = new Map();

export const MAX_FONT_FILE_BYTES = 10 * 1024 * 1024;

const SAFE_FONT_DATA_URL_RE =
  /^data:(?:font\/(?:ttf|otf|woff2?)|application\/(?:font-woff2?|x-font-(?:ttf|opentype|woff)|vnd\.ms-opentype|octet-stream));base64,[A-Za-z0-9+/=]+$/i;

export function sanitizeFontDataUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 14 * 1024 * 1024) return '';
  return SAFE_FONT_DATA_URL_RE.test(trimmed) ? trimmed : '';
}

const SAFE_FONT_MIMES = new Set([
  'font/ttf',
  'font/otf',
  'font/woff',
  'font/woff2',
  'application/font-woff',
  'application/font-woff2',
  'application/x-font-ttf',
  'application/x-font-opentype',
  'application/x-font-woff',
  'application/vnd.ms-opentype',
  'application/octet-stream',
]);

export function isFontFile(file) {
  if (!file) return false;
  if (typeof file.size === 'number' && (file.size <= 0 || file.size > MAX_FONT_FILE_BYTES)) {
    return false;
  }
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  return /\.(ttf|otf|woff2?)$/i.test(name) && (!type || SAFE_FONT_MIMES.has(type));
}

function hasValidFontSignature(base64Part) {
  try {
    const header = atob(base64Part.slice(0, 12));
    if (header.length < 4) return false;
    const tag = header.slice(0, 4);
    if (tag === 'OTTO' || tag === 'wOFF' || tag === 'wOF2' || tag === 'true' || tag === 'typ1') {
      return true;
    }
    return (
      header.charCodeAt(0) === 0x00 &&
      header.charCodeAt(1) === 0x01 &&
      header.charCodeAt(2) === 0x00 &&
      header.charCodeAt(3) === 0x00
    );
  } catch {
    return false;
  }
}

export function getFontExtensionLabel(filename = '') {
  const match = filename.toLowerCase().match(/\.(ttf|otf|woff2?)$/);
  return match ? match[1].toUpperCase() : 'FONT';
}

export function cleanFontDisplayName(filename = '') {
  const base = filename
    .replace(/\.(ttf|otf|woff2?)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return base || 'Custom Font';
}

/**
 * Ensures a custom FontFace dataUrl is registered on document.fonts.
 */
export async function ensureFontRegistered(fontFamily, fontDataUrl) {
  const safeFamily = sanitizeFontFamily(fontFamily);
  const safeDataUrl = sanitizeFontDataUrl(fontDataUrl);
  if (!safeFamily || !safeDataUrl || typeof FontFace === 'undefined') return false;
  if (registeredFonts.get(safeFamily) === safeDataUrl) return true;

  try {
    const face = new FontFace(safeFamily, `url("${safeDataUrl}")`);
    await face.load();
    document.fonts.add(face);
    registeredFonts.set(safeFamily, safeDataUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads a desktop font file (.ttf, .otf, .woff, .woff2), registers it via FontFace,
 * and returns serializable metadata for persistence in IndexedDB / JSON.
 */
export async function loadFontFromFile(file) {
  if (!isFontFile(file)) {
    throw new Error('Unsupported file — drop a .ttf, .otf, .woff, or .woff2 font.');
  }
  if (file.size > MAX_FONT_FILE_BYTES) {
    throw new Error('Font file is too large (10 MB maximum).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const base64Part = rawDataUrl.split(',')[1] || '';
  if (!/^[A-Za-z0-9+/=]+$/.test(base64Part) || !hasValidFontSignature(base64Part)) {
    throw new Error(`Could not load "${file.name}" — invalid font encoding.`);
  }

  const mimeGuess = file.name.toLowerCase().endsWith('.woff2')
    ? 'font/woff2'
    : file.name.toLowerCase().endsWith('.woff')
      ? 'font/woff'
      : file.name.toLowerCase().endsWith('.otf')
        ? 'font/otf'
        : 'font/ttf';
  const fontDataUrl = sanitizeFontDataUrl(
    rawDataUrl.startsWith('data:font/') || rawDataUrl.startsWith('data:application/')
      ? rawDataUrl
      : `data:${mimeGuess};base64,${base64Part}`
  );
  if (!fontDataUrl) {
    throw new Error(`Could not load "${file.name}" — unsupported font format.`);
  }

  const fontName = cleanFontDisplayName(file.name);
  const formatExt = getFontExtensionLabel(file.name);
  const slug =
    fontName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 24) || 'custom';
  const fontFamily = `dotnote_font_${slug}_${Date.now().toString(36)}`;

  const ok = await ensureFontRegistered(fontFamily, fontDataUrl);
  if (!ok) {
    throw new Error(`Could not load "${file.name}" — the font file may be invalid.`);
  }

  return {
    fontName,
    fontFamily,
    fontDataUrl,
    formatExt,
  };
}
