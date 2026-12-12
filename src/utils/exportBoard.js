import { HANDWRITING_FONTS } from '../data/starterSpread';
import {
  buildBendableArrowSvg,
  createSmoothPath,
  DOT_GRID_SIZE,
  extractDomainLabel,
  getPatternColorForBg,
  isColorDark,
  sanitizeFontFamily,
  sanitizeSafeImageSrc,
} from './canvasHelpers';
import { formatColorDisplay } from './colorUtils';
import { ensureFontRegistered } from './fontLoader';
import { getShapeSvgPath } from './shapePaths';
import { normalizeBoardData } from './storage';

const MAX_IMPORT_JSON_CHARS = 25 * 1024 * 1024;

function sanitizeFilename(name) {
  return (
    (name || 'dotnote-board')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'dotnote-board'
  );
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Exports the active mood board state as a portable .json file.
 */
export function exportBoardToJson(board) {
  const payload = {
    app: 'dotnote',
    version: 1,
    exportedAt: new Date().toISOString(),
    board,
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const filename = `${sanitizeFilename(board?.title)}.dotnote.json`;
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Parses and validates an imported .json mood board file.
 * Throws a human-readable Error on malformed or incompatible JSON.
 */
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function parseImportedBoardJson(rawText) {
  if (typeof rawText !== 'string' || rawText.length > MAX_IMPORT_JSON_CHARS) {
    throw new Error('Board JSON file is too large (max 25 MB).');
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText, (key, value) =>
      FORBIDDEN_JSON_KEYS.has(key) ? undefined : value
    );
  } catch {
    throw new Error('Invalid JSON syntax — the file may be corrupted.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Unrecognized file format.');
  }

  let candidate = null;
  if (parsed.board && typeof parsed.board === 'object') {
    candidate = parsed.board;
  } else if (Array.isArray(parsed.boards) && parsed.boards.length > 0) {
    candidate = parsed.boards[0];
  } else if (Array.isArray(parsed.items)) {
    candidate = parsed;
  }

  if (!candidate || !Array.isArray(candidate.items)) {
    throw new Error('This JSON file does not contain a valid dotnote board.');
  }

  const normalized = normalizeBoardData(candidate, { generateNewId: true });
  if (!normalized) {
    throw new Error('Failed to normalize board items.');
  }

  return normalized;
}

function resolveFontCss(fontId) {
  if (!fontId) return '"Caveat", cursive';
  const found = HANDWRITING_FONTS.find((f) => f.id === fontId);
  if (found) return found.css;
  const clean = sanitizeFontFamily(fontId);
  return clean ? `"${clean}", sans-serif` : '"Caveat", cursive';
}

function resolveInkColor(color, paperIsDark) {
  if (paperIsDark && color === '#1C1B18') return '#F4F4F5';
  return color || (paperIsDark ? '#F4F4F5' : '#1C1B18');
}

function loadCorsSafeImage(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve({ img: null, blocked: false });
      return;
    }
    const img = new Image();
    const isRemote = src.startsWith('http://') || src.startsWith('https://');
    if (isRemote) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve({ img, blocked: false });
    img.onerror = () => resolve({ img: null, blocked: isRemote });
    img.src = src;
  });
}

function toTwemojiCodePoint(emoji) {
  const cps = [];
  for (const ch of emoji || '') {
    const cp = ch.codePointAt(0);
    if (cp && cp !== 0xfe0f) {
      cps.push(cp.toString(16));
    }
  }
  return cps.join('-');
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  ctx.lineTo(x + cr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
  ctx.lineTo(x, y + cr);
  ctx.quadraticCurveTo(x, y, x + cr, y);
  ctx.closePath();
}

function drawCoverImage(ctx, img, dx, dy, dw, dh) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  if (!iw || !ih) return;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawContainImage(ctx, img, dx, dy, dw, dh) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  if (!iw || !ih) return;
  const scale = Math.min(dw / iw, dh / ih);
  const rw = iw * scale;
  const rh = ih * scale;
  ctx.drawImage(img, dx + (dw - rw) / 2, dy + (dh - rh) / 2, rw, rh);
}

function wrapTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/(\s+)/);
    let curr = '';
    for (const part of words) {
      const test = curr + part;
      if (ctx.measureText(test).width > maxWidth && curr.trim()) {
        lines.push(curr.trimEnd());
        curr = part.trimStart();
      } else {
        curr = test;
      }
    }
    if (curr) lines.push(curr.trimEnd());
  }
  return lines;
}

function drawMountDecoration(ctx, mount, w, h) {
  if (!mount || mount === 'none') return;
  ctx.save();
  if (mount === 'washi') {
    ctx.translate(w / 2, -2);
    ctx.rotate((-2 * Math.PI) / 180);
    ctx.fillStyle = 'rgba(219, 234, 254, 0.85)';
    ctx.fillRect(-48, -12, 96, 24);
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.22)';
    ctx.lineWidth = 3;
    for (let x = -44; x < 48; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, -12);
      ctx.lineTo(x + 12, 12);
      ctx.stroke();
    }
  } else if (mount === 'masking') {
    const drawStrip = (cx, cy, deg) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.fillStyle = 'rgba(229, 214, 180, 0.9)';
      ctx.fillRect(-26, -9, 52, 18);
      ctx.restore();
    };
    drawStrip(8, 2, -35);
    drawStrip(w - 8, 2, 35);
  } else if (mount === 'corners') {
    ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
    const c = 20;
    // TL
    ctx.beginPath();
    ctx.moveTo(-3, -3);
    ctx.lineTo(c, -3);
    ctx.lineTo(-3, c);
    ctx.closePath();
    ctx.fill();
    // TR
    ctx.beginPath();
    ctx.moveTo(w + 3, -3);
    ctx.lineTo(w - c, -3);
    ctx.lineTo(w + 3, c);
    ctx.closePath();
    ctx.fill();
    // BL
    ctx.beginPath();
    ctx.moveTo(-3, h + 3);
    ctx.lineTo(c, h + 3);
    ctx.lineTo(-3, h - c);
    ctx.closePath();
    ctx.fill();
    // BR
    ctx.beginPath();
    ctx.moveTo(w + 3, h + 3);
    ctx.lineTo(w - c, h + 3);
    ctx.lineTo(w + 3, h - c);
    ctx.closePath();
    ctx.fill();
  } else if (mount === 'pin') {
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.arc(w / 2, -2, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 228, 230, 0.8)';
    ctx.beginPath();
    ctx.arc(w / 2 - 2.5, -4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (mount === 'clip') {
    ctx.strokeStyle = '#71717A';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    drawRoundedRectPath(ctx, w - 34, -14, 16, 40, 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawNotebookBackground(ctx, width, height, originX, originY, board) {
  const bgColor = board.bgColor || '#FAF9F5';
  const pattern = board.bgPattern || 'dots';
  const spacing = board.patternSize || DOT_GRID_SIZE;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  if (pattern === 'blank') return;

  const lineColor = getPatternColorForBg(bgColor, pattern);
  const startX = ((-originX % spacing) + spacing) % spacing;
  const startY = ((-originY % spacing) + spacing) % spacing;

  if (pattern === 'dots') {
    ctx.fillStyle = lineColor;
    for (let x = startX; x <= width; x += spacing) {
      for (let y = startY; y <= height; y += spacing) {
        ctx.beginPath();
        ctx.arc(x, y, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'grid') {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= width; x += spacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = startY; y <= height; y += spacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  } else if (pattern === 'lined') {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = startY; y <= height; y += spacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  } else if (pattern === 'plus') {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = startX; x <= width; x += spacing) {
      for (let y = startY; y <= height; y += spacing) {
        ctx.moveTo(x - 3.5, y);
        ctx.lineTo(x + 3.5, y);
        ctx.moveTo(x, y - 3.5);
        ctx.lineTo(x, y + 3.5);
      }
    }
    ctx.stroke();
  }
}

/**
 * Renders the active mood board natively onto an offscreen high-DPI Canvas
 * and downloads an optimal PNG (lossless), WebP, or JPEG image.
 */
export async function exportBoardToImage(
  board,
  { format = 'png', scale = 2 } = {}
) {
  await Promise.all(
    (board.items || [])
      .filter((it) => it.fontFamily && it.fontDataUrl)
      .map((it) => ensureFontRegistered(it.fontFamily, it.fontDataUrl))
  );

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed even if webfont promise rejects
    }
  }

  const visibleItems = [...(board.items || [])]
    .filter((it) => !it.hidden)
    .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  let minX = 0;
  let minY = 0;
  let maxX = 1200;
  let maxY = 800;

  if (visibleItems.length > 0) {
    minX = Infinity;
    minY = Infinity;
    maxX = -Infinity;
    maxY = -Infinity;
    for (const it of visibleItems) {
      const pad = it.type === 'image' && it.showCaption ? 34 : 18;
      minX = Math.min(minX, it.x - pad);
      minY = Math.min(minY, it.y - pad);
      maxX = Math.max(maxX, it.x + it.width + pad);
      maxY = Math.max(maxY, it.y + it.height + pad);
    }
  }

  const margin = 72;
  const originX = minX - margin;
  const originY = minY - margin;
  const worldW = Math.max(480, Math.ceil(maxX - minX + margin * 2));
  const worldH = Math.max(360, Math.ceil(maxY - minY + margin * 2));

  // Clamp canvas resolution safely within browser memory limits while preferring 2x Retina DPI
  const maxDim = 4096;
  const effectiveScale = Math.min(scale, maxDim / Math.max(worldW, worldH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(worldW * effectiveScale);
  canvas.height = Math.round(worldH * effectiveScale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas rendering is not supported in this browser.');
  }

  ctx.scale(effectiveScale, effectiveScale);
  drawNotebookBackground(ctx, worldW, worldH, originX, originY, board);

  // Preload all referenced images & 2D emoji SVGs
  const assetUrls = new Set();
  for (const it of visibleItems) {
    if (it.type === 'image' && it.src) {
      const safe = sanitizeSafeImageSrc(it.src);
      if (safe) assetUrls.add(safe);
    }
    if (it.type === 'collage') {
      for (const s of it.slots || []) {
        if (s.src) {
          const safe = sanitizeSafeImageSrc(s.src);
          if (safe) assetUrls.add(safe);
        }
      }
    }
    if (it.type === 'emoji' && it.emoji) {
      const cp = toTwemojiCodePoint(it.emoji);
      if (cp) {
        assetUrls.add(
          `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${cp}.svg`
        );
      }
    }
  }

  const loadedAssets = new Map();
  let blockedCorsCount = 0;

  await Promise.all(
    Array.from(assetUrls).map(async (src) => {
      const res = await loadCorsSafeImage(src);
      if (res.img) {
        loadedAssets.set(src, res.img);
      } else if (res.blocked && !src.includes('cdn.jsdelivr.net')) {
        blockedCorsCount += 1;
      }
    })
  );

  const paperIsDark = isColorDark(board.bgColor);

  for (const item of visibleItems) {
    ctx.save();
    const localX = item.x - originX;
    const localY = item.y - originY;
    const cx = localX + item.width / 2;
    const cy = localY + item.height / 2;

    ctx.translate(cx, cy);
    if (item.rotation) {
      ctx.rotate((item.rotation * Math.PI) / 180);
    }
    ctx.translate(-item.width / 2, -item.height / 2);

    const w = item.width;
    const h = item.height;

    if (item.type === 'image') {
      const isPolaroid = item.frame === 'polaroid';
      const isArchival = item.frame === 'archival';
      const isCutout = item.frame === 'cutout';

      const loaded = loadedAssets.get(item.src);
      const isRawPng =
        !isPolaroid &&
        !isArchival &&
        !isCutout &&
        (item.sourceDomain === 'Size Test' || item.src?.startsWith('data:image/png'));

      if (isPolaroid || isArchival || (!isRawPng && !loaded)) {
        ctx.save();
        ctx.shadowColor = 'rgba(24, 24, 27, 0.14)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 7;
        ctx.fillStyle = isPolaroid || isArchival ? '#FFFFFF' : '#F4F4F5';
        drawRoundedRectPath(ctx, 0, 0, w, h, isCutout ? 16 : isPolaroid || isArchival ? 2 : 3);
        ctx.fill();
        ctx.restore();
      } else if (!isRawPng) {
        ctx.save();
        ctx.shadowColor = 'rgba(24, 24, 27, 0.14)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 7;
        ctx.fillStyle = 'rgba(0,0,0,0.01)';
        drawRoundedRectPath(ctx, 0, 0, w, h, isCutout ? 16 : 3);
        ctx.fill();
        ctx.restore();
      }

      const pad = isPolaroid ? 12 : isArchival ? 10 : 0;
      const bottomPad = isPolaroid ? 44 : pad;
      const imgX = pad;
      const imgY = pad;
      const imgW = Math.max(4, w - pad * 2);
      const imgH = Math.max(4, h - pad - bottomPad);

      ctx.save();
      drawRoundedRectPath(ctx, imgX, imgY, imgW, imgH, isCutout ? 14 : isRawPng ? 0 : 1);
      ctx.clip();

      if (loaded) {
        drawCoverImage(ctx, loaded, imgX, imgY, imgW, imgH);
      } else {
        ctx.fillStyle = '#F4F4F5';
        ctx.fillRect(imgX, imgY, imgW, imgH);
        ctx.fillStyle = '#71717A';
        ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          item.name || 'External Image',
          imgX + imgW / 2,
          imgY + imgH / 2
        );
      }
      ctx.restore();

      if (item.showCaption && item.caption) {
        ctx.save();
        ctx.font = `20px ${resolveFontCss(item.fontFamily || 'Caveat')}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (isPolaroid) {
          ctx.fillStyle = item.captionColor || '#1C1B18';
          ctx.fillText(item.caption, w / 2, h - 22, w - 24);
        } else {
          ctx.fillStyle = resolveInkColor(item.captionColor, paperIsDark);
          ctx.fillText(item.caption, w / 2, h + 16, w);
        }
        ctx.restore();
      }

      drawMountDecoration(ctx, item.mount, w, h);
    } else if (item.type === 'shape') {
      const pathStr = getShapeSvgPath(item.shapeKind || 'rectangle', w, h, 3);
      const path = new Path2D(pathStr);
      const fillCol = item.fillColor || 'transparent';
      const strokeCol = item.strokeColor || '#1C1B18';
      const strokeW = item.strokeWidth ?? 2;

      if (fillCol !== 'transparent') {
        ctx.save();
        ctx.globalAlpha = item.fillOpacity ?? 1;
        ctx.fillStyle = fillCol;
        ctx.fill(path);
        ctx.restore();
      }
      if (strokeW > 0 && strokeCol !== 'transparent') {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = strokeW;
        ctx.lineJoin = 'round';
        ctx.stroke(path);
      }
      if (item.text) {
        ctx.fillStyle = resolveInkColor(item.inkColor || strokeCol, paperIsDark);
        ctx.font = `600 16px ${resolveFontCss(item.fontFamily || 'Plus Jakarta Sans')}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lines = wrapTextLines(ctx, item.text, w - 24);
        const lh = 20;
        const startY = h / 2 - ((lines.length - 1) * lh) / 2;
        lines.forEach((line, idx) => {
          ctx.fillText(line, w / 2, startY + idx * lh);
        });
      }
    } else if (
      item.type === 'note' ||
      item.type === 'text' ||
      item.type === 'heading' ||
      item.type === 'list'
    ) {
      const backing = item.type === 'list' ? 'ivory' : item.backing || 'none';
      if (backing !== 'none') {
        ctx.save();
        ctx.shadowColor = 'rgba(28, 25, 23, 0.1)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 5;
        ctx.fillStyle =
          item.bgColor ||
          (backing === 'kraft'
            ? '#EFE4CE'
            : backing === 'ivory'
              ? '#FCF9EE'
              : '#FFFFFF');
        drawRoundedRectPath(ctx, 0, 0, w, h, 2);
        ctx.fill();
        ctx.restore();

        if (backing === 'ruled' && !item.bgColor) {
          ctx.strokeStyle = 'rgba(37, 99, 235, 0.14)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let ry = 28; ry < h; ry += 28) {
            ctx.moveTo(0, ry);
            ctx.lineTo(w, ry);
          }
          ctx.stroke();
        }
        if (backing === 'kraft') {
          drawMountDecoration(ctx, 'washi', w, h);
        }
      }

      const pad = backing === 'none' ? 6 : 16;
      const isHeading = item.type === 'heading';
      const pt = item.fontSizePt || (isHeading ? 28 : item.type === 'list' ? 17 : 18);
      const px = pt * 1.3333;
      const fontCss = resolveFontCss(
        item.fontFamily || (isHeading ? 'Plus Jakarta Sans' : 'Caveat')
      );

      ctx.fillStyle =
        backing === 'none' && !item.bgColor
          ? resolveInkColor(item.inkColor, paperIsDark)
          : item.inkColor || '#1C1B18';
      ctx.font = `${isHeading ? '700' : '400'} ${px}px ${fontCss}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      const sourceText =
        item.type === 'list'
          ? (item.text || '')
              .split('\n')
              .map((l) => `• ${l}`)
              .join('\n')
          : item.text || '';

      const lines = wrapTextLines(ctx, sourceText, Math.max(40, w - pad * 2));
      const lh = px * 1.24;
      lines.forEach((line, idx) => {
        const y = pad + idx * lh;
        if (y + lh <= h + 4) {
          ctx.fillText(line, pad, y);
        }
      });
    } else if (item.type === 'todo') {
      ctx.save();
      ctx.shadowColor = 'rgba(28, 25, 23, 0.09)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = item.bgColor || '#FCF9EE';
      drawRoundedRectPath(ctx, 0, 0, w, h, 2);
      ctx.fill();
      ctx.restore();

      const ink = item.inkColor || '#1C1B18';
      const todoFont = resolveFontCss(item.fontFamily || 'Caveat');
      ctx.fillStyle = ink;
      ctx.font = `700 20px ${todoFont}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(item.name || 'Checklist', 14, 12);

      ctx.strokeStyle = 'rgba(120, 53, 15, 0.12)';
      ctx.beginPath();
      ctx.moveTo(14, 38);
      ctx.lineTo(w - 14, 38);
      ctx.stroke();

      let ty = 46;
      for (const td of item.todos || []) {
        if (ty > h - 18) break;
        if (td.done) {
          ctx.fillStyle = '#2563EB';
          drawRoundedRectPath(ctx, 14, ty + 3, 15, 15, 3);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(17.5, ty + 10.5);
          ctx.lineTo(20.5, ty + 13.5);
          ctx.lineTo(26, ty + 7.5);
          ctx.stroke();
          ctx.fillStyle = '#A1A1AA';
        } else {
          ctx.strokeStyle = '#A1A1AA';
          ctx.lineWidth = 1.5;
          drawRoundedRectPath(ctx, 14, ty + 3, 15, 15, 3);
          ctx.stroke();
          ctx.fillStyle = ink;
        }
        ctx.font = `20px ${todoFont}`;
        ctx.fillText(td.text || '', 36, ty, w - 50);
        ty += 26;
      }
    } else if (item.type === 'comment') {
      ctx.save();
      ctx.shadowColor = 'rgba(24, 24, 27, 0.08)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = item.bgColor || 'rgba(239, 246, 255, 0.96)';
      drawRoundedRectPath(ctx, 0, 0, w, h, 10);
      ctx.fill();
      ctx.strokeStyle = '#BFDBFE';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#1D4ED8';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Margin Comment', 14, 12);

      ctx.fillStyle = item.inkColor || '#27272A';
      ctx.font = `14px ${resolveFontCss(item.fontFamily || 'Plus Jakarta Sans')}`;
      const lines = wrapTextLines(ctx, item.text || '', w - 28);
      lines.forEach((line, idx) => {
        const y = 34 + idx * 20;
        if (y + 18 <= h - 8) ctx.fillText(line, 14, y);
      });
    } else if (item.type === 'section') {
      const accent = item.bgColor || '#2563EB';
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = accent;
      drawRoundedRectPath(ctx, 0, 0, w, h, 14);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      drawRoundedRectPath(ctx, 0, 0, w, h, 14);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      const labelText = item.text || item.name || 'Section';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      const pillW = Math.min(w - 24, Math.max(72, ctx.measureText(labelText).width + 26));
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRectPath(ctx, 12, -14, pillW, 26, 8);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(24, -1, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#18181B';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, 34, -1, pillW - 42);
      ctx.restore();
    } else if (item.type === 'notebook') {
      const squareBg = item.bgColor || '#FCF9EE';
      const darkBg = isColorDark(squareBg);
      ctx.save();
      ctx.shadowColor = 'rgba(24, 24, 27, 0.12)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = squareBg;
      drawRoundedRectPath(ctx, 0, 0, w, h, 12);
      ctx.fill();
      ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.18)' : '#D4D4D8';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Simple open-book glyph centered above title
      const iconColor = darkBg ? '#93C5FD' : '#2563EB';
      const icX = w / 2;
      const icY = h * 0.4;
      ctx.save();
      ctx.strokeStyle = iconColor;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(icX, icY - 6);
      ctx.quadraticCurveTo(icX - 6, icY - 8, icX - 11, icY - 5);
      ctx.lineTo(icX - 11, icY + 8);
      ctx.quadraticCurveTo(icX - 6, icY + 5, icX, icY + 8);
      ctx.quadraticCurveTo(icX + 6, icY + 5, icX + 11, icY + 8);
      ctx.lineTo(icX + 11, icY - 5);
      ctx.quadraticCurveTo(icX + 6, icY - 8, icX, icY - 6);
      ctx.moveTo(icX, icY - 6);
      ctx.lineTo(icX, icY + 8);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = darkBg ? '#F4F4F5' : '#27272A';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        item.name || item.childBoard?.title || 'Sub-Notebook',
        w / 2,
        h * 0.68,
        w - 20
      );
    } else if (item.type === 'link') {
      ctx.save();
      ctx.shadowColor = 'rgba(24, 24, 27, 0.08)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = item.bgColor || '#FFFFFF';
      drawRoundedRectPath(ctx, 0, 0, w, h, 8);
      ctx.fill();
      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#EFF6FF';
      drawRoundedRectPath(ctx, 14, 14, 22, 22, 5);
      ctx.fill();
      ctx.fillStyle = '#2563EB';
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('↗', 25, 25);

      ctx.fillStyle = '#2563EB';
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        item.domain || extractDomainLabel(item.url) || item.url || '',
        44,
        25,
        w - 58
      );

      ctx.fillStyle = item.inkColor || '#18181B';
      ctx.font = `600 14px ${resolveFontCss(item.fontFamily || 'Plus Jakarta Sans')}`;
      ctx.textBaseline = 'top';
      const lines = wrapTextLines(ctx, item.title || item.url || '', w - 28).slice(0, 2);
      lines.forEach((l, i) => ctx.fillText(l, 14, 44 + i * 18, w - 28));

      ctx.fillStyle = '#52525B';
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Open link ↗', 14, h - 22);
    } else if (item.type === 'colorBox') {
      ctx.save();
      ctx.shadowColor = 'rgba(24, 24, 27, 0.1)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRectPath(ctx, 0, 0, w, h, 3);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = item.color || '#2563EB';
      ctx.fillRect(6, 6, w - 12, Math.max(20, h - 36));
      ctx.strokeStyle = 'rgba(0,0,0,0.06)';
      ctx.lineWidth = 1;
      ctx.strokeRect(6, 6, w - 12, Math.max(20, h - 36));

      ctx.fillStyle = '#27272A';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = formatColorDisplay(item.color, item.format || 'HEX');
      ctx.fillText(label, w / 2, h - 15, w - 12);
    } else if (item.type === 'fontBox') {
      ctx.save();
      ctx.shadowColor = 'rgba(24, 24, 27, 0.1)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRectPath(ctx, 0, 0, w, h, 3);
      ctx.fill();
      ctx.restore();

      const innerH = Math.max(40, h - 38);
      ctx.fillStyle = '#FAFAFA';
      drawRoundedRectPath(ctx, 6, 6, w - 12, innerH, 2);
      ctx.fill();
      ctx.strokeStyle = item.fontFamily ? 'rgba(228, 228, 231, 0.9)' : '#D4D4D8';
      ctx.lineWidth = 1;
      if (!item.fontFamily) ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      if (item.fontFamily) {
        const specimenFont = resolveFontCss(item.fontFamily);
        ctx.fillStyle = '#18181B';
        ctx.font = `36px ${specimenFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Aa Bb', w / 2, 6 + innerH * 0.44, w - 20);

        ctx.fillStyle = '#71717A';
        ctx.font = `13px ${specimenFont}`;
        ctx.fillText('Sample type', w / 2, 6 + innerH * 0.72, w - 20);
      } else {
        ctx.fillStyle = '#71717A';
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Font Card', w / 2, 6 + innerH / 2);
      }

      ctx.fillStyle = '#27272A';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = item.fontFamily
        ? `${item.fontName || 'Custom Font'}${item.formatExt ? ` · ${item.formatExt}` : ''}`
        : 'Empty Font Card';
      ctx.fillText(label, w / 2, h - 15, w - 12);
    } else if (item.type === 'collage') {
      if (item.layoutMode === 'overlap') {
        const sortedSlots = [...(item.slots || [])].sort(
          (a, b) => (a.rect?.z || 1) - (b.rect?.z || 1)
        );
        for (const slot of sortedSlots) {
          const r = slot.rect || {
            left: 0,
            top: 0,
            width: 50,
            height: 50,
            rotate: 0,
            z: 1,
            frame: 'raw',
          };
          const sx = (r.left / 100) * w;
          const sy = (r.top / 100) * h;
          const sw = (r.width / 100) * w;
          const sh = (r.height / 100) * h;
          const frameKind = r.frame || 'raw';
          const pad = frameKind === 'raw' ? 0 : 6;
          const bottomPad = frameKind === 'polaroid' ? 24 : pad;

          ctx.save();
          ctx.translate(sx + sw / 2, sy + sh / 2);
          if (r.rotate) {
            ctx.rotate((r.rotate * Math.PI) / 180);
          }
          ctx.translate(-sw / 2, -sh / 2);

          ctx.save();
          ctx.shadowColor = 'rgba(24, 24, 27, 0.14)';
          ctx.shadowBlur = 14;
          ctx.shadowOffsetY = 5;
          ctx.fillStyle = frameKind === 'raw' ? '#F4F4F5' : '#FFFFFF';
          drawRoundedRectPath(ctx, 0, 0, sw, sh, frameKind === 'raw' ? 3 : 2);
          ctx.fill();
          ctx.restore();

          const imgX = pad;
          const imgY = pad;
          const imgW = Math.max(12, sw - pad * 2);
          const imgH = Math.max(12, sh - pad - bottomPad);

          ctx.save();
          drawRoundedRectPath(ctx, imgX, imgY, imgW, imgH, 1);
          ctx.clip();
          const img = slot.src ? loadedAssets.get(slot.src) : null;
          if (!img) {
            ctx.fillStyle = '#F4F4F5';
            ctx.fillRect(imgX, imgY, imgW, imgH);
          }

          if (img) {
            if (slot.fitMode === 'fit') {
              drawContainImage(ctx, img, imgX, imgY, imgW, imgH);
            } else {
              drawCoverImage(ctx, img, imgX, imgY, imgW, imgH);
            }
          } else {
            ctx.strokeStyle = '#D4D4D8';
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(imgX + 1, imgY + 1, imgW - 2, imgH - 2);
          }
          ctx.restore();
          ctx.restore();
        }
      } else {
        const hasMat = Boolean(item.bgColor) || item.frame === 'archival';
        if (hasMat) {
          ctx.save();
          ctx.shadowColor = 'rgba(24, 24, 27, 0.12)';
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 6;
          ctx.fillStyle = item.bgColor || '#FFFFFF';
          drawRoundedRectPath(ctx, 0, 0, w, h, 3);
          ctx.fill();
          ctx.restore();
        }

        const pad = hasMat ? 8 : 0;
        const gap = item.gap ?? 6;
        const innerW = w - pad * 2;
        const innerH = h - pad * 2;
        const cellW = (innerW - gap * (item.cols - 1)) / item.cols;
        const cellH = (innerH - gap * (item.rows - 1)) / item.rows;

        for (const slot of item.slots || []) {
          const sx = pad + (slot.area.colStart - 1) * (cellW + gap);
          const sy = pad + (slot.area.rowStart - 1) * (cellH + gap);
          const sw = slot.area.colSpan * cellW + (slot.area.colSpan - 1) * gap;
          const sh = slot.area.rowSpan * cellH + (slot.area.rowSpan - 1) * gap;

          ctx.save();
          drawRoundedRectPath(ctx, sx, sy, sw, sh, 2);
          ctx.clip();
          const img = slot.src ? loadedAssets.get(slot.src) : null;
          if (!img) {
            ctx.fillStyle = '#F4F4F5';
            ctx.fillRect(sx, sy, sw, sh);
          }

          if (img) {
            if (slot.fitMode === 'fit') {
              drawContainImage(ctx, img, sx, sy, sw, sh);
            } else {
              drawCoverImage(ctx, img, sx, sy, sw, sh);
            }
          } else {
            ctx.strokeStyle = '#D4D4D8';
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(sx + 1, sy + 1, sw - 2, sh - 2);
          }
          ctx.restore();
        }
      }
    } else if (item.type === 'emoji') {
      const cp = toTwemojiCodePoint(item.emoji);
      const url = cp
        ? `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${cp}.svg`
        : '';
      const loadedEmoji = url ? loadedAssets.get(url) : null;
      if (loadedEmoji) {
        drawContainImage(ctx, loadedEmoji, 4, 4, w - 8, h - 8);
      } else {
        const fontSize = Math.max(24, Math.min(w, h) * 0.72);
        ctx.font = `${fontSize}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.emoji || '✨', w / 2, h / 2);
      }
    } else if (item.type === 'arrow') {
      const start = { x: (item.sx ?? 0.08) * w, y: (item.sy ?? 0.85) * h };
      const end = { x: (item.ex ?? 0.92) * w, y: (item.ey ?? 0.15) * h };
      const bends = (item.bends || []).map((b) => ({
        x: b.nx * w,
        y: b.ny * h,
      }));
      const strokeW = item.strokeWidth || 3;
      const headStyle = item.headStyle || 'open';
      const strokeStyle = item.strokeStyle || 'solid';

      const { shaft, headPath, headType, circle } = buildBendableArrowSvg(
        start,
        bends,
        end,
        headStyle,
        strokeW
      );
      const color = resolveInkColor(item.color, paperIsDark);
      const dashMap = {
        solid: [],
        dashed: [strokeW * 3.2, strokeW * 2.4],
        dotted: [1, strokeW * 2.3],
        dashdot: [strokeW * 3.8, strokeW * 1.8, strokeW * 0.6, strokeW * 1.8],
      };

      ctx.strokeStyle = color;
      ctx.lineWidth = strokeW;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash(dashMap[strokeStyle] || []);
      ctx.stroke(new Path2D(shaft));
      ctx.setLineDash([]);

      if (headType === 'circle' && circle) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(circle.cx, circle.cy, circle.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (headPath) {
        const hp = new Path2D(headPath);
        if (headType === 'filled') {
          ctx.fillStyle = color;
          ctx.fill(hp);
          ctx.stroke(hp);
        } else if (headType === 'hollow') {
          ctx.fillStyle = board.bgColor || '#FAF9F5';
          ctx.fill(hp);
          ctx.stroke(hp);
        } else {
          ctx.stroke(hp);
        }
      }
    } else if (item.type === 'stroke') {
      const d = createSmoothPath(item.points, w, h);
      if (d) {
        const color =
          item.mode === 'pen'
            ? resolveInkColor(item.color, paperIsDark)
            : item.color;
        ctx.strokeStyle = color;
        ctx.lineWidth = item.strokeWidth || 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = item.mode === 'highlighter' ? 0.42 : 0.94;
        if (item.mode === 'highlighter' && !paperIsDark) {
          ctx.globalCompositeOperation = 'multiply';
        }
        ctx.stroke(new Path2D(d));
      }
    }

    if (item.linkUrl && item.type !== 'link') {
      const dom = extractDomainLabel(item.linkUrl) || 'Link';
      const label = `${dom} ↗`;
      ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
      const chipW = Math.min(w - 16, ctx.measureText(label).width + 14);
      const chipX = w - chipW - 8;
      const chipY = h - 24;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      drawRoundedRectPath(ctx, chipX, chipY, chipW, 18, 5);
      ctx.fill();
      ctx.strokeStyle = '#E4E4E7';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#2563EB';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, chipX + 7, chipY + 9, chipW - 10);
      ctx.restore();
    }

    ctx.restore();
  }

  const formatMap = {
    png: { mime: 'image/png', ext: 'png', quality: undefined },
    webp: { mime: 'image/webp', ext: 'webp', quality: 0.94 },
    jpeg: { mime: 'image/jpeg', ext: 'jpg', quality: 0.95 },
  };
  const chosen = formatMap[format] || formatMap.png;

  const blob = await new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Canvas image encoding returned empty data.'));
        },
        chosen.mime,
        chosen.quality
      );
    } catch (err) {
      reject(err);
    }
  });

  const filename = `${sanitizeFilename(board?.title)}.${chosen.ext}`;
  triggerBlobDownload(blob, filename);

  return { ok: true, filename, blockedCorsCount, format: chosen.ext };
}
