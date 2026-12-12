// Shared SVG path generator for dotnote shapes (used by BoardItem, QuickAddModal, and Canvas Image Export)

export const SHAPE_KINDS = [
  { id: 'rectangle', label: 'Rectangle', defaultW: 180, defaultH: 130 },
  { id: 'rounded', label: 'Rounded Box', defaultW: 180, defaultH: 130 },
  { id: 'circle', label: 'Circle / Oval', defaultW: 150, defaultH: 150 },
  { id: 'pill', label: 'Pill / Capsule', defaultW: 190, defaultH: 88 },
  { id: 'triangle', label: 'Triangle', defaultW: 160, defaultH: 144 },
  { id: 'diamond', label: 'Diamond', defaultW: 150, defaultH: 150 },
  { id: 'hexagon', label: 'Hexagon', defaultW: 160, defaultH: 146 },
  { id: 'star', label: 'Star', defaultW: 160, defaultH: 160 },
  { id: 'arch', label: 'Arch Frame', defaultW: 150, defaultH: 190 },
  { id: 'blob', label: 'Organic Blob', defaultW: 170, defaultH: 156 },
];

export const SHAPE_PALETTE = [
  { label: 'Ivory Paper', fill: '#FBF7EA', stroke: '#1C1B18' },
  { label: 'Warm Kraft', fill: '#EADEC6', stroke: '#57534E' },
  { label: 'Blueprint Wash', fill: '#DBEAFE', stroke: '#1D4ED8' },
  { label: 'Sage Tint', fill: '#DCFCE7', stroke: '#15803D' },
  { label: 'Blush Rose', fill: '#FFE4E6', stroke: '#BE123C' },
  { label: 'Butter Yellow', fill: '#FEF3C7', stroke: '#B45309' },
  { label: 'Charcoal Solid', fill: '#18181B', stroke: '#18181B' },
  { label: 'Outline Only', fill: 'transparent', stroke: '#1C1B18' },
];

/**
 * Generates an SVG path `d` string inside a box of width `w` x `h` inset by `pad`.
 */
export function getShapeSvgPath(kind, w, h, pad = 2) {
  const x = pad;
  const y = pad;
  const iw = Math.max(8, w - pad * 2);
  const ih = Math.max(8, h - pad * 2);
  const cx = x + iw / 2;
  const cy = y + ih / 2;

  switch (kind) {
    case 'rectangle':
      return `M ${x} ${y} H ${x + iw} V ${y + ih} H ${x} Z`;

    case 'rounded': {
      const r = Math.min(20, iw * 0.18, ih * 0.18);
      return roundedRectPath(x, y, iw, ih, r);
    }

    case 'pill': {
      const r = Math.min(iw, ih) / 2;
      return roundedRectPath(x, y, iw, ih, r);
    }

    case 'circle': {
      const rx = iw / 2;
      const ry = ih / 2;
      return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
    }

    case 'triangle':
      return `M ${cx} ${y} L ${x + iw} ${y + ih} L ${x} ${y + ih} Z`;

    case 'diamond':
      return `M ${cx} ${y} L ${x + iw} ${cy} L ${cx} ${y + ih} L ${x} ${cy} Z`;

    case 'hexagon': {
      const dx = iw * 0.25;
      return `M ${x + dx} ${y} L ${x + iw - dx} ${y} L ${x + iw} ${cy} L ${x + iw - dx} ${y + ih} L ${x + dx} ${y + ih} L ${x} ${cy} Z`;
    }

    case 'star': {
      const outerRx = iw / 2;
      const outerRy = ih / 2;
      const innerRx = outerRx * 0.42;
      const innerRy = outerRy * 0.42;
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rx = i % 2 === 0 ? outerRx : innerRx;
        const ry = i % 2 === 0 ? outerRy : innerRy;
        pts.push(`${(cx + rx * Math.cos(ang)).toFixed(2)} ${(cy + ry * Math.sin(ang)).toFixed(2)}`);
      }
      return `M ${pts[0]} L ${pts.slice(1).join(' L ')} Z`;
    }

    case 'arch': {
      const rx = iw / 2;
      const arcH = Math.min(rx, ih * 0.55);
      return `M ${x} ${y + ih} V ${y + arcH} A ${rx} ${arcH} 0 0 1 ${x + iw} ${y + arcH} V ${y + ih} Z`;
    }

    case 'blob': {
      // Smooth organic pebble scaled to bounding box
      const sx = iw / 100;
      const sy = ih / 100;
      const px = (vx) => (x + vx * sx).toFixed(2);
      const py = (vy) => (y + vy * sy).toFixed(2);
      return (
        `M ${px(50)} ${py(6)} ` +
        `C ${px(78)} ${py(4)}, ${px(96)} ${py(24)}, ${px(93)} ${py(50)} ` +
        `C ${px(90)} ${py(76)}, ${px(74)} ${py(95)}, ${px(48)} ${py(94)} ` +
        `C ${px(22)} ${py(93)}, ${px(5)} ${py(74)}, ${px(7)} ${py(48)} ` +
        `C ${px(9)} ${py(22)}, ${px(24)} ${py(8)}, ${px(50)} ${py(6)} Z`
      );
    }

    default:
      return `M ${x} ${y} H ${x + iw} V ${y + ih} H ${x} Z`;
  }
}

function roundedRectPath(x, y, w, h, r) {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  return (
    `M ${x + cr} ${y} ` +
    `H ${x + w - cr} ` +
    `A ${cr} ${cr} 0 0 1 ${x + w} ${y + cr} ` +
    `V ${y + h - cr} ` +
    `A ${cr} ${cr} 0 0 1 ${x + w - cr} ${y + h} ` +
    `H ${x + cr} ` +
    `A ${cr} ${cr} 0 0 1 ${x} ${y + h - cr} ` +
    `V ${y + cr} ` +
    `A ${cr} ${cr} 0 0 1 ${x + cr} ${y} Z`
  );
}
