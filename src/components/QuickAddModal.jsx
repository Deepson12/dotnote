import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CaseSensitive,
  CheckSquare,
  Frame,
  Heading,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List,
  MessageCircle,
  Palette,
  Shapes,
  Smile,
  StickyNote,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { COLLAGE_TEMPLATES, EMOJI_CHOICES } from '../data/starterSpread';
import {
  extractDomainLabel,
  getFaviconUrl,
  isAllowedRasterImageFile,
  normalizeHexInput,
  normalizeWebUrl,
  readFileAsDataUrl,
  sanitizeSafeImageSrc,
} from '../utils/canvasHelpers';
import { loadFontFromFile } from '../utils/fontLoader';
import { getShapeSvgPath, SHAPE_KINDS, SHAPE_PALETTE } from '../utils/shapePaths';
import { Emoji2D } from './Emoji2D';

const BLOCK_OPTIONS = [
  { id: 'note', label: 'Note', desc: 'Kraft or sticky note', icon: StickyNote },
  { id: 'text', label: 'Text', desc: 'Drag box on canvas', icon: Type },
  { id: 'heading', label: 'Heading', desc: 'Large section title', icon: Heading },
  { id: 'notebook', label: 'Notebook', desc: 'Nested branch space', icon: BookOpen },
  { id: 'section', label: 'Section', desc: 'Auto-group zone', icon: Frame },
  { id: 'shape', label: 'Shapes', desc: 'Flowchart & frames', icon: Shapes },
  { id: 'fontBox', label: 'Font Card', desc: 'Drop .ttf/.otf font', icon: CaseSensitive },
  { id: 'colorBox', label: 'Color Box', desc: 'Mixable hex swatch', icon: Palette },
  { id: 'collage', label: 'Collage', desc: 'Grid & overlap mats', icon: LayoutGrid },
  { id: 'list', label: 'List', desc: 'Bulleted notebook list', icon: List },
  { id: 'todo', label: 'Todo List', desc: 'Interactive checkboxes', icon: CheckSquare },
  { id: 'comment', label: 'Comment', desc: 'Margin callout bubble', icon: MessageCircle },
  { id: 'link', label: 'Link', desc: 'Clickable URL card', icon: Link2 },
  { id: 'emoji', label: 'Emoji', desc: 'Flat 2D & OS picker', icon: Smile },
  { id: 'image', label: 'Image', desc: 'From URL or device', icon: ImageIcon },
];

export function QuickAddModal({
  open,
  initialSubMode = null,
  replaceTargetId,
  onClose,
  onAddBlock,
  onStartTextDragMode,
  onAddImage,
}) {
  const [subMode, setSubMode] = useState(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [osEmojiInput, setOsEmojiInput] = useState('');
  const [colorDraft, setColorDraft] = useState('#2563EB');
  const [shapeStyle, setShapeStyle] = useState(SHAPE_PALETTE[0]);
  const [fontDragOver, setFontDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);
  const fontFileInputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setSubMode(initialSubMode || null);
      setErrorMsg('');
    }
  }, [open, initialSubMode]);

  if (!open) return null;

  const activeSub = replaceTargetId ? 'image' : subMode;

  const resetAndClose = () => {
    setSubMode(null);
    setLinkUrl('');
    setLinkTitle('');
    setImageUrl('');
    setOsEmojiInput('');
    setErrorMsg('');
    onClose();
  };

  const handleChooseOption = (id) => {
    setErrorMsg('');
    if (id === 'text') {
      onStartTextDragMode();
      resetAndClose();
      return;
    }
    if (
      id === 'link' ||
      id === 'emoji' ||
      id === 'image' ||
      id === 'colorBox' ||
      id === 'collage' ||
      id === 'shape' ||
      id === 'fontBox'
    ) {
      setSubMode(id);
      return;
    }
    onAddBlock(id);
    resetAndClose();
  };

  const handleCreateLink = (e) => {
    e.preventDefault();
    const normalized = normalizeWebUrl(linkUrl);
    if (!normalized) {
      setErrorMsg('Please enter a URL.');
      return;
    }
    const domain = extractDomainLabel(normalized);
    onAddBlock('link', {
      url: normalized,
      title: linkTitle.trim() || domain || normalized,
      domain,
      faviconUrl: getFaviconUrl(normalized),
    });
    resetAndClose();
  };

  const handleCreateColorBox = (e) => {
    e.preventDefault();
    const normalized = normalizeHexInput(colorDraft) || '#2563EB';
    onAddBlock('colorBox', { color: normalized });
    resetAndClose();
  };

  const handleSubmitImageUrl = (e) => {
    e.preventDefault();
    const trimmed = imageUrl.trim();
    if (!trimmed) {
      setErrorMsg('Paste an image URL or pick a file below.');
      return;
    }
    const safeSrc = sanitizeSafeImageSrc(trimmed);
    if (!safeSrc) {
      setErrorMsg(
        'Enter a valid http(s):// image URL or PNG/JPEG/WebP/GIF data URI (SVG/scripts blocked).'
      );
      return;
    }
    const domain = extractDomainLabel(safeSrc);
    onAddImage(
      safeSrc,
      domain ? `Clip from ${domain}` : 'Web Image',
      domain,
      replaceTargetId
    );
    resetAndClose();
  };

  const handleFiles = async (files) => {
    if (!files || files.length === 0) return;
    let addedCount = 0;
    for (const file of Array.from(files)) {
      if (!isAllowedRasterImageFile(file)) continue;
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const safeDataUrl = sanitizeSafeImageSrc(dataUrl);
        if (!safeDataUrl) continue;
        onAddImage(
          safeDataUrl,
          file.name.replace(/\.[^/.]+$/, '').slice(0, 36) || 'Uploaded Image',
          'Local file',
          replaceTargetId
        );
        addedCount += 1;
      } catch {
        // ignore unreadable file
      }
    }
    if (addedCount === 0) {
      setErrorMsg(
        'Unsupported or oversized file. Use PNG, JPG, WebP, GIF, BMP, or AVIF up to 15 MB.'
      );
      return;
    }
    resetAndClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4 backdrop-blur-[2px]"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-zinc-200 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              {replaceTargetId
                ? 'Swap Image Source'
                : activeSub === 'link'
                  ? 'Add Web Link'
                  : activeSub === 'emoji'
                    ? 'Insert 2D Emoji'
                    : activeSub === 'colorBox'
                      ? 'Add Color Box'
                      : activeSub === 'collage'
                        ? 'Choose Collage Template'
                        : activeSub === 'shape'
                          ? 'Insert Shape'
                          : activeSub === 'fontBox'
                            ? 'Add Font Card'
                            : activeSub === 'image'
                              ? 'Place Image'
                              : 'Toolbar Menu'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {activeSub
                ? 'Configure and place onto your dotnote space'
                : 'Choose a block or template to place on your notebook (Shift + A)'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close toolbar menu"
            onClick={resetAndClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!activeSub && (
          <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 gap-2">
            {BLOCK_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChooseOption(opt.id)}
                  className="flex flex-col items-start rounded-lg border border-zinc-200/90 bg-zinc-50/50 p-3 text-left transition-colors hover:border-blue-500 hover:bg-blue-50/50"
                >
                  <Icon className="h-4 w-4 text-blue-600" />
                  <span className="mt-2 text-xs font-semibold text-zinc-900">
                    {opt.label}
                  </span>
                  <span className="mt-0.5 text-[11px] text-zinc-500 leading-tight">
                    {opt.desc}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {activeSub === 'colorBox' && (
          <form onSubmit={handleCreateColorBox} className="mt-4 space-y-4">
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={normalizeHexInput(colorDraft) || '#2563EB'}
                onChange={(e) => setColorDraft(e.target.value.toUpperCase())}
                className="h-12 w-14 cursor-pointer rounded-lg border border-zinc-300 bg-transparent p-0.5"
              />
              <div className="flex-1">
                <label className="block text-xs font-medium text-zinc-700">
                  Hex Color Code
                </label>
                <input
                  type="text"
                  autoFocus
                  value={colorDraft}
                  onChange={(e) => setColorDraft(e.target.value)}
                  maxLength={7}
                  placeholder="#2563EB"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-[family-name:var(--font-mono)] text-sm uppercase text-zinc-900 outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-8 gap-1.5">
              {[
                '#2563EB',
                '#EF4444',
                '#F59E0B',
                '#10B981',
                '#8B5CF6',
                '#EC4899',
                '#C9B99B',
                '#1C1B18',
              ].map((sw) => (
                <button
                  key={sw}
                  type="button"
                  onClick={() => setColorDraft(sw)}
                  className={`h-7 rounded-md border ${
                    colorDraft.toUpperCase() === sw
                      ? 'ring-2 ring-blue-600 ring-offset-1 border-white'
                      : 'border-zinc-200'
                  }`}
                  style={{ backgroundColor: sw }}
                />
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setSubMode(null)}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
              >
                ← Back
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Place Color Box
              </button>
            </div>
          </form>
        )}

        {activeSub === 'collage' && (
          <div className="mt-4 space-y-4">
            <div className="max-h-[58vh] space-y-4 overflow-y-auto pr-1 thin-scroll">
              <div>
                <p className="mb-2 text-xs font-semibold text-zinc-700">
                  Overlapping Moodboard Collages
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {COLLAGE_TEMPLATES.filter((t) => t.layoutMode === 'overlap').map(
                    (tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          onAddBlock('collage', { template: tpl });
                          resetAndClose();
                        }}
                        className="flex flex-col items-center rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 transition-colors hover:border-blue-500 hover:bg-blue-50/40"
                      >
                        <div className="relative h-16 w-full rounded bg-white border border-zinc-200 overflow-hidden">
                          {(tpl.rects || []).map((r, idx) => (
                            <div
                              key={idx}
                              style={{
                                left: `${r.left}%`,
                                top: `${r.top}%`,
                                width: `${r.width}%`,
                                height: `${r.height}%`,
                                zIndex: r.z,
                                transform: `rotate(${r.rotate || 0}deg)`,
                              }}
                              className="absolute rounded-[2px] border border-white bg-zinc-300/85 shadow-xs"
                            />
                          ))}
                        </div>
                        <span className="mt-2 text-[11px] font-medium text-zinc-800 text-center leading-tight">
                          {tpl.label}
                        </span>
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-zinc-700">
                  Grid Collages
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {COLLAGE_TEMPLATES.filter((t) => t.layoutMode !== 'overlap').map(
                    (tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          onAddBlock('collage', { template: tpl });
                          resetAndClose();
                        }}
                        className="flex flex-col items-center rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 transition-colors hover:border-blue-500 hover:bg-blue-50/40"
                      >
                        <div
                          className="grid h-16 w-full gap-1 rounded bg-white p-1.5 border border-zinc-200"
                          style={{
                            gridTemplateColumns: `repeat(${tpl.cols}, minmax(0, 1fr))`,
                            gridTemplateRows: `repeat(${tpl.rows}, minmax(0, 1fr))`,
                          }}
                        >
                          {tpl.areas.map((a, idx) => (
                            <div
                              key={idx}
                              style={{
                                gridColumn: `${a.colStart} / span ${a.colSpan}`,
                                gridRow: `${a.rowStart} / span ${a.rowSpan}`,
                              }}
                              className="rounded-[2px] bg-zinc-200/80"
                            />
                          ))}
                        </div>
                        <span className="mt-2 text-[11px] font-medium text-zinc-800 text-center leading-tight">
                          {tpl.label}
                        </span>
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setSubMode(null)}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
              >
                ← Back
              </button>
            </div>
          </div>
        )}

        {activeSub === 'fontBox' && (
          <div className="mt-4 space-y-4">
            <input
              ref={fontFileInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const fontInfo = await loadFontFromFile(file);
                  onAddBlock('fontBox', fontInfo);
                  resetAndClose();
                } catch (err) {
                  setErrorMsg(err?.message || 'Failed to load font file.');
                }
              }}
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setFontDragOver(true);
              }}
              onDragLeave={() => setFontDragOver(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setFontDragOver(false);
                const file = e.dataTransfer?.files?.[0];
                if (!file) return;
                try {
                  const fontInfo = await loadFontFromFile(file);
                  onAddBlock('fontBox', fontInfo);
                  resetAndClose();
                } catch (err) {
                  setErrorMsg(err?.message || 'Failed to load font file.');
                }
              }}
              onClick={() => fontFileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
                fontDragOver
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-zinc-300 bg-zinc-50/70 hover:border-blue-500 hover:bg-blue-50/30'
              }`}
            >
              <CaseSensitive className="h-8 w-8 text-blue-600 mb-2" />
              <p className="text-sm font-semibold text-zinc-900">
                Drop .ttf, .otf, .woff, or .woff2 font here
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Or click to browse from your desktop. Drag the Font Card over any card on the canvas to apply its font.
              </p>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-rose-600">{errorMsg}</p>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setSubMode(null)}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddBlock('fontBox', {});
                  resetAndClose();
                }}
                className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Place Empty Font Card
              </button>
            </div>
          </div>
        )}

        {activeSub === 'shape' && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-600">
                Style & Palette
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {SHAPE_PALETTE.map((pal) => {
                  const active =
                    shapeStyle.fill === pal.fill && shapeStyle.stroke === pal.stroke;
                  return (
                    <button
                      key={pal.label}
                      type="button"
                      title={pal.label}
                      onClick={() => setShapeStyle(pal)}
                      className={`h-6 w-6 rounded-md border-2 transition-transform ${
                        active
                          ? 'scale-110 ring-2 ring-blue-600 ring-offset-1'
                          : 'hover:scale-105'
                      }`}
                      style={{
                        backgroundColor:
                          pal.fill === 'transparent' ? '#FFFFFF' : pal.fill,
                        borderColor: pal.stroke,
                        backgroundImage:
                          pal.fill === 'transparent'
                            ? 'linear-gradient(135deg, transparent 45%, #EF4444 45%, #EF4444 55%, transparent 55%)'
                            : undefined,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {SHAPE_KINDS.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => {
                    onAddBlock('shape', {
                      shapeKind: sh.id,
                      width: sh.defaultW,
                      height: sh.defaultH,
                      fillColor: shapeStyle.fill,
                      strokeColor: shapeStyle.stroke,
                      label: sh.label,
                    });
                    resetAndClose();
                  }}
                  className="flex flex-col items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 transition-colors hover:border-blue-500 hover:bg-blue-50/40"
                >
                  <svg
                    width={52}
                    height={42}
                    viewBox="0 0 52 42"
                    className="overflow-visible"
                  >
                    <path
                      d={getShapeSvgPath(sh.id, 52, 42, 4)}
                      fill={shapeStyle.fill}
                      stroke={shapeStyle.stroke}
                      strokeWidth={2}
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="mt-1.5 text-[11px] font-medium text-zinc-800 whitespace-nowrap">
                    {sh.label}
                  </span>
                </button>
              ))}
            </div>

            <div>
              <button
                type="button"
                onClick={() => setSubMode(null)}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
              >
                ← Back
              </button>
            </div>
          </div>
        )}

        {activeSub === 'link' && (
          <form onSubmit={handleCreateLink} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Website URL
              </label>
              <input
                type="text"
                autoFocus
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="https://are.na/..."
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Card Title (optional)
              </label>
              <input
                type="text"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="Reference inspiration"
                className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-600"
              />
            </div>
            {errorMsg && (
              <p className="text-xs font-medium text-rose-600">{errorMsg}</p>
            )}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setSubMode(null)}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
              >
                ← Back
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Place Link Card
              </button>
            </div>
          </form>
        )}

        {activeSub === 'emoji' && (
          <div className="mt-4 space-y-3">
            <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3">
              <label className="block text-xs font-semibold text-blue-900">
                System Emoji Picker (Win + . or Ctrl + Cmd + Space)
              </label>
              <input
                type="text"
                autoFocus
                value={osEmojiInput}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  if (val) {
                    onAddBlock('emoji', { emoji: val });
                    resetAndClose();
                  } else {
                    setOsEmojiInput('');
                  }
                }}
                placeholder="Press Win + . (Windows) or Ctrl + Cmd + Space (Mac) here…"
                className="mt-1.5 w-full rounded-md border border-blue-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-8 gap-2">
              {EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    onAddBlock('emoji', { emoji: em });
                    resetAndClose();
                  }}
                  className="flex h-11 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50/50 p-1.5 transition-transform hover:scale-110 hover:border-blue-500 hover:bg-blue-50/40"
                >
                  <Emoji2D emoji={em} size={26} />
                </button>
              ))}
            </div>
            <div>
              <button
                type="button"
                onClick={() => setSubMode(null)}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
              >
                ← Back
              </button>
            </div>
          </div>
        )}

        {activeSub === 'image' && (
          <div className="mt-4 space-y-3">
            <form onSubmit={handleSubmitImageUrl} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700">
                  Image URL
                </label>
                <input
                  type="text"
                  autoFocus
                  value={imageUrl}
                  onChange={(e) => {
                    setImageUrl(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="https://example.com/image.jpg"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-600"
                />
              </div>
              {errorMsg && (
                <p className="text-xs font-medium text-rose-600">{errorMsg}</p>
              )}
              <div className="flex items-center justify-between">
                {!replaceTargetId ? (
                  <button
                    type="button"
                    onClick={() => setSubMode(null)}
                    className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
                  >
                    ← Back
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  {replaceTargetId ? 'Update Image' : 'Place Image'}
                </button>
              </div>
            </form>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-zinc-200" />
              <span className="text-[11px] text-zinc-400">or</span>
              <div className="h-px flex-1 bg-zinc-200" />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.ico,.avif,image/png,image/jpeg,image/webp,image/gif,image/bmp,image/x-icon,image/avif"
              multiple={!replaceTargetId}
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-3 text-xs font-medium text-zinc-700 hover:border-blue-500 hover:bg-blue-50/40"
            >
              <Upload className="h-4 w-4 text-zinc-500" />
              <span>Upload image from computer</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
