import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ChevronDown,
  Copy,
  GitBranchPlus,
  Group,
  Link2,
  Lock,
  MessageSquare,
  Paintbrush,
  ScanSearch,
  Sparkles,
  Spline,
  Trash2,
  Type,
  Ungroup,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  HANDWRITING_FONTS,
  HIGHLIGHTER_COLORS,
  PT_PRESETS,
} from '../data/starterSpread';
import { extractDomainLabel, normalizeWebUrl } from '../utils/canvasHelpers';
import { formatColorDisplay } from '../utils/colorUtils';
import { SHAPE_KINDS } from '../utils/shapePaths';
import { ColorPickerPopover } from './ColorPickerPopover';

const HARMONY_TYPES = [
  { id: 'complementary', label: 'Complementary (+1)' },
  { id: 'split-complementary', label: 'Split Complementary (+2)' },
  { id: 'analogous', label: 'Analogous (+2)' },
  { id: 'triadic', label: 'Triadic (+2)' },
  { id: 'tetradic', label: 'Tetradic (+3)' },
  { id: 'square', label: 'Square (+3)' },
];

export function SelectionBar({
  selectedItems,
  bendModeActive,
  copyDesignTargetId,
  activeCollageSlotId,
  onToggleBendMode,
  onResetArrowBends,
  onPlaceTextAtArrow,
  onGenerateHarmony,
  onGenerateTones,
  onUpdateCollageSlotFit,
  onClearCollageSlot,
  onLayerAction,
  onUpdateItem,
  onToggleCopyDesignMode,
  onLoadFontFile,
  onUpdateCollageSlotProps,
  onBringCollageSlotForward,
  onOpenSizeTest,
  onGroupSelected,
  onUngroupSelected,
  onOpenNotebook,
  onCreateBranchNotebook,
  onReleaseSectionItems,
  onDuplicateSelected,
  onDeleteSelected,
}) {
  const [harmonyMenuOpen, setHarmonyMenuOpen] = useState(false);
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [widthDraft, setWidthDraft] = useState('');
  const [heightDraft, setHeightDraft] = useState('');
  const [rotDraft, setRotDraft] = useState('0');
  const fontFileRef = React.useRef(null);

  const isMulti = Boolean(selectedItems && selectedItems.length > 1);
  const item = selectedItems?.[0] || null;

  useEffect(() => {
    if (!item || isMulti) return;
    setWidthDraft(String(Math.round(item.width || 0)));
    setHeightDraft(String(Math.round(item.height || 0)));
    setRotDraft(String(Math.round((item.rotation || 0) * 10) / 10));
  }, [item?.id, item?.width, item?.height, item?.rotation, isMulti]);

  useEffect(() => {
    setLinkPopoverOpen(false);
    setHarmonyMenuOpen(false);
    setFormatMenuOpen(false);
    if (item && !isMulti) {
      setLinkDraft(item.type === 'link' ? item.url || '' : item.linkUrl || '');
    }
  }, [item?.id, isMulti]);

  if (!selectedItems || selectedItems.length === 0 || !item) return null;

  const isTextLike = (it) =>
    it.type === 'note' ||
    it.type === 'text' ||
    it.type === 'heading' ||
    it.type === 'list';

  const canCopyDesign =
    !isMulti &&
    (item.type === 'image' ||
      isTextLike(item) ||
      item.type === 'arrow' ||
      item.type === 'stroke' ||
      item.type === 'colorBox' ||
      item.type === 'collage' ||
      item.type === 'todo' ||
      item.type === 'comment' ||
      item.type === 'link' ||
      item.type === 'shape');

  const isCopyPickActive = !isMulti && copyDesignTargetId === item.id;

  const pillBtn = (active) =>
    `min-h-[36px] sm:min-h-0 rounded-md px-2.5 sm:px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
      active
        ? 'bg-zinc-900 text-white'
        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
    }`;

  const iconBtnClass =
    'flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900';

  const aspectLocked = item.aspectLocked !== false;

  const commitDimension = (axis, rawValue) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
      setWidthDraft(String(Math.round(item.width)));
      setHeightDraft(String(Math.round(item.height)));
      return;
    }
    const currW = Math.max(36, Math.round(item.width || 100));
    const currH = Math.max(24, Math.round(item.height || 100));
    const ratio = currW / currH;

    if (axis === 'w') {
      const nextW = Math.max(36, Math.min(4000, Math.round(parsed)));
      const nextH = aspectLocked
        ? Math.max(24, Math.min(4000, Math.round(nextW / ratio)))
        : currH;
      setWidthDraft(String(nextW));
      setHeightDraft(String(nextH));
      if (nextW !== item.width || nextH !== item.height) {
        onUpdateItem(item.id, { width: nextW, height: nextH });
      }
    } else {
      const nextH = Math.max(24, Math.min(4000, Math.round(parsed)));
      const nextW = aspectLocked
        ? Math.max(36, Math.min(4000, Math.round(nextH * ratio)))
        : currW;
      setWidthDraft(String(nextW));
      setHeightDraft(String(nextH));
      if (nextW !== item.width || nextH !== item.height) {
        onUpdateItem(item.id, { width: nextW, height: nextH });
      }
    }
  };

  const commitRotation = (rawValue) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
      setRotDraft(String(Math.round((item.rotation || 0) * 10) / 10));
      return;
    }
    const clamped = Math.max(-360, Math.min(360, Math.round(parsed * 10) / 10));
    setRotDraft(String(clamped));
    if (clamped !== (item.rotation || 0)) {
      onUpdateItem(item.id, { rotation: clamped });
    }
  };

  const saveCardLink = () => {
    const normalized = normalizeWebUrl(linkDraft);
    if (item.type === 'link') {
      if (normalized) {
        onUpdateItem(item.id, {
          url: normalized,
          domain: extractDomainLabel(normalized),
        });
      }
    } else {
      onUpdateItem(item.id, { linkUrl: normalized || undefined });
    }
    setLinkPopoverOpen(false);
  };

  const clearCardLink = () => {
    setLinkDraft('');
    if (item.type !== 'link') {
      onUpdateItem(item.id, { linkUrl: undefined });
    }
    setLinkPopoverOpen(false);
  };

  // Multi-select grouping status
  const firstGroupId = selectedItems[0]?.groupId;
  const allSameGroup =
    Boolean(firstGroupId) &&
    selectedItems.every((it) => it.groupId === firstGroupId);
  const anyGrouped = selectedItems.some((it) => Boolean(it.groupId));

  // Active collage slot or first slot
  const activeSlot =
    item.type === 'collage'
      ? (item.slots || []).find((s) => s.id === activeCollageSlotId) ||
        item.slots?.[0]
      : null;

  const hasCardLink = Boolean(item.type === 'link' ? item.url : item.linkUrl);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed top-[62px] sm:top-[68px] left-1/2 z-30 flex max-h-[32vh] max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 overflow-y-auto rounded-xl border border-zinc-200/90 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur-sm sm:max-h-none sm:overflow-visible"
    >
      {isMulti ? (
        <>
          <span className="px-2 text-xs font-semibold text-zinc-800 tabular-nums">
            {selectedItems.length} selected
          </span>
          {!allSameGroup && onGroupSelected && (
            <button
              type="button"
              title="Group selected items together (Ctrl+G)"
              onClick={onGroupSelected}
              className="flex min-h-[40px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap"
            >
              <Group className="h-3.5 w-3.5 text-blue-600" />
              <span>Group</span>
            </button>
          )}
          {anyGrouped && onUngroupSelected && (
            <button
              type="button"
              title="Ungroup selected items (Ctrl+Shift+G)"
              onClick={onUngroupSelected}
              className="flex min-h-[40px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-200 whitespace-nowrap"
            >
              <Ungroup className="h-3.5 w-3.5" />
              <span>Ungroup</span>
            </button>
          )}
        </>
      ) : (
        <>
          {item.type === 'image' && (
            <>
              <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5">
                {[
                  { id: 'none', label: 'Raw' },
                  { id: 'archival', label: 'Border' },
                  { id: 'polaroid', label: 'Polaroid' },
                  { id: 'cutout', label: 'Soft' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdateItem(item.id, { frame: f.id })}
                    className={pillBtn(item.frame === f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="h-4 w-px bg-zinc-200" />

              {/* Custom Width & Height + Aspect Ratio Lock */}
              <div className="flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-1.5 py-0.5">
                <label className="flex items-center gap-0.5 text-[10px] font-medium text-zinc-400">
                  <span>W</span>
                  <input
                    type="number"
                    min={36}
                    max={4000}
                    aria-label="Image width in pixels"
                    value={widthDraft}
                    onChange={(e) => setWidthDraft(e.target.value)}
                    onBlur={(e) => commitDimension('w', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitDimension('w', e.currentTarget.value);
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-12 bg-transparent text-center font-[family-name:var(--font-mono)] text-[11px] text-zinc-800 outline-none tabular-nums"
                  />
                </label>

                <button
                  type="button"
                  title={
                    aspectLocked
                      ? 'Aspect ratio locked (click to unlock)'
                      : 'Aspect ratio unlocked (click to lock)'
                  }
                  onClick={() =>
                    onUpdateItem(item.id, { aspectLocked: !aspectLocked })
                  }
                  className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                    aspectLocked
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
                  }`}
                >
                  {aspectLocked ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Unlock className="h-3 w-3" />
                  )}
                </button>

                <label className="flex items-center gap-0.5 text-[10px] font-medium text-zinc-400">
                  <span>H</span>
                  <input
                    type="number"
                    min={24}
                    max={4000}
                    aria-label="Image height in pixels"
                    value={heightDraft}
                    onChange={(e) => setHeightDraft(e.target.value)}
                    onBlur={(e) => commitDimension('h', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitDimension('h', e.currentTarget.value);
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-12 bg-transparent text-center font-[family-name:var(--font-mono)] text-[11px] text-zinc-800 outline-none tabular-nums"
                  />
                </label>
              </div>

              {onOpenSizeTest && (
                <button
                  type="button"
                  title="Preview favicon, avatar, app icon, and 16:9 OG sizes"
                  onClick={() => onOpenSizeTest(item)}
                  className="flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap"
                >
                  <ScanSearch className="h-3.5 w-3.5 text-blue-600" />
                  <span>Size Test</span>
                </button>
              )}

              <div className="h-4 w-px bg-zinc-200" />

              <select
                aria-label="Notebook mount"
                value={item.mount}
                onChange={(e) =>
                  onUpdateItem(item.id, { mount: e.target.value })
                }
                className="h-9 sm:h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
              >
                <option value="none">No Tape / Pin</option>
                <option value="washi">Washi Tape</option>
                <option value="masking">Kraft Masking</option>
                <option value="corners">Photo Corners</option>
                <option value="pin">Push Pin</option>
                <option value="clip">Paperclip</option>
              </select>

              <button
                type="button"
                onClick={() =>
                  onUpdateItem(item.id, { showCaption: !item.showCaption })
                }
                className={`flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
                  item.showCaption
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Caption</span>
              </button>

              {item.showCaption && (
                <>
                  <ColorPickerPopover
                    label="Caption Ink"
                    color={item.captionColor || '#1C1B18'}
                    onChange={(c) => onUpdateItem(item.id, { captionColor: c })}
                  />
                  <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5">
                    <button
                      type="button"
                      title="Truncate long caption with ..."
                      onClick={() =>
                        onUpdateItem(item.id, { captionWrap: false })
                      }
                      className={pillBtn(!item.captionWrap)}
                    >
                      ...
                    </button>
                    <button
                      type="button"
                      title="Wrap full caption text vertically"
                      onClick={() =>
                        onUpdateItem(item.id, { captionWrap: true })
                      }
                      className={pillBtn(Boolean(item.captionWrap))}
                    >
                      Wrap
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {item.type === 'section' && (
            <>
              <ColorPickerPopover
                label="Section Tint"
                color={item.bgColor || '#2563EB'}
                onChange={(c) => onUpdateItem(item.id, { bgColor: c })}
              />
              {onReleaseSectionItems && (
                <button
                  type="button"
                  title="Detach cards from this section without deleting them"
                  onClick={() => onReleaseSectionItems(item.id)}
                  className="flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-200 whitespace-nowrap"
                >
                  <Ungroup className="h-3.5 w-3.5" />
                  <span>Release Items</span>
                </button>
              )}
            </>
          )}

          {item.type === 'notebook' && (
            <>
              <input
                type="text"
                aria-label="Notebook title"
                value={item.name || item.childBoard?.title || ''}
                onChange={(e) =>
                  onUpdateItem(item.id, {
                    name: e.target.value,
                    childBoard: item.childBoard
                      ? { ...item.childBoard, title: e.target.value }
                      : undefined,
                  })
                }
                placeholder="Notebook"
                className="h-9 sm:h-7 w-36 rounded-md border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-800 outline-none focus:border-blue-500"
              />
              {onCreateBranchNotebook && (
                <button
                  type="button"
                  title="Create a branch sub-notebook inside this notebook"
                  onClick={() => onCreateBranchNotebook(item)}
                  className="flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md bg-blue-50 px-2.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                >
                  <GitBranchPlus className="h-3.5 w-3.5" />
                  <span>+ Branch Sub-Notebook</span>
                </button>
              )}
              <ColorPickerPopover
                label="Square Color"
                color={item.bgColor || '#FCF9EE'}
                onChange={(c) => onUpdateItem(item.id, { bgColor: c })}
              />
            </>
          )}

          {item.type === 'colorBox' && (
            <>
              <ColorPickerPopover
                label="Swatch Color"
                color={item.color || '#2563EB'}
                onChange={(c) =>
                  onUpdateItem(item.id, { color: c, name: c })
                }
              />

              {/* Harmonies Generator */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setHarmonyMenuOpen((v) => !v);
                    setFormatMenuOpen(false);
                    setLinkPopoverOpen(false);
                  }}
                  className="flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-200 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                  <span>Harmonies</span>
                  <ChevronDown className="h-3 w-3 text-zinc-500" />
                </button>

                {harmonyMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setHarmonyMenuOpen(false)}
                    />
                    <div className="absolute top-full left-0 z-50 mt-2 w-48 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl">
                      {HARMONY_TYPES.map((ht) => (
                        <button
                          key={ht.id}
                          type="button"
                          onClick={() => {
                            onGenerateHarmony(item, ht.id);
                            setHarmonyMenuOpen(false);
                          }}
                          className="w-full rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-zinc-700 hover:bg-blue-50 hover:text-blue-700"
                        >
                          {ht.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Tones & Shades Generator */}
              <button
                type="button"
                onClick={() => onGenerateTones(item)}
                className="min-h-[38px] sm:min-h-0 sm:h-7 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-200 whitespace-nowrap"
              >
                Tones & Shades
              </button>

              {/* Color Formats (HEX / RGB / CMYK / HSL) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setFormatMenuOpen((v) => !v);
                    setHarmonyMenuOpen(false);
                    setLinkPopoverOpen(false);
                  }}
                  className="flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
                >
                  <span>{item.format || 'HEX'}</span>
                  <ChevronDown className="h-3 w-3 text-zinc-400" />
                </button>

                {formatMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setFormatMenuOpen(false)}
                    />
                    <div className="absolute top-full left-0 z-50 mt-2 w-56 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl">
                      {['HEX', 'RGB', 'CMYK', 'HSL'].map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            onUpdateItem(item.id, { format: fmt });
                            setFormatMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs ${
                            (item.format || 'HEX') === fmt
                              ? 'bg-blue-50 text-blue-700 font-semibold'
                              : 'text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          <span>{fmt}</span>
                          <span className="font-[family-name:var(--font-mono)] text-[10px] text-zinc-500">
                            {formatColorDisplay(item.color, fmt)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5">
                <button
                  type="button"
                  title="Truncate long value with ..."
                  onClick={() => onUpdateItem(item.id, { wrapText: false })}
                  className={pillBtn(!item.wrapText)}
                >
                  ...
                </button>
                <button
                  type="button"
                  title="Show full text wrapped"
                  onClick={() => onUpdateItem(item.id, { wrapText: true })}
                  className={pillBtn(Boolean(item.wrapText))}
                >
                  Wrap
                </button>
              </div>
            </>
          )}

          {item.type === 'collage' && (
            <>
              <span className="px-1.5 text-[11px] font-medium text-zinc-500">
                {activeSlot
                  ? `Box ${(item.slots || []).indexOf(activeSlot) + 1}`
                  : 'All Boxes'}
              </span>

              <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5">
                {[
                  { id: 'fill', label: 'Fill' },
                  { id: 'fit', label: 'Fit' },
                  { id: 'repeat', label: 'Repeat' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onUpdateCollageSlotFit(item.id, activeSlot?.id, m.id)
                    }
                    className={pillBtn(
                      (activeSlot?.fitMode || 'fill') === m.id
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="h-4 w-px bg-zinc-200" />

              {item.layoutMode === 'overlap' ? (
                <>
                  {activeSlot && (
                    <>
                      <select
                        aria-label="Overlap frame style"
                        value={activeSlot.rect?.frame || 'raw'}
                        onChange={(e) =>
                          onUpdateCollageSlotProps(item.id, activeSlot.id, {
                            frame: e.target.value,
                          })
                        }
                        className="h-9 sm:h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
                      >
                        <option value="raw">Raw</option>
                        <option value="archival">Border</option>
                        <option value="polaroid">Polaroid</option>
                      </select>

                      <button
                        type="button"
                        title="Bring this image above overlapping layers"
                        onClick={() =>
                          onBringCollageSlotForward(item.id, activeSlot.id)
                        }
                        className="flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        <ArrowUp className="h-3 w-3" />
                        <span>Bring Up</span>
                      </button>
                    </>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5">
                    {[
                      { id: 'raw', label: 'Raw' },
                      { id: 'archival', label: 'Border' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onUpdateItem(item.id, { frame: f.id })}
                        className={pillBtn((item.frame || 'raw') === f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Collage gap"
                    value={item.gap ?? 6}
                    onChange={(e) =>
                      onUpdateItem(item.id, { gap: Number(e.target.value) })
                    }
                    className="h-9 sm:h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
                  >
                    <option value={0}>No Gap</option>
                    <option value={4}>Tight Gap</option>
                    <option value={6}>Standard Gap</option>
                    <option value={12}>Wide Gap</option>
                  </select>
                </>
              )}

              {activeSlot?.src && (
                <button
                  type="button"
                  onClick={() => onClearCollageSlot(item.id, activeSlot.id)}
                  className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100"
                >
                  Clear Box
                </button>
              )}
            </>
          )}

          {isTextLike(item) && (
            <>
              {(item.type === 'note' || item.type === 'text') && (
                <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5">
                  {[
                    { id: 'none', label: 'Direct' },
                    { id: 'kraft', label: 'Kraft' },
                    { id: 'ivory', label: 'Sticky' },
                    { id: 'ruled', label: 'Ruled' },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onUpdateItem(item.id, { backing: b.id })}
                      className={pillBtn((item.backing || 'none') === b.id)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              )}

              <select
                aria-label="Handwriting font"
                value={item.fontFamily || 'Caveat'}
                onChange={(e) =>
                  onUpdateItem(item.id, {
                    fontFamily: e.target.value,
                    fontDataUrl: '',
                  })
                }
                className="h-9 sm:h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
              >
                {item.fontFamily &&
                  !HANDWRITING_FONTS.some((f) => f.id === item.fontFamily) && (
                    <option value={item.fontFamily}>Custom Font</option>
                  )}
                {HANDWRITING_FONTS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>

              <div className="flex items-center rounded-md border border-zinc-200 bg-white">
                <button
                  type="button"
                  title="Decrease pt"
                  onClick={() =>
                    onUpdateItem(item.id, {
                      fontSizePt: Math.max(8, (item.fontSizePt || 18) - 2),
                    })
                  }
                  className="px-2 sm:px-1.5 py-1.5 sm:py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
                >
                  −
                </button>
                <select
                  aria-label="Font size in pt"
                  value={
                    PT_PRESETS.includes(item.fontSizePt || 18)
                      ? item.fontSizePt || 18
                      : 'custom'
                  }
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isNaN(val)) {
                      onUpdateItem(item.id, { fontSizePt: val });
                    }
                  }}
                  className="h-7 sm:h-6 bg-transparent px-1 font-[family-name:var(--font-mono)] text-[11px] tabular-nums text-zinc-800 outline-none"
                >
                  {!PT_PRESETS.includes(item.fontSizePt || 18) && (
                    <option value="custom">{item.fontSizePt}pt</option>
                  )}
                  {PT_PRESETS.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}pt
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  title="Increase pt"
                  onClick={() =>
                    onUpdateItem(item.id, {
                      fontSizePt: Math.min(120, (item.fontSizePt || 18) + 2),
                    })
                  }
                  className="px-2 sm:px-1.5 py-1.5 sm:py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
                >
                  +
                </button>
              </div>

              <ColorPickerPopover
                label="Text Color"
                color={item.inkColor || '#1C1B18'}
                onChange={(c) => onUpdateItem(item.id, { inkColor: c })}
              />
            </>
          )}

          {item.type === 'arrow' && (
            <>
              <select
                aria-label="Arrow body style"
                title="Arrow shaft style"
                value={item.strokeStyle || 'solid'}
                onChange={(e) =>
                  onUpdateItem(item.id, { strokeStyle: e.target.value })
                }
                className="h-9 sm:h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
              >
                <option value="solid">Solid Line</option>
                <option value="dashed">Dashed Line</option>
                <option value="dotted">Dotted Line</option>
                <option value="dashdot">Dash-Dot Line</option>
              </select>

              <select
                aria-label="Arrow head style"
                title="Arrow head style"
                value={item.headStyle || 'open'}
                onChange={(e) =>
                  onUpdateItem(item.id, { headStyle: e.target.value })
                }
                className="h-9 sm:h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
              >
                <option value="open">Open Head</option>
                <option value="filled">Filled Triangle</option>
                <option value="hollow">Hollow Triangle</option>
                <option value="circle">Circle Tip</option>
                <option value="diamond">Diamond Tip</option>
                <option value="bar">Flat Bar</option>
              </select>

              <button
                type="button"
                title="Click on the arrow shaft to insert a draggable bend point"
                onClick={onToggleBendMode}
                className={`flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  bendModeActive
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                <Spline className="h-3.5 w-3.5" />
                <span>
                  {bendModeActive ? 'Click Arrow to Bend' : 'Bend Point'}
                </span>
              </button>

              {item.bends && item.bends.length > 0 && (
                <button
                  type="button"
                  title="Straighten arrow"
                  onClick={() => onResetArrowBends(item.id)}
                  className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 whitespace-nowrap"
                >
                  Straighten
                </button>
              )}

              <button
                type="button"
                title="Place a text box at the tail of this arrow"
                onClick={() => onPlaceTextAtArrow(item)}
                className="flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap"
              >
                <Type className="h-3.5 w-3.5 text-blue-600" />
                <span>Place Text</span>
              </button>

              <div className="h-4 w-px bg-zinc-200" />
            </>
          )}

          {(item.type === 'stroke' || item.type === 'arrow') && (
            <>
              <ColorPickerPopover
                label={
                  item.type === 'stroke' && item.mode === 'highlighter'
                    ? 'Marker Color'
                    : 'Stroke Color'
                }
                color={item.color || '#1C1B18'}
                swatches={
                  item.type === 'stroke' && item.mode === 'highlighter'
                    ? HIGHLIGHTER_COLORS.map((c) => c.value)
                    : undefined
                }
                onChange={(c) => onUpdateItem(item.id, { color: c })}
              />
              <div className="flex items-center gap-0.5">
                {(item.type === 'stroke' && item.mode === 'highlighter'
                  ? [12, 18, 26]
                  : [2, 4, 7]
                ).map((w, idx) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onUpdateItem(item.id, { strokeWidth: w })}
                    className={pillBtn(item.strokeWidth === w)}
                  >
                    {idx === 0 ? 'Fine' : idx === 1 ? 'Med' : 'Bold'}
                  </button>
                ))}
              </div>
            </>
          )}

          {item.type === 'shape' && (
            <>
              <select
                aria-label="Shape type"
                value={item.shapeKind || 'rectangle'}
                onChange={(e) =>
                  onUpdateItem(item.id, { shapeKind: e.target.value })
                }
                className="h-9 sm:h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
              >
                {SHAPE_KINDS.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.label}
                  </option>
                ))}
              </select>

              <ColorPickerPopover
                label="Fill"
                color={
                  item.fillColor && item.fillColor !== 'transparent'
                    ? item.fillColor
                    : '#FBF7EA'
                }
                onChange={(c) => onUpdateItem(item.id, { fillColor: c })}
              />

              <button
                type="button"
                title="Toggle transparent outline-only fill"
                onClick={() =>
                  onUpdateItem(item.id, {
                    fillColor:
                      item.fillColor === 'transparent' ? '#FBF7EA' : 'transparent',
                  })
                }
                className={pillBtn(item.fillColor === 'transparent')}
              >
                No Fill
              </button>

              <div className="h-4 w-px bg-zinc-200" />

              <ColorPickerPopover
                label="Border"
                color={
                  item.strokeColor && item.strokeColor !== 'transparent'
                    ? item.strokeColor
                    : '#1C1B18'
                }
                onChange={(c) =>
                  onUpdateItem(item.id, {
                    strokeColor: c,
                    strokeWidth:
                      (item.strokeWidth ?? 2) === 0 ? 2 : item.strokeWidth ?? 2,
                  })
                }
              />

              <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5">
                {[
                  { label: '0', w: 0 },
                  { label: 'Thin', w: 2 },
                  { label: 'Med', w: 4 },
                  { label: 'Bold', w: 6 },
                ].map((b) => (
                  <button
                    key={b.w}
                    type="button"
                    onClick={() => onUpdateItem(item.id, { strokeWidth: b.w })}
                    className={pillBtn((item.strokeWidth ?? 2) === b.w)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {item.type === 'fontBox' && (
            <>
              <input
                ref={fontFileRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onLoadFontFile(item.id, file);
                }}
              />
              <button
                type="button"
                onClick={() => fontFileRef.current?.click()}
                className="flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1.5 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5 text-blue-600" />
                <span>{item.fontFamily ? 'Swap Font File' : 'Upload Font'}</span>
              </button>
              <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100/80 p-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateItem(item.id, { wrapText: false })}
                  className={pillBtn(!item.wrapText)}
                >
                  ...
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateItem(item.id, { wrapText: true })}
                  className={pillBtn(Boolean(item.wrapText))}
                >
                  Wrap
                </button>
              </div>
            </>
          )}
        </>
      )}

      {/* Attach / Edit Link on any card */}
      {!isMulti && item.type !== 'arrow' && item.type !== 'stroke' && (
        <div className="relative">
          <button
            type="button"
            title={hasCardLink ? 'Edit attached web link' : 'Attach clickable web link'}
            onClick={() => {
              setLinkDraft(
                item.type === 'link' ? item.url || '' : item.linkUrl || ''
              );
              setLinkPopoverOpen((v) => !v);
              setHarmonyMenuOpen(false);
              setFormatMenuOpen(false);
            }}
            className={`flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
              hasCardLink
                ? 'bg-blue-50 text-blue-700'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>{hasCardLink ? 'Linked' : 'Link'}</span>
          </button>

          {linkPopoverOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setLinkPopoverOpen(false)}
              />
              <div className="fixed sm:absolute top-28 sm:top-full left-1/2 sm:left-0 z-50 mt-2 w-72 -translate-x-1/2 sm:translate-x-0 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xl">
                <p className="mb-1.5 text-[11px] font-medium text-zinc-700">
                  {item.type === 'link' ? 'Destination URL' : 'Attach Web Link'}
                </p>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={linkDraft}
                    onChange={(e) => setLinkDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveCardLink();
                      if (e.key === 'Escape') setLinkPopoverOpen(false);
                    }}
                    placeholder="https://example.com"
                    className="h-8 flex-1 rounded-md border border-zinc-200 px-2 text-xs text-zinc-800 outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={saveCardLink}
                    className="h-8 rounded-md bg-blue-600 px-2.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Save
                  </button>
                </div>
                {hasCardLink && item.type !== 'link' && (
                  <button
                    type="button"
                    onClick={clearCardLink}
                    className="mt-1.5 text-[11px] font-medium text-rose-600 hover:underline"
                  >
                    Remove attached link
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {canCopyDesign && (
        <>
          <div className="h-4 w-px bg-zinc-200" />
          <button
            type="button"
            title="Click then click another similar object to copy its design onto this object"
            onClick={() => onToggleCopyDesignMode(item)}
            className={`flex min-h-[38px] sm:min-h-0 sm:h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              isCopyPickActive
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <Paintbrush
              className={`h-3.5 w-3.5 ${isCopyPickActive ? 'text-white' : 'text-zinc-500'}`}
            />
            <span>
              {isCopyPickActive ? 'Click similar item...' : 'Copy Design'}
            </span>
          </button>
        </>
      )}

      <div className="h-4 w-px bg-zinc-200" />

      {/* Layering Controls */}
      <div className="flex items-center gap-0.5" role="group" aria-label="Layering">
        <button
          type="button"
          title="Bring to Front (])"
          onClick={() => onLayerAction('front')}
          className={iconBtnClass}
        >
          <ArrowUpToLine className="h-3.5 w-3.5" />
        </button>
        {!isMulti && (
          <>
            <button
              type="button"
              title="Bring Forward"
              onClick={() => onLayerAction('forward')}
              className={iconBtnClass}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Send Backward"
              onClick={() => onLayerAction('backward')}
              className={iconBtnClass}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          title="Send to Back ([)"
          onClick={() => onLayerAction('back')}
          className={iconBtnClass}
        >
          <ArrowDownToLine className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Direct Rotation Angle Input (double-click resets to 0°) */}
      {!isMulti &&
        item.type !== 'arrow' &&
        item.type !== 'stroke' &&
        item.type !== 'section' && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Rotate -15°"
            onClick={() =>
              onUpdateItem(item.id, {
                rotation: Math.max(-360, Math.round((item.rotation || 0) - 15)),
              })
            }
            className="flex sm:hidden h-9 px-2 items-center justify-center rounded-md border border-zinc-200 bg-white text-[11px] font-medium text-zinc-700"
          >
            -15°
          </button>
          <div
            onDoubleClick={() => {
              setRotDraft('0');
              onUpdateItem(item.id, { rotation: 0 });
            }}
            title="Enter rotation (-360° to 360°). Double-click to reset to 0°"
            className="flex h-9 sm:h-7 items-center rounded-md border border-zinc-200 bg-white px-1.5"
          >
            <input
              type="number"
              min={-360}
              max={360}
              step={1}
              aria-label="Rotation angle in degrees"
              value={rotDraft}
              onChange={(e) => setRotDraft(e.target.value)}
              onBlur={(e) => commitRotation(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitRotation(e.currentTarget.value);
                  e.currentTarget.blur();
                }
              }}
              className="w-11 bg-transparent text-right font-[family-name:var(--font-mono)] text-[11px] text-zinc-800 outline-none tabular-nums"
            />
            <span className="ml-0.5 select-none text-[11px] text-zinc-400">
              °
            </span>
          </div>
          <button
            type="button"
            title="Rotate +15°"
            onClick={() =>
              onUpdateItem(item.id, {
                rotation: Math.min(360, Math.round((item.rotation || 0) + 15)),
              })
            }
            className="flex sm:hidden h-9 px-2 items-center justify-center rounded-md border border-zinc-200 bg-white text-[11px] font-medium text-zinc-700"
          >
            +15°
          </button>
        </div>
      )}

      <div className="h-4 w-px bg-zinc-200" />

      {!isMulti && (
        <button
          type="button"
          title={item.locked ? 'Unlock' : 'Lock'}
          onClick={() => onUpdateItem(item.id, { locked: !item.locked })}
          className={`flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-md ${
            item.locked
              ? 'bg-amber-50 text-amber-700'
              : 'text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          {item.locked ? (
            <Lock className="h-3.5 w-3.5" />
          ) : (
            <Unlock className="h-3.5 w-3.5" />
          )}
        </button>
      )}

      <button
        type="button"
        title="Duplicate (Ctrl+D)"
        onClick={onDuplicateSelected}
        className={iconBtnClass}
      >
        <Copy className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title="Delete (Del / Backspace)"
        onClick={onDeleteSelected}
        className="flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-rose-50 hover:text-rose-600"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

