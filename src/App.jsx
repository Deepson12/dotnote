import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { BackgroundPanel } from './components/BackgroundPanel';
import { BoardItem } from './components/BoardItem';
import { FloatingToolBar } from './components/FloatingToolBar';
import { LayersPanel } from './components/LayersPanel';
import { Navbar } from './components/Navbar';
import { QuickAddModal } from './components/QuickAddModal';
import { SelectionBar } from './components/SelectionBar';
import {
  createBlankBoard,
  createStarterBoard,
  INK_COLORS,
  LOREM_IPSUM_PLACEHOLDER,
} from './data/starterSpread';
import {
  buildBendableArrowSvg,
  clamp,
  DOT_GRID_SIZE,
  extractArrowCurveFromStroke,
  extractDomainLabel,
  getBackgroundPatternStyle,
  isColorDark,
  normalizeRawStroke,
  parseDroppedImages,
  probeImageSize,
  readFileAsDataUrl,
  screenToWorld,
  snapValue,
  uid,
} from './utils/canvasHelpers';
import {
  generateHarmonyColors,
  generateTonesAndShades,
  mixHexColors,
} from './utils/colorUtils';

const STORAGE_KEY = 'dotnote_boards_v3';
const ACTIVE_BOARD_KEY = 'dotnote_active_board_v3';
const TEXT_PREFS_KEY = 'dotnote_text_prefs_v1';

function loadInitialBoards() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const savedActive = localStorage.getItem(ACTIVE_BOARD_KEY);
        const validActive = parsed.find((b) => b.id === savedActive)
          ? savedActive
          : parsed[0].id;
        return { boards: parsed, activeId: validActive };
      }
    }
  } catch {
    // fallback
  }
  const starter = createStarterBoard();
  return { boards: [starter], activeId: starter.id };
}

function loadTextPrefs() {
  try {
    const raw = localStorage.getItem(TEXT_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        inkColor: parsed.inkColor || INK_COLORS[0].value,
        fontFamily: parsed.fontFamily || 'Caveat',
        fontSizePt: parsed.fontSizePt || 18,
      };
    }
  } catch {
    // fallback
  }
  return {
    inkColor: INK_COLORS[0].value,
    fontFamily: 'Caveat',
    fontSizePt: 18,
  };
}

function findOverlappingColorBox(draggedBox, items) {
  let bestId = null;
  let bestOverlap = 0;

  for (const it of items) {
    if (it.id === draggedBox.id || it.type !== 'colorBox' || it.hidden) continue;
    const xOverlap = Math.max(
      0,
      Math.min(draggedBox.x + draggedBox.width, it.x + it.width) -
        Math.max(draggedBox.x, it.x)
    );
    const yOverlap = Math.max(
      0,
      Math.min(draggedBox.y + draggedBox.height, it.y + it.height) -
        Math.max(draggedBox.y, it.y)
    );
    const area = xOverlap * yOverlap;
    const minBoxArea = Math.min(
      draggedBox.width * draggedBox.height,
      it.width * it.height
    );
    if (area > minBoxArea * 0.25 && area > bestOverlap) {
      bestOverlap = area;
      bestId = it.id;
    }
  }
  return bestId;
}

function findCollageSlotAtWorld(items, worldX, worldY) {
  // Check top-most collages first
  const collages = [...items]
    .filter((it) => it.type === 'collage' && !it.hidden)
    .sort((a, b) => b.zIndex - a.zIndex);

  for (const col of collages) {
    const pad = 8;
    const gap = col.gap ?? 6;
    const innerX = col.x + pad;
    const innerY = col.y + pad;
    const innerW = col.width - pad * 2;
    const innerH = col.height - pad * 2;
    if (
      worldX < innerX ||
      worldX > innerX + innerW ||
      worldY < innerY ||
      worldY > innerY + innerH
    ) {
      continue;
    }

    const cellW = (innerW - gap * (col.cols - 1)) / col.cols;
    const cellH = (innerH - gap * (col.rows - 1)) / col.rows;

    for (const slot of col.slots || []) {
      const sx = innerX + (slot.area.colStart - 1) * (cellW + gap);
      const sy = innerY + (slot.area.rowStart - 1) * (cellH + gap);
      const sw = slot.area.colSpan * cellW + (slot.area.colSpan - 1) * gap;
      const sh = slot.area.rowSpan * cellH + (slot.area.rowSpan - 1) * gap;
      if (worldX >= sx && worldX <= sx + sw && worldY >= sy && worldY <= sy + sh) {
        return { collageId: col.id, slotId: slot.id };
      }
    }
  }
  return null;
}

function getColorTargetChannels(item) {
  if (!item || item.hidden || item.type === 'colorBox' || item.type === 'emoji') {
    return [];
  }
  if (item.type === 'arrow' || item.type === 'stroke') return ['stroke'];
  if (item.type === 'collage') return ['bg'];
  if (item.type === 'image') return item.showCaption ? ['text'] : [];
  if (item.type === 'heading') return ['text'];
  if (item.type === 'note' || item.type === 'text') {
    return item.backing && item.backing !== 'none' ? ['bg', 'text'] : ['text'];
  }
  if (
    item.type === 'list' ||
    item.type === 'todo' ||
    item.type === 'comment' ||
    item.type === 'link'
  ) {
    return ['bg', 'text'];
  }
  return [];
}

function findColorDropTarget(draggedBox, items) {
  const sorted = [...items].sort((a, b) => b.zIndex - a.zIndex);
  const cx = draggedBox.x + draggedBox.width / 2;
  const cy = draggedBox.y + draggedBox.height / 2;

  for (const it of sorted) {
    if (it.id === draggedBox.id || it.hidden) continue;
    if (getColorTargetChannels(it).length === 0) continue;

    const xOverlap = Math.max(
      0,
      Math.min(draggedBox.x + draggedBox.width, it.x + it.width) -
        Math.max(draggedBox.x, it.x)
    );
    const yOverlap = Math.max(
      0,
      Math.min(draggedBox.y + draggedBox.height, it.y + it.height) -
        Math.max(draggedBox.y, it.y)
    );
    const centerInside =
      cx >= it.x && cx <= it.x + it.width && cy >= it.y && cy <= it.y + it.height;

    if (centerInside || xOverlap * yOverlap > draggedBox.width * draggedBox.height * 0.2) {
      return it.id;
    }
  }
  return null;
}

function copyDesignBetween(target, source) {
  if (!target || !source || target.id === source.id) return null;
  const textFamily = ['note', 'text', 'heading', 'list'];

  if (target.type === 'image' && source.type === 'image') {
    return {
      frame: source.frame,
      mount: source.mount,
      showCaption: source.showCaption,
      captionColor: source.captionColor,
      captionWrap: source.captionWrap,
    };
  }
  if (textFamily.includes(target.type) && textFamily.includes(source.type)) {
    const patch = {
      inkColor: source.inkColor,
      fontFamily: source.fontFamily,
      fontSizePt: source.fontSizePt,
      bgColor: source.bgColor,
    };
    if (target.type === 'note' || target.type === 'text') {
      if (source.backing !== undefined) patch.backing = source.backing;
    }
    return patch;
  }
  if (target.type === 'arrow' && source.type === 'arrow') {
    return {
      color: source.color,
      strokeWidth: source.strokeWidth,
      strokeStyle: source.strokeStyle,
      headStyle: source.headStyle,
    };
  }
  if (target.type === 'stroke' && source.type === 'stroke') {
    return {
      color: source.color,
      strokeWidth: source.strokeWidth,
    };
  }
  if (target.type === 'colorBox' && source.type === 'colorBox') {
    return {
      format: source.format || 'HEX',
      wrapText: Boolean(source.wrapText),
    };
  }
  if (target.type === 'collage' && source.type === 'collage') {
    return {
      gap: source.gap ?? 6,
      bgColor: source.bgColor,
    };
  }
  if (target.type === source.type && ['todo', 'comment', 'link'].includes(target.type)) {
    return {
      bgColor: source.bgColor,
      inkColor: source.inkColor,
    };
  }
  return null;
}

export default function App() {
  const initial = useMemo(() => loadInitialBoards(), []);
  const [boards, setBoards] = useState(initial.boards);
  const [activeBoardId, setActiveBoardId] = useState(initial.activeId);

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) || boards[0],
    [boards, activeBoardId]
  );

  const [textPrefs, setTextPrefs] = useState(loadTextPrefs);

  // null = default marquee select (left-drag) & middle-click pan; 'pen' | 'highlighter' | 'arrow' | 'text'
  const [activeTool, setActiveTool] = useState(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeCollageSlotId, setActiveCollageSlotId] = useState(null);
  const [bendModeActive, setBendModeActive] = useState(false);
  const [copyDesignTargetId, setCopyDesignTargetId] = useState(null);

  const [mixTargetId, setMixTargetId] = useState(null);
  const [colorDropTargetId, setColorDropTargetId] = useState(null);
  const [isBgDropHovered, setIsBgDropHovered] = useState(false);
  const [colorChoicePrompt, setColorChoicePrompt] = useState(null);
  const [hoveredCollageSlot, setHoveredCollageSlot] = useState(null);

  const [rightPanel, setRightPanel] = useState(null); // 'layers' | 'background' | null
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [replaceTargetId, setReplaceTargetId] = useState(null);

  const [inkColor, setInkColor] = useState(INK_COLORS[0].value);
  const [inkWidth, setInkWidth] = useState(4);
  const [highlighterColor, setHighlighterColor] = useState('#FACC15');

  const [isDragOver, setIsDragOver] = useState(false);
  const [toast, setToast] = useState(null);

  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [interaction, setInteraction] = useState(null);

  const canvasRef = useRef(null);
  const emojiCatcherRef = useRef(null);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
      localStorage.setItem(ACTIVE_BOARD_KEY, activeBoardId);
    } catch {
      // ignore storage quota errors
    }
  }, [boards, activeBoardId]);

  useEffect(() => {
    try {
      localStorage.setItem(TEXT_PREFS_KEY, JSON.stringify(textPrefs));
    } catch {
      // ignore
    }
  }, [textPrefs]);

  useEffect(() => {
    setBendModeActive(false);
    if (selectedIds.length !== 1 || selectedIds[0] !== copyDesignTargetId) {
      setCopyDesignTargetId(null);
    }
    if (selectedIds.length === 1) {
      const sel = activeBoard.items.find((it) => it.id === selectedIds[0]);
      if (sel?.type === 'collage') {
        setActiveCollageSlotId((prev) =>
          sel.slots?.some((s) => s.id === prev) ? prev : sel.slots?.[0]?.id || null
        );
      } else {
        setActiveCollageSlotId(null);
      }
    } else {
      setActiveCollageSlotId(null);
    }
  }, [selectedIds, activeBoard.items, copyDesignTargetId]);

  const showToast = useCallback((msg) => setToast(msg), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const focusEmojiCatcher = useCallback(() => {
    if (quickAddOpen) return;
    const activeEl = document.activeElement;
    if (
      activeEl &&
      activeEl.dataset?.emojiCatcher !== 'true' &&
      (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
    ) {
      return;
    }
    emojiCatcherRef.current?.focus({ preventScroll: true });
  }, [quickAddOpen]);

  const updateActiveBoard = useCallback(
    (updater) => {
      setBoards((prev) =>
        prev.map((b) =>
          b.id === activeBoard.id
            ? { ...updater(b), updatedAt: Date.now() }
            : b
        )
      );
    },
    [activeBoard.id]
  );

  const pushHistory = useCallback((snapshot) => {
    setUndoStack((prev) => [...prev.slice(-39), snapshot]);
    setRedoStack([]);
  }, []);

  const setItemsWithHistory = useCallback(
    (updater) => {
      pushHistory(activeBoard.items);
      updateActiveBoard((b) => ({ ...b, items: updater(b.items) }));
    },
    [activeBoard.items, pushHistory, updateActiveBoard]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, activeBoard.items]);
    updateActiveBoard((b) => ({ ...b, items: prevSnapshot }));
    setSelectedIds([]);
  }, [undoStack, activeBoard.items, updateActiveBoard]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, activeBoard.items]);
    updateActiveBoard((b) => ({ ...b, items: nextSnapshot }));
    setSelectedIds([]);
  }, [redoStack, activeBoard.items, updateActiveBoard]);

  const getNextZIndex = useCallback(
    (items) => items.reduce((max, it) => Math.max(max, it.zIndex), 0) + 1,
    []
  );

  const handleUpdateItem = useCallback(
    (id, patch) => {
      if (
        patch.inkColor !== undefined ||
        patch.fontFamily !== undefined ||
        patch.fontSizePt !== undefined
      ) {
        setTextPrefs((prev) => ({
          inkColor: patch.inkColor ?? prev.inkColor,
          fontFamily: patch.fontFamily ?? prev.fontFamily,
          fontSizePt: patch.fontSizePt ?? prev.fontSizePt,
        }));
      }

      updateActiveBoard((b) => ({
        ...b,
        items: b.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
      }));
    },
    [updateActiveBoard]
  );

  const handleLayerAction = useCallback(
    (targetIdsOrId, action) => {
      const targetIds = Array.isArray(targetIdsOrId)
        ? targetIdsOrId
        : [targetIdsOrId];

      setItemsWithHistory((items) => {
        const sorted = [...items].sort((a, b) => a.zIndex - b.zIndex);

        if (targetIds.length === 1) {
          const id = targetIds[0];
          const idx = sorted.findIndex((it) => it.id === id);
          if (idx === -1) return items;
          const target = sorted[idx];
          const rest = sorted.filter((it) => it.id !== id);
          if (action === 'front') rest.push(target);
          else if (action === 'back') rest.unshift(target);
          else if (action === 'forward')
            rest.splice(Math.min(rest.length, idx + 1), 0, target);
          else if (action === 'backward')
            rest.splice(Math.max(0, idx - 1), 0, target);
          return rest.map((it, i) => ({ ...it, zIndex: i + 1 }));
        }

        if (action === 'forward') {
          const arr = [...sorted];
          for (let i = arr.length - 2; i >= 0; i--) {
            if (targetIds.includes(arr[i].id) && !targetIds.includes(arr[i + 1].id)) {
              [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
            }
          }
          return arr.map((it, i) => ({ ...it, zIndex: i + 1 }));
        }

        if (action === 'backward') {
          const arr = [...sorted];
          for (let i = 1; i < arr.length; i++) {
            if (targetIds.includes(arr[i].id) && !targetIds.includes(arr[i - 1].id)) {
              [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]];
            }
          }
          return arr.map((it, i) => ({ ...it, zIndex: i + 1 }));
        }

        const picked = sorted.filter((it) => targetIds.includes(it.id));
        const rest = sorted.filter((it) => !targetIds.includes(it.id));
        const combined =
          action === 'front' ? [...rest, ...picked] : [...picked, ...rest];
        return combined.map((it, i) => ({ ...it, zIndex: i + 1 }));
      });
    },
    [setItemsWithHistory]
  );

  const handleDeleteIds = useCallback(
    (ids) => {
      if (!ids || ids.length === 0) return;
      const idSet = new Set(ids);
      setItemsWithHistory((items) => items.filter((it) => !idSet.has(it.id)));
      setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)));
    },
    [setItemsWithHistory]
  );

  const handleDuplicateIds = useCallback(
    (ids) => {
      if (!ids || ids.length === 0) return;
      const toClone = activeBoard.items.filter((it) => ids.includes(it.id));
      let nextZ = getNextZIndex(activeBoard.items);
      const newIds = [];
      const clones = toClone.map((src) => {
        const newId = uid(src.type);
        newIds.push(newId);
        return {
          ...src,
          id: newId,
          name: `${src.name} copy`,
          x: src.x + 28,
          y: src.y + 28,
          zIndex: nextZ++,
          locked: false,
        };
      });
      setItemsWithHistory((items) => [...items, ...clones]);
      setSelectedIds(newIds);
    },
    [activeBoard.items, getNextZIndex, setItemsWithHistory]
  );

  const handleGenerateHarmony = useCallback(
    (boxItem, harmonyType) => {
      const colors = generateHarmonyColors(boxItem.color, harmonyType);
      if (colors.length === 0) return;
      let nextZ = getNextZIndex(activeBoard.items);
      const created = colors.map((c, idx) => ({
        id: uid('cbox'),
        type: 'colorBox',
        name: c,
        x: boxItem.x + boxItem.width + 16 + idx * (boxItem.width + 14),
        y: boxItem.y,
        width: boxItem.width,
        height: boxItem.height,
        rotation: 0,
        zIndex: nextZ++,
        color: c,
        format: boxItem.format || 'HEX',
      }));
      setItemsWithHistory((items) => [...items, ...created]);
      showToast(`Generated ${harmonyType.replace('-', ' ')} palette`);
    },
    [activeBoard.items, getNextZIndex, setItemsWithHistory, showToast]
  );

  const handleGenerateTones = useCallback(
    (boxItem) => {
      const tones = generateTonesAndShades(boxItem.color);
      let nextZ = getNextZIndex(activeBoard.items);
      const created = tones.map((c, idx) => ({
        id: uid('cbox'),
        type: 'colorBox',
        name: c,
        x: boxItem.x + idx * (boxItem.width + 12),
        y: boxItem.y + boxItem.height + 16,
        width: boxItem.width,
        height: boxItem.height,
        rotation: 0,
        zIndex: nextZ++,
        color: c,
        format: boxItem.format || 'HEX',
      }));
      setItemsWithHistory((items) => [...items, ...created]);
      showToast('Generated 5 tones & shades');
    },
    [activeBoard.items, getNextZIndex, setItemsWithHistory, showToast]
  );

  const handleUpdateCollageSlotFit = useCallback(
    (collageId, slotId, fitMode) => {
      setItemsWithHistory((items) =>
        items.map((it) => {
          if (it.id !== collageId || it.type !== 'collage') return it;
          return {
            ...it,
            slots: (it.slots || []).map((s) =>
              !slotId || s.id === slotId ? { ...s, fitMode } : s
            ),
          };
        })
      );
    },
    [setItemsWithHistory]
  );

  const handleClearCollageSlot = useCallback(
    (collageId, slotId) => {
      setItemsWithHistory((items) =>
        items.map((it) => {
          if (it.id !== collageId || it.type !== 'collage') return it;
          return {
            ...it,
            slots: (it.slots || []).map((s) =>
              s.id === slotId ? { ...s, src: null } : s
            ),
          };
        })
      );
    },
    [setItemsWithHistory]
  );

  const handleToggleCopyDesignMode = useCallback(
    (item) => {
      if (copyDesignTargetId === item.id) {
        setCopyDesignTargetId(null);
      } else {
        setCopyDesignTargetId(item.id);
        showToast('Now click another similar object to copy its design');
      }
    },
    [copyDesignTargetId, showToast]
  );

  const handlePlaceTextAtArrow = useCallback(
    (arrowItem) => {
      const tipX = arrowItem.x + (arrowItem.ex ?? 0.92) * arrowItem.width;
      const tipY = arrowItem.y + (arrowItem.ey ?? 0.15) * arrowItem.height;
      const bends = arrowItem.bends || [];
      const prevPt =
        bends.length > 0
          ? {
              x: arrowItem.x + bends[bends.length - 1].nx * arrowItem.width,
              y: arrowItem.y + bends[bends.length - 1].ny * arrowItem.height,
            }
          : {
              x: arrowItem.x + (arrowItem.sx ?? 0.08) * arrowItem.width,
              y: arrowItem.y + (arrowItem.sy ?? 0.85) * arrowItem.height,
            };

      const angle = Math.atan2(tipY - prevPt.y, tipX - prevPt.x);
      const boxW = 200;
      const boxH = 74;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const x =
        cos >= 0
          ? Math.round(tipX + 12)
          : Math.round(tipX - boxW - 12);
      const y = Math.round(tipY + sin * 14 - boxH / 2);

      const id = uid('text');
      const textItem = {
        id,
        type: 'text',
        name: 'Arrow Note',
        x,
        y,
        width: boxW,
        height: boxH,
        rotation: 0,
        zIndex: getNextZIndex(activeBoard.items),
        text: 'Arrow note...',
        inkColor: textPrefs.inkColor,
        fontFamily: textPrefs.fontFamily,
        fontSizePt: textPrefs.fontSizePt,
        backing: 'none',
      };
      setItemsWithHistory((items) => [...items, textItem]);
      setSelectedIds([id]);
      showToast('Placed text box at arrow tip');
    },
    [activeBoard.items, getNextZIndex, setItemsWithHistory, showToast, textPrefs]
  );

  const getViewportCenterWorld = useCallback(() => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 400, y: 300 };
    return screenToWorld(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      rect,
      activeBoard.camera
    );
  }, [activeBoard.camera]);

  const placeImageAt = useCallback(
    async (src, name, sourceDomain, worldX, worldY, replaceId) => {
      if (replaceId) {
        setItemsWithHistory((items) =>
          items.map((it) =>
            it.id === replaceId && it.type === 'image'
              ? { ...it, src, name, sourceDomain }
              : it
          )
        );
        showToast('Updated image source');
        return;
      }

      // Check if dropped inside an existing collage slot
      const slotHit = findCollageSlotAtWorld(activeBoard.items, worldX, worldY);
      if (slotHit) {
        setItemsWithHistory((items) =>
          items.map((it) => {
            if (it.id !== slotHit.collageId || it.type !== 'collage') return it;
            return {
              ...it,
              slots: (it.slots || []).map((s) =>
                s.id === slotHit.slotId
                  ? { ...s, src, fitMode: s.fitMode || 'fill' }
                  : s
              ),
            };
          })
        );
        setSelectedIds([slotHit.collageId]);
        setActiveCollageSlotId(slotHit.slotId);
        showToast('Placed image into collage');
        return;
      }

      const dims = await probeImageSize(src);
      const step = activeBoard.patternSize || DOT_GRID_SIZE;
      const x = snapValue(worldX - dims.width / 2, activeBoard.snapToGrid, step);
      const y = snapValue(worldY - dims.height / 2, activeBoard.snapToGrid, step);
      const id = uid('img');

      const newItem = {
        id,
        type: 'image',
        name,
        src,
        sourceDomain,
        x,
        y,
        width: dims.width,
        height: dims.height,
        rotation: 0,
        zIndex: getNextZIndex(activeBoard.items),
        frame: 'archival',
        mount: 'washi',
        caption: '',
        showCaption: false,
        captionColor: INK_COLORS[0].value,
      };

      setItemsWithHistory((items) => [...items, newItem]);
      setSelectedIds([id]);
      setActiveTool(null);
      showToast(`Placed "${name}"`);
    },
    [
      activeBoard.items,
      activeBoard.patternSize,
      activeBoard.snapToGrid,
      getNextZIndex,
      setItemsWithHistory,
      showToast,
    ]
  );

  const handleAddBlock = useCallback(
    (blockType, payload = {}) => {
      const center = getViewportCenterWorld();
      const offset = (activeBoard.items.length % 5) * 14;
      const cx = center.x + offset;
      const cy = center.y + offset;
      const step = activeBoard.patternSize || DOT_GRID_SIZE;
      const id = uid(blockType);
      const zIndex = getNextZIndex(activeBoard.items);
      let newItem = null;

      if (blockType === 'note') {
        newItem = {
          id,
          type: 'note',
          name: 'Note',
          x: snapValue(cx - 120, activeBoard.snapToGrid, step),
          y: snapValue(cy - 80, activeBoard.snapToGrid, step),
          width: 240,
          height: 160,
          rotation: -1,
          zIndex,
          text: 'Double-click to write note...',
          inkColor: textPrefs.inkColor,
          fontFamily: textPrefs.fontFamily,
          fontSizePt: textPrefs.fontSizePt,
          backing: 'kraft',
        };
      } else if (blockType === 'heading') {
        newItem = {
          id,
          type: 'heading',
          name: 'Heading',
          x: snapValue(cx - 140, activeBoard.snapToGrid, step),
          y: snapValue(cy - 34, activeBoard.snapToGrid, step),
          width: 280,
          height: 68,
          rotation: 0,
          zIndex,
          text: 'Section Heading',
          inkColor: textPrefs.inkColor,
          fontFamily: textPrefs.fontFamily,
          fontSizePt: Math.max(24, textPrefs.fontSizePt),
          backing: 'none',
        };
      } else if (blockType === 'list') {
        newItem = {
          id,
          type: 'list',
          name: 'List',
          x: snapValue(cx - 120, activeBoard.snapToGrid, step),
          y: snapValue(cy - 80, activeBoard.snapToGrid, step),
          width: 240,
          height: 160,
          rotation: 0,
          zIndex,
          text: 'First idea\nSecond reference\nColor & texture',
          inkColor: textPrefs.inkColor,
          fontFamily: textPrefs.fontFamily,
          fontSizePt: textPrefs.fontSizePt,
        };
      } else if (blockType === 'todo') {
        newItem = {
          id,
          type: 'todo',
          name: 'Todo List',
          x: snapValue(cx - 130, activeBoard.snapToGrid, step),
          y: snapValue(cy - 80, activeBoard.snapToGrid, step),
          width: 260,
          height: 160,
          rotation: 0,
          zIndex,
          todos: [
            { id: uid('td'), text: 'Collect visual references', done: false },
            { id: uid('td'), text: 'Group matching palettes', done: false },
          ],
        };
      } else if (blockType === 'comment') {
        newItem = {
          id,
          type: 'comment',
          name: 'Comment',
          x: snapValue(cx - 120, activeBoard.snapToGrid, step),
          y: snapValue(cy - 60, activeBoard.snapToGrid, step),
          width: 240,
          height: 120,
          rotation: 0,
          zIndex,
          text: 'Double-click to leave a margin comment...',
        };
      } else if (blockType === 'link') {
        newItem = {
          id,
          type: 'link',
          name: payload.title || 'Web Link',
          x: snapValue(cx - 130, activeBoard.snapToGrid, step),
          y: snapValue(cy - 54, activeBoard.snapToGrid, step),
          width: 260,
          height: 108,
          rotation: 0,
          zIndex,
          url: payload.url,
          title: payload.title,
          domain: extractDomainLabel(payload.url),
        };
      } else if (blockType === 'emoji') {
        newItem = {
          id,
          type: 'emoji',
          name: `Emoji ${payload.emoji}`,
          x: snapValue(cx - 40, activeBoard.snapToGrid, step),
          y: snapValue(cy - 40, activeBoard.snapToGrid, step),
          width: 80,
          height: 80,
          rotation: 0,
          zIndex,
          emoji: payload.emoji || '✨',
        };
      } else if (blockType === 'colorBox') {
        const col = payload.color || '#2563EB';
        newItem = {
          id,
          type: 'colorBox',
          name: col,
          x: snapValue(cx - 60, activeBoard.snapToGrid, step),
          y: snapValue(cy - 74, activeBoard.snapToGrid, step),
          width: 118,
          height: 148,
          rotation: 0,
          zIndex,
          color: col,
          format: 'HEX',
        };
      } else if (blockType === 'collage' && payload.template) {
        const tpl = payload.template;
        newItem = {
          id,
          type: 'collage',
          name: tpl.label,
          x: snapValue(cx - tpl.width / 2, activeBoard.snapToGrid, step),
          y: snapValue(cy - tpl.height / 2, activeBoard.snapToGrid, step),
          width: tpl.width,
          height: tpl.height,
          rotation: 0,
          zIndex,
          cols: tpl.cols,
          rows: tpl.rows,
          gap: 6,
          slots: tpl.areas.map((area) => ({
            id: uid('slot'),
            area,
            src: null,
            fitMode: 'fill',
          })),
        };
      }

      if (!newItem) return;
      setItemsWithHistory((items) => [...items, newItem]);
      setSelectedIds([id]);
      setActiveTool(null);
    },
    [
      activeBoard.items,
      activeBoard.patternSize,
      activeBoard.snapToGrid,
      getNextZIndex,
      getViewportCenterWorld,
      setItemsWithHistory,
      textPrefs,
    ]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const isRealInputFocused = () => {
      const el = document.activeElement;
      if (!el) return false;
      if (el.dataset?.emojiCatcher === 'true') return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || el.isContentEditable;
    };

    const onKeyDown = (e) => {
      if (e.code === 'Space') {
        if (!isRealInputFocused()) {
          e.preventDefault();
          setSpaceHeld(true);
        }
        return;
      }

      if (isRealInputFocused()) return;

      const mod = e.metaKey || e.ctrlKey;

      if (
        (e.key === 'Delete' ||
          e.key === 'Del' ||
          e.code === 'Delete' ||
          e.key === 'Backspace') &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        handleDeleteIds(selectedIds);
        return;
      }

      if (e.shiftKey && !mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setReplaceTargetId(null);
        setQuickAddOpen(true);
        return;
      }

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (mod && e.key.toLowerCase() === 'd' && selectedIds.length > 0) {
        e.preventDefault();
        handleDuplicateIds(selectedIds);
        return;
      }

      if (
        (e.code === 'BracketRight' || e.key === ']' || e.key === '}') &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        handleLayerAction(selectedIds, e.shiftKey ? 'forward' : 'front');
        return;
      }
      if (
        (e.code === 'BracketLeft' || e.key === '[' || e.key === '{') &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        handleLayerAction(selectedIds, e.shiftKey ? 'backward' : 'back');
        return;
      }

      if (e.key === 'Escape') {
        if (colorChoicePrompt) {
          setColorChoicePrompt(null);
          return;
        }
        if (copyDesignTargetId) {
          setCopyDesignTargetId(null);
          return;
        }
        if (quickAddOpen) {
          setQuickAddOpen(false);
          return;
        }
        if (rightPanel) {
          setRightPanel(null);
          return;
        }
        setSelectedIds([]);
        setActiveTool(null);
        setBendModeActive(false);
        return;
      }

      if (!mod && !e.shiftKey) {
        const k = e.key.toLowerCase();
        if (k === 't') setActiveTool((t) => (t === 'text' ? null : 'text'));
        else if (k === 'p') setActiveTool((t) => (t === 'pen' ? null : 'pen'));
        else if (k === 'm')
          setActiveTool((t) => (t === 'highlighter' ? null : 'highlighter'));
        else if (k === 'a')
          setActiveTool((t) => (t === 'arrow' ? null : 'arrow'));
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    colorChoicePrompt,
    copyDesignTargetId,
    handleDeleteIds,
    handleDuplicateIds,
    handleLayerAction,
    handleRedo,
    handleUndo,
    quickAddOpen,
    rightPanel,
    selectedIds,
  ]);

  // Clipboard paste
  useEffect(() => {
    const onPaste = async (e) => {
      const el = document.activeElement;
      if (
        el &&
        el.dataset?.emojiCatcher !== 'true' &&
        (el.tagName.toLowerCase() === 'input' ||
          el.tagName.toLowerCase() === 'textarea')
      ) {
        return;
      }
      const dt = e.clipboardData;
      if (!dt) return;
      const center = getViewportCenterWorld();

      if (dt.files && dt.files.length > 0) {
        for (const file of Array.from(dt.files)) {
          if (file.type.startsWith('image/')) {
            e.preventDefault();
            const dataUrl = await readFileAsDataUrl(file);
            await placeImageAt(
              dataUrl,
              'Pasted Image',
              'Clipboard',
              center.x,
              center.y
            );
            return;
          }
        }
      }

      const text = dt.getData('text/plain').trim();
      if (
        text &&
        (text.startsWith('http://') ||
          text.startsWith('https://') ||
          text.startsWith('data:image/'))
      ) {
        e.preventDefault();
        const domain = extractDomainLabel(text);
        await placeImageAt(
          text,
          domain ? `Clip from ${domain}` : 'Pasted Image',
          domain,
          center.x,
          center.y
        );
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [getViewportCenterWorld, placeImageAt]);

  // Active pointer interaction
  useEffect(() => {
    if (!interaction) return;
    const step = activeBoard.patternSize || DOT_GRID_SIZE;

    const onPointerMove = (e) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      if (interaction.kind === 'pan') {
        const dx = e.clientX - interaction.startClientX;
        const dy = e.clientY - interaction.startClientY;
        updateActiveBoard((b) => ({
          ...b,
          camera: {
            ...b.camera,
            panX: interaction.origPanX + dx,
            panY: interaction.origPanY + dy,
          },
        }));
        return;
      }

      const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);

      if (interaction.kind === 'marquee' || interaction.kind === 'textbox') {
        setInteraction((prev) =>
          prev && (prev.kind === 'marquee' || prev.kind === 'textbox')
            ? { ...prev, currX: world.x, currY: world.y }
            : prev
        );
        return;
      }

      if (interaction.kind === 'arrow') {
        setInteraction((prev) => {
          if (!prev || prev.kind !== 'arrow') return prev;
          const lastPt = prev.points[prev.points.length - 1];
          const movedEnough =
            !lastPt || Math.hypot(world.x - lastPt.x, world.y - lastPt.y) >= 4;
          return {
            ...prev,
            endX: world.x,
            endY: world.y,
            shiftStraight: e.shiftKey,
            points: movedEnough ? [...prev.points, world] : prev.points,
          };
        });
        return;
      }

      if (interaction.kind === 'arrowPoint') {
        const target = activeBoard.items.find(
          (it) => it.id === interaction.itemId
        );
        if (!target) return;
        const nx = (world.x - target.x) / Math.max(1, target.width);
        const ny = (world.y - target.y) / Math.max(1, target.height);

        if (interaction.pointKey === 'start') {
          handleUpdateItem(target.id, { sx: nx, sy: ny });
        } else if (interaction.pointKey === 'end') {
          handleUpdateItem(target.id, { ex: nx, ey: ny });
        } else if (typeof interaction.pointKey === 'number') {
          const nextBends = [...(target.bends || [])];
          nextBends[interaction.pointKey] = { nx, ny };
          handleUpdateItem(target.id, { bends: nextBends });
        }
        return;
      }

      if (interaction.kind === 'draw') {
        setInteraction((prev) =>
          prev && prev.kind === 'draw'
            ? { ...prev, points: [...prev.points, world] }
            : prev
        );
        return;
      }

      if (interaction.kind === 'drag') {
        const dx = world.x - interaction.startWorldX;
        const dy = world.y - interaction.startWorldY;

        const nextItems = activeBoard.items.map((it) => {
          const orig = interaction.origins[it.id];
          if (!orig) return it;
          return {
            ...it,
            x: snapValue(orig.x + dx, activeBoard.snapToGrid, step),
            y: snapValue(orig.y + dy, activeBoard.snapToGrid, step),
          };
        });

        updateActiveBoard((b) => ({
          ...b,
          items: b.items.map((it) => {
            const orig = interaction.origins[it.id];
            if (!orig) return it;
            return {
              ...it,
              x: snapValue(orig.x + dx, activeBoard.snapToGrid, step),
              y: snapValue(orig.y + dy, activeBoard.snapToGrid, step),
            };
          }),
        }));

        // Detect live drop targets for Color Box or Image
        const draggedIds = Object.keys(interaction.origins);
        if (draggedIds.length === 1) {
          const dragged = nextItems.find((it) => it.id === draggedIds[0]);
          if (dragged?.type === 'colorBox') {
            const bgBtn = document.querySelector('[data-bg-drop-target="true"]');
            const bgRect = bgBtn?.getBoundingClientRect();
            const overBg =
              bgRect &&
              e.clientX >= bgRect.left - 8 &&
              e.clientX <= bgRect.right + 8 &&
              e.clientY >= bgRect.top - 8 &&
              e.clientY <= bgRect.bottom + 8;

            if (overBg) {
              setIsBgDropHovered(true);
              setMixTargetId(null);
              setColorDropTargetId(null);
            } else {
              setIsBgDropHovered(false);
              const mixHit = findOverlappingColorBox(dragged, nextItems);
              setMixTargetId(mixHit);
              setColorDropTargetId(
                mixHit ? null : findColorDropTarget(dragged, nextItems)
              );
            }
            setHoveredCollageSlot(null);
          } else if (dragged?.type === 'image') {
            setHoveredCollageSlot(
              findCollageSlotAtWorld(nextItems, world.x, world.y)
            );
            setMixTargetId(null);
            setColorDropTargetId(null);
            setIsBgDropHovered(false);
          } else {
            setMixTargetId(null);
            setColorDropTargetId(null);
            setIsBgDropHovered(false);
            setHoveredCollageSlot(null);
          }
        } else {
          setMixTargetId(null);
          setColorDropTargetId(null);
          setIsBgDropHovered(false);
          setHoveredCollageSlot(null);
        }
        return;
      }

      if (interaction.kind === 'rotate') {
        const angle =
          (Math.atan2(
            world.y - interaction.centerY,
            world.x - interaction.centerX
          ) *
            180) /
          Math.PI;
        let nextRot = interaction.origRotation + (angle - interaction.startAngle);
        if (Math.abs(nextRot % 360) < 2.5) nextRot = 0;
        handleUpdateItem(interaction.itemId, {
          rotation: Math.round(nextRot * 10) / 10,
        });
        return;
      }

      if (interaction.kind === 'resize') {
        const dx = world.x - interaction.startWorldX;
        const dy = world.y - interaction.startWorldY;
        const minW = 36;
        const minH = 24;

        let newX = interaction.origX;
        let newY = interaction.origY;
        let newW = interaction.origW;
        let newH = interaction.origH;
        const dir = interaction.dir;
        const isCorner =
          dir === 'nw' || dir === 'ne' || dir === 'sw' || dir === 'se';

        if (dir.includes('e')) newW = Math.max(minW, interaction.origW + dx);
        if (dir.includes('s')) newH = Math.max(minH, interaction.origH + dy);
        if (dir.includes('w')) {
          const pw = interaction.origW - dx;
          if (pw >= minW) {
            newW = pw;
            newX = interaction.origX + dx;
          } else {
            newW = minW;
            newX = interaction.origX + (interaction.origW - minW);
          }
        }
        if (dir.includes('n')) {
          const ph = interaction.origH - dy;
          if (ph >= minH) {
            newH = ph;
            newY = interaction.origY + dy;
          } else {
            newH = minH;
            newY = interaction.origY + (interaction.origH - minH);
          }
        }

        if (interaction.isImage && isCorner && !e.shiftKey) {
          const ratio = interaction.aspectRatio;
          if (Math.abs(dx) >= Math.abs(dy)) {
            const lh = Math.max(minH, newW / ratio);
            if (dir.includes('n')) {
              newY = interaction.origY + (interaction.origH - lh);
            }
            newH = lh;
          } else {
            const lw = Math.max(minW, newH * ratio);
            if (dir.includes('w')) {
              newX = interaction.origX + (interaction.origW - lw);
            }
            newW = lw;
          }
        }

        handleUpdateItem(interaction.itemId, {
          x: snapValue(newX, activeBoard.snapToGrid, step),
          y: snapValue(newY, activeBoard.snapToGrid, step),
          width: Math.round(newW),
          height: Math.round(newH),
        });
      }
    };

    const onPointerUp = (e) => {
      if (interaction.kind === 'marquee') {
        const minX = Math.min(interaction.startX, interaction.currX);
        const minY = Math.min(interaction.startY, interaction.currY);
        const maxX = Math.max(interaction.startX, interaction.currX);
        const maxY = Math.max(interaction.startY, interaction.currY);

        if (maxX - minX > 6 || maxY - minY > 6) {
          const hits = activeBoard.items
            .filter(
              (it) =>
                !it.hidden &&
                it.x < maxX &&
                it.x + it.width > minX &&
                it.y < maxY &&
                it.y + it.height > minY
            )
            .map((it) => it.id);
          setSelectedIds(hits);
        }
      } else if (interaction.kind === 'textbox') {
        const minX = Math.min(interaction.startX, interaction.currX);
        const minY = Math.min(interaction.startY, interaction.currY);
        const rawW = Math.abs(interaction.currX - interaction.startX);
        const rawH = Math.abs(interaction.currY - interaction.startY);
        const width = rawW >= 24 ? Math.round(rawW) : 260;
        const height = rawH >= 20 ? Math.round(rawH) : 110;
        const id = uid('text');

        const textItem = {
          id,
          type: 'text',
          name: 'Text Box',
          x: snapValue(minX, activeBoard.snapToGrid, step),
          y: snapValue(minY, activeBoard.snapToGrid, step),
          width,
          height,
          rotation: 0,
          zIndex: getNextZIndex(activeBoard.items),
          text: LOREM_IPSUM_PLACEHOLDER,
          inkColor: textPrefs.inkColor,
          fontFamily: textPrefs.fontFamily,
          fontSizePt: textPrefs.fontSizePt,
          backing: 'none',
        };
        setItemsWithHistory((items) => [...items, textItem]);
        setSelectedIds([id]);
        setActiveTool(null);
      } else if (interaction.kind === 'arrow') {
        const curve = interaction.shiftStraight
          ? {
              start: { x: interaction.startX, y: interaction.startY },
              bends: [],
              end: { x: interaction.endX, y: interaction.endY },
            }
          : extractArrowCurveFromStroke(interaction.points);

        if (curve) {
          const allPts = [curve.start, ...curve.bends, curve.end];
          const dist = Math.hypot(
            curve.end.x - curve.start.x,
            curve.end.y - curve.start.y
          );
          if (dist >= 16 || curve.bends.length > 0) {
            const pad = 16;
            const minX = Math.min(...allPts.map((p) => p.x)) - pad;
            const minY = Math.min(...allPts.map((p) => p.y)) - pad;
            const maxX = Math.max(...allPts.map((p) => p.x)) + pad;
            const maxY = Math.max(...allPts.map((p) => p.y)) + pad;
            const width = Math.max(36, maxX - minX);
            const height = Math.max(36, maxY - minY);
            const arrowId = uid('arrow');

            const arrowItem = {
              id: arrowId,
              type: 'arrow',
              name: 'Arrow',
              x: Math.round(minX),
              y: Math.round(minY),
              width: Math.round(width),
              height: Math.round(height),
              rotation: 0,
              zIndex: getNextZIndex(activeBoard.items),
              sx: (curve.start.x - minX) / width,
              sy: (curve.start.y - minY) / height,
              ex: (curve.end.x - minX) / width,
              ey: (curve.end.y - minY) / height,
              bends: curve.bends.map((b) => ({
                nx: (b.x - minX) / width,
                ny: (b.y - minY) / height,
              })),
              color: inkColor,
              strokeWidth: 3,
              strokeStyle: 'solid',
              headStyle: 'open',
            };
            setItemsWithHistory((items) => [...items, arrowItem]);
            setSelectedIds([arrowId]);
            setActiveTool(null);
          }
        }
      } else if (interaction.kind === 'arrowPoint') {
        const target = activeBoard.items.find(
          (it) => it.id === interaction.itemId
        );
        if (target) {
          const pts = [
            { x: target.x + target.sx * target.width, y: target.y + target.sy * target.height },
            ...(target.bends || []).map((b) => ({
              x: target.x + b.nx * target.width,
              y: target.y + b.ny * target.height,
            })),
            { x: target.x + target.ex * target.width, y: target.y + target.ey * target.height },
          ];
          const pad = 16;
          const minX = Math.min(...pts.map((p) => p.x)) - pad;
          const minY = Math.min(...pts.map((p) => p.y)) - pad;
          const maxX = Math.max(...pts.map((p) => p.x)) + pad;
          const maxY = Math.max(...pts.map((p) => p.y)) + pad;
          const w = Math.max(36, maxX - minX);
          const h = Math.max(36, maxY - minY);

          const toNorm = (p) => ({
            nx: (p.x - minX) / w,
            ny: (p.y - minY) / h,
          });
          const sN = toNorm(pts[0]);
          const eN = toNorm(pts[pts.length - 1]);
          const bN = pts.slice(1, -1).map(toNorm);

          handleUpdateItem(target.id, {
            x: Math.round(minX),
            y: Math.round(minY),
            width: Math.round(w),
            height: Math.round(h),
            sx: sN.nx,
            sy: sN.ny,
            ex: eN.nx,
            ey: eN.ny,
            bends: bN,
          });
        }
        pushHistory(interaction.snapshot);
      } else if (interaction.kind === 'draw') {
        if (interaction.points.length >= 2) {
          const norm = normalizeRawStroke(
            interaction.points,
            interaction.mode === 'highlighter' ? 14 : 8
          );
          const strokeItem = {
            id: uid('stroke'),
            type: 'stroke',
            name:
              interaction.mode === 'highlighter'
                ? 'Highlighter'
                : 'Ink Sketch',
            x: norm.x,
            y: norm.y,
            width: norm.width,
            height: norm.height,
            rotation: 0,
            zIndex: getNextZIndex(activeBoard.items),
            points: norm.points,
            color:
              interaction.mode === 'highlighter' ? highlighterColor : inkColor,
            strokeWidth: interaction.mode === 'highlighter' ? 18 : inkWidth,
            mode: interaction.mode,
          };
          setItemsWithHistory((items) => [...items, strokeItem]);
        }
      } else if (interaction.kind === 'drag') {
        const dragged = activeBoard.items.find(
          (it) => it.id === interaction.itemId
        );
        const origPos = interaction.origins[interaction.itemId];

        if (isBgDropHovered && dragged?.type === 'colorBox') {
          updateActiveBoard((b) => ({
            ...b,
            bgColor: dragged.color,
            items: origPos
              ? b.items.map((it) =>
                  it.id === dragged.id ? { ...it, x: origPos.x, y: origPos.y } : it
                )
              : b.items,
          }));
          showToast(`Set background to ${dragged.color}`);
        } else if (mixTargetId && dragged?.type === 'colorBox') {
          const target = activeBoard.items.find((it) => it.id === mixTargetId);
          if (target) {
            const mixed = mixHexColors(dragged.color, target.color);
            pushHistory(interaction.snapshot);
            updateActiveBoard((b) => ({
              ...b,
              items: b.items
                .filter((it) => it.id !== dragged.id)
                .map((it) =>
                  it.id === target.id
                    ? { ...it, color: mixed, name: mixed }
                    : it
                ),
            }));
            setSelectedIds([target.id]);
            showToast(`Mixed ${dragged.color} + ${target.color} → ${mixed}`);
          }
        } else if (colorDropTargetId && dragged?.type === 'colorBox') {
          const target = activeBoard.items.find(
            (it) => it.id === colorDropTargetId
          );
          // Snap swatch back neatly to where it was dragged from
          if (origPos) {
            updateActiveBoard((b) => ({
              ...b,
              items: b.items.map((it) =>
                it.id === dragged.id ? { ...it, x: origPos.x, y: origPos.y } : it
              ),
            }));
          }
          if (target) {
            const channels = getColorTargetChannels(target);
            if (channels.length === 1) {
              const ch = channels[0];
              pushHistory(interaction.snapshot);
              if (ch === 'stroke') {
                handleUpdateItem(target.id, { color: dragged.color });
              } else if (ch === 'bg') {
                handleUpdateItem(target.id, { bgColor: dragged.color });
              } else if (ch === 'text') {
                handleUpdateItem(
                  target.id,
                  target.type === 'image'
                    ? { captionColor: dragged.color }
                    : { inkColor: dragged.color }
                );
              }
              setSelectedIds([target.id]);
              showToast(`Applied ${dragged.color}`);
            } else if (channels.length === 2) {
              setColorChoicePrompt({
                targetId: target.id,
                color: dragged.color,
                snapshot: interaction.snapshot,
                clientX: clamp(e.clientX, 110, window.innerWidth - 110),
                clientY: clamp(e.clientY, 80, window.innerHeight - 100),
              });
            }
          }
        } else if (hoveredCollageSlot) {
          if (dragged?.type === 'image') {
            pushHistory(interaction.snapshot);
            updateActiveBoard((b) => ({
              ...b,
              items: b.items
                .filter((it) => it.id !== dragged.id)
                .map((it) => {
                  if (
                    it.id !== hoveredCollageSlot.collageId ||
                    it.type !== 'collage'
                  )
                    return it;
                  return {
                    ...it,
                    slots: (it.slots || []).map((s) =>
                      s.id === hoveredCollageSlot.slotId
                        ? { ...s, src: dragged.src, fitMode: s.fitMode || 'fill' }
                        : s
                    ),
                  };
                }),
            }));
            setSelectedIds([hoveredCollageSlot.collageId]);
            setActiveCollageSlotId(hoveredCollageSlot.slotId);
            showToast('Placed image into collage');
          }
        } else if (
          JSON.stringify(interaction.snapshot) !==
          JSON.stringify(activeBoard.items)
        ) {
          pushHistory(interaction.snapshot);
        }
        setMixTargetId(null);
        setColorDropTargetId(null);
        setIsBgDropHovered(false);
        setHoveredCollageSlot(null);
      } else if (
        interaction.kind === 'resize' ||
        interaction.kind === 'rotate'
      ) {
        if (
          JSON.stringify(interaction.snapshot) !==
          JSON.stringify(activeBoard.items)
        ) {
          pushHistory(interaction.snapshot);
        }
      }

      setInteraction(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    activeBoard.camera,
    activeBoard.items,
    activeBoard.patternSize,
    activeBoard.snapToGrid,
    colorDropTargetId,
    getNextZIndex,
    handleUpdateItem,
    highlighterColor,
    hoveredCollageSlot,
    inkColor,
    inkWidth,
    interaction,
    isBgDropHovered,
    mixTargetId,
    pushHistory,
    setItemsWithHistory,
    showToast,
    textPrefs,
    updateActiveBoard,
  ]);

  const handleCanvasPointerDown = (e) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (e.button !== 0 && e.button !== 1) return;

    if (colorChoicePrompt) setColorChoicePrompt(null);
    if (copyDesignTargetId) setCopyDesignTargetId(null);

    // Clicking outside Layers / Background panel into notebook space automatically closes it
    if (rightPanel) {
      setRightPanel(null);
    }

    focusEmojiCatcher();

    // Middle-click (scroll wheel click) OR Space+click -> Pan the space
    if (e.button === 1 || spaceHeld) {
      e.preventDefault();
      setInteraction({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: activeBoard.camera.panX,
        origPanY: activeBoard.camera.panY,
      });
      return;
    }

    const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      setSelectedIds([]);
      setInteraction({ kind: 'draw', mode: activeTool, points: [world] });
      return;
    }

    if (activeTool === 'arrow') {
      setSelectedIds([]);
      setInteraction({
        kind: 'arrow',
        points: [world],
        startX: world.x,
        startY: world.y,
        endX: world.x,
        endY: world.y,
        shiftStraight: e.shiftKey,
      });
      return;
    }

    if (activeTool === 'text') {
      setSelectedIds([]);
      setInteraction({
        kind: 'textbox',
        startX: world.x,
        startY: world.y,
        currX: world.x,
        currY: world.y,
      });
      return;
    }

    // Default left-drag on empty space -> Marquee Selection!
    setSelectedIds([]);
    setInteraction({
      kind: 'marquee',
      startX: world.x,
      startY: world.y,
      currX: world.x,
      currY: world.y,
    });
  };

  const handleItemPointerDown = (e, item) => {
    // Allow middle-click pan anywhere even over items
    if (e.button === 1 || spaceHeld) {
      e.preventDefault();
      e.stopPropagation();
      setInteraction({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: activeBoard.camera.panX,
        origPanY: activeBoard.camera.panY,
      });
      return;
    }

    if (
      activeTool === 'pen' ||
      activeTool === 'highlighter' ||
      activeTool === 'arrow' ||
      activeTool === 'text'
    ) {
      return;
    }
    e.stopPropagation();
    if (e.button !== 0) return;

    if (colorChoicePrompt) setColorChoicePrompt(null);
    if (rightPanel) {
      setRightPanel(null);
    }

    // Single-button Copy Design mode: clicking a second similar object copies its style onto the first
    if (copyDesignTargetId) {
      const targetItem = activeBoard.items.find(
        (it) => it.id === copyDesignTargetId
      );
      setCopyDesignTargetId(null);
      if (targetItem && targetItem.id !== item.id) {
        const patch = copyDesignBetween(targetItem, item);
        if (patch) {
          pushHistory(activeBoard.items);
          handleUpdateItem(targetItem.id, patch);
          setSelectedIds([targetItem.id]);
          showToast('Copied design onto selected object');
        } else {
          showToast('Select a similar object type to copy its design');
        }
      }
      return;
    }

    const tag = e.target?.tagName?.toLowerCase();
    if (tag !== 'input' && tag !== 'textarea') {
      focusEmojiCatcher();
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);

    // Alt + Drag -> Duplicate selected/clicked object(s) and drag the copies!
    if (e.altKey) {
      const targetIds = selectedIds.includes(item.id) ? selectedIds : [item.id];
      const sources = activeBoard.items.filter((it) => targetIds.includes(it.id));
      let nextZ = getNextZIndex(activeBoard.items);
      const cloneIds = [];
      const origins = {};
      const clones = sources.map((src) => {
        const cloneId = uid(src.type);
        cloneIds.push(cloneId);
        origins[cloneId] = { x: src.x, y: src.y };
        return {
          ...src,
          id: cloneId,
          name: `${src.name} copy`,
          zIndex: nextZ++,
          locked: false,
        };
      });

      const snapshot = activeBoard.items;
      updateActiveBoard((b) => ({ ...b, items: [...b.items, ...clones] }));
      setSelectedIds(cloneIds);
      setInteraction({
        kind: 'drag',
        itemId: cloneIds[0],
        startWorldX: world.x,
        startWorldY: world.y,
        origins,
        snapshot,
      });
      return;
    }

    let nextSelected = selectedIds;
    if (e.shiftKey) {
      if (selectedIds.includes(item.id)) {
        nextSelected = selectedIds.filter((id) => id !== item.id);
      } else {
        nextSelected = [...selectedIds, item.id];
      }
      setSelectedIds(nextSelected);
    } else if (!selectedIds.includes(item.id)) {
      nextSelected = [item.id];
      setSelectedIds(nextSelected);
    }

    if (item.locked) return;

    const origins = {};
    for (const it of activeBoard.items) {
      if (nextSelected.includes(it.id) && !it.locked) {
        origins[it.id] = { x: it.x, y: it.y };
      }
    }

    setInteraction({
      kind: 'drag',
      itemId: item.id,
      startWorldX: world.x,
      startWorldY: world.y,
      origins,
      snapshot: activeBoard.items,
    });
  };

  const handleResizePointerDown = (e, item, dir) => {
    if (item.locked) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);

    setInteraction({
      kind: 'resize',
      itemId: item.id,
      dir,
      startWorldX: world.x,
      startWorldY: world.y,
      origX: item.x,
      origY: item.y,
      origW: item.width,
      origH: item.height,
      aspectRatio: item.width / Math.max(1, item.height),
      isImage: item.type === 'image',
      snapshot: activeBoard.items,
    });
  };

  const handleRotatePointerDown = (e, item) => {
    if (item.locked) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);

    const centerX = item.x + item.width / 2;
    const centerY = item.y + item.height / 2;
    const startAngle =
      (Math.atan2(world.y - centerY, world.x - centerX) * 180) / Math.PI;

    setInteraction({
      kind: 'rotate',
      itemId: item.id,
      centerX,
      centerY,
      startAngle,
      origRotation: item.rotation || 0,
      snapshot: activeBoard.items,
    });
  };

  const handleArrowPointPointerDown = (e, item, pointKey) => {
    if (item.locked) return;
    setInteraction({
      kind: 'arrowPoint',
      itemId: item.id,
      pointKey,
      snapshot: activeBoard.items,
    });
  };

  const handleAddArrowBendAtPointer = (e, item) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);
    const nx = clamp((world.x - item.x) / Math.max(1, item.width), 0, 1);
    const ny = clamp((world.y - item.y) / Math.max(1, item.height), 0, 1);

    const existing = item.bends || [];
    const dx = item.ex - item.sx;
    const dy = item.ey - item.sy;
    const lenSq = dx * dx + dy * dy || 1;
    const proj = (px, py) => ((px - item.sx) * dx + (py - item.sy) * dy) / lenSq;

    const newProj = proj(nx, ny);
    let insertIdx = existing.length;
    for (let i = 0; i < existing.length; i++) {
      if (newProj < proj(existing[i].nx, existing[i].ny)) {
        insertIdx = i;
        break;
      }
    }

    const nextBends = [...existing];
    nextBends.splice(insertIdx, 0, { nx, ny });

    const snapshot = activeBoard.items;
    handleUpdateItem(item.id, { bends: nextBends });
    setBendModeActive(false);

    setInteraction({
      kind: 'arrowPoint',
      itemId: item.id,
      pointKey: insertIdx,
      snapshot,
    });
  };

  const handleRemoveArrowBend = (itemId, bendIdx) => {
    const item = activeBoard.items.find((it) => it.id === itemId);
    if (!item || !item.bends) return;
    pushHistory(activeBoard.items);
    handleUpdateItem(itemId, {
      bends: item.bends.filter((_, i) => i !== bendIdx),
    });
  };

  // Non-passive scroll zoom
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      const prevZoom = activeBoard.camera.zoom;
      const nextZoom = clamp(prevZoom * factor, 0.25, 2.5);
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const wx = (cursorX - activeBoard.camera.panX) / prevZoom;
      const wy = (cursorY - activeBoard.camera.panY) / prevZoom;

      updateActiveBoard((b) => ({
        ...b,
        camera: {
          zoom: nextZoom,
          panX: cursorX - wx * nextZoom,
          panY: cursorY - wy * nextZoom,
        },
      }));
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [
    activeBoard.camera.panX,
    activeBoard.camera.panY,
    activeBoard.camera.zoom,
    updateActiveBoard,
  ]);

  const handleDragEnter = (e) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) {
      const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);
      setHoveredCollageSlot(
        findCollageSlotAtWorld(activeBoard.items, world.x, world.y)
      );
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOver(false);
      setHoveredCollageSlot(null);
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragOver(false);
    setHoveredCollageSlot(null);

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);

    const candidates = await parseDroppedImages(e.dataTransfer);
    if (candidates.length === 0) {
      showToast('No image found in drop — drag the image directly or use Shift+A');
      return;
    }

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      await placeImageAt(
        c.src,
        c.name,
        c.sourceDomain,
        world.x + i * 28,
        world.y + i * 28
      );
    }
  };

  const zoomAroundCenter = (targetZoom) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const prevZoom = activeBoard.camera.zoom;
    const nextZoom = clamp(targetZoom, 0.25, 2.5);
    const wx = (cx - activeBoard.camera.panX) / prevZoom;
    const wy = (cy - activeBoard.camera.panY) / prevZoom;

    updateActiveBoard((b) => ({
      ...b,
      camera: {
        zoom: nextZoom,
        panX: cx - wx * nextZoom,
        panY: cy - wy * nextZoom,
      },
    }));
  };

  const handleFitView = () => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || activeBoard.items.length === 0) {
      updateActiveBoard((b) => ({
        ...b,
        camera: { panX: 40, panY: 40, zoom: 1 },
      }));
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const it of activeBoard.items) {
      if (it.hidden) continue;
      minX = Math.min(minX, it.x);
      minY = Math.min(minY, it.y);
      maxX = Math.max(maxX, it.x + it.width);
      maxY = Math.max(maxY, it.y + it.height);
    }
    if (!isFinite(minX)) return;

    const cw = Math.max(100, maxX - minX);
    const ch = Math.max(100, maxY - minY);
    const pad = 110;
    const nextZoom = clamp(
      Math.min((rect.width - pad * 2) / cw, (rect.height - pad * 2) / ch, 1.15),
      0.25,
      1.5
    );
    updateActiveBoard((b) => ({
      ...b,
      camera: {
        zoom: nextZoom,
        panX: rect.width / 2 - (minX + cw / 2) * nextZoom,
        panY: rect.height / 2 - (minY + ch / 2) * nextZoom,
      },
    }));
  };

  const selectedItems = useMemo(
    () => activeBoard.items.filter((it) => selectedIds.includes(it.id)),
    [activeBoard.items, selectedIds]
  );

  const paperIsDark = isColorDark(activeBoard.bgColor);
  const backgroundStyle = getBackgroundPatternStyle(
    activeBoard.bgPattern || 'dots',
    activeBoard.bgColor,
    activeBoard.camera,
    activeBoard.patternSize || DOT_GRID_SIZE
  );

  const cursorClass =
    interaction?.kind === 'pan' || spaceHeld
      ? 'cursor-grabbing'
      : activeTool === 'pen' ||
          activeTool === 'highlighter' ||
          activeTool === 'arrow' ||
          activeTool === 'text'
        ? 'cursor-crosshair'
        : 'cursor-default';

  const liveStrokePath = useMemo(() => {
    if (interaction?.kind !== 'draw' || interaction.points.length < 2) return null;
    const pts = interaction.points;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
    return d;
  }, [interaction]);

  const anyPanelOpen = rightPanel !== null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-50">
      {/* Hidden input catcher for Win+. / Ctrl+Cmd+Space */}
      <input
        ref={emojiCatcherRef}
        data-emoji-catcher="true"
        aria-hidden="true"
        tabIndex={-1}
        type="text"
        value=""
        onKeyDown={(e) => {
          if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
            e.preventDefault();
          }
        }}
        onChange={(e) => {
          const val = e.target.value.trim();
          if (val) {
            handleAddBlock('emoji', { emoji: val });
          }
        }}
        className="fixed -left-96 top-0 h-1 w-1 opacity-0 pointer-events-none"
      />

      <Navbar
        boards={boards}
        activeBoard={activeBoard}
        onSelectBoard={(id) => {
          setActiveBoardId(id);
          setSelectedIds([]);
          setUndoStack([]);
          setRedoStack([]);
        }}
        onCreateBoard={() => {
          const nb = createBlankBoard(`Notebook ${boards.length + 1}`);
          setBoards((prev) => [...prev, nb]);
          setActiveBoardId(nb.id);
          setSelectedIds([]);
          setUndoStack([]);
          setRedoStack([]);
          showToast(`Created "${nb.title}"`);
        }}
        onDeleteBoard={(id) => {
          if (boards.length <= 1) return;
          const remaining = boards.filter((b) => b.id !== id);
          setBoards(remaining);
          if (activeBoardId === id) {
            setActiveBoardId(remaining[0].id);
            setSelectedIds([]);
          }
        }}
        onRenameBoard={(title) => updateActiveBoard((b) => ({ ...b, title }))}
      />

      {/* Top-Left Vertical Icon-Only Canvas Actions (Hover shows label on right) */}
      <div className="fixed top-20 left-5 z-30 flex flex-col gap-2">
        <div className="group/tip relative">
          <button
            type="button"
            aria-label="Sample Spread"
            onClick={() => {
              const sample = createStarterBoard();
              setItemsWithHistory(() => sample.items);
              updateActiveBoard((b) => ({
                ...b,
                camera: sample.camera,
                bgColor: sample.bgColor,
                bgPattern: sample.bgPattern,
                patternSize: sample.patternSize,
              }));
              setSelectedIds([]);
              showToast('Restored sample spread');
            }}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200/90 bg-white/95 text-blue-600 shadow-md backdrop-blur-sm transition-colors hover:bg-zinc-50"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <span className="pointer-events-none absolute top-1/2 left-full ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover/tip:opacity-100">
            Sample Spread
          </span>
        </div>

        <div className="group/tip relative">
          <button
            type="button"
            aria-label="Clear Page"
            onClick={() => {
              if (activeBoard.items.length === 0) return;
              setItemsWithHistory(() => []);
              setSelectedIds([]);
              showToast('Cleared notebook page');
            }}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200/90 bg-white/95 text-zinc-700 shadow-md backdrop-blur-sm transition-colors hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <span className="pointer-events-none absolute top-1/2 left-full ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover/tip:opacity-100">
            Clear Page
          </span>
        </div>
      </div>

      <SelectionBar
        selectedItems={selectedItems}
        bendModeActive={bendModeActive}
        copyDesignTargetId={copyDesignTargetId}
        activeCollageSlotId={activeCollageSlotId}
        onToggleBendMode={() => setBendModeActive((v) => !v)}
        onResetArrowBends={(id) => {
          pushHistory(activeBoard.items);
          handleUpdateItem(id, { bends: [] });
          setBendModeActive(false);
        }}
        onPlaceTextAtArrow={handlePlaceTextAtArrow}
        onGenerateHarmony={handleGenerateHarmony}
        onGenerateTones={handleGenerateTones}
        onUpdateCollageSlotFit={handleUpdateCollageSlotFit}
        onClearCollageSlot={handleClearCollageSlot}
        onLayerAction={(action) => handleLayerAction(selectedIds, action)}
        onUpdateItem={(id, patch) => {
          pushHistory(activeBoard.items);
          handleUpdateItem(id, patch);
        }}
        onToggleCopyDesignMode={handleToggleCopyDesignMode}
        onDuplicateSelected={() => handleDuplicateIds(selectedIds)}
        onDeleteSelected={() => handleDeleteIds(selectedIds)}
      />

      <main
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onAuxClick={(e) => {
          if (e.button === 1) e.preventDefault();
        }}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={backgroundStyle}
        className={`relative flex-1 overflow-hidden touch-none select-none ${cursorClass}`}
      >
        <div
          style={{
            transform: `translate(${activeBoard.camera.panX}px, ${activeBoard.camera.panY}px) scale(${activeBoard.camera.zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute top-0 left-0 h-0 w-0"
        >
          {activeBoard.items.map((item) => (
            <BoardItem
              key={item.id}
              item={item}
              isSelected={selectedIds.includes(item.id)}
              showHandles={selectedIds.length === 1 && selectedIds[0] === item.id}
              isInteracting={
                interaction !== null &&
                'itemId' in interaction &&
                interaction.itemId === item.id
              }
              paperIsDark={paperIsDark}
              paperBgColor={activeBoard.bgColor}
              bendModeActive={bendModeActive}
              isMixTarget={mixTargetId === item.id}
              isColorDropTarget={colorDropTargetId === item.id}
              activeCollageSlotId={activeCollageSlotId}
              hoveredCollageSlot={hoveredCollageSlot}
              onSelectCollageSlot={setActiveCollageSlotId}
              onItemPointerDown={handleItemPointerDown}
              onResizePointerDown={handleResizePointerDown}
              onRotatePointerDown={handleRotatePointerDown}
              onArrowPointPointerDown={handleArrowPointPointerDown}
              onAddArrowBendAtPointer={handleAddArrowBendAtPointer}
              onRemoveArrowBend={handleRemoveArrowBend}
              onUpdateItem={handleUpdateItem}
              onOpenReplaceImage={(id) => {
                setReplaceTargetId(id);
                setQuickAddOpen(true);
              }}
            />
          ))}

          {/* Live Ink / Highlighter Preview */}
          {interaction?.kind === 'draw' && liveStrokePath && (
            <svg
              className="pointer-events-none overflow-visible"
              style={{ position: 'absolute', left: 0, top: 0, zIndex: 9999 }}
            >
              <path
                d={liveStrokePath}
                fill="none"
                stroke={
                  interaction.mode === 'highlighter'
                    ? highlighterColor
                    : paperIsDark && inkColor === '#1C1B18'
                      ? '#F4F4F5'
                      : inkColor
                }
                strokeWidth={interaction.mode === 'highlighter' ? 18 : inkWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={interaction.mode === 'highlighter' ? 0.42 : 0.94}
              />
            </svg>
          )}

          {/* Live Freehand Curved or Shift-Straight Arrow Preview */}
          {interaction?.kind === 'arrow' && (() => {
            const curve = interaction.shiftStraight
              ? {
                  start: { x: interaction.startX, y: interaction.startY },
                  bends: [],
                  end: { x: interaction.endX, y: interaction.endY },
                }
              : extractArrowCurveFromStroke(interaction.points);

            if (!curve) return null;
            const { shaft, headPath } = buildBendableArrowSvg(
              curve.start,
              curve.bends,
              curve.end,
              'open',
              3
            );
            const color =
              paperIsDark && inkColor === '#1C1B18' ? '#F4F4F5' : inkColor;

            return (
              <svg
                className="pointer-events-none overflow-visible"
                style={{ position: 'absolute', left: 0, top: 0, zIndex: 9999 }}
              >
                <path
                  d={`${shaft} ${headPath}`}
                  fill="none"
                  stroke={color}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            );
          })()}

          {/* Live Drag-to-Create Text Box Preview */}
          {interaction?.kind === 'textbox' && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(interaction.startX, interaction.currX),
                top: Math.min(interaction.startY, interaction.currY),
                width: Math.max(2, Math.abs(interaction.currX - interaction.startX)),
                height: Math.max(2, Math.abs(interaction.currY - interaction.startY)),
                zIndex: 9999,
              }}
              className="pointer-events-none border-2 border-dashed border-blue-600 bg-blue-600/5"
            />
          )}

          {/* Marquee Selection Box (default left-drag) */}
          {interaction?.kind === 'marquee' && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(interaction.startX, interaction.currX),
                top: Math.min(interaction.startY, interaction.currY),
                width: Math.abs(interaction.currX - interaction.startX),
                height: Math.abs(interaction.currY - interaction.startY),
                zIndex: 9999,
              }}
              className="pointer-events-none border border-blue-600 bg-blue-600/10"
            />
          )}
        </div>

        {/* Empty Notebook Placeholder */}
        {activeBoard.items.length === 0 && !isDragOver && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="max-w-md text-center">
              <p
                className={`font-[family-name:var(--font-hand)] text-3xl sm:text-4xl leading-snug ${
                  paperIsDark ? 'text-zinc-300' : 'text-zinc-700'
                }`}
              >
                Drag images or place text using Shift+A
              </p>
              <p
                className={`mt-2 text-xs ${
                  paperIsDark ? 'text-zinc-500' : 'text-zinc-400'
                }`}
              >
                Drop photos from any website, paste with Ctrl+V, or open the
                toolbar menu with Shift+A.
              </p>
            </div>
          </div>
        )}

        {/* Drag-from-Web Overlay */}
        {isDragOver && !hoveredCollageSlot && (
          <div className="pointer-events-none fixed inset-0 top-14 z-50 flex items-center justify-center bg-blue-600/10 backdrop-blur-[1px]">
            <div className="rounded-xl border-2 border-dashed border-blue-600 bg-white/95 px-8 py-6 text-center shadow-xl">
              <ImagePlus className="mx-auto h-8 w-8 text-blue-600" />
              <p className="mt-2 text-sm font-semibold text-zinc-900">
                Drop image onto dotnote
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Drop onto the canvas or directly inside any collage box
              </p>
            </div>
          </div>
        )}

        {/* Quiet Helper Hint */}
        <div
          className={`pointer-events-none fixed bottom-5 left-5 z-20 hidden lg:block text-[11px] ${
            paperIsDark ? 'text-zinc-500' : 'text-zinc-400'
          }`}
        >
          Drag to select · Middle-click drag to pan · Scroll to zoom · Alt+Drag
          to duplicate · Shift+A menu
        </div>

        {toast && (
          <div className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
            {toast}
          </div>
        )}

        {/* Background vs Text Choice Popover when dropping Color Box on dual-channel item */}
        {colorChoicePrompt && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: colorChoicePrompt.clientX,
              top: colorChoicePrompt.clientY,
            }}
            className="fixed z-50 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white/95 p-1.5 shadow-xl backdrop-blur-sm"
          >
            <span
              className="h-5 w-5 rounded border border-zinc-200 shrink-0"
              style={{ backgroundColor: colorChoicePrompt.color }}
            />
            <button
              type="button"
              onClick={() => {
                pushHistory(colorChoicePrompt.snapshot);
                handleUpdateItem(colorChoicePrompt.targetId, {
                  bgColor: colorChoicePrompt.color,
                });
                setSelectedIds([colorChoicePrompt.targetId]);
                showToast(`Set background to ${colorChoicePrompt.color}`);
                setColorChoicePrompt(null);
              }}
              className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
            >
              Background
            </button>
            <button
              type="button"
              onClick={() => {
                pushHistory(colorChoicePrompt.snapshot);
                handleUpdateItem(colorChoicePrompt.targetId, {
                  inkColor: colorChoicePrompt.color,
                });
                setSelectedIds([colorChoicePrompt.targetId]);
                showToast(`Set text color to ${colorChoicePrompt.color}`);
                setColorChoicePrompt(null);
              }}
              className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              Text Color
            </button>
          </div>
        )}
      </main>

      <FloatingToolBar
        activeTool={activeTool}
        hideZoomSnap={anyPanelOpen}
        inkColor={inkColor}
        inkWidth={inkWidth}
        highlighterColor={highlighterColor}
        zoom={activeBoard.camera.zoom}
        snapToGrid={activeBoard.snapToGrid}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onToggleTool={(t) => setActiveTool((prev) => (prev === t ? null : t))}
        onSetInkColor={setInkColor}
        onSetInkWidth={setInkWidth}
        onSetHighlighterColor={setHighlighterColor}
        onOpenQuickAdd={() => {
          setReplaceTargetId(null);
          setQuickAddOpen(true);
        }}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onZoomIn={() => zoomAroundCenter(activeBoard.camera.zoom * 1.18)}
        onZoomOut={() => zoomAroundCenter(activeBoard.camera.zoom * 0.85)}
        onZoomReset={() => zoomAroundCenter(1)}
        onFitView={handleFitView}
        onToggleSnap={() =>
          updateActiveBoard((b) => ({ ...b, snapToGrid: !b.snapToGrid }))
        }
      />

      <LayersPanel
        open={rightPanel === 'layers'}
        anyPanelOpen={anyPanelOpen}
        items={activeBoard.items}
        selectedIds={selectedIds}
        onToggleOpen={() =>
          setRightPanel((p) => (p === 'layers' ? null : 'layers'))
        }
        onSelect={(id, isShift) => {
          if (isShift) {
            setSelectedIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            );
          } else {
            setSelectedIds([id]);
          }
        }}
        onLayerAction={(id, action) => handleLayerAction(id, action)}
        onUpdateItem={(id, patch) => {
          pushHistory(activeBoard.items);
          handleUpdateItem(id, patch);
        }}
        onDelete={(id) => handleDeleteIds([id])}
      />

      <BackgroundPanel
        open={rightPanel === 'background'}
        anyPanelOpen={anyPanelOpen}
        isBgDropHovered={isBgDropHovered}
        bgColor={activeBoard.bgColor}
        bgPattern={activeBoard.bgPattern || 'dots'}
        patternSize={activeBoard.patternSize || DOT_GRID_SIZE}
        onToggleOpen={() =>
          setRightPanel((p) => (p === 'background' ? null : 'background'))
        }
        onChangeBgColor={(bgColor) =>
          updateActiveBoard((b) => ({ ...b, bgColor }))
        }
        onChangeBgPattern={(bgPattern) =>
          updateActiveBoard((b) => ({ ...b, bgPattern }))
        }
        onChangePatternSize={(patternSize) =>
          updateActiveBoard((b) => ({ ...b, patternSize }))
        }
      />

      <QuickAddModal
        open={quickAddOpen}
        replaceTargetId={replaceTargetId}
        onClose={() => {
          setQuickAddOpen(false);
          setReplaceTargetId(null);
        }}
        onAddBlock={handleAddBlock}
        onStartTextDragMode={() => {
          setActiveTool('text');
          showToast('Drag on the canvas to draw your text box');
        }}
        onAddImage={(src, name, domain, replaceId) => {
          const center = getViewportCenterWorld();
          void placeImageAt(src, name, domain, center.x, center.y, replaceId);
        }}
      />
    </div>
  );
}
