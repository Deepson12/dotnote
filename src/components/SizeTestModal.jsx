import React, { useRef, useState } from 'react';
import {
  Check,
  Globe,
  RotateCcw,
  Smartphone,
  Sparkles,
  X,
  Youtube,
  ZoomIn,
} from 'lucide-react';
import { sanitizeSafeImageSrc } from '../utils/canvasHelpers';

const PRESET_SPECS = {
  favicon: [
    {
      key: 'favicon-16',
      label: 'Favicon 16×16',
      boardW: 16,
      boardH: 16,
      exportW: 16,
      exportH: 16,
      shape: 'square',
    },
    {
      key: 'favicon-32',
      label: 'Favicon 32×32',
      boardW: 32,
      boardH: 32,
      exportW: 32,
      exportH: 32,
      shape: 'rounded-sm',
    },
  ],
  appIcon: [
    {
      key: 'app-icon-64',
      label: 'App Icon 64×64',
      boardW: 64,
      boardH: 64,
      exportW: 128,
      exportH: 128,
      shape: 'squircle',
    },
  ],
  avatar: [
    {
      key: 'avatar-80',
      label: 'Avatar 80×80',
      boardW: 80,
      boardH: 80,
      exportW: 160,
      exportH: 160,
      shape: 'circle',
    },
    {
      key: 'avatar-40',
      label: 'Avatar 40×40',
      boardW: 40,
      boardH: 40,
      exportW: 80,
      exportH: 80,
      shape: 'circle',
    },
  ],
  ogBanner: [
    {
      key: 'og-16-9',
      label: 'OG Banner 16:9',
      boardW: 320,
      boardH: 180,
      exportW: 960,
      exportH: 540,
      shape: 'rect',
    },
  ],
};

function loadCorsImage(src) {
  return new Promise((resolve) => {
    const safeSrc = sanitizeSafeImageSrc(src);
    if (!safeSrc) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (safeSrc.startsWith('http://') || safeSrc.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = safeSrc;
  });
}

function drawCroppedDataUrl(img, spec, zoom, panX, panY) {
  if (!img) return null;
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return null;

  const { exportW, exportH, shape } = spec;
  const canvas = document.createElement('canvas');
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const targetRatio = exportW / exportH;
  const imgRatio = natW / natH;

  let baseW;
  let baseH;
  if (imgRatio > targetRatio) {
    baseH = natH;
    baseW = natH * targetRatio;
  } else {
    baseW = natW;
    baseH = natW / targetRatio;
  }

  const cropW = baseW / Math.max(1, zoom);
  const cropH = baseH / Math.max(1, zoom);
  const sx = Math.max(0, Math.min(natW - cropW, (natW - cropW) * (panX / 100)));
  const sy = Math.max(0, Math.min(natH - cropH, (natH - cropH) * (panY / 100)));

  ctx.save();
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(exportW / 2, exportH / 2, Math.min(exportW, exportH) / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else if (shape === 'squircle') {
    const r = Math.round(Math.min(exportW, exportH) * 0.234);
    ctx.beginPath();
    ctx.roundRect(0, 0, exportW, exportH, r);
    ctx.closePath();
    ctx.clip();
  } else if (shape === 'rounded-sm') {
    const r = Math.max(2, Math.round(Math.min(exportW, exportH) * 0.125));
    ctx.beginPath();
    ctx.roundRect(0, 0, exportW, exportH, r);
    ctx.closePath();
    ctx.clip();
  }

  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, exportW, exportH);
  ctx.restore();

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function SizeTestModal({ item, onClose, onGenerateAssets }) {
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(50);
  const [panY, setPanY] = useState(50);
  const [generatingKey, setGeneratingKey] = useState(null);
  const [recentlyAdded, setRecentlyAdded] = useState({});
  const dragRef = useRef(null);

  if (!item || item.type !== 'image') return null;

  // Compute CSS transform centered cleanly so panX/panY shift focal point smoothly at any zoom
  const offsetX = (50 - panX) * ((zoom - 1) / zoom) * 0.85;
  const offsetY = (50 - panY) * ((zoom - 1) / zoom) * 0.85;

  const imgStyle = {
    objectPosition: `${panX}% ${panY}%`,
    transform: `scale(${zoom}) translate(${offsetX}%, ${offsetY}%)`,
    transformOrigin: `${panX}% ${panY}%`,
  };

  const resetCrop = () => {
    setZoom(1);
    setPanX(50);
    setPanY(50);
  };

  const handlePreviewPointerDown = (e) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPanX: panX,
      origPanY: panY,
    };
  };

  const handlePreviewPointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPanX(
      Math.max(0, Math.min(100, Math.round(dragRef.current.origPanX - dx * 0.45)))
    );
    setPanY(
      Math.max(0, Math.min(100, Math.round(dragRef.current.origPanY - dy * 0.45)))
    );
  };

  const handlePreviewPointerUp = () => {
    dragRef.current = null;
  };

  const displayName = item.caption || item.name || 'Design Asset';
  const safeSrc = sanitizeSafeImageSrc(item.src);

  const triggerGenerate = async (groupKey, specs, closeAfter = false) => {
    if (!onGenerateAssets || generatingKey || !safeSrc) return;
    setGeneratingKey(groupKey);
    try {
      const loadedImg = await loadCorsImage(safeSrc);
      const assets = specs.map((spec) => {
        const croppedUrl = drawCroppedDataUrl(loadedImg, spec, zoom, panX, panY);
        return {
          name: `${displayName} (${spec.label})`,
          src: croppedUrl || safeSrc,
          width: spec.boardW,
          height: spec.boardH,
          sourceDomain: item.sourceDomain || 'Size Test',
        };
      });
      onGenerateAssets(item, assets);
      setRecentlyAdded((prev) => ({ ...prev, [groupKey]: true }));
      window.setTimeout(() => {
        setRecentlyAdded((prev) => ({ ...prev, [groupKey]: false }));
      }, 1500);
      if (closeAfter) {
        onClose();
      }
    } finally {
      setGeneratingKey(null);
    }
  };

  const allSpecs = [
    ...PRESET_SPECS.favicon,
    ...PRESET_SPECS.appIcon,
    ...PRESET_SPECS.avatar,
    ...PRESET_SPECS.ogBanner,
  ];

  const renderGenBtn = (groupKey, specs, label = 'Generate') => {
    const isAdded = Boolean(recentlyAdded[groupKey]);
    const isBusy = generatingKey === groupKey;
    return (
      <button
        type="button"
        disabled={Boolean(generatingKey)}
        onClick={() => void triggerGenerate(groupKey, specs, false)}
        title="Place this sized image onto your moodboard"
        className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
          isAdded
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-zinc-100 text-zinc-700 hover:bg-blue-50 hover:text-blue-700'
        }`}
      >
        {isAdded ? (
          <>
            <Check className="h-3 w-3" />
            <span>Added</span>
          </>
        ) : (
          <>
            <Sparkles className="h-3 w-3 text-blue-600" />
            <span>{isBusy ? 'Creating...' : label}</span>
          </>
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-3 sm:p-5 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Size &amp; Crop Test
            </h2>
            <p className="text-xs text-zinc-500">
              Inspect &ldquo;{displayName}&rdquo; across real-world UI sizes or
              generate them onto your board
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onGenerateAssets && (
              <button
                type="button"
                disabled={Boolean(generatingKey)}
                onClick={() => void triggerGenerate('all', allSpecs, true)}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {generatingKey === 'all' ? 'Generating...' : 'Generate All'}
                </span>
              </button>
            )}
            <button
              type="button"
              aria-label="Close size test"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 thin-scroll">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Interactive Zoom / Pan Adjuster */}
            <div className="lg:col-span-4 flex flex-col gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-800">
                  Focal Crop Adjuster
                </span>
                <button
                  type="button"
                  onClick={resetCrop}
                  className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div
                onPointerDown={handlePreviewPointerDown}
                onPointerMove={handlePreviewPointerMove}
                onPointerUp={handlePreviewPointerUp}
                onPointerCancel={handlePreviewPointerUp}
                className="relative aspect-square w-full overflow-hidden rounded-lg border border-zinc-200 bg-white cursor-grab active:cursor-grabbing touch-none select-none"
              >
                <img
                  src={safeSrc}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={imgStyle}
                  className="h-full w-full object-cover"
                />
                {/* Crosshair focal guide */}
                <div
                  aria-hidden="true"
                  style={{ left: `${panX}%`, top: `${panY}%` }}
                  className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ring-1 ring-blue-600/80"
                />
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="block">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-600">
                    <span className="flex items-center gap-1">
                      <ZoomIn className="h-3 w-3 text-blue-600" />
                      Zoom
                    </span>
                    <span className="font-[family-name:var(--font-mono)] tabular-nums text-zinc-800">
                      {Math.round(zoom * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={100}
                    max={300}
                    value={Math.round(zoom * 100)}
                    onChange={(e) => setZoom(Number(e.target.value) / 100)}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-600">
                    <span>Pan Horizontal</span>
                    <span className="font-[family-name:var(--font-mono)] tabular-nums text-zinc-800">
                      {panX}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={panX}
                    onChange={(e) => setPanX(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-600">
                    <span>Pan Vertical</span>
                    <span className="font-[family-name:var(--font-mono)] tabular-nums text-zinc-800">
                      {panY}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={panY}
                    onChange={(e) => setPanY(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Right: Simultaneous Real-World UI Contexts */}
            <div className="lg:col-span-8 space-y-4">
              {/* Row 1: Browser Favicons & Mobile App Icon */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Browser Favicon (16x16 & 32x32) */}
                <div className="rounded-xl border border-zinc-200 bg-white p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                      <Globe className="h-3.5 w-3.5 text-blue-600" />
                      <span>Browser Favicon</span>
                    </div>
                    {onGenerateAssets &&
                      renderGenBtn('favicon', PRESET_SPECS.favicon, 'Generate')}
                  </div>

                  {/* Browser Tab Simulation */}
                  <div className="rounded-lg border border-zinc-200 bg-zinc-100 px-2.5 pt-2 pb-0">
                    <div className="flex w-44 items-center gap-2 rounded-t-md border border-b-0 border-zinc-200 bg-white px-2.5 py-1.5">
                      <div className="h-4 w-4 shrink-0 overflow-hidden rounded-[2px] bg-zinc-100">
                        <img
                          src={safeSrc}
                          alt="16px favicon"
                          referrerPolicy="no-referrer"
                          style={imgStyle}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <span className="truncate text-[11px] font-medium text-zinc-700">
                        {displayName}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-5">
                    <button
                      type="button"
                      onClick={() =>
                        onGenerateAssets &&
                        void triggerGenerate('favicon-16', [PRESET_SPECS.favicon[0]], false)
                      }
                      title="Generate 16×16px favicon on board"
                      className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-zinc-50 transition-colors"
                    >
                      <div className="h-4 w-4 overflow-hidden rounded-[2px] border border-zinc-200 bg-zinc-50">
                        <img
                          src={safeSrc}
                          alt="16x16"
                          referrerPolicy="no-referrer"
                          style={imgStyle}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <span className="font-[family-name:var(--font-mono)] text-[11px] text-zinc-500">
                        16×16px
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onGenerateAssets &&
                        void triggerGenerate('favicon-32', [PRESET_SPECS.favicon[1]], false)
                      }
                      title="Generate 32×32px favicon on board"
                      className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-zinc-50 transition-colors"
                    >
                      <div className="h-8 w-8 overflow-hidden rounded-[4px] border border-zinc-200 bg-zinc-50">
                        <img
                          src={safeSrc}
                          alt="32x32"
                          referrerPolicy="no-referrer"
                          style={imgStyle}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <span className="font-[family-name:var(--font-mono)] text-[11px] text-zinc-500">
                        32×32px
                      </span>
                    </button>
                  </div>
                </div>

                {/* Mobile App Icon (64x64) */}
                <div className="rounded-xl border border-zinc-200 bg-white p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                      <Smartphone className="h-3.5 w-3.5 text-blue-600" />
                      <span>Mobile App Icon</span>
                    </div>
                    {onGenerateAssets &&
                      renderGenBtn('appIcon', PRESET_SPECS.appIcon, 'Generate')}
                  </div>

                  <div className="flex items-center gap-5 rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-800 p-4 text-white">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="h-16 w-16 overflow-hidden rounded-[15px] bg-white shadow-lg ring-1 ring-white/15">
                        <img
                          src={safeSrc}
                          alt="64x64 mobile icon"
                          referrerPolicy="no-referrer"
                          style={imgStyle}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <span className="max-w-[72px] truncate text-[10px] font-medium text-zinc-200">
                        {displayName}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-300 space-y-1">
                      <p className="font-[family-name:var(--font-mono)] text-[11px] text-zinc-100">
                        64×64px
                      </p>
                      <p className="text-[11px] text-zinc-400 leading-snug">
                        Rounded squircle icon mask on dark home screen wallpaper
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: YouTube / Social Profile Avatars (80x80 & 40x40) */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                    <Youtube className="h-3.5 w-3.5 text-rose-600" />
                    <span>YouTube / Social Profile Avatar</span>
                  </div>
                  {onGenerateAssets &&
                    renderGenBtn('avatar', PRESET_SPECS.avatar, 'Generate')}
                </div>

                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex items-center gap-3">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border border-zinc-200 bg-zinc-100 shadow-xs">
                      <img
                        src={safeSrc}
                        alt="80x80 avatar"
                        referrerPolicy="no-referrer"
                        style={imgStyle}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">
                        {displayName}
                      </p>
                      <p className="text-xs text-zinc-500">
                        @studio · Channel Header
                      </p>
                      <p className="mt-1 font-[family-name:var(--font-mono)] text-[11px] text-zinc-400">
                        80×80px circular
                      </p>
                    </div>
                  </div>

                  <div className="h-10 w-px bg-zinc-200 hidden sm:block" />

                  <div className="flex items-center gap-2.5">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-zinc-200 bg-zinc-100">
                      <img
                        src={safeSrc}
                        alt="40x40 avatar"
                        referrerPolicy="no-referrer"
                        style={imgStyle}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-zinc-800">
                        Comment / Feed Reply
                      </p>
                      <p className="font-[family-name:var(--font-mono)] text-[11px] text-zinc-400">
                        40×40px circular
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 3: Open Graph / Social Link Card Banner (16:9) */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-800">
                    Open Graph / Social Share Card (16:9 Banner)
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="font-[family-name:var(--font-mono)] text-[11px] text-zinc-400">
                      16:9 aspect
                    </span>
                    {onGenerateAssets &&
                      renderGenBtn('ogBanner', PRESET_SPECS.ogBanner, 'Generate')}
                  </div>
                </div>

                <div className="mx-auto max-w-md overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 shadow-xs">
                  <div className="aspect-video w-full overflow-hidden bg-zinc-200">
                    <img
                      src={safeSrc}
                      alt="16:9 OG preview"
                      referrerPolicy="no-referrer"
                      style={imgStyle}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="border-t border-zinc-200 bg-white px-3.5 py-2.5">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                      {item.sourceDomain || 'dotnote.studio'}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-zinc-900">
                      {displayName}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      Visual reference &amp; brand system preview banner
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
