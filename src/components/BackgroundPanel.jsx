import React, { useEffect, useState } from 'react';
import { Check, Palette, X } from 'lucide-react';
import { NOTEBOOK_PATTERNS, PAPER_PRESETS } from '../data/starterSpread';
import { normalizeHexInput } from '../utils/canvasHelpers';

export function BackgroundPanel({
  open,
  anyPanelOpen,
  isBgDropHovered,
  bgColor,
  bgPattern,
  patternSize,
  onToggleOpen,
  onChangeBgColor,
  onChangeBgPattern,
  onChangePatternSize,
}) {
  const [hexDraft, setHexDraft] = useState(bgColor || '#FAF9F5');

  useEffect(() => {
    setHexDraft((bgColor || '#FAF9F5').toUpperCase());
  }, [bgColor]);

  const handleHexChange = (val) => {
    setHexDraft(val);
    const parsed = normalizeHexInput(val);
    if (parsed) onChangeBgColor(parsed);
  };

  const renderPatternPreview = (id) => {
    if (id === 'dots') {
      return (
        <div
          className="h-8 w-10 rounded border border-zinc-200 bg-zinc-50"
          style={{
            backgroundImage: 'radial-gradient(#94A3B8 1.2px, transparent 1.2px)',
            backgroundSize: '8px 8px',
          }}
        />
      );
    }
    if (id === 'plus') {
      const svg = encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 10 10'><path d='M5 2.5v5M2.5 5h5' stroke='#94A3B8' stroke-width='1.1'/></svg>`
      );
      return (
        <div
          className="h-8 w-10 rounded border border-zinc-200 bg-zinc-50"
          style={{
            backgroundImage: `url("data:image/svg+xml,${svg}")`,
            backgroundSize: '10px 10px',
          }}
        />
      );
    }
    if (id === 'grid') {
      return (
        <div
          className="h-8 w-10 rounded border border-zinc-200 bg-zinc-50"
          style={{
            backgroundImage:
              'linear-gradient(to right, #CBD5E1 1px, transparent 1px), linear-gradient(to bottom, #CBD5E1 1px, transparent 1px)',
            backgroundSize: '8px 8px',
          }}
        />
      );
    }
    if (id === 'lined') {
      return (
        <div
          className="h-8 w-10 rounded border border-zinc-200 bg-zinc-50"
          style={{
            backgroundImage:
              'linear-gradient(to bottom, transparent 7px, #CBD5E1 7px)',
            backgroundSize: '100% 8px',
          }}
        />
      );
    }
    return <div className="h-8 w-10 rounded border border-zinc-200 bg-zinc-50" />;
  };

  return (
    <>
      {!anyPanelOpen && (
        <button
          type="button"
          data-bg-drop-target="true"
          onClick={onToggleOpen}
          title="Background Pattern & Paper Color (or drop a Color Box here)"
          className={`fixed top-[128px] right-5 z-30 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-md backdrop-blur-sm transition-all ${
            isBgDropHovered
              ? 'scale-105 border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-500/40'
              : 'border-zinc-200/90 bg-white/95 text-zinc-800 hover:bg-zinc-50'
          }`}
        >
          <Palette className="h-4 w-4 text-blue-600" />
          <span>{isBgDropHovered ? 'Drop for Paper' : 'Background'}</span>
        </button>
      )}

      <aside
        onPointerDown={(e) => e.stopPropagation()}
        aria-hidden={!open}
        className={`fixed top-14 right-0 bottom-0 z-30 flex w-72 flex-col border-l border-zinc-200 bg-white/95 shadow-xl backdrop-blur-sm transition-all duration-200 ease-out ${
          open
            ? 'translate-x-0 opacity-100 pointer-events-auto'
            : 'translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              Notebook Background
            </h2>
            <p className="text-[11px] text-zinc-500">
              Choose paper pattern & color
            </p>
          </div>
          <button
            type="button"
            aria-label="Close background panel"
            onClick={onToggleOpen}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5 thin-scroll">
          <div>
            <h3 className="mb-2 text-xs font-semibold text-zinc-700">
              Notebook Pattern
            </h3>
            <div className="space-y-1.5">
              {NOTEBOOK_PATTERNS.map((pat) => {
                const active = (bgPattern || 'dots') === pat.id;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => onChangeBgPattern(pat.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/70 text-blue-800'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {renderPatternPreview(pat.id)}
                      <span>{pat.label}</span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-blue-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          {bgPattern !== 'blank' && (
            <div>
              <h3 className="mb-2 text-xs font-semibold text-zinc-700">
                Pattern Spacing
              </h3>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Compact', size: 18 },
                  { label: 'Standard', size: 24 },
                  { label: 'Wide', size: 32 },
                ].map((s) => (
                  <button
                    key={s.size}
                    type="button"
                    onClick={() => onChangePatternSize(s.size)}
                    className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      (patternSize || 24) === s.size
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <h3 className="mb-2 text-xs font-semibold text-zinc-700">
              Paper Color
            </h3>
            <div className="space-y-1">
              {PAPER_PRESETS.map((preset) => {
                const active =
                  bgColor.toLowerCase() === preset.color.toLowerCase();
                return (
                  <button
                    key={preset.color}
                    type="button"
                    onClick={() => onChangeBgColor(preset.color)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="h-4 w-4 rounded-sm border border-zinc-300"
                        style={{ backgroundColor: preset.color }}
                      />
                      {preset.label}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-blue-600" />}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50/70 p-2">
              <input
                type="color"
                aria-label="Custom background color"
                value={normalizeHexInput(bgColor) || '#FAF9F5'}
                onChange={(e) => onChangeBgColor(e.target.value.toUpperCase())}
                className="h-7 w-8 cursor-pointer rounded border border-zinc-300 bg-transparent p-0"
              />
              <input
                type="text"
                value={hexDraft}
                onChange={(e) => handleHexChange(e.target.value)}
                maxLength={7}
                placeholder="#FAF9F5"
                className="w-full rounded border border-zinc-200 bg-white px-2 py-1 font-[family-name:var(--font-mono)] text-xs text-zinc-800 uppercase outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
