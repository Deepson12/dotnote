import React, { useRef, useState } from 'react';
import {
  CheckSquare,
  Heading,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List,
  MessageCircle,
  Palette,
  Smile,
  StickyNote,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { COLLAGE_TEMPLATES, EMOJI_CHOICES } from '../data/starterSpread';
import { extractDomainLabel, normalizeHexInput, readFileAsDataUrl } from '../utils/canvasHelpers';
import { Emoji2D } from './Emoji2D';

const BLOCK_OPTIONS = [
  { id: 'note', label: 'Note', desc: 'Kraft or sticky note', icon: StickyNote },
  { id: 'text', label: 'Text', desc: 'Drag box on canvas', icon: Type },
  { id: 'heading', label: 'Heading', desc: 'Large section title', icon: Heading },
  { id: 'list', label: 'List', desc: 'Bulleted notebook list', icon: List },
  { id: 'todo', label: 'Todo List', desc: 'Interactive checkboxes', icon: CheckSquare },
  { id: 'comment', label: 'Comment', desc: 'Margin callout bubble', icon: MessageCircle },
  { id: 'link', label: 'Link', desc: 'Bookmark web card', icon: Link2 },
  { id: 'emoji', label: 'Emoji', desc: 'Flat 2D & OS picker', icon: Smile },
  { id: 'colorBox', label: 'Color Box', desc: 'Mixable hex swatch', icon: Palette },
  { id: 'collage', label: 'Collage', desc: 'Moodboard grid frame', icon: LayoutGrid },
  { id: 'image', label: 'Image', desc: 'From URL or device', icon: ImageIcon },
];

export function QuickAddModal({
  open,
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
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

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
      id === 'collage'
    ) {
      setSubMode(id);
      return;
    }
    onAddBlock(id);
    resetAndClose();
  };

  const handleCreateLink = (e) => {
    e.preventDefault();
    const raw = linkUrl.trim();
    if (!raw) {
      setErrorMsg('Please enter a URL.');
      return;
    }
    const normalized =
      raw.startsWith('http://') || raw.startsWith('https://')
        ? raw
        : `https://${raw}`;
    onAddBlock('link', {
      url: normalized,
      title: linkTitle.trim() || extractDomainLabel(normalized) || normalized,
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
    const domain = extractDomainLabel(trimmed);
    onAddImage(
      trimmed,
      domain ? `Clip from ${domain}` : 'Web Image',
      domain,
      replaceTargetId
    );
    resetAndClose();
  };

  const handleFiles = async (files) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await readFileAsDataUrl(file);
      onAddImage(
        dataUrl,
        file.name.replace(/\.[^/.]+$/, '').slice(0, 36) || 'Uploaded Image',
        'Local file',
        replaceTargetId
      );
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
            <div className="grid grid-cols-3 gap-2.5">
              {COLLAGE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onAddBlock('collage', { template: tpl });
                    resetAndClose();
                  }}
                  className="flex flex-col items-center rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 transition-colors hover:border-blue-500 hover:bg-blue-50/40"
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
                  <span className="mt-2 text-xs font-medium text-zinc-800">
                    {tpl.label}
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
              accept="image/*"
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
