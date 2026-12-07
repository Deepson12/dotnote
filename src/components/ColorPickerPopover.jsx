import React, { useEffect, useState } from 'react';
import { normalizeHexInput } from '../utils/canvasHelpers';

const PALETTE_SWATCHES = [
  '#1C1B18',
  '#52525B',
  '#71717A',
  '#FFFFFF',
  '#2563EB',
  '#0284C7',
  '#0D9488',
  '#15803D',
  '#CA8A04',
  '#EA580C',
  '#BE123C',
  '#9333EA',
];

export function ColorPickerPopover({
  color,
  onChange,
  label = 'Color',
  swatches = PALETTE_SWATCHES,
}) {
  const [open, setOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(color || '#1C1B18');

  useEffect(() => {
    setHexDraft((color || '#1C1B18').toUpperCase());
  }, [color]);

  const handleHexChange = (val) => {
    setHexDraft(val);
    const parsed = normalizeHexInput(val);
    if (parsed) {
      onChange(parsed);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        title={label}
        onClick={() => setOpen((v) => !v)}
        className="flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
      >
        <span
          className="h-3.5 w-3.5 rounded-full border border-zinc-300"
          style={{ backgroundColor: color }}
        />
        <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase text-zinc-500">
          {color}
        </span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-full left-0 z-50 mt-2 w-56 rounded-xl border border-zinc-200 bg-white p-3 shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-800">
                {label}
              </span>
              <input
                type="color"
                aria-label="Full color palette"
                value={normalizeHexInput(color) || '#1C1B18'}
                onChange={(e) => onChange(e.target.value.toUpperCase())}
                className="h-6 w-8 cursor-pointer rounded border border-zinc-300 bg-transparent p-0"
              />
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {swatches.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  onClick={() => onChange(sw)}
                  className={`h-6 w-6 rounded-md border transition-transform hover:scale-110 ${
                    (color || '').toUpperCase() === sw.toUpperCase()
                      ? 'ring-2 ring-blue-600 ring-offset-1 border-white'
                      : 'border-zinc-200'
                  }`}
                  style={{ backgroundColor: sw }}
                />
              ))}
            </div>

            <div className="mt-2.5 flex items-center gap-2 border-t border-zinc-100 pt-2.5">
              <span className="text-[11px] font-medium text-zinc-500">Hex</span>
              <input
                type="text"
                value={hexDraft}
                onChange={(e) => handleHexChange(e.target.value)}
                placeholder="#1C1B18"
                maxLength={7}
                className="w-full rounded-md border border-zinc-200 px-2 py-1 font-[family-name:var(--font-mono)] text-xs text-zinc-800 uppercase outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
