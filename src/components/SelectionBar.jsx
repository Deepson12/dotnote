import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ChevronDown,
  Copy,
  Lock,
  MessageSquare,
  Paintbrush,
  RotateCcw,
  Sparkles,
  Spline,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import {
  HANDWRITING_FONTS,
  HIGHLIGHTER_COLORS,
  PT_PRESETS,
} from '../data/starterSpread';
import { formatColorDisplay } from '../utils/colorUtils';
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
  onDuplicateSelected,
  onDeleteSelected,
}) {
  const [harmonyMenuOpen, setHarmonyMenuOpen] = useState(false);
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);

  if (!selectedItems || selectedItems.length === 0) return null;

  const isMulti = selectedItems.length > 1;
  const item = selectedItems[0];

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
      item.type === 'link');

  const isCopyPickActive = !isMulti && copyDesignTargetId === item.id;

  const pillBtn = (active) =>
    `rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
      active
        ? 'bg-zinc-900 text-white'
        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
    }`;

  // Active collage slot or first slot
  const activeSlot =
    item.type === 'collage'
      ? (item.slots || []).find((s) => s.id === activeCollageSlotId) ||
        item.slots?.[0]
      : null;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed top-[68px] left-1/2 z-30 flex max-w-[94vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-xl border border-zinc-200/90 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur-sm"
    >
      {isMulti ? (
        <span className="px-2 text-xs font-semibold text-zinc-800 tabular-nums">
          {selectedItems.length} selected
        </span>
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

              <select
                aria-label="Notebook mount"
                value={item.mount}
                onChange={(e) =>
                  onUpdateItem(item.id, { mount: e.target.value })
                }
                className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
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
                className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors ${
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
                  }}
                  className="flex h-7 items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-200 whitespace-nowrap"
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
                className="h-7 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-200 whitespace-nowrap"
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
                  }}
                  className="flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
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

              <select
                aria-label="Collage gap"
                value={item.gap ?? 6}
                onChange={(e) =>
                  onUpdateItem(item.id, { gap: Number(e.target.value) })
                }
                className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
              >
                <option value={0}>No Gap</option>
                <option value={4}>Tight Gap</option>
                <option value={6}>Standard Gap</option>
                <option value={12}>Wide Gap</option>
              </select>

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
                  onUpdateItem(item.id, { fontFamily: e.target.value })
                }
                className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
              >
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
                  className="px-1.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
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
                  className="h-6 bg-transparent px-1 font-[family-name:var(--font-mono)] text-[11px] tabular-nums text-zinc-800 outline-none"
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
                  className="px-1.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100"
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
                className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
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
                className="h-7 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 outline-none"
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
                className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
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
                title="Place a text box at the tip of this arrow"
                onClick={() => onPlaceTextAtArrow(item)}
                className="flex h-7 items-center gap-1 rounded-md bg-zinc-100 px-2.5 text-[11px] font-medium text-zinc-800 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap"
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
        </>
      )}

      {canCopyDesign && (
        <>
          <div className="h-4 w-px bg-zinc-200" />
          <button
            type="button"
            title="Click then click another similar object to copy its design onto this object"
            onClick={() => onToggleCopyDesignMode(item)}
            className={`flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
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
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
        >
          <ArrowUpToLine className="h-3.5 w-3.5" />
        </button>
        {!isMulti && (
          <>
            <button
              type="button"
              title="Bring Forward"
              onClick={() => onLayerAction('forward')}
              className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Send Backward"
              onClick={() => onLayerAction('backward')}
              className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          title="Send to Back ([)"
          onClick={() => onLayerAction('back')}
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
        >
          <ArrowDownToLine className="h-3.5 w-3.5" />
        </button>
      </div>

      {!isMulti && Math.abs(item.rotation || 0) > 0.2 && (
        <button
          type="button"
          title="Straighten tilt to 0°"
          onClick={() => onUpdateItem(item.id, { rotation: 0 })}
          className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100"
        >
          <RotateCcw className="h-3 w-3" />
          <span>0°</span>
        </button>
      )}

      <div className="h-4 w-px bg-zinc-200" />

      {!isMulti && (
        <button
          type="button"
          title={item.locked ? 'Unlock' : 'Lock'}
          onClick={() => onUpdateItem(item.id, { locked: !item.locked })}
          className={`flex h-7 w-7 items-center justify-center rounded-md ${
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
        className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title="Delete (Del / Backspace)"
        onClick={onDeleteSelected}
        className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-rose-50 hover:text-rose-600"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
