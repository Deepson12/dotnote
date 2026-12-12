import React from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Frame,
  Grid,
  Highlighter,
  Link2,
  Maximize2,
  Minus,
  PenTool,
  Plus,
  Redo2,
  Type,
  Undo2,
} from 'lucide-react';
import { HIGHLIGHTER_COLORS } from '../data/starterSpread';
import { ColorPickerPopover } from './ColorPickerPopover';

export function FloatingToolBar({
  activeTool,
  hideZoomSnap,
  inkColor,
  inkWidth,
  highlighterColor,
  zoom,
  snapToGrid,
  canUndo,
  canRedo,
  onToggleTool,
  onSetInkColor,
  onSetInkWidth,
  onSetHighlighterColor,
  onOpenQuickAdd,
  onAddQuickBlock,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onFitView,
  onToggleSnap,
}) {
  const btnBase =
    'flex h-11 min-w-[44px] sm:h-9 sm:min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0';

  return (
    <>
      <div className="pointer-events-auto fixed bottom-3 sm:bottom-5 left-1/2 z-40 -translate-x-1/2 flex max-w-[96vw] flex-col items-center gap-2">
        {activeTool === 'pen' && (
          <div className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white/95 px-3 py-1.5 shadow-md backdrop-blur-sm">
            <ColorPickerPopover
              label="Ink Color"
              color={inkColor}
              onChange={onSetInkColor}
            />
            <div className="h-4 w-px bg-zinc-200" />
            <div className="flex items-center gap-1">
              {[
                { label: 'Fine', w: 2 },
                { label: 'Med', w: 4 },
                { label: 'Bold', w: 7 },
              ].map((nib) => (
                <button
                  key={nib.w}
                  type="button"
                  onClick={() => onSetInkWidth(nib.w)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                    inkWidth === nib.w
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600 hover:bg-zinc-100'
                  }`}
                >
                  {nib.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTool === 'highlighter' && (
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white/95 px-3 py-1.5 shadow-md backdrop-blur-sm">
            <span className="text-[11px] font-medium text-zinc-500">
              Marker:
            </span>
            {HIGHLIGHTER_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                onClick={() => onSetHighlighterColor(c.value)}
                className={`h-6 w-6 sm:h-5 sm:w-5 rounded-full border transition-transform ${
                  highlighterColor === c.value
                    ? 'scale-115 ring-2 ring-blue-600 ring-offset-1 border-white'
                    : 'border-zinc-300 hover:scale-105'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        )}

        {activeTool === 'arrow' && (
          <div className="flex items-center gap-2.5 rounded-xl border border-zinc-200 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-zinc-600 shadow-md backdrop-blur-sm">
            <span>Drag to draw a curved arrow · Hold Shift for straight</span>
            <ColorPickerPopover
              label="Arrow Color"
              color={inkColor}
              onChange={onSetInkColor}
            />
          </div>
        )}

        {activeTool === 'text' && (
          <div className="rounded-xl border border-zinc-200 bg-white/95 px-3.5 py-1.5 text-[11px] font-medium text-zinc-700 shadow-md backdrop-blur-sm">
            Drag on the notebook to draw your text box
          </div>
        )}

        {activeTool === 'section' && (
          <div className="rounded-xl border border-zinc-200 bg-white/95 px-3.5 py-1.5 text-[11px] font-medium text-zinc-700 shadow-md backdrop-blur-sm">
            Drag on the canvas to frame a Section container
          </div>
        )}

        <div className="flex max-w-[96vw] items-center gap-0.5 sm:gap-1 overflow-x-auto thin-scroll rounded-xl border border-zinc-200/90 bg-white/95 p-1 sm:p-1.5 shadow-lg backdrop-blur-sm">
          <button
            type="button"
            title="Drag to create Text Box (T)"
            onClick={() => onToggleTool('text')}
            className={`${btnBase} ${
              activeTool === 'text'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <Type className="h-4 w-4" />
            <span className="hidden md:inline">Text</span>
          </button>

          <button
            type="button"
            title="Ink Pen with mouse smoothing (P)"
            onClick={() => onToggleTool('pen')}
            className={`${btnBase} ${
              activeTool === 'pen'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <PenTool className="h-4 w-4" />
            <span className="hidden md:inline">Ink</span>
          </button>

          <button
            type="button"
            title="Highlighter Marker (M)"
            onClick={() => onToggleTool('highlighter')}
            className={`${btnBase} ${
              activeTool === 'highlighter'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <Highlighter className="h-4 w-4" />
            <span className="hidden md:inline">Highlight</span>
          </button>

          <button
            type="button"
            title="Drag Arrow (A)"
            onClick={() => onToggleTool('arrow')}
            className={`${btnBase} ${
              activeTool === 'arrow'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" />
            <span className="hidden md:inline">Arrow</span>
          </button>

          <button
            type="button"
            title="Create Canvas Section Zone (S)"
            onClick={() => onToggleTool('section')}
            className={`${btnBase} ${
              activeTool === 'section'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <Frame className="h-4 w-4" />
            <span className="hidden md:inline">Section</span>
          </button>

          <button
            type="button"
            title="Add Nested Branch Notebook"
            onClick={() => onAddQuickBlock?.('notebook')}
            className={`${btnBase} text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900`}
          >
            <BookOpen className="h-4 w-4 text-blue-600" />
            <span className="hidden md:inline">Notebook</span>
          </button>

          <button
            type="button"
            title="Attach or Add Clickable Link Card"
            onClick={() => onOpenQuickAdd('link')}
            className={`${btnBase} text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900`}
          >
            <Link2 className="h-4 w-4" />
            <span className="hidden md:inline">Link</span>
          </button>

          <div className="mx-0.5 sm:mx-1 h-5 w-px shrink-0 bg-zinc-200" />

          <button
            type="button"
            title="Toolbar Menu — Note, Shapes, Color Box, Collage, Font Card, Emoji (Shift+A)"
            onClick={() => onOpenQuickAdd(null)}
            className={`${btnBase} text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900`}
          >
            <Plus className="h-4 w-4 text-blue-600" />
            <span>Add</span>
            <span className="hidden lg:inline font-[family-name:var(--font-mono)] text-[10px] text-zinc-400">
              ⇧A
            </span>
          </button>

          <div className="mx-0.5 sm:mx-1 h-5 w-px shrink-0 bg-zinc-200" />

          <button
            type="button"
            title="Undo (Ctrl+Z)"
            disabled={!canUndo}
            onClick={onUndo}
            className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:opacity-35 disabled:pointer-events-none"
          >
            <Undo2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Redo (Ctrl+Shift+Z)"
            disabled={!canRedo}
            onClick={onRedo}
            className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:opacity-35 disabled:pointer-events-none"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom-Right Zoom & Snap bar (hidden when right drawer is open so it never overlaps) */}
      {!hideZoomSnap && (
        <div className="pointer-events-auto fixed right-5 bottom-5 z-40 hidden sm:flex items-center gap-1 rounded-xl border border-zinc-200/90 bg-white/95 p-1 shadow-md backdrop-blur-sm">
          <button
            type="button"
            onClick={onToggleSnap}
            title="Snap placement & resize to grid"
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
              snapToGrid
                ? 'bg-blue-50 text-blue-700'
                : 'text-zinc-600 hover:bg-zinc-100'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            <span>Snap</span>
          </button>

          <div className="h-4 w-px bg-zinc-200" />

          <button
            type="button"
            onClick={onZoomOut}
            title="Zoom out"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onZoomReset}
            title="Reset zoom to 100%"
            className="min-w-[48px] rounded-lg px-1.5 py-1 text-center font-[family-name:var(--font-mono)] text-xs font-medium tabular-nums text-zinc-700 hover:bg-zinc-100"
          >
            {Math.round(zoom * 100)}%
          </button>

          <button
            type="button"
            onClick={onZoomIn}
            title="Zoom in"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onFitView}
            title="Fit all items"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
