import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CaseSensitive,
  Check,
  ExternalLink,
  Globe,
  ImageOff,
  ImagePlus,
  Link2,
  Lock,
  MessageCircle,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { HANDWRITING_FONTS } from '../data/starterSpread';
import {
  buildBendableArrowSvg,
  createSmoothPath,
  extractDomainLabel,
  getFaviconUrl,
  isColorDark,
  normalizeHexInput,
  sanitizeSafeImageSrc,
  sanitizeSafeWebUrl,
} from '../utils/canvasHelpers';
import { formatColorDisplay } from '../utils/colorUtils';
import { getShapeSvgPath } from '../utils/shapePaths';
import { Emoji2D } from './Emoji2D';

const HANDLE_CURSORS = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

const HANDLE_POSITIONS = {
  nw: '-top-1.5 -left-1.5',
  n: '-top-1.5 left-1/2 -translate-x-1/2',
  ne: '-top-1.5 -right-1.5',
  e: 'top-1/2 -right-1.5 -translate-y-1/2',
  se: '-bottom-1.5 -right-1.5',
  s: '-bottom-1.5 left-1/2 -translate-x-1/2',
  sw: '-bottom-1.5 -left-1.5',
  w: 'top-1/2 -left-1.5 -translate-y-1/2',
};

const SHAPE_CONNECTOR_POSITIONS = {
  n: '-top-6 left-1/2 -translate-x-1/2',
  e: 'top-1/2 -right-6 -translate-y-1/2',
  s: '-bottom-6 left-1/2 -translate-x-1/2',
  w: 'top-1/2 -left-6 -translate-y-1/2',
};

const CORNER_ROTATE_POSITIONS = {
  nw: '-top-5 -left-5',
  ne: '-top-5 -right-5',
  se: '-bottom-5 -right-5',
  sw: '-bottom-5 -left-5',
};

const CORNER_ROTATE_ANGLES = {
  nw: -45,
  ne: 45,
  se: 135,
  sw: -135,
};

function getCornerRotateCursor(dir) {
  const angle = CORNER_ROTATE_ANGLES[dir] ?? 0;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><g transform='rotate(${angle} 12 12)'><path d='M7 13 A5 5 0 0 1 17 13' fill='none' stroke='white' stroke-width='3.4' stroke-linecap='round'/><path d='M5 12 L7 15 L9.5 12.2 M14.5 12.2 L17 15 L19 12' fill='none' stroke='white' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'/><path d='M7 13 A5 5 0 0 1 17 13' fill='none' stroke='#18181B' stroke-width='1.7' stroke-linecap='round'/><path d='M5.5 12.2 L7 14.5 L9 12.4 M15 12.4 L17 14.5 L18.5 12.2' fill='none' stroke='#18181B' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, grab`;
}

function getFontCss(fontId) {
  if (!fontId) return '"Caveat", cursive';
  const found = HANDWRITING_FONTS.find((f) => f.id === fontId);
  if (found) return found.css;
  return `"${fontId}", sans-serif`;
}

export const BoardItem = React.memo(function BoardItem({
  item,
  isSelected,
  showHandles,
  isInteracting,
  paperIsDark,
  paperBgColor,
  bendModeActive,
  isMixTarget,
  isColorDropTarget,
  isFontDropTarget,
  isSectionDropTarget,
  connectTargetAnchor,
  activeCollageSlotId,
  hoveredCollageSlot,
  onSelectCollageSlot,
  onItemPointerDown,
  onResizePointerDown,
  onRotatePointerDown,
  onStartShapeConnect,
  onArrowPointPointerDown,
  onAddArrowBendAtPointer,
  onRemoveArrowBend,
  onUpdateItem,
  onLoadFontFile,
  onOpenReplaceImage,
  onOpenNotebook,
  onCreateBranchNotebook,
}) {
  const [imgError, setImgError] = useState(false);
  const [faviconError, setFaviconError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingCaption, setEditingCaption] = useState(false);
  const [editingHex, setEditingHex] = useState(false);
  const [hexDraft, setHexDraft] = useState(item.color || '#2563EB');
  const [fontDragOver, setFontDragOver] = useState(false);
  const textRef = useRef(null);
  const captionRef = useRef(null);
  const hexInputRef = useRef(null);
  const fontInputRef = useRef(null);
  const touchTapRef = useRef({ time: 0, startX: 0, startY: 0 });

  useEffect(() => {
    setImgError(false);
  }, [item.src]);

  useEffect(() => {
    setFaviconError(false);
  }, [item.url, item.linkUrl]);

  useEffect(() => {
    if (!isSelected) {
      setEditing(false);
      setEditingCaption(false);
      setEditingHex(false);
    }
  }, [isSelected]);

  useEffect(() => {
    if (editing && textRef.current) {
      textRef.current.focus();
    }
  }, [editing]);

  useEffect(() => {
    if (editingCaption && captionRef.current) {
      captionRef.current.focus();
    }
  }, [editingCaption]);

  useEffect(() => {
    if (editingHex && hexInputRef.current) {
      hexInputRef.current.focus();
      hexInputRef.current.select();
    }
  }, [editingHex]);

  if (item.hidden) return null;

  const resolveInk = (color) => {
    if (paperIsDark && color === '#1C1B18') return '#F4F4F5';
    return color || (paperIsDark ? '#F4F4F5' : '#1C1B18');
  };

  const renderMount = () => {
    switch (item.mount) {
      case 'washi':
        return (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-3.5 left-1/2 z-20 h-6 w-24 -translate-x-1/2 -rotate-2 washi-tape-striped opacity-90"
          />
        );
      case 'masking':
        return (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -left-4 z-20 h-5 w-14 -rotate-35 masking-tape-kraft"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -right-4 z-20 h-5 w-14 rotate-35 masking-tape-kraft"
            />
          </>
        );
      case 'corners':
        return (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 -left-1 z-20 h-6 w-6 border-t-[6px] border-l-[6px] border-zinc-800/85"
              style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 -right-1 z-20 h-6 w-6 border-t-[6px] border-r-[6px] border-zinc-800/85"
              style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1 -left-1 z-20 h-6 w-6 border-b-[6px] border-l-[6px] border-zinc-800/85"
              style={{ clipPath: 'polygon(0 0, 0 100%, 100% 100%)' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1 -right-1 z-20 h-6 w-6 border-b-[6px] border-r-[6px] border-zinc-800/85"
              style={{ clipPath: 'polygon(100% 0, 0 100%, 100% 100%)' }}
            />
          </>
        );
      case 'pin':
        return (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 left-1/2 z-20 -translate-x-1/2"
          >
            <div className="h-4 w-4 rounded-full bg-rose-600 shadow-md ring-2 ring-rose-800/30">
              <div className="ml-1 mt-0.5 h-1.5 w-1.5 rounded-full bg-rose-200/80" />
            </div>
          </div>
        );
      case 'clip':
        return (
          <svg
            aria-hidden="true"
            viewBox="0 0 28 54"
            className="pointer-events-none absolute -top-5 right-5 z-20 h-11 w-6 drop-shadow-sm"
            fill="none"
          >
            <path
              d="M9 44V14C9 8.477 13.477 4 19 4C24.523 4 29 8.477 29 14V40C29 44.418 25.418 48 21 48C16.582 48 13 44.418 13 40V16C13 13.791 14.791 12 17 12C19.209 12 21 13.791 21 16V37"
              stroke="#71717A"
              strokeWidth="2.4"
              strokeLinecap="round"
              transform="translate(-5,0)"
            />
          </svg>
        );
      default:
        return null;
    }
  };

  const renderContent = () => {
    if (item.type === 'image') {
      const isPolaroid = item.frame === 'polaroid';
      const isArchival = item.frame === 'archival';
      const isCutout = item.frame === 'cutout';
      const isSizedPng =
        !isPolaroid &&
        !isArchival &&
        !isCutout &&
        (item.sourceDomain === 'Size Test' || item.src?.startsWith('data:image/png'));
      const captionWrap = Boolean(item.captionWrap);
      const frameClass = isPolaroid
        ? captionWrap && (item.showCaption || editingCaption)
          ? 'bg-white p-3 pb-2.5 notebook-shadow rounded-[2px]'
          : 'bg-white p-3 pb-11 notebook-shadow rounded-[2px]'
        : isArchival
          ? 'bg-white p-2.5 notebook-shadow rounded-[2px]'
          : isCutout
            ? 'rounded-2xl overflow-hidden notebook-shadow'
            : isSizedPng
              ? 'overflow-visible'
              : 'rounded-[3px] overflow-hidden notebook-shadow';

      return (
        <div className="relative h-full w-full select-none">
          {renderMount()}
          <div
            className={`relative w-full transition-shadow duration-150 ${
              isPolaroid && captionWrap && (item.showCaption || editingCaption)
                ? 'min-h-full flex flex-col'
                : 'h-full'
            } ${frameClass} ${isInteracting && !isSizedPng ? 'notebook-shadow-lifted' : ''}`}
          >
            <div
              style={
                isPolaroid && captionWrap && (item.showCaption || editingCaption)
                  ? { height: Math.max(40, item.height - 56) }
                  : undefined
              }
              className={`relative w-full overflow-hidden ${
                imgError || isPolaroid || isArchival ? 'bg-zinc-100' : 'bg-transparent'
              } ${
                isPolaroid && captionWrap && (item.showCaption || editingCaption)
                  ? 'shrink-0'
                  : 'h-full'
              } ${isCutout ? 'rounded-xl' : isSizedPng ? '' : 'rounded-[1px]'}`}
            >
              {imgError ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-zinc-100 p-4 text-center text-zinc-600">
                  <ImageOff className="h-6 w-6 text-zinc-400" />
                  <p className="text-xs font-medium text-zinc-700">
                    Preview blocked by source site
                  </p>
                  {onOpenReplaceImage && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onOpenReplaceImage(item.id)}
                      className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      Swap URL or Upload
                    </button>
                  )}
                </div>
              ) : (
                <img
                  src={sanitizeSafeImageSrc(item.src)}
                  alt={item.caption || item.name}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover select-none"
                />
              )}
            </div>

            {isPolaroid && (item.showCaption || editingCaption) && (
              <div
                className={
                  captionWrap
                    ? 'mt-2 flex min-h-[28px] w-full items-center justify-center'
                    : 'absolute right-3 bottom-1.5 left-3 flex h-8 items-center justify-center'
                }
                onDoubleClick={(e) => {
                  if (item.locked) return;
                  e.stopPropagation();
                  setEditingCaption(true);
                }}
              >
                {editingCaption ? (
                  <input
                    ref={captionRef}
                    type="text"
                    value={item.caption}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateItem(item.id, { caption: e.target.value })
                    }
                    onBlur={() => setEditingCaption(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape')
                        setEditingCaption(false);
                    }}
                    placeholder="Write caption..."
                    className="w-full bg-transparent text-center font-[family-name:var(--font-hand)] text-[19px] leading-tight outline-none"
                    style={{
                      color: item.captionColor || '#1C1B18',
                      fontFamily: item.fontFamily
                        ? getFontCss(item.fontFamily)
                        : undefined,
                    }}
                  />
                ) : (
                  <p
                    onClick={(e) => {
                      if (isSelected && !item.locked) {
                        e.stopPropagation();
                        setEditingCaption(true);
                      }
                    }}
                    className={`w-full text-center font-[family-name:var(--font-hand)] text-[19px] leading-tight cursor-text ${
                      captionWrap
                        ? 'whitespace-pre-wrap break-words'
                        : 'truncate'
                    }`}
                    style={{
                      color: item.captionColor || '#1C1B18',
                      fontFamily: item.fontFamily
                        ? getFontCss(item.fontFamily)
                        : undefined,
                    }}
                  >
                    {item.caption || 'Double-click to caption...'}
                  </p>
                )}
              </div>
            )}
          </div>

          {!isPolaroid && (item.showCaption || editingCaption) && (
            <div
              className="absolute top-full right-0 left-0 mt-1.5 flex justify-center px-1"
              onDoubleClick={(e) => {
                if (item.locked) return;
                e.stopPropagation();
                setEditingCaption(true);
              }}
            >
              {editingCaption ? (
                <input
                  ref={captionRef}
                  type="text"
                  value={item.caption}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    onUpdateItem(item.id, { caption: e.target.value })
                  }
                  onBlur={() => setEditingCaption(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape')
                      setEditingCaption(false);
                  }}
                  placeholder="Write caption..."
                  className="w-full rounded bg-white/85 px-2 py-0.5 text-center font-[family-name:var(--font-hand)] text-[20px] leading-tight shadow-sm outline-none ring-1 ring-blue-500/40"
                  style={{
                    color: resolveInk(item.captionColor),
                    fontFamily: item.fontFamily
                      ? getFontCss(item.fontFamily)
                      : undefined,
                  }}
                />
              ) : (
                <p
                  onClick={(e) => {
                    if (isSelected && !item.locked) {
                      e.stopPropagation();
                      setEditingCaption(true);
                    }
                  }}
                  className={`max-w-full text-center font-[family-name:var(--font-hand)] text-[20px] leading-tight cursor-text ${
                    captionWrap
                      ? 'w-full whitespace-pre-wrap break-words'
                      : 'truncate'
                  }`}
                  style={{
                    color: resolveInk(item.captionColor),
                    fontFamily: item.fontFamily
                      ? getFontCss(item.fontFamily)
                      : undefined,
                  }}
                >
                  {item.caption || 'Double-click to caption...'}
                </p>
              )}
            </div>
          )}
        </div>
      );
    }

    if (item.type === 'colorBox') {
      const format = item.format || 'HEX';
      const displayVal = formatColorDisplay(item.color, format);
      const wrapText = Boolean(item.wrapText);

      const commitHex = () => {
        const parsed = normalizeHexInput(hexDraft);
        if (parsed) {
          onUpdateItem(item.id, { color: parsed, name: parsed });
        }
        setEditingHex(false);
      };

      return (
        <div
          className={`relative flex w-full flex-col rounded-[3px] bg-white p-1.5 notebook-shadow transition-all ${
            wrapText ? 'min-h-full' : 'h-full'
          } ${isMixTarget ? 'ring-3 ring-blue-600 scale-[1.03]' : ''}`}
        >
          <div
            className="flex-1 w-full rounded-[1px] border border-black/5"
            style={{
              backgroundColor: item.color,
              minHeight: wrapText ? Math.max(40, item.height - 42) : undefined,
            }}
          />
          <div
            className="pt-1.5 pb-0.5 px-1 text-center"
            onDoubleClick={(e) => {
              if (item.locked) return;
              e.stopPropagation();
              setHexDraft(item.color || '#2563EB');
              setEditingHex(true);
            }}
          >
            {editingHex ? (
              <input
                ref={hexInputRef}
                type="text"
                value={hexDraft}
                maxLength={7}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => setHexDraft(e.target.value)}
                onBlur={commitHex}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitHex();
                  else if (e.key === 'Escape') setEditingHex(false);
                }}
                className="w-full rounded border border-blue-500 bg-white px-1 py-0.5 text-center font-[family-name:var(--font-mono)] text-[11px] font-medium uppercase text-zinc-900 outline-none"
              />
            ) : (
              <p
                title="Double-click to edit hex code"
                className={`font-[family-name:var(--font-mono)] text-[11px] font-medium tracking-tight text-zinc-800 cursor-text ${
                  wrapText
                    ? 'whitespace-normal break-words leading-tight'
                    : 'truncate'
                }`}
              >
                {displayVal}
              </p>
            )}
          </div>
          {isMixTarget && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[3px] bg-black/25">
              <span className="rounded bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                Drop to mix
              </span>
            </div>
          )}
        </div>
      );
    }

    if (item.type === 'fontBox') {
      const wrapText = Boolean(item.wrapText);
      const hasFont = Boolean(item.fontFamily);
      const cssFamily = hasFont ? getFontCss(item.fontFamily) : undefined;

      return (
        <div
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              e.stopPropagation();
              setFontDragOver(true);
            }
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            setFontDragOver(false);
          }}
          onDrop={(e) => {
            const file = e.dataTransfer?.files?.[0];
            if (file && onLoadFontFile) {
              e.preventDefault();
              e.stopPropagation();
              setFontDragOver(false);
              onLoadFontFile(item.id, file);
            }
          }}
          className={`relative flex w-full flex-col rounded-[3px] bg-white p-1.5 notebook-shadow transition-all ${
            wrapText ? 'min-h-full' : 'h-full'
          } ${fontDragOver ? 'ring-3 ring-blue-600 bg-blue-50/40' : ''}`}
        >
          <input
            ref={fontInputRef}
            type="file"
            accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file && onLoadFontFile) onLoadFontFile(item.id, file);
            }}
          />

          {hasFont ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-[2px] border border-zinc-200/80 bg-zinc-50/70 px-2 py-2 text-center overflow-hidden">
              <span
                className="text-[36px] leading-none text-zinc-900 select-none"
                style={{ fontFamily: cssFamily }}
              >
                Aa Bb
              </span>
              <span
                className="mt-1.5 max-w-full truncate text-[13px] text-zinc-500 select-none"
                style={{ fontFamily: cssFamily }}
              >
                Sample type
              </span>
            </div>
          ) : (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => fontInputRef.current?.click()}
              className="flex flex-1 flex-col items-center justify-center rounded-[2px] border border-dashed border-zinc-300 bg-zinc-50/80 p-2 text-center hover:border-blue-500 hover:bg-blue-50/40 transition-colors"
            >
              <Upload className="h-4 w-4 text-blue-600 mb-1" />
              <span className="text-[11px] font-medium text-zinc-700 leading-tight">
                Drop .ttf / .otf / .woff
              </span>
              <span className="mt-0.5 text-[10px] text-zinc-400">
                or click to browse
              </span>
            </button>
          )}

          <div className="pt-1.5 pb-0.5 px-1 text-center">
            <p
              title={item.fontName || 'Font Card'}
              className={`font-[family-name:var(--font-mono)] text-[11px] font-medium tracking-tight text-zinc-800 ${
                wrapText ? 'whitespace-normal break-words leading-tight' : 'truncate'
              }`}
            >
              {hasFont
                ? `${item.fontName}${item.formatExt ? ` · ${item.formatExt}` : ''}`
                : 'Empty Font Card'}
            </p>
          </div>
        </div>
      );
    }

    if (item.type === 'collage') {
      if (item.layoutMode === 'overlap') {
        return (
          <div className="relative h-full w-full select-none">
            {(item.slots || []).map((slot) => {
              const isActiveSlot = isSelected && activeCollageSlotId === slot.id;
              const isHoveredDrop =
                hoveredCollageSlot &&
                hoveredCollageSlot.collageId === item.id &&
                hoveredCollageSlot.slotId === slot.id;
              const fitMode = slot.fitMode || 'fill';
              const rect = slot.rect || {
                left: 0,
                top: 0,
                width: 50,
                height: 50,
                rotate: 0,
                z: 1,
                frame: 'raw',
              };
              const frameKind = rect.frame || 'raw';
              const matClass =
                frameKind === 'polaroid'
                  ? 'bg-white p-1.5 pb-6 rounded-[2px] notebook-shadow'
                  : frameKind === 'raw'
                    ? 'rounded-[3px] notebook-shadow'
                    : 'bg-white p-1.5 rounded-[2px] notebook-shadow';

              return (
                <div
                  key={slot.id}
                  data-collage-id={item.id}
                  data-collage-slot-id={slot.id}
                  onClick={(e) => {
                    if (isSelected) {
                      e.stopPropagation();
                      onSelectCollageSlot(slot.id);
                    }
                  }}
                  style={{
                    position: 'absolute',
                    left: `${rect.left}%`,
                    top: `${rect.top}%`,
                    width: `${rect.width}%`,
                    height: `${rect.height}%`,
                    zIndex: rect.z || 1,
                    transform: `rotate(${rect.rotate || 0}deg)`,
                  }}
                  className={`transition-all ${matClass} ${
                    isHoveredDrop
                      ? 'ring-2 ring-blue-600'
                      : isActiveSlot
                        ? 'ring-2 ring-blue-500'
                        : ''
                  }`}
                >
                  <div className="relative h-full w-full overflow-hidden rounded-[1px] bg-zinc-100">
                    {sanitizeSafeImageSrc(slot.src) ? (
                      fitMode === 'repeat' ? (
                        <div
                          className="h-full w-full"
                          style={{
                            backgroundImage: `url("${sanitizeSafeImageSrc(slot.src)}")`,
                            backgroundRepeat: 'repeat',
                            backgroundSize: '46% auto',
                            backgroundPosition: 'top left',
                          }}
                        />
                      ) : (
                        <img
                          src={sanitizeSafeImageSrc(slot.src)}
                          alt="Collage slot"
                          referrerPolicy="no-referrer"
                          draggable={false}
                          className={`h-full w-full select-none ${
                            fitMode === 'fit'
                              ? 'object-contain bg-zinc-50'
                              : 'object-cover'
                          }`}
                        />
                      )
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center border border-dashed border-zinc-300/90">
                        <ImagePlus className="h-4 w-4 text-zinc-400 mb-1" />
                        <span className="text-[11px] font-medium text-zinc-500 leading-tight">
                          Place your image here
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
      }

      const gap = item.gap ?? 6;
      const hasMat = Boolean(item.bgColor) || item.frame === 'archival';
      return (
        <div
          className={`grid h-full w-full ${
            hasMat ? 'rounded-[3px] bg-white p-2 notebook-shadow' : 'bg-transparent p-0'
          }`}
          style={{
            backgroundColor: hasMat ? item.bgColor || '#FFFFFF' : 'transparent',
            gridTemplateColumns: `repeat(${item.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${item.rows}, minmax(0, 1fr))`,
            gap: `${gap}px`,
          }}
        >
          {(item.slots || []).map((slot) => {
            const isActiveSlot = isSelected && activeCollageSlotId === slot.id;
            const isHoveredDrop =
              hoveredCollageSlot &&
              hoveredCollageSlot.collageId === item.id &&
              hoveredCollageSlot.slotId === slot.id;
            const fitMode = slot.fitMode || 'fill';

            return (
              <div
                key={slot.id}
                data-collage-id={item.id}
                data-collage-slot-id={slot.id}
                onClick={(e) => {
                  if (isSelected) {
                    e.stopPropagation();
                    onSelectCollageSlot(slot.id);
                  }
                }}
                style={{
                  gridColumn: `${slot.area.colStart} / span ${slot.area.colSpan}`,
                  gridRow: `${slot.area.rowStart} / span ${slot.area.rowSpan}`,
                }}
                className={`relative overflow-hidden rounded-[2px] transition-all ${
                  slot.src ? '' : 'bg-zinc-100/80'
                } ${
                  isHoveredDrop
                    ? 'ring-2 ring-blue-600 bg-blue-50/70'
                    : isActiveSlot
                      ? 'ring-2 ring-blue-500'
                      : slot.src && !hasMat
                        ? ''
                        : 'ring-1 ring-zinc-200/80'
                }`}
              >
                {sanitizeSafeImageSrc(slot.src) ? (
                  fitMode === 'repeat' ? (
                    <div
                      className="h-full w-full"
                      style={{
                        backgroundImage: `url("${sanitizeSafeImageSrc(slot.src)}")`,
                        backgroundRepeat: 'repeat',
                        backgroundSize: '46% auto',
                        backgroundPosition: 'top left',
                      }}
                    />
                  ) : (
                    <img
                      src={sanitizeSafeImageSrc(slot.src)}
                      alt="Collage slot"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className={`h-full w-full select-none ${
                        fitMode === 'fit' ? 'object-contain bg-zinc-50' : 'object-cover'
                      }`}
                    />
                  )
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center border border-dashed border-zinc-300/90">
                    <ImagePlus className="h-4 w-4 text-zinc-400 mb-1" />
                    <span className="text-[11px] font-medium text-zinc-500 leading-tight">
                      Place your image here
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (item.type === 'note' || item.type === 'text' || item.type === 'heading') {
      const backing = item.backing || 'none';
      const backingClass =
        backing === 'kraft'
          ? 'kraft-scrap rounded-[2px] p-4'
          : backing === 'ivory'
            ? 'ivory-note rounded-[2px] p-4'
            : backing === 'ruled'
              ? 'ruled-card rounded-[2px] px-4 py-3'
              : 'p-1.5';

      const color =
        backing === 'none' && !item.bgColor
          ? resolveInk(item.inkColor)
          : item.inkColor || '#1C1B18';

      const isHeading = item.type === 'heading';
      const fontSizePt = item.fontSizePt || (isHeading ? 28 : 18);
      const fontCss = getFontCss(
        item.fontFamily || (isHeading ? 'Plus Jakarta Sans' : 'Caveat')
      );
      const customBgStyle =
        item.bgColor && backing !== 'none'
          ? { backgroundColor: item.bgColor, backgroundImage: 'none' }
          : undefined;

      return (
        <div
          className={`relative h-full w-full ${backingClass}`}
          style={customBgStyle}
          onDoubleClick={(e) => {
            if (item.locked) return;
            e.stopPropagation();
            setEditing(true);
          }}
        >
          {backing === 'kraft' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-2.5 left-1/2 h-4 w-14 -translate-x-1/2 rotate-1 washi-tape-striped opacity-85"
            />
          )}

          {editing ? (
            <textarea
              ref={textRef}
              value={item.text}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdateItem(item.id, { text: e.target.value })}
              onBlur={() => setEditing(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false);
              }}
              className={`h-full w-full resize-none bg-transparent outline-none leading-[1.22] ${
                isHeading ? 'font-bold tracking-tight' : ''
              }`}
              style={{
                color,
                fontSize: `${fontSizePt}pt`,
                fontFamily: fontCss,
              }}
            />
          ) : (
            <div
              className={`relative h-full w-full overflow-hidden whitespace-pre-wrap break-words select-none leading-[1.22] ${
                isHeading ? 'font-bold tracking-tight' : ''
              }`}
              style={{
                color,
                fontSize: `${fontSizePt}pt`,
                fontFamily: fontCss,
              }}
            >
              {item.text}
            </div>
          )}
        </div>
      );
    }

    if (item.type === 'list') {
      const color = item.inkColor || '#1C1B18';
      const fontSizePt = item.fontSizePt || 17;
      const fontCss = getFontCss(item.fontFamily || 'Caveat');
      const lines = (item.text || '').split('\n');

      return (
        <div
          className="ivory-note h-full w-full rounded-[2px] p-4"
          style={
            item.bgColor
              ? { backgroundColor: item.bgColor, backgroundImage: 'none' }
              : undefined
          }
          onDoubleClick={(e) => {
            if (item.locked) return;
            e.stopPropagation();
            setEditing(true);
          }}
        >
          {editing ? (
            <textarea
              ref={textRef}
              value={item.text}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdateItem(item.id, { text: e.target.value })}
              onBlur={() => setEditing(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false);
              }}
              placeholder="One item per line..."
              className="h-full w-full resize-none bg-transparent leading-[1.3] outline-none"
              style={{ color, fontSize: `${fontSizePt}pt`, fontFamily: fontCss }}
            />
          ) : (
            <ul
              className="space-y-1 leading-[1.25] select-none"
              style={{ color, fontSize: `${fontSizePt}pt`, fontFamily: fontCss }}
            >
              {lines.map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 select-none">•</span>
                  <span className="flex-1 break-words">{line}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }

    if (item.type === 'todo') {
      const todos = item.todos || [];
      const ink = item.inkColor || '#1C1B18';
      return (
        <div
          className="ivory-note flex h-full w-full flex-col rounded-[2px] p-3.5 text-zinc-900"
          style={
            item.bgColor
              ? { backgroundColor: item.bgColor, backgroundImage: 'none' }
              : undefined
          }
        >
          <div className="mb-1.5 flex items-center justify-between border-b border-amber-900/10 pb-1">
            <span
              className="font-[family-name:var(--font-hand)] text-xl font-bold"
              style={{
                color: ink,
                fontFamily: item.fontFamily
                  ? getFontCss(item.fontFamily)
                  : undefined,
              }}
            >
              {item.name || 'Checklist'}
            </span>
            {!item.locked && (
              <button
                type="button"
                title="Add checklist task"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  const next = [
                    ...todos,
                    { id: `td_${Date.now()}`, text: 'New task', done: false },
                  ];
                  onUpdateItem(item.id, { todos: next });
                }}
                className="rounded p-0.5 text-zinc-500 hover:bg-black/5 hover:text-zinc-900"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div
            data-scrollable-todo="true"
            className="flex-1 space-y-1.5 overflow-y-auto thin-scroll pr-1"
          >
            {todos.map((td) => (
              <div key={td.id} className="group/td flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    const next = todos.map((x) =>
                      x.id === td.id ? { ...x, done: !x.done } : x
                    );
                    onUpdateItem(item.id, { todos: next });
                  }}
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                    td.done
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-400 bg-white hover:border-blue-600'
                  }`}
                >
                  {td.done && <Check className="h-3 w-3" />}
                </button>
                <input
                  type="text"
                  value={td.text}
                  readOnly={item.locked}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const next = todos.map((x) =>
                      x.id === td.id ? { ...x, text: e.target.value } : x
                    );
                    onUpdateItem(item.id, { todos: next });
                  }}
                  style={{
                    color: td.done ? undefined : ink,
                    fontFamily: item.fontFamily
                      ? getFontCss(item.fontFamily)
                      : undefined,
                  }}
                  className={`min-w-0 flex-1 bg-transparent font-[family-name:var(--font-hand)] text-[20px] leading-tight outline-none ${
                    td.done ? 'line-through text-zinc-400' : ''
                  }`}
                />
                {!item.locked && todos.length > 1 && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      onUpdateItem(item.id, {
                        todos: todos.filter((x) => x.id !== td.id),
                      });
                    }}
                    className="opacity-0 group-hover/td:opacity-100 text-zinc-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (item.type === 'comment') {
      const ink = item.inkColor || '#27272A';
      const customFont = item.fontFamily ? getFontCss(item.fontFamily) : undefined;
      return (
        <div
          className="flex h-full w-full flex-col rounded-xl rounded-tl-xs border border-blue-200 bg-blue-50/95 p-3.5 text-zinc-800 notebook-shadow"
          style={item.bgColor ? { backgroundColor: item.bgColor } : undefined}
          onDoubleClick={(e) => {
            if (item.locked) return;
            e.stopPropagation();
            setEditing(true);
          }}
        >
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-blue-700">
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Margin Comment</span>
          </div>
          {editing ? (
            <textarea
              ref={textRef}
              value={item.text}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdateItem(item.id, { text: e.target.value })}
              onBlur={() => setEditing(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false);
              }}
              style={{ color: ink, fontFamily: customFont }}
              className="flex-1 resize-none bg-transparent text-sm leading-relaxed outline-none"
            />
          ) : (
            <p
              style={{ color: ink, fontFamily: customFont }}
              className="flex-1 overflow-hidden whitespace-pre-wrap break-words text-sm leading-relaxed"
            >
              {item.text}
            </p>
          )}
        </div>
      );
    }

    if (item.type === 'link') {
      const ink = item.inkColor || '#18181B';
      const customFont = item.fontFamily ? getFontCss(item.fontFamily) : undefined;
      const domain = item.domain || extractDomainLabel(item.url) || item.url;
      const favicon = item.faviconUrl || getFaviconUrl(item.url);

      return (
        <div
          className="flex h-full w-full flex-col justify-between rounded-xl border border-zinc-200 bg-white p-3.5 notebook-shadow"
          style={item.bgColor ? { backgroundColor: item.bgColor } : undefined}
          onDoubleClick={(e) => {
            if (item.locked) return;
            e.stopPropagation();
            setEditing(true);
          }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-zinc-50">
                {favicon && !faviconError ? (
                  <img
                    src={favicon}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setFaviconError(true)}
                    className="h-4 w-4 object-contain"
                  />
                ) : (
                  <Globe className="h-3.5 w-3.5 text-blue-600" />
                )}
              </div>
              <p className="truncate text-[11px] font-medium text-blue-600">
                {domain}
              </p>
            </div>

            {editing ? (
              <input
                ref={textRef}
                type="text"
                value={item.title || ''}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onUpdateItem(item.id, { title: e.target.value, name: e.target.value })
                }
                onBlur={() => setEditing(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') setEditing(false);
                }}
                placeholder="Link title..."
                style={{ color: ink, fontFamily: customFont }}
                className="mt-1.5 w-full rounded border border-blue-400 bg-white/80 px-1.5 py-0.5 text-sm font-semibold outline-none"
              />
            ) : (
              <p
                style={{ color: ink, fontFamily: customFont }}
                className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug"
              >
                {item.title || item.url}
              </p>
            )}
          </div>

          {sanitizeSafeWebUrl(item.url) ? (
            <a
              href={sanitizeSafeWebUrl(item.url)}
              target="_blank"
              rel="noopener noreferrer"
              onPointerDown={(e) => e.stopPropagation()}
              className="mt-2 inline-flex min-h-[34px] sm:min-h-0 w-fit items-center gap-1.5 rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-blue-50 hover:text-blue-700 transition-colors"
            >
              <span>Open link</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <span className="mt-2 inline-flex w-fit items-center rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-400">
              Invalid URL
            </span>
          )}
        </div>
      );
    }

    if (item.type === 'section') {
      const accent = item.bgColor || '#2563EB';
      const title = item.text ?? item.name ?? 'Section';

      return (
        <div
          className={`relative h-full w-full rounded-2xl border-2 border-dashed transition-colors select-none ${
            isSectionDropTarget ? 'ring-3 ring-blue-600' : ''
          }`}
          style={{
            borderColor: accent,
            backgroundColor: `${accent}14`,
          }}
        >
          {/* Header Tab */}
          <div
            onDoubleClick={(e) => {
              if (item.locked) return;
              e.stopPropagation();
              setEditing(true);
            }}
            style={{ backgroundColor: accent }}
            className="absolute -top-8 left-2 flex max-w-[85%] items-center gap-1.5 rounded-t-lg px-3 py-1 text-xs font-semibold text-white shadow-sm"
          >
            {editing ? (
              <input
                ref={textRef}
                type="text"
                value={title}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onUpdateItem(item.id, { text: e.target.value, name: e.target.value })
                }
                onBlur={() => setEditing(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') setEditing(false);
                }}
                className="min-w-[110px] rounded bg-white/20 px-1.5 py-0.5 text-xs font-semibold text-white placeholder:text-white/70 outline-none"
              />
            ) : (
              <span className="truncate">{title || 'Section'}</span>
            )}
          </div>

          {isSectionDropTarget && (
            <div className="pointer-events-none absolute top-3 right-3 rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
              Drop to attach to section
            </div>
          )}
        </div>
      );
    }

    if (item.type === 'notebook') {
      const squareBg = item.bgColor || '#FCF9EE';
      const darkBg = isColorDark(squareBg);
      const nbTitle = item.name || item.childBoard?.title || 'Notebook';

      return (
        <div
          onDoubleClick={(e) => {
            if (item.locked) return;
            e.stopPropagation();
            onOpenNotebook?.(item);
          }}
          title="Double-click to open branch notebook"
          style={{ backgroundColor: squareBg }}
          className={`flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl border p-3 text-center notebook-shadow select-none transition-shadow ${
            darkBg
              ? 'border-white/15 text-zinc-100'
              : 'border-zinc-300/90 text-zinc-800'
          }`}
        >
          <BookOpen
            className={`h-6 w-6 shrink-0 ${
              darkBg ? 'text-blue-300' : 'text-blue-600'
            }`}
          />
          <span className="w-full truncate text-xs font-semibold leading-tight">
            {nbTitle}
          </span>
        </div>
      );
    }

    if (item.type === 'emoji') {
      const size = Math.max(24, Math.min(item.width, item.height) * 0.78);
      return <Emoji2D emoji={item.emoji} size={size} />;
    }

    if (item.type === 'shape') {
      const strokeW = item.strokeWidth ?? 2;
      const pad = Math.max(2, strokeW / 2 + 1);
      const d = getShapeSvgPath(
        item.shapeKind || 'rectangle',
        item.width,
        item.height,
        pad
      );
      const fillCol = item.fillColor || 'transparent';
      const strokeCol =
        item.strokeColor === 'transparent'
          ? 'transparent'
          : resolveInk(item.strokeColor || '#1C1B18');
      const labelColor =
        fillCol !== 'transparent' &&
        (fillCol.toLowerCase() === '#18181b' || fillCol.toLowerCase() === '#1c1b18')
          ? '#F4F4F5'
          : resolveInk(item.inkColor || strokeCol);

      return (
        <div
          className="relative h-full w-full select-none"
          onDoubleClick={(e) => {
            if (item.locked) return;
            e.stopPropagation();
            setEditing(true);
          }}
        >
          <svg
            width={item.width}
            height={item.height}
            viewBox={`0 0 ${item.width} ${item.height}`}
            className="overflow-visible select-none"
          >
            <path
              d={d}
              fill={fillCol}
              fillOpacity={item.fillOpacity ?? 1}
              stroke={strokeCol}
              strokeWidth={strokeW}
              strokeLinejoin="round"
            />
          </svg>

          {(editing || item.text) && (
            <div className="absolute inset-0 flex items-center justify-center p-3">
              {editing ? (
                <textarea
                  ref={textRef}
                  value={item.text || ''}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    onUpdateItem(item.id, { text: e.target.value })
                  }
                  onBlur={() => setEditing(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setEditing(false);
                  }}
                  placeholder="Label..."
                  style={{
                    color: labelColor,
                    fontFamily: item.fontFamily
                      ? getFontCss(item.fontFamily)
                      : undefined,
                  }}
                  className="max-h-full w-full resize-none bg-transparent text-center text-sm font-semibold leading-snug outline-none"
                />
              ) : (
                <span
                  style={{
                    color: labelColor,
                    fontFamily: item.fontFamily
                      ? getFontCss(item.fontFamily)
                      : undefined,
                  }}
                  className="max-h-full w-full overflow-hidden whitespace-pre-wrap break-words text-center text-sm font-semibold leading-snug"
                >
                  {item.text}
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    if (item.type === 'arrow') {
      const start = {
        x: (item.sx ?? 0.08) * item.width,
        y: (item.sy ?? 0.85) * item.height,
      };
      const end = {
        x: (item.ex ?? 0.92) * item.width,
        y: (item.ey ?? 0.15) * item.height,
      };
      const bends = (item.bends || []).map((b) => ({
        x: b.nx * item.width,
        y: b.ny * item.height,
      }));
      const strokeW = item.strokeWidth || 3;
      const headStyle = item.headStyle || 'open';
      const strokeStyle = item.strokeStyle || 'solid';
      const dashMap = {
        solid: undefined,
        dashed: `${strokeW * 3.2} ${strokeW * 2.4}`,
        dotted: `1 ${strokeW * 2.3}`,
        dashdot: `${strokeW * 3.8} ${strokeW * 1.8} ${strokeW * 0.6} ${strokeW * 1.8}`,
      };
      const { shaft, headPath, headType, circle } = buildBendableArrowSvg(
        start,
        bends,
        end,
        headStyle,
        strokeW
      );
      const color = resolveInk(item.color);

      return (
        <div className="relative h-full w-full">
          <svg
            width={item.width}
            height={item.height}
            viewBox={`0 0 ${item.width} ${item.height}`}
            className="overflow-visible select-none"
            fill="none"
          >
            {isSelected && bendModeActive && !item.locked && (
              <path
                d={shaft}
                stroke="transparent"
                strokeWidth={24}
                strokeLinecap="round"
                className="cursor-crosshair pointer-events-auto"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onAddArrowBendAtPointer(e, item);
                }}
              />
            )}

            <path
              d={shaft}
              stroke={color}
              strokeWidth={strokeW}
              strokeDasharray={dashMap[strokeStyle]}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {headType === 'circle' && circle ? (
              <circle
                cx={circle.cx}
                cy={circle.cy}
                r={circle.r}
                fill={color}
              />
            ) : (
              headPath && (
                <path
                  d={headPath}
                  fill={
                    headType === 'filled'
                      ? color
                      : headType === 'hollow'
                        ? paperBgColor || '#FAF9F5'
                        : 'none'
                  }
                  stroke={color}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )
            )}
          </svg>

          {isSelected && showHandles && !item.locked && (
            <>
              <button
                type="button"
                title="Drag arrow start"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onArrowPointPointerDown(e, item, 'start');
                }}
                style={{ left: start.x, top: start.y }}
                className="absolute z-40 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-2 border-blue-600 bg-white shadow"
              />
              <button
                type="button"
                title="Drag arrow tip"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onArrowPointPointerDown(e, item, 'end');
                }}
                style={{ left: end.x, top: end.y }}
                className="absolute z-40 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-2 border-blue-600 bg-white shadow"
              />
              {bends.map((b, idx) => (
                <button
                  key={idx}
                  type="button"
                  title="Drag to bend · Double-click to remove bend"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onArrowPointPointerDown(e, item, idx);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onRemoveArrowBend(item.id, idx);
                  }}
                  style={{ left: b.x, top: b.y }}
                  className="absolute z-40 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-2 border-amber-500 bg-amber-100 shadow hover:scale-125 transition-transform"
                />
              ))}
            </>
          )}
        </div>
      );
    }

    if (item.type === 'stroke') {
      const d = createSmoothPath(item.points, item.width, item.height);
      const color =
        item.mode === 'pen' ? resolveInk(item.color) : item.color;
      return (
        <svg
          width={item.width}
          height={item.height}
          viewBox={`0 0 ${item.width} ${item.height}`}
          className="overflow-visible select-none"
        >
          <path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={item.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={item.mode === 'highlighter' ? 0.42 : 0.94}
            style={{
              mixBlendMode:
                item.mode === 'highlighter' && !paperIsDark
                  ? 'multiply'
                  : 'normal',
            }}
          />
        </svg>
      );
    }

    return null;
  };

  const handleTouchDoubleTapCheck = (e) => {
    if (e.pointerType === 'mouse' || item.locked) return;
    const dist = Math.hypot(
      e.clientX - touchTapRef.current.startX,
      e.clientY - touchTapRef.current.startY
    );
    if (dist > 10) return;

    const now = Date.now();
    if (now - touchTapRef.current.time < 340) {
      touchTapRef.current.time = 0;
      if (item.type === 'notebook') {
        onOpenNotebook?.(item);
      } else if (
        ['note', 'text', 'heading', 'list', 'comment', 'shape', 'section', 'link'].includes(
          item.type
        )
      ) {
        setEditing(true);
      } else if (item.type === 'image' && item.showCaption) {
        setEditingCaption(true);
      } else if (item.type === 'colorBox') {
        setHexDraft(item.color || '#2563EB');
        setEditingHex(true);
      }
    } else {
      touchTapRef.current.time = now;
    }
  };

  const safeAttachedLink = item.linkUrl ? sanitizeSafeWebUrl(item.linkUrl) : '';
  const attachedDomain = safeAttachedLink ? extractDomainLabel(safeAttachedLink) : null;
  const attachedFavicon = safeAttachedLink ? getFaviconUrl(safeAttachedLink) : null;

  return (
    <div
      data-canvas-item-id={item.id}
      onPointerDown={(e) => {
        touchTapRef.current = {
          ...touchTapRef.current,
          startX: e.clientX,
          startY: e.clientY,
        };
        onItemPointerDown(e, item);
      }}
      onPointerUp={handleTouchDoubleTapCheck}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: item.width,
        height: item.height,
        zIndex: item.zIndex,
        transform: `translate3d(${item.x}px, ${item.y}px, 0) rotate(${item.rotation || 0}deg)`,
        transformOrigin: 'center center',
        willChange: isSelected || isInteracting ? 'transform' : undefined,
        touchAction: 'none',
      }}
      className={`group select-none touch-none ${
        item.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      {renderContent()}

      {/* Attached URL Quick Open Chip on any card */}
      {safeAttachedLink && item.type !== 'link' && (
        <a
          href={safeAttachedLink}
          target="_blank"
          rel="noopener noreferrer"
          title={`Open ${safeAttachedLink}`}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute right-2 bottom-2 z-30 flex items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white/95 px-2 py-1 text-[11px] font-medium text-blue-700 shadow-sm backdrop-blur-xs hover:bg-blue-50 transition-colors"
        >
          {attachedFavicon && !faviconError ? (
            <img
              src={attachedFavicon}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setFaviconError(true)}
              className="h-3.5 w-3.5 rounded-xs object-contain"
            />
          ) : (
            <Link2 className="h-3 w-3 shrink-0" />
          )}
          <span className="max-w-[110px] truncate">{attachedDomain || 'Link'}</span>
          <ExternalLink className="h-2.5 w-2.5 shrink-0" />
        </a>
      )}

      {!isSelected && !isColorDropTarget && !isFontDropTarget && !isSectionDropTarget && (
        <div className="pointer-events-none absolute inset-0 rounded-[2px] ring-1 ring-transparent transition-colors group-hover:ring-blue-500/40" />
      )}

      {isColorDropTarget && (
        <div className="pointer-events-none absolute inset-0 z-30 rounded-[3px] ring-3 ring-blue-600 bg-blue-500/10 flex items-center justify-center">
          <span className="rounded bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
            Drop to color
          </span>
        </div>
      )}

      {isFontDropTarget && (
        <div className="pointer-events-none absolute inset-0 z-30 rounded-[3px] ring-3 ring-blue-600 bg-blue-500/10 flex items-center justify-center">
          <span className="flex items-center gap-1 rounded bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
            <CaseSensitive className="h-3 w-3" />
            <span>Drop to apply font</span>
          </span>
        </div>
      )}

      {connectTargetAnchor && item.type === 'shape' && (
        <div className="pointer-events-none absolute inset-0 z-30 ring-2 ring-blue-500/60">
          {Object.entries(SHAPE_CONNECTOR_POSITIONS).map(([anchor, posClass]) => (
            <div
              key={`snap_${anchor}`}
              className={`absolute h-3.5 w-3.5 rounded-full border-2 transition-transform ${posClass} ${
                connectTargetAnchor === anchor
                  ? 'scale-125 border-white bg-blue-600 ring-2 ring-blue-600'
                  : 'border-blue-400 bg-white/90'
              }`}
            />
          ))}
        </div>
      )}

      {isSelected && (
        <>
          <div
            className={`pointer-events-none absolute inset-0 ring-2 ${
              item.locked ? 'ring-amber-500/80' : 'ring-blue-600'
            }`}
          />

          {item.locked ? (
            <div className="pointer-events-none absolute -top-7 left-0 flex items-center gap-1 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-white shadow">
              <Lock className="h-2.5 w-2.5" />
              <span>Locked</span>
            </div>
          ) : (
            showHandles && (
              <>
                {/* Outer diagonal corner rotation zones right outside the corner resize squares */}
                {item.type !== 'section' &&
                  Object.keys(CORNER_ROTATE_POSITIONS).map((dir) => (
                    <div
                      key={`rot_${dir}`}
                      role="button"
                      aria-label={`Rotate from ${dir} corner`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onRotatePointerDown(e, item);
                      }}
                      style={{ cursor: getCornerRotateCursor(dir), touchAction: 'none' }}
                      className={`absolute z-20 h-8 w-8 sm:h-6 sm:w-6 ${CORNER_ROTATE_POSITIONS[dir]}`}
                    />
                  ))}

                {Object.keys(HANDLE_POSITIONS).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    aria-label={`Resize ${dir}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onResizePointerDown(e, item, dir);
                    }}
                    style={{ cursor: HANDLE_CURSORS[dir], touchAction: 'none' }}
                    className={`absolute z-30 h-3.5 w-3.5 sm:h-3 sm:w-3 rounded-[2px] border-[1.5px] border-blue-600 bg-white shadow-sm transition-transform hover:scale-125 after:absolute after:-inset-2.5 after:content-[''] ${HANDLE_POSITIONS[dir]}`}
                  />
                ))}

                {/* Flowchart edge connector circles on selected shapes */}
                {item.type === 'shape' &&
                  onStartShapeConnect &&
                  Object.entries(SHAPE_CONNECTOR_POSITIONS).map(
                    ([anchor, posClass]) => (
                      <button
                        key={`conn_${anchor}`}
                        type="button"
                        title="Drag to another shape to connect with an arrow"
                        aria-label={`Connect arrow from ${anchor}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onStartShapeConnect(e, item, anchor);
                        }}
                        style={{ touchAction: 'none' }}
                        className={`absolute z-30 flex h-5 w-5 sm:h-4 sm:w-4 items-center justify-center rounded-full border-2 border-blue-600 bg-white text-blue-600 shadow-sm transition-all hover:scale-125 hover:bg-blue-600 hover:text-white cursor-crosshair ${posClass}`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      </button>
                    )
                  )}

                {isInteracting && (
                  <div className="pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-zinc-900 px-2 py-0.5 font-[family-name:var(--font-mono)] text-[11px] tabular-nums text-white shadow">
                    {Math.round(item.width)} × {Math.round(item.height)}
                    {item.type !== 'section'
                      ? ` · ${Math.round(item.rotation || 0)}°`
                      : ''}
                  </div>
                )}
              </>
            )
          )}
        </>
      )}
    </div>
  );
});

