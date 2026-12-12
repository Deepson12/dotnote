export const DOT_GRID_SIZE = 24;

export function uid(prefix = 'item') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function snapValue(value, enabled, step = DOT_GRID_SIZE) {
  if (!enabled) return Math.round(value);
  return Math.round(value / step) * step;
}

export function screenToWorld(clientX, clientY, rect, camera) {
  return {
    x: (clientX - rect.left - camera.panX) / camera.zoom,
    y: (clientY - rect.top - camera.panY) / camera.zoom,
  };
}

export function isColorDark(hex) {
  const clean = (hex || '#FAF9F5').replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

export function getPatternColorForBg(hex, pattern) {
  const clean = (hex || '#FAF9F5').replace('#', '');
  if (clean.length !== 6) return '#C8C3B8';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const dark = isColorDark(hex);
  const strength = pattern === 'dots' || pattern === 'plus' ? 42 : 24;
  const shift = dark ? strength : -strength;
  const nr = clamp(r + shift, 0, 255);
  const ng = clamp(g + shift, 0, 255);
  const nb = clamp(b + shift, 0, 255);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

export function getBackgroundPatternStyle(
  pattern = 'dots',
  bgColor = '#FAF9F5',
  camera = { panX: 0, panY: 0, zoom: 1 },
  spacing = DOT_GRID_SIZE
) {
  const step = spacing * camera.zoom;
  const lineColor = getPatternColorForBg(bgColor, pattern);
  const base = {
    backgroundColor: bgColor,
    backgroundPosition: `${camera.panX}px ${camera.panY}px`,
  };

  if (pattern === 'blank') {
    return { backgroundColor: bgColor };
  }

  if (pattern === 'dots') {
    const r = clamp(1.15 * camera.zoom, 0.75, 2.2);
    return {
      ...base,
      backgroundImage: `radial-gradient(circle, ${lineColor} ${r}px, transparent ${r}px)`,
      backgroundSize: `${step}px ${step}px`,
    };
  }

  if (pattern === 'grid') {
    return {
      ...base,
      backgroundImage: `linear-gradient(to right, ${lineColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineColor} 1px, transparent 1px)`,
      backgroundSize: `${step}px ${step}px`,
    };
  }

  if (pattern === 'lined') {
    return {
      ...base,
      backgroundImage: `linear-gradient(to bottom, transparent ${Math.max(1, step - 1)}px, ${lineColor} ${Math.max(1, step - 1)}px)`,
      backgroundSize: `${step}px ${step}px`,
    };
  }

  if (pattern === 'plus') {
    const encodedColor = encodeURIComponent(lineColor);
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M12 8.5v7M8.5 12h7' stroke='${encodedColor}' stroke-width='1.2' stroke-linecap='round'/></svg>`;
    return {
      ...base,
      backgroundImage: `url("data:image/svg+xml,${svg}")`,
      backgroundSize: `${step}px ${step}px`,
    };
  }

  return base;
}

export function normalizeHexInput(value) {
  const raw = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toUpperCase()}`;
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const [, a, b, c] = raw;
    return `#${a}${a}${b}${b}${c}${c}`.toUpperCase();
  }
  return null;
}

// Ramer-Douglas-Peucker simplification to clean mouse jitter
function perpendicularDistance(pt, lineStart, lineEnd) {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  if (dx === 0 && dy === 0) return Math.hypot(pt.x - lineStart.x, pt.y - lineStart.y);
  const t = ((pt.x - lineStart.x) * dx + (pt.y - lineStart.y) * dy) / (dx * dx + dy * dy);
  const projX = lineStart.x + t * dx;
  const projY = lineStart.y + t * dy;
  return Math.hypot(pt.x - projX, pt.y - projY);
}

function simplifyRDP(points, epsilon) {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const dist = perpendicularDistance(points[i], points[0], points[end]);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyRDP(points.slice(0, index + 1), epsilon);
    const right = simplifyRDP(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

// Chaikin's corner-cutting smoothing for fluid mouse handwriting
function chaikinSmooth(points, iterations = 2) {
  if (points.length <= 2) return points;
  let current = points;
  for (let iter = 0; iter < iterations; iter++) {
    const next = [current[0]];
    for (let i = 0; i < current.length - 1; i++) {
      const p0 = current[i];
      const p1 = current[i + 1];
      next.push({ x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y });
      next.push({ x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y });
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

export function createSmoothPath(points, width, height) {
  if (!points || points.length === 0) return '';
  const abs = points.map((p) => ({ x: p.nx * width, y: p.ny * height }));
  if (abs.length === 1) {
    return `M ${abs[0].x.toFixed(1)} ${abs[0].y.toFixed(1)} L ${(abs[0].x + 0.1).toFixed(1)} ${(abs[0].y + 0.1).toFixed(1)}`;
  }
  if (abs.length === 2) {
    return `M ${abs[0].x.toFixed(1)} ${abs[0].y.toFixed(1)} L ${abs[1].x.toFixed(1)} ${abs[1].y.toFixed(1)}`;
  }
  let d = `M ${abs[0].x.toFixed(1)} ${abs[0].y.toFixed(1)}`;
  for (let i = 1; i < abs.length - 1; i++) {
    const midX = (abs[i].x + abs[i + 1].x) / 2;
    const midY = (abs[i].y + abs[i + 1].y) / 2;
    d += ` Q ${abs[i].x.toFixed(1)} ${abs[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = abs[abs.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export function normalizeRawStroke(rawPoints, padding = 8) {
  // Smooth mouse jitter cleanly before storing
  const simplified = simplifyRDP(rawPoints, 2.2);
  const smoothed = chaikinSmooth(simplified, 2);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const pt of smoothed) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }

  const x = minX - padding;
  const y = minY - padding;
  const width = Math.max(24, maxX - minX + padding * 2);
  const height = Math.max(24, maxY - minY + padding * 2);

  const points = smoothed.map((pt) => ({
    nx: (pt.x - x) / width,
    ny: (pt.y - y) / height,
  }));

  return { x, y, width, height, points };
}

// Smoothly convert a mouse-drawn arrow stroke into { start, bends, end }
export function extractArrowCurveFromStroke(rawPoints) {
  if (!rawPoints || rawPoints.length < 2) {
    return null;
  }
  const start = rawPoints[0];
  const end = rawPoints[rawPoints.length - 1];
  const chordLen = Math.hypot(end.x - start.x, end.y - start.y);
  if (chordLen < 12) return null;

  // Lightly smooth raw mouse samples first, then simplify with moderate epsilon
  const smoothed = chaikinSmooth(rawPoints, 1);
  const eps = Math.max(10, Math.min(28, chordLen * 0.045));
  let simplified = simplifyRDP(smoothed, eps);

  // If user drew a gentle single arc that RDP collapsed to 2 points, preserve peak bend
  if (simplified.length === 2) {
    let maxD = 0;
    let maxPt = null;
    for (let i = 1; i < smoothed.length - 1; i++) {
      const d = perpendicularDistance(smoothed[i], start, end);
      if (d > maxD) {
        maxD = d;
        maxPt = smoothed[i];
      }
    }
    if (maxPt && maxD > 12) {
      simplified = [start, maxPt, end];
    }
  }

  // Cap interior bend points to at most 6 evenly distributed points so Catmull-Rom stays clean
  let bends = simplified.slice(1, -1);
  if (bends.length > 6) {
    const picked = [];
    for (let i = 0; i < 6; i++) {
      const idx = Math.round((i / 5) * (bends.length - 1));
      picked.push(bends[idx]);
    }
    bends = picked;
  }

  return { start, bends, end };
}

// Builds a smooth Catmull-Rom Bezier path and returns shaft path + arrowhead data
export function buildBendableArrowSvg(
  start,
  bends,
  end,
  headStyle = 'open',
  strokeWidth = 3
) {
  const pts = [start, ...(bends || []), end];
  let shaft = '';
  let angle = Math.atan2(end.y - start.y, end.x - start.x);
  const dist = Math.hypot(end.x - start.x, end.y - start.y);

  if (pts.length === 2) {
    shaft = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  } else {
    shaft = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    let lastControl = pts[0];

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      shaft += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      lastControl = { x: cp2x, y: cp2y };
    }

    const dx = end.x - lastControl.x;
    const dy = end.y - lastControl.y;
    if (Math.hypot(dx, dy) > 0.5) {
      angle = Math.atan2(dy, dx);
    } else if (pts.length >= 2) {
      const prev = pts[pts.length - 2];
      angle = Math.atan2(end.y - prev.y, end.x - prev.x);
    }
  }

  const headLen = Math.min(20, Math.max(11, (pts.length === 2 ? dist * 0.22 : 15) + strokeWidth * 0.6));
  const ax1 = end.x - headLen * Math.cos(angle - Math.PI / 6);
  const ay1 = end.y - headLen * Math.sin(angle - Math.PI / 6);
  const ax2 = end.x - headLen * Math.cos(angle + Math.PI / 6);
  const ay2 = end.y - headLen * Math.sin(angle + Math.PI / 6);

  if (headStyle === 'filled') {
    return {
      shaft,
      headPath: `M ${ax1.toFixed(1)} ${ay1.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)} L ${ax2.toFixed(1)} ${ay2.toFixed(1)} Z`,
      headType: 'filled',
    };
  }

  if (headStyle === 'hollow') {
    return {
      shaft,
      headPath: `M ${ax1.toFixed(1)} ${ay1.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)} L ${ax2.toFixed(1)} ${ay2.toFixed(1)} Z`,
      headType: 'hollow',
    };
  }

  if (headStyle === 'circle') {
    return {
      shaft,
      headPath: '',
      headType: 'circle',
      circle: {
        cx: end.x,
        cy: end.y,
        r: Math.max(4.5, strokeWidth * 1.65),
      },
    };
  }

  if (headStyle === 'diamond') {
    const dLen = headLen * 0.72;
    const backX = end.x - dLen * 1.55 * Math.cos(angle);
    const backY = end.y - dLen * 1.55 * Math.sin(angle);
    const midX = (end.x + backX) / 2;
    const midY = (end.y + backY) / 2;
    const side = dLen * 0.52;
    const px1 = midX + side * Math.cos(angle + Math.PI / 2);
    const py1 = midY + side * Math.sin(angle + Math.PI / 2);
    const px2 = midX - side * Math.cos(angle + Math.PI / 2);
    const py2 = midY - side * Math.sin(angle + Math.PI / 2);
    return {
      shaft,
      headPath: `M ${end.x.toFixed(1)} ${end.y.toFixed(1)} L ${px1.toFixed(1)} ${py1.toFixed(1)} L ${backX.toFixed(1)} ${backY.toFixed(1)} L ${px2.toFixed(1)} ${py2.toFixed(1)} Z`,
      headType: 'filled',
    };
  }

  if (headStyle === 'bar') {
    const barHalf = headLen * 0.55;
    const bx1 = end.x + barHalf * Math.cos(angle + Math.PI / 2);
    const by1 = end.y + barHalf * Math.sin(angle + Math.PI / 2);
    const bx2 = end.x - barHalf * Math.cos(angle + Math.PI / 2);
    const by2 = end.y - barHalf * Math.sin(angle + Math.PI / 2);
    return {
      shaft,
      headPath: `M ${bx1.toFixed(1)} ${by1.toFixed(1)} L ${bx2.toFixed(1)} ${by2.toFixed(1)}`,
      headType: 'stroke',
    };
  }

  // Default: 'open' chevron
  return {
    shaft,
    headPath: `M ${ax1.toFixed(1)} ${ay1.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)} L ${ax2.toFixed(1)} ${ay2.toFixed(1)}`,
    headType: 'stroke',
  };
}

const ANCHOR_NORMALS = {
  n: { dx: 0, dy: -1 },
  e: { dx: 1, dy: 0 },
  s: { dx: 0, dy: 1 },
  w: { dx: -1, dy: 0 },
};

export function getShapeAnchorWorld(item, anchor = 'e') {
  const cx = item.x + item.width / 2;
  const cy = item.y + item.height / 2;
  let lx = item.width / 2;
  let ly = 0;

  if (anchor === 'n') {
    lx = 0;
    ly = -item.height / 2;
  } else if (anchor === 's') {
    lx = 0;
    ly = item.height / 2;
  } else if (anchor === 'w') {
    lx = -item.width / 2;
    ly = 0;
  }

  const rad = ((item.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return {
    x: cx + lx * cos - ly * sin,
    y: cy + lx * sin + ly * cos,
  };
}

export function findNearestShapeAnchor(item, worldX, worldY) {
  let best = 'e';
  let bestDist = Infinity;
  for (const anchor of ['n', 'e', 's', 'w']) {
    const pt = getShapeAnchorWorld(item, anchor);
    const d = Math.hypot(worldX - pt.x, worldY - pt.y);
    if (d < bestDist) {
      bestDist = d;
      best = anchor;
    }
  }
  return best;
}

export function computeFlowchartArrowPatch(fromItem, fromAnchor, toItem, toAnchor) {
  const start = getShapeAnchorWorld(fromItem, fromAnchor);
  const end = getShapeAnchorWorld(toItem, toAnchor);

  const n1 = ANCHOR_NORMALS[fromAnchor] || { dx: 1, dy: 0 };
  const n2 = ANCHOR_NORMALS[toAnchor] || { dx: -1, dy: 0 };
  const dist = Math.hypot(end.x - start.x, end.y - start.y);
  const offset = clamp(dist * 0.28, 22, 95);

  const cp1 = { x: start.x + n1.dx * offset, y: start.y + n1.dy * offset };
  const cp2 = { x: end.x + n2.dx * offset, y: end.y + n2.dy * offset };
  const bends = dist > 36 ? [cp1, cp2] : [];

  const allPts = [start, ...bends, end];
  const pad = 18;
  const minX = Math.min(...allPts.map((p) => p.x)) - pad;
  const minY = Math.min(...allPts.map((p) => p.y)) - pad;
  const maxX = Math.max(...allPts.map((p) => p.x)) + pad;
  const maxY = Math.max(...allPts.map((p) => p.y)) + pad;
  const width = Math.max(36, maxX - minX);
  const height = Math.max(36, maxY - minY);

  return {
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.round(width),
    height: Math.round(height),
    sx: (start.x - minX) / width,
    sy: (start.y - minY) / height,
    ex: (end.x - minX) / width,
    ey: (end.y - minY) / height,
    bends: bends.map((b) => ({
      nx: (b.x - minX) / width,
      ny: (b.y - minY) / height,
    })),
  };
}

export const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024;

export function sanitizeSafeWebUrl(rawUrl) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed || trimmed.length > 2048 || /[\r\n\0]/.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

const SAFE_RASTER_DATA_IMAGE_RE =
  /^data:image\/(png|jpe?g|webp|gif|bmp|x-icon|vnd\.microsoft\.icon|avif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_STUDIO_ASSET_RE = /^\/src\/assets\/[A-Za-z0-9/_.-]+$/;

export function sanitizeSafeImageSrc(rawSrc) {
  const trimmed = typeof rawSrc === 'string' ? rawSrc.trim() : '';
  if (!trimmed || /[\r\n\0"']/.test(trimmed)) return '';
  if (SAFE_STUDIO_ASSET_RE.test(trimmed) && !trimmed.includes('..')) {
    return trimmed;
  }
  if (SAFE_RASTER_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }
  return sanitizeSafeWebUrl(trimmed);
}

export function sanitizeCssColor(val, fallback = '') {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  if (trimmed === 'transparent') return 'transparent';
  if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(trimmed)) {
    return trimmed.length <= 7 ? trimmed.toUpperCase() : trimmed;
  }
  if (
    /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return fallback;
}

export function sanitizeFontFamily(name) {
  if (typeof name !== 'string') return '';
  const cleaned = name.replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 64);
  return cleaned;
}

export function extractDomainLabel(url) {
  if (!url) return undefined;
  if (url.startsWith('data:') || url.startsWith('blob:')) return 'Local file';
  if (url.startsWith('/')) return 'Studio library';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return undefined;
  }
}

export function normalizeWebUrl(rawUrl) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return sanitizeSafeWebUrl(trimmed);
  }
  return sanitizeSafeWebUrl(`https://${trimmed}`);
}

export function getFaviconUrl(url) {
  const safe = sanitizeSafeWebUrl(url);
  if (!safe) return null;
  const domain = extractDomainLabel(safe);
  if (!domain || domain === 'Local file' || domain === 'Studio library') return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

export function isItemCenterInsideSection(item, section) {
  if (!item || !section || item.id === section.id || item.type === 'section') return false;
  const cx = item.x + item.width / 2;
  const cy = item.y + item.height / 2;
  return (
    cx >= section.x &&
    cx <= section.x + section.width &&
    cy >= section.y &&
    cy <= section.y + section.height
  );
}

export function findContainingSection(item, items) {
  if (!item || item.type === 'section' || item.hidden) return null;
  const sections = [...(items || [])]
    .filter((it) => it.type === 'section' && !it.hidden && it.id !== item.id)
    .sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0));

  for (const sec of sections) {
    if (isItemCenterInsideSection(item, sec)) {
      return sec;
    }
  }
  return null;
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function probeImageSize(src) {
  return new Promise((resolve) => {
    const safeSrc = sanitizeSafeImageSrc(src);
    if (!safeSrc) {
      resolve({ width: 280, height: 210 });
      return;
    }
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const natW = img.naturalWidth || 320;
      const natH = img.naturalHeight || 240;
      const maxDim = 340;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      resolve({
        width: Math.max(140, Math.round(natW * scale)),
        height: Math.max(110, Math.round(natH * scale)),
      });
    };
    img.onerror = () => resolve({ width: 280, height: 210 });
    img.src = safeSrc;
  });
}

const ALLOWED_RASTER_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/avif',
]);
const ALLOWED_RASTER_IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|ico|avif)$/i;

export function isAllowedRasterImageFile(file) {
  if (!file) return false;
  if (typeof file.size === 'number' && (file.size <= 0 || file.size > MAX_IMAGE_FILE_BYTES)) {
    return false;
  }
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').trim().toLowerCase();
  if (type === 'image/svg+xml' || /\.svgz?$/i.test(name)) {
    return false;
  }
  const hasAllowedMime = ALLOWED_RASTER_IMAGE_MIMES.has(type);
  const hasAllowedExt = ALLOWED_RASTER_IMAGE_EXT_RE.test(name);
  if (name && name.includes('.')) {
    return hasAllowedExt && (!type || hasAllowedMime);
  }
  return hasAllowedMime;
}

export async function parseDroppedImages(dt) {
  const results = [];

  if (dt.files && dt.files.length > 0) {
    for (const file of Array.from(dt.files)) {
      if (isAllowedRasterImageFile(file)) {
        try {
          const dataUrl = await readFileAsDataUrl(file);
          const safeDataUrl = sanitizeSafeImageSrc(dataUrl);
          if (!safeDataUrl) continue;
          results.push({
            src: safeDataUrl,
            name: file.name.replace(/\.[^/.]+$/, '').slice(0, 36) || 'Uploaded Image',
            sourceDomain: 'Local file',
          });
        } catch {
          // ignore
        }
      }
    }
  }
  if (results.length > 0) return results;

  const html = dt.getData('text/html');
  if (html) {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const img = doc.querySelector('img');
      if (img) {
        let rawSrc = img.getAttribute('src') || '';
        if (!rawSrc && img.getAttribute('srcset')) {
          rawSrc = img.getAttribute('srcset').split(',')[0].trim().split(/\s+/)[0] || '';
        }
        const safeSrc = sanitizeSafeImageSrc(rawSrc);
        if (safeSrc) {
          const domain = extractDomainLabel(safeSrc);
          const alt = (img.getAttribute('alt') || '').trim();
          results.push({
            src: safeSrc,
            name: alt ? alt.slice(0, 36) : domain ? `Clip from ${domain}` : 'Web Image',
            sourceDomain: domain,
          });
          return results;
        }
      }
    } catch {
      // fallback
    }
  }

  const uriList = dt.getData('text/uri-list') || dt.getData('text/plain');
  if (uriList) {
    const lines = uriList
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));

    for (const line of lines) {
      const safeLine = sanitizeSafeImageSrc(line);
      if (safeLine) {
        const domain = extractDomainLabel(safeLine);
        results.push({
          src: safeLine,
          name: domain ? `Clip from ${domain}` : 'Web Image',
          sourceDomain: domain,
        });
      }
    }
  }

  return results;
}
