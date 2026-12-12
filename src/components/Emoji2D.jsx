import React, { useState } from 'react';

// Crisp flat 2D vector SVG emojis for built-in stickers
const FLAT_2D_EMOJIS = {
  '✨': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M32 6l4.8 15.2L52 26l-15.2 4.8L32 46l-4.8-15.2L12 26l15.2-4.8z" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M50 38l2.5 7.5L60 48l-7.5 2.5L50 58l-2.5-7.5L40 48l7.5-2.5z" fill="#FDE047" stroke="#CA8A04" strokeWidth="2" strokeLinejoin="round" />
      <path d="M14 10l2 5.5L21.5 17.5 16 19.5 14 25l-2-5.5L6.5 17.5 12 15.5z" fill="#FDE047" stroke="#CA8A04" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  ),
  '📌': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M22 42L10 54" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
      <path d="M24 22l18 18-8 6-16-16z" fill="#DC2626" stroke="#991B1B" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="42" cy="22" r="11" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
    </svg>
  ),
  '🎨': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M32 10C18 10 8 20 8 33c0 11 9 21 21 21 5 0 8-3 8-7 0-3-2-5-2-7 0-3 3-5 7-5h6c5 0 8-3 8-8 0-10-11-17-24-17z" fill="#FDE68A" stroke="#B45309" strokeWidth="2.5" />
      <circle cx="20" cy="28" r="4" fill="#EF4444" />
      <circle cx="30" cy="20" r="4" fill="#3B82F6" />
      <circle cx="42" cy="24" r="4" fill="#22C55E" />
      <circle cx="21" cy="40" r="4" fill="#A855F7" />
    </svg>
  ),
  '📷': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <rect x="8" y="18" width="48" height="34" rx="5" fill="#334155" stroke="#0F172A" strokeWidth="2.5" />
      <path d="M22 18l4-6h12l4 6z" fill="#64748B" stroke="#0F172A" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="32" cy="35" r="10" fill="#94A3B8" stroke="#0F172A" strokeWidth="2.5" />
      <circle cx="32" cy="35" r="5" fill="#1E293B" />
      <circle cx="47" cy="25" r="2.5" fill="#FACC15" />
    </svg>
  ),
  '🌿': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M16 52C22 36 32 22 48 12" stroke="#15803D" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <ellipse cx="26" cy="30" rx="9" ry="5" transform="rotate(-35 26 30)" fill="#4ADE80" stroke="#15803D" strokeWidth="2" />
      <ellipse cx="38" cy="22" rx="8" ry="4.5" transform="rotate(-30 38 22)" fill="#4ADE80" stroke="#15803D" strokeWidth="2" />
      <ellipse cx="38" cy="38" rx="9" ry="5" transform="rotate(20 38 38)" fill="#22C55E" stroke="#15803D" strokeWidth="2" />
    </svg>
  ),
  '💡': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M22 40c-4-4-7-9-7-15a17 17 0 1134 0c0 6-3 11-7 15v5H22v-5z" fill="#FEF08A" stroke="#CA8A04" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="24" y="45" width="16" height="8" rx="2" fill="#94A3B8" stroke="#475569" strokeWidth="2" />
      <path d="M28 53h8" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  '🔥': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M33 8c2 10-8 14-8 22 0 4 3 7 6 7 3 0 5-3 4-7 7 3 13 11 13 19a16 16 0 11-32 0c0-11 8-22 17-41z" fill="#F97316" stroke="#C2410C" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 34c3 4 5 8 5 12a7 7 0 11-14 0c0-5 4-9 9-12z" fill="#FDE047" />
    </svg>
  ),
  '⭐': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M32 8l7.2 14.6 16.1 2.3-11.6 11.4 2.7 16-14.4-7.6-14.4 7.6 2.7-16L8.7 24.9l16.1-2.3z" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  ),
  '🖤': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M32 54S10 40 10 23a12 12 0 0122-6.8A12 12 0 0154 23c0 17-22 31-22 31z" fill="#27272A" stroke="#09090B" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  ),
  '🧵': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <rect x="18" y="16" width="28" height="32" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
      <rect x="14" y="10" width="36" height="7" rx="2" fill="#D6D3D1" stroke="#57534E" strokeWidth="2.5" />
      <rect x="14" y="47" width="36" height="7" rx="2" fill="#D6D3D1" stroke="#57534E" strokeWidth="2.5" />
      <path d="M18 24h28M18 32h28M18 40h28" stroke="#FCA5A5" strokeWidth="2" />
    </svg>
  ),
  '📐': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M12 52V12l40 40H12z" fill="#FDE047" stroke="#A16207" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 44V28l16 16H20z" fill="#FAF9F5" stroke="#A16207" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  ),
  '☕': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M14 24h30v17a12 12 0 01-12 12h-6a12 12 0 01-12-12V24z" fill="#FFFFFF" stroke="#475569" strokeWidth="2.5" />
      <path d="M44 27h5a6 6 0 010 12h-5" fill="none" stroke="#475569" strokeWidth="2.5" />
      <ellipse cx="29" cy="24" rx="15" ry="4" fill="#92400E" stroke="#475569" strokeWidth="2" />
      <path d="M22 14c0-3 3-4 3-7M31 15c0-3 3-4 3-7" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  ),
  '🌊': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M8 38c6-12 18-20 30-18 8 1 12 6 8 11-4 4-10 1-10-4-6 0-10 5-8 11h28v12H8V38z" fill="#38BDF8" stroke="#0369A1" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  ),
  '🪶': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M14 52L48 14c5 6 4 17-4 25-7 7-18 9-25 5l-5 8z" fill="#E0F2FE" stroke="#0369A1" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M14 52L46 18" stroke="#0369A1" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  ),
  '🏷️': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <path d="M12 32l20-20h18a4 4 0 014 4v18L34 54a4 4 0 01-5.6 0L12 37.6a4 4 0 010-5.6z" fill="#FDE68A" stroke="#B45309" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="43" cy="21" r="3.5" fill="#FAF9F5" stroke="#B45309" strokeWidth="2" />
    </svg>
  ),
  '✅': (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <rect x="10" y="10" width="44" height="44" rx="10" fill="#22C55E" stroke="#15803D" strokeWidth="2.5" />
      <path d="M21 33l8 8 15-17" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

function toTwemojiCodePoint(emoji) {
  if (typeof emoji !== 'string' || !emoji) return '';
  const cps = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp && cp !== 0xfe0f && cp > 0x7f) {
      cps.push(cp.toString(16));
    }
  }
  const joined = cps.join('-');
  return /^[0-9a-f]+(-[0-9a-f]+)*$/.test(joined) ? joined : '';
}

export function Emoji2D({ emoji, size = 48 }) {
  const [twemojiFailed, setTwemojiFailed] = useState(false);

  if (FLAT_2D_EMOJIS[emoji]) {
    return (
      <div className="h-full w-full flex items-center justify-center p-1 select-none">
        {FLAT_2D_EMOJIS[emoji]}
      </div>
    );
  }

  const codepoint = toTwemojiCodePoint(emoji);
  if (codepoint && !twemojiFailed) {
    return (
      <img
        src={`https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${codepoint}.svg`}
        alt={emoji}
        draggable={false}
        referrerPolicy="no-referrer"
        onError={() => setTwemojiFailed(true)}
        className="h-full w-full object-contain p-1 select-none"
      />
    );
  }

  return (
    <div
      className="flex h-full w-full items-center justify-center select-none"
      style={{
        fontSize: `${size}px`,
        lineHeight: 1,
        filter: 'saturate(0.85) contrast(1.05)',
      }}
    >
      {emoji}
    </div>
  );
}
