import { clamp } from './canvasHelpers';

export function hexToRgb(hex) {
  const clean = (hex || '#1C1B18').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 28, g: 27, b: 24 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r, g, b) {
  const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb(h, s, l) {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  const hue2rgb = (t) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };

  return {
    r: Math.round(hue2rgb(hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(hn) * 255),
    b: Math.round(hue2rgb(hn - 1 / 3) * 255),
  };
}

export function hslToHex(h, s, l) {
  const { r, g, b } = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

export function rgbToCmyk(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);
  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100),
  };
}

export function formatColorDisplay(hex, format = 'HEX') {
  const cleanHex = (hex || '#1C1B18').toUpperCase();
  const { r, g, b } = hexToRgb(cleanHex);
  if (format === 'RGB') return `rgb(${r}, ${g}, ${b})`;
  if (format === 'HSL') {
    const { h, s, l } = rgbToHsl(r, g, b);
    return `hsl(${h}°, ${s}%, ${l}%)`;
  }
  if (format === 'CMYK') {
    const { c, m, y, k } = rgbToCmyk(r, g, b);
    return `cmyk(${c}, ${m}, ${y}, ${k})`;
  }
  return cleanHex;
}

export function mixHexColors(hexA, hexB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  // Smooth gamma-aware RGB blend for rich pigment-like midpoints
  const mixChannel = (c1, c2) =>
    Math.sqrt((c1 * c1 + c2 * c2) / 2);
  return rgbToHex(
    mixChannel(a.r, b.r),
    mixChannel(a.g, b.g),
    mixChannel(a.b, b.b)
  );
}

export function generateHarmonyColors(hex, harmonyType) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const sat = Math.max(25, s);
  const light = clamp(l, 22, 78);

  if (harmonyType === 'complementary') {
    return [hslToHex(h + 180, sat, light)];
  }
  if (harmonyType === 'split-complementary') {
    return [
      hslToHex(h + 150, sat, light),
      hslToHex(h + 210, sat, light),
    ];
  }
  if (harmonyType === 'analogous') {
    return [
      hslToHex(h - 30, sat, light),
      hslToHex(h + 30, sat, light),
    ];
  }
  if (harmonyType === 'triadic') {
    return [
      hslToHex(h + 120, sat, light),
      hslToHex(h + 240, sat, light),
    ];
  }
  if (harmonyType === 'tetradic') {
    return [
      hslToHex(h + 60, sat, light),
      hslToHex(h + 180, sat, light),
      hslToHex(h + 240, sat, light),
    ];
  }
  if (harmonyType === 'square') {
    return [
      hslToHex(h + 90, sat, light),
      hslToHex(h + 180, sat, light),
      hslToHex(h + 270, sat, light),
    ];
  }
  return [];
}

export function generateTonesAndShades(hex) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  return [
    hslToHex(h, Math.max(12, s * 0.7), clamp(l + 28, 12, 92)), // light tint
    hslToHex(h, Math.max(12, s * 0.85), clamp(l + 14, 12, 86)), // soft tint
    hslToHex(h, Math.max(10, s * 0.45), l), // muted tone
    hslToHex(h, s, clamp(l - 16, 10, 82)), // shade
    hslToHex(h, Math.min(100, s * 1.05), clamp(l - 30, 8, 70)), // deep shade
  ];
}
