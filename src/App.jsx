import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { BackgroundPanel } from './components/BackgroundPanel';
import { BoardItem } from './components/BoardItem';
import { FloatingToolBar } from './components/FloatingToolBar';
import { LayersPanel } from './components/LayersPanel';
import { Navbar } from './components/Navbar';
import { QuickAddModal } from './components/QuickAddModal';
import { SelectionBar } from './components/SelectionBar';
import { SizeTestModal } from './components/SizeTestModal';
import {
  createBlankBoard,
  createStarterBoard,
  INK_COLORS,
  LOREM_IPSUM_PLACEHOLDER,
} from './data/starterSpread';
import {
  buildBendableArrowSvg,
  clamp,
  computeFlowchartArrowPatch,
  DOT_GRID_SIZE,
  extractArrowCurveFromStroke,
  extractDomainLabel,
  findContainingSection,
  findNearestShapeAnchor,
  getBackgroundPatternStyle,
  getFaviconUrl,
  getShapeAnchorWorld,
  isAllowedRasterImageFile,
  isColorDark,
  isItemCenterInsideSection,
  normalizeRawStroke,
  normalizeWebUrl,
  parseDroppedImages,
  probeImageSize,
  readFileAsDataUrl,
  sanitizeSafeImageSrc,
  screenToWorld,
  snapValue,
  uid,
} from './utils/canvasHelpers';
import {
  generateHarmonyColors,
  generateTonesAndShades,
  mixHexColors,
} from './utils/colorUtils';
import {
  exportBoardToImage,
  exportBoardToJson,
  parseImportedBoardJson,
} from './utils/exportBoard';
import {
  ensureFontRegistered,
  isFontFile,
  loadFontFromFile,
} from './utils/fontLoader';
import {
  loadSyncFallbackState,
  loadWorkspaceAsync,
  saveWorkspaceState,
} from './utils/storage';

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
    if (col.layoutMode === 'overlap') {
      if (
        worldX < col.x - 16 ||
        worldX > col.x + col.width + 16 ||
        worldY < col.y - 16 ||
        worldY > col.y + col.height + 16
      ) {
        continue;
      }
      const sortedSlots = [...(col.slots || [])].sort(
        (a, b) => (b.rect?.z || 1) - (a.rect?.z || 1)
      );
      for (const slot of sortedSlots) {
        const r = slot.rect || { left: 0, top: 0, width: 50, height: 50 };
        const sx = col.x + (r.left / 100) * col.width;
        const sy = col.y + (r.top / 100) * col.height;
        const sw = (r.width / 100) * col.width;
        const sh = (r.height / 100) * col.height;
        if (worldX >= sx && worldX <= sx + sw && worldY >= sy && worldY <= sy + sh) {
          return { collageId: col.id, slotId: slot.id };
        }
      }
      continue;
    }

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

const FONT_TARGET_TYPES = new Set([
  'note',
  'text',
  'heading',
  'list',
  'image',
  'todo',
  'comment',
  'link',
  'shape',
]);

function findFontDropTarget(draggedBox, items) {
  const sorted = [...items].sort((a, b) => b.zIndex - a.zIndex);
  const cx = draggedBox.x + draggedBox.width / 2;
  const cy = draggedBox.y + draggedBox.height / 2;

  for (const it of sorted) {
    if (it.id === draggedBox.id || it.hidden) continue;
    if (!FONT_TARGET_TYPES.has(it.type)) continue;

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

function syncConnectedArrows(items) {
  const byId = new Map();
  for (const it of items) {
    byId.set(it.id, it);
  }
  let changed = false;
  const next = items.map((it) => {
    if (it.type !== 'arrow' || (!it.fromShapeId && !it.toShapeId)) return it;
    const fromShape = it.fromShapeId ? byId.get(it.fromShapeId) : null;
    const toShape = it.toShapeId ? byId.get(it.toShapeId) : null;
    if (fromShape && toShape) {
      const patch = computeFlowchartArrowPatch(
        fromShape,
        it.fromAnchor || 'e',
        toShape,
        it.toAnchor || 'w'
      );
      changed = true;
      return { ...it, ...patch };
    }
    if ((it.fromShapeId && !fromShape) || (it.toShapeId && !toShape)) {
      changed = true;
      return {
        ...it,
        fromShapeId: fromShape ? it.fromShapeId : undefined,
        toShapeId: toShape ? it.toShapeId : undefined,
      };
    }
    return it;
  });
  return changed ? next : items;
}

function getNestedScopeAndTrail(rootBoard, path) {
  let curr = rootBoard;
  const validPath = [];
  const trail = [];

  for (const nbId of path || []) {
    const nbItem = (curr.items || []).find(
      (it) => it.id === nbId && it.type === 'notebook'
    );
    if (!nbItem || !nbItem.childBoard) break;
    validPath.push(nbId);
    trail.push({
      id: nbItem.id,
      title: nbItem.childBoard.title || nbItem.name || 'Branch Notebook',
    });
    curr = nbItem.childBoard;
  }

  return { board: curr, validPath, trail };
}

function updateNestedBoardAtPath(board, path, updater) {
  if (!path || path.length === 0) {
    return { ...updater(board), updatedAt: Date.now() };
  }
  const [headId, ...rest] = path;
  return {
    ...board,
    updatedAt: Date.now(),
    items: (board.items || []).map((it) => {
      if (it.id !== headId || it.type !== 'notebook') return it;
      const baseChild =
        it.childBoard || createBlankBoard(it.name || 'Branch Notebook');
      const nextChild = updateNestedBoardAtPath(baseChild, rest, updater);
      return {
        ...it,
        name: rest.length === 0 ? nextChild.title : it.name,
        childBoard: nextChild,
      };
    }),
  };
}

function registerFontsFromBoards(boardsList) {
  for (const b of boardsList || []) {
    for (const it of b?.items || []) {
      if (it.fontFamily && it.fontDataUrl) {
        void ensureFontRegistered(it.fontFamily, it.fontDataUrl);
      }
      if (it.type === 'notebook' && it.childBoard) {
        registerFontsFromBoards([it.childBoard]);
      }
    }
  }
}

function getColorTargetChannels(item) {
  if (
    !item ||
    item.hidden ||
    item.type === 'colorBox' ||
    item.type === 'emoji' ||
    item.type === 'fontBox'
  ) {
    return [];
  }
  if (item.type === 'arrow' || item.type === 'stroke') return ['stroke'];
  if (item.type === 'shape') return ['fill', 'border'];
  if (
    item.type === 'collage' ||
    item.type === 'section' ||
    item.type === 'notebook'
  ) {
    return ['bg'];
  }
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
      fontDataUrl: source.fontDataUrl,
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
  if (target.type === 'shape' && source.type === 'shape') {
    return {
      shapeKind: source.shapeKind,
      fillColor: source.fillColor,
      strokeColor: source.strokeColor,
      strokeWidth: source.strokeWidth,
      fillOpacity: source.fillOpacity,
    };
  }
  if (target.type === source.type && ['todo', 'comment', 'link'].includes(target.type)) {
    return {
      bgColor: source.bgColor,
      inkColor: source.inkColor,
    };
  }
  if (target.type === source.type && ['section', 'notebook'].includes(target.type)) {
    return {
      bgColor: source.bgColor,
    };
  }
  return null;
}

export default function App() {
  const initial = useMemo(() => loadSyncFallbackState(), []);
  const [boards, setBoards] = useState(initial.boards);
  const [activeBoardId, setActiveBoardId] = useState(initial.activeId);
  const [notebookPath, setNotebookPath] = useState([]);

  const rootBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) || boards[0],
    [boards, activeBoardId]
  );

  const scopeInfo = useMemo(
    () => getNestedScopeAndTrail(rootBoard, notebookPath),
    [rootBoard, notebookPath]
  );
  const activeBoard = scopeInfo.board;
  const notebookTrail = scopeInfo.trail;

  const [textPrefs, setTextPrefs] = useState(initial.textPrefs);
  const [isExportingImage, setIsExportingImage] = useState(false);

  // null = default marquee select (mouse left-drag) & pan (touch / middle-click); 'pen' | 'highlighter' | 'arrow' | 'text' | 'section'
  const [activeTool, setActiveTool] = useState(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeCollageSlotId, setActiveCollageSlotId] = useState(null);
  const [bendModeActive, setBendModeActive] = useState(false);
  const [copyDesignTargetId, setCopyDesignTargetId] = useState(null);
  const [sizeTestItemId, setSizeTestItemId] = useState(null);

  const [mixTargetId, setMixTargetId] = useState(null);
  const [colorDropTargetId, setColorDropTargetId] = useState(null);
  const [fontDropTargetId, setFontDropTargetId] = useState(null);
  const [sectionDropTargetId, setSectionDropTargetId] = useState(null);
  const [isBgDropHovered, setIsBgDropHovered] = useState(false);
  const [isTrashDropHovered, setIsTrashDropHovered] = useState(false);
  const [colorChoicePrompt, setColorChoicePrompt] = useState(null);
  const [hoveredCollageSlot, setHoveredCollageSlot] = useState(null);

  const [rightPanel, setRightPanel] = useState(null); // 'layers' | 'background' | null
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddInitialSubMode, setQuickAddInitialSubMode] = useState(null);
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
  const worldLayerRef = useRef(null);
  const emojiCatcherRef = useRef(null);
  const dragDepthRef = useRef(0);
  const activePointersRef = useRef(new Map());
  const pinchStateRef = useRef(null);
  const cameraTargetRef = useRef(activeBoard.camera);
  const latestCameraRef = useRef(activeBoard.camera);
  const lastSyncedPanRef = useRef(activeBoard.camera);
  const liveDragPositionsRef = useRef(null);
  const zoomRafRef = useRef(null);
  const isZoomAnimatingRef = useRef(false);

  const [canvasSize, setCanvasSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize((prev) =>
          Math.abs(prev.width - rect.width) > 1 || Math.abs(prev.height - rect.height) > 1
            ? { width: rect.width, height: rect.height }
            : prev
        );
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const hasHydratedRef = useRef(false);
  const userMutatedBeforeHydrateRef = useRef(false);
  const latestWorkspaceRef = useRef({ boards, activeBoardId, textPrefs });
  const saveTimerRef = useRef(null);
  const lastQuotaToastRef = useRef(0);

  useEffect(() => {
    latestWorkspaceRef.current = { boards, activeBoardId, textPrefs };
  }, [boards, activeBoardId, textPrefs]);

  // Register any custom fonts from sync fallback immediately, then hydrate IndexedDB
  useEffect(() => {
    registerFontsFromBoards(initial.boards);
    let cancelled = false;
    loadWorkspaceAsync().then((saved) => {
      if (cancelled) return;
      if (saved && !userMutatedBeforeHydrateRef.current) {
        registerFontsFromBoards(saved.boards);
        setBoards(saved.boards);
        setActiveBoardId(saved.activeId);
        if (saved.textPrefs) setTextPrefs(saved.textPrefs);
      }
      hasHydratedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [initial.boards]);

  // Debounced auto-save (500ms after dragging/typing stops) + quota notification
  useEffect(() => {
    if (!hasHydratedRef.current || interaction) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      const result = await saveWorkspaceState(latestWorkspaceRef.current);
      if (result.quotaExceeded) {
        const now = Date.now();
        if (now - lastQuotaToastRef.current > 15000) {
          lastQuotaToastRef.current = now;
          setToast(
            'Browser storage limit reached — export your board (.json) to keep a backup'
          );
        }
      }
    }, 500);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [boards, activeBoardId, textPrefs, interaction]);

  // Flush any pending save when closing/hiding tab
  useEffect(() => {
    const flush = () => {
      if (!hasHydratedRef.current) return;
      void saveWorkspaceState(latestWorkspaceRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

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
      if (!hasHydratedRef.current) {
        userMutatedBeforeHydrateRef.current = true;
      }
      setBoards((prev) =>
        prev.map((b) =>
          b.id === rootBoard.id
            ? updateNestedBoardAtPath(b, scopeInfo.validPath, updater)
            : b
        )
      );
    },
    [rootBoard.id, scopeInfo.validPath]
  );

  useEffect(() => {
    latestCameraRef.current = activeBoard.camera;
    if (!isZoomAnimatingRef.current) {
      cameraTargetRef.current = activeBoard.camera;
    }
  }, [activeBoard.camera]);

  useEffect(() => {
    return () => {
      if (zoomRafRef.current) cancelAnimationFrame(zoomRafRef.current);
    };
  }, []);

  const stopZoomAnimation = useCallback(() => {
    if (zoomRafRef.current) {
      cancelAnimationFrame(zoomRafRef.current);
      zoomRafRef.current = null;
    }
    isZoomAnimatingRef.current = false;
  }, []);

  const animateCameraTo = useCallback(
    (targetCam) => {
      cameraTargetRef.current = targetCam;
      isZoomAnimatingRef.current = true;
      if (zoomRafRef.current) return;

      const step = () => {
        const curr = latestCameraRef.current;
        const tgt = cameraTargetRef.current;
        const dz = tgt.zoom - curr.zoom;
        const dx = tgt.panX - curr.panX;
        const dy = tgt.panY - curr.panY;

        if (
          Math.abs(dz) < 0.0008 &&
          Math.abs(dx) < 0.35 &&
          Math.abs(dy) < 0.35
        ) {
          latestCameraRef.current = tgt;
          updateActiveBoard((b) => ({ ...b, camera: tgt }));
          zoomRafRef.current = null;
          isZoomAnimatingRef.current = false;
          return;
        }

        const ease = 0.24;
        const next = {
          zoom: curr.zoom + dz * ease,
          panX: curr.panX + dx * ease,
          panY: curr.panY + dy * ease,
        };
        latestCameraRef.current = next;
        updateActiveBoard((b) => ({ ...b, camera: next }));
        zoomRafRef.current = requestAnimationFrame(step);
      };

      zoomRafRef.current = requestAnimationFrame(step);
    },
    [updateActiveBoard]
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
        (patch.fontFamily !== undefined && !patch.fontDataUrl) ||
        patch.fontSizePt !== undefined
      ) {
        setTextPrefs((prev) => ({
          inkColor: patch.inkColor ?? prev.inkColor,
          fontFamily:
            patch.fontFamily !== undefined && !patch.fontDataUrl
              ? patch.fontFamily
              : prev.fontFamily,
          fontSizePt: patch.fontSizePt ?? prev.fontSizePt,
        }));
      }

      updateActiveBoard((b) => ({
        ...b,
        items: syncConnectedArrows(
          b.items.map((it) => {
            if (it.id !== id) return it;
            const nextPatch =
              it.type === 'section' && patch.rotation !== undefined
                ? { ...patch, rotation: 0 }
                : patch;
            return { ...it, ...nextPatch };
          })
        ),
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
      setItemsWithHistory((items) =>
        syncConnectedArrows(
          items
            .filter((it) => !idSet.has(it.id))
            .map((it) =>
              it.sectionId && idSet.has(it.sectionId)
                ? { ...it, sectionId: undefined }
                : it
            )
        )
      );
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
      const groupIdMap = new Map();
      const clones = toClone.map((src) => {
        const newId = uid(src.type);
        newIds.push(newId);
        let mappedGroupId;
        if (src.groupId) {
          if (!groupIdMap.has(src.groupId)) {
            groupIdMap.set(src.groupId, uid('grp'));
          }
          mappedGroupId = groupIdMap.get(src.groupId);
        }
        const clone = {
          ...src,
          id: newId,
          name: `${src.name} copy`,
          x: src.x + 28,
          y: src.y + 28,
          zIndex: nextZ++,
          locked: false,
          groupId: mappedGroupId,
          sectionId: undefined,
        };
        if (clone.type === 'arrow') {
          delete clone.fromShapeId;
          delete clone.fromAnchor;
          delete clone.toShapeId;
          delete clone.toAnchor;
        }
        return clone;
      });
      setItemsWithHistory((items) => [...items, ...clones]);
      setSelectedIds(newIds);
    },
    [activeBoard.items, getNextZIndex, setItemsWithHistory]
  );

  const handleGroupSelected = useCallback(() => {
    if (selectedIds.length < 2) return;
    const gid = uid('grp');
    const idSet = new Set(selectedIds);
    setItemsWithHistory((items) =>
      items.map((it) => (idSet.has(it.id) ? { ...it, groupId: gid } : it))
    );
    showToast(`Grouped ${selectedIds.length} items`);
  }, [selectedIds, setItemsWithHistory, showToast]);

  const handleUngroupSelected = useCallback(() => {
    const idSet = new Set(selectedIds);
    if (idSet.size === 0) return;
    setItemsWithHistory((items) =>
      items.map((it) =>
        idSet.has(it.id) ? { ...it, groupId: undefined } : it
      )
    );
    showToast('Ungrouped items');
  }, [selectedIds, setItemsWithHistory, showToast]);

  const handleReleaseSectionItems = useCallback(
    (sectionId) => {
      setItemsWithHistory((items) =>
        items.map((it) =>
          it.sectionId === sectionId ? { ...it, sectionId: undefined } : it
        )
      );
      showToast('Detached items from section');
    },
    [setItemsWithHistory, showToast]
  );

  const handleOpenNotebook = useCallback(
    (nbItem) => {
      if (!nbItem || nbItem.type !== 'notebook') return;
      stopZoomAnimation();
      if (!nbItem.childBoard) {
        updateActiveBoard((b) => ({
          ...b,
          items: b.items.map((it) =>
            it.id === nbItem.id
              ? {
                  ...it,
                  childBoard: createBlankBoard(
                    nbItem.name || 'Branch Notebook'
                  ),
                }
              : it
          ),
        }));
      }
      setNotebookPath((prev) => [...prev, nbItem.id]);
      setSelectedIds([]);
      setUndoStack([]);
      setRedoStack([]);
      setActiveTool(null);
      setRightPanel(null);
    },
    [stopZoomAnimation, updateActiveBoard]
  );

  const handleCreateBranchNotebook = useCallback(
    (nbItem) => {
      if (!nbItem || nbItem.type !== 'notebook') return;
      const branchId = uid('notebook');
      const existingChild =
        nbItem.childBoard || createBlankBoard(nbItem.name || 'Notebook');
      const branchCount = (existingChild.items || []).filter(
        (it) => it.type === 'notebook'
      ).length;
      const branchTitle = `Branch ${branchCount + 1}`;
      const newBranch = {
        id: branchId,
        type: 'notebook',
        name: branchTitle,
        x: 120 + (branchCount % 4) * 48,
        y: 120 + (branchCount % 3) * 48,
        width: 120,
        height: 120,
        rotation: 0,
        zIndex:
          (existingChild.items || []).reduce(
            (m, it) => Math.max(m, it.zIndex || 0),
            0
          ) + 1,
        bgColor: '#FCF9EE',
        childBoard: createBlankBoard(branchTitle),
      };

      stopZoomAnimation();
      updateActiveBoard((b) => ({
        ...b,
        items: b.items.map((it) =>
          it.id === nbItem.id
            ? {
                ...it,
                childBoard: {
                  ...existingChild,
                  items: [...(existingChild.items || []), newBranch],
                  updatedAt: Date.now(),
                },
              }
            : it
        ),
      }));
      setNotebookPath((prev) => [...prev, nbItem.id]);
      setSelectedIds([branchId]);
      setUndoStack([]);
      setRedoStack([]);
      setActiveTool(null);
      showToast(`Created "${branchTitle}" inside ${nbItem.name || 'Notebook'}`);
    },
    [showToast, stopZoomAnimation, updateActiveBoard]
  );

  const handleNavigateBreadcrumb = useCallback(
    (depth) => {
      stopZoomAnimation();
      setNotebookPath(depth <= 0 ? [] : scopeInfo.validPath.slice(0, depth));
      setSelectedIds([]);
      setUndoStack([]);
      setRedoStack([]);
      setActiveTool(null);
      setRightPanel(null);
    },
    [scopeInfo.validPath, stopZoomAnimation]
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

  const handleUpdateCollageSlotProps = useCallback(
    (collageId, slotId, rectPatch) => {
      setItemsWithHistory((items) =>
        items.map((it) => {
          if (it.id !== collageId || it.type !== 'collage') return it;
          return {
            ...it,
            slots: (it.slots || []).map((s) =>
              s.id === slotId
                ? { ...s, rect: { ...(s.rect || {}), ...rectPatch } }
                : s
            ),
          };
        })
      );
    },
    [setItemsWithHistory]
  );

  const handleBringCollageSlotForward = useCallback(
    (collageId, slotId) => {
      setItemsWithHistory((items) =>
        items.map((it) => {
          if (it.id !== collageId || it.type !== 'collage') return it;
          const slots = it.slots || [];
          const maxZ = slots.reduce((m, s) => Math.max(m, s.rect?.z || 1), 1);
          const target = slots.find((s) => s.id === slotId);
          if (!target) return it;
          const currZ = target.rect?.z || 1;
          const topCount = slots.filter((s) => (s.rect?.z || 1) === maxZ).length;
          if (currZ >= maxZ && topCount === 1) return it;
          return {
            ...it,
            slots: slots.map((s) =>
              s.id === slotId
                ? { ...s, rect: { ...(s.rect || {}), z: maxZ + 1 } }
                : s
            ),
          };
        })
      );
    },
    [setItemsWithHistory]
  );

  const handleLoadFontFile = useCallback(
    async (itemId, file) => {
      try {
        const fontInfo = await loadFontFromFile(file);
        pushHistory(activeBoard.items);
        updateActiveBoard((b) => ({
          ...b,
          items: b.items.map((it) =>
            it.id === itemId && it.type === 'fontBox'
              ? {
                  ...it,
                  name: fontInfo.fontName,
                  fontName: fontInfo.fontName,
                  fontFamily: fontInfo.fontFamily,
                  fontDataUrl: fontInfo.fontDataUrl,
                  formatExt: fontInfo.formatExt,
                }
              : it
          ),
        }));
        showToast(`Loaded font "${fontInfo.fontName}"`);
      } catch (err) {
        showToast(err?.message || 'Failed to load font file');
      }
    },
    [activeBoard.items, pushHistory, showToast, updateActiveBoard]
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
      const tailX = arrowItem.x + (arrowItem.sx ?? 0.08) * arrowItem.width;
      const tailY = arrowItem.y + (arrowItem.sy ?? 0.85) * arrowItem.height;
      const bends = arrowItem.bends || [];
      const nextPt =
        bends.length > 0
          ? {
              x: arrowItem.x + bends[0].nx * arrowItem.width,
              y: arrowItem.y + bends[0].ny * arrowItem.height,
            }
          : {
              x: arrowItem.x + (arrowItem.ex ?? 0.92) * arrowItem.width,
              y: arrowItem.y + (arrowItem.ey ?? 0.15) * arrowItem.height,
            };

      const angle = Math.atan2(tailY - nextPt.y, tailX - nextPt.x);
      const boxW = 200;
      const boxH = 74;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const x =
        cos >= 0
          ? Math.round(tailX + 12)
          : Math.round(tailX - boxW - 12);
      const y = Math.round(tailY + sin * 14 - boxH / 2);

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
      showToast('Placed text box at arrow tail');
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
        frame: 'none',
        mount: 'none',
        aspectLocked: true,
        caption: '',
        showCaption: false,
        captionColor: INK_COLORS[0].value,
      };

      const containingSec = findContainingSection(newItem, activeBoard.items);
      if (containingSec) {
        newItem.sectionId = containingSec.id;
        if (newItem.zIndex <= containingSec.zIndex) {
          newItem.zIndex = containingSec.zIndex + 1;
        }
      }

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

  const handlePlaceGeneratedSizeAssets = useCallback(
    (sourceItem, assets) => {
      if (!assets || assets.length === 0) return;
      const step = activeBoard.patternSize || DOT_GRID_SIZE;
      let nextZ = getNextZIndex(activeBoard.items);
      let cursorX = sourceItem
        ? sourceItem.x + sourceItem.width + 28
        : getViewportCenterWorld().x - 100;
      const baseY = sourceItem
        ? sourceItem.y
        : getViewportCenterWorld().y - 60;

      const created = assets.map((asset) => {
        const id = uid('img');
        const newItem = {
          id,
          type: 'image',
          name: asset.name || 'Generated Asset',
          src: asset.src,
          sourceDomain: asset.sourceDomain || 'Size Test',
          x: snapValue(cursorX, activeBoard.snapToGrid, step),
          y: snapValue(baseY, activeBoard.snapToGrid, step),
          width: asset.width,
          height: asset.height,
          rotation: 0,
          zIndex: nextZ++,
          frame: 'none',
          mount: 'none',
          aspectLocked: true,
          caption: '',
          showCaption: false,
          captionColor: INK_COLORS[0].value,
        };
        const containingSec = findContainingSection(newItem, activeBoard.items);
        if (containingSec) {
          newItem.sectionId = containingSec.id;
          if (newItem.zIndex <= containingSec.zIndex) {
            newItem.zIndex = containingSec.zIndex + 1;
          }
        }
        cursorX += asset.width + 18;
        return newItem;
      });

      setItemsWithHistory((items) => [...items, ...created]);
      setSelectedIds(created.map((it) => it.id));
      showToast(
        created.length === 1
          ? `Added "${created[0].name}" to board`
          : `Added ${created.length} sized assets to board`
      );
    },
    [
      activeBoard.items,
      activeBoard.patternSize,
      activeBoard.snapToGrid,
      getNextZIndex,
      getViewportCenterWorld,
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
        const cleanUrl = normalizeWebUrl(payload.url);
        const domain = extractDomainLabel(cleanUrl);
        newItem = {
          id,
          type: 'link',
          name: payload.title || domain || 'Web Link',
          x: snapValue(cx - 130, activeBoard.snapToGrid, step),
          y: snapValue(cy - 54, activeBoard.snapToGrid, step),
          width: 260,
          height: 112,
          rotation: 0,
          zIndex,
          url: cleanUrl,
          title: payload.title || domain || cleanUrl,
          domain,
          faviconUrl: getFaviconUrl(cleanUrl),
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
        const isOverlap = tpl.layoutMode === 'overlap';
        newItem = {
          id,
          type: 'collage',
          name: tpl.label,
          layoutMode: isOverlap ? 'overlap' : 'grid',
          x: snapValue(cx - tpl.width / 2, activeBoard.snapToGrid, step),
          y: snapValue(cy - tpl.height / 2, activeBoard.snapToGrid, step),
          width: tpl.width,
          height: tpl.height,
          rotation: 0,
          zIndex,
          cols: tpl.cols || 2,
          rows: tpl.rows || 2,
          gap: 6,
          ...(isOverlap ? {} : { frame: 'raw' }),
          slots: isOverlap
            ? (tpl.rects || []).map((rect) => ({
                id: uid('slot'),
                rect: { ...rect },
                src: null,
                fitMode: 'fill',
              }))
            : (tpl.areas || []).map((area) => ({
                id: uid('slot'),
                area,
                src: null,
                fitMode: 'fill',
              })),
        };
      } else if (blockType === 'fontBox') {
        newItem = {
          id,
          type: 'fontBox',
          name: payload.fontName || 'Font Card',
          x: snapValue(cx - 88, activeBoard.snapToGrid, step),
          y: snapValue(cy - 82, activeBoard.snapToGrid, step),
          width: 176,
          height: 164,
          rotation: 0,
          zIndex,
          fontName: payload.fontName || '',
          fontFamily: payload.fontFamily || '',
          fontDataUrl: payload.fontDataUrl || '',
          formatExt: payload.formatExt || '',
        };
      } else if (blockType === 'shape') {
        const w = payload.width || 160;
        const h = payload.height || 140;
        newItem = {
          id,
          type: 'shape',
          name: payload.label || 'Shape',
          x: snapValue(cx - w / 2, activeBoard.snapToGrid, step),
          y: snapValue(cy - h / 2, activeBoard.snapToGrid, step),
          width: w,
          height: h,
          rotation: 0,
          zIndex,
          shapeKind: payload.shapeKind || 'rectangle',
          fillColor: payload.fillColor || '#FBF7EA',
          strokeColor: payload.strokeColor || '#1C1B18',
          strokeWidth: 2,
          fillOpacity: 1,
          text: '',
        };
      } else if (blockType === 'notebook') {
        const count = activeBoard.items.filter((it) => it.type === 'notebook').length;
        const nbTitle = payload.title || `Notebook ${count + 1}`;
        newItem = {
          id,
          type: 'notebook',
          name: nbTitle,
          x: snapValue(cx - 60, activeBoard.snapToGrid, step),
          y: snapValue(cy - 60, activeBoard.snapToGrid, step),
          width: 120,
          height: 120,
          rotation: 0,
          zIndex,
          bgColor: payload.bgColor || '#FCF9EE',
          childBoard: createBlankBoard(nbTitle),
        };
      } else if (blockType === 'section') {
        const secW = payload.width || 520;
        const secH = payload.height || 360;
        const secX = snapValue(cx - secW / 2, activeBoard.snapToGrid, step);
        const secY = snapValue(cy - secH / 2, activeBoard.snapToGrid, step);
        const secItem = {
          id,
          type: 'section',
          name: payload.name || 'Section',
          text: payload.name || 'Section',
          x: secX,
          y: secY,
          width: secW,
          height: secH,
          rotation: 0,
          zIndex: 1,
          bgColor: payload.bgColor || '#2563EB',
        };
        setItemsWithHistory((items) => [
          secItem,
          ...items.map((it) => ({
            ...it,
            zIndex: (it.zIndex || 1) + 1,
            sectionId:
              it.type !== 'section' &&
              !it.hidden &&
              isItemCenterInsideSection(it, secItem)
                ? id
                : it.sectionId,
          })),
        ]);
        setSelectedIds([id]);
        setActiveTool(null);
        return;
      }

      if (!newItem) return;
      const containingSec = findContainingSection(newItem, activeBoard.items);
      if (containingSec) {
        newItem.sectionId = containingSec.id;
        if (newItem.zIndex <= containingSec.zIndex) {
          newItem.zIndex = containingSec.zIndex + 1;
        }
      }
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

      if (mod && e.key.toLowerCase() === 'g' && selectedIds.length > 0) {
        e.preventDefault();
        if (e.shiftKey) handleUngroupSelected();
        else if (selectedIds.length >= 2) handleGroupSelected();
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
        if (sizeTestItemId) {
          setSizeTestItemId(null);
          return;
        }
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
          setQuickAddInitialSubMode(null);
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
        else if (k === 's')
          setActiveTool((t) => (t === 'section' ? null : 'section'));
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
    handleGroupSelected,
    handleLayerAction,
    handleRedo,
    handleUndo,
    handleUngroupSelected,
    quickAddOpen,
    rightPanel,
    selectedIds,
    sizeTestItemId,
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
          if (isAllowedRasterImageFile(file)) {
            e.preventDefault();
            const dataUrl = await readFileAsDataUrl(file);
            const safeDataUrl = sanitizeSafeImageSrc(dataUrl);
            if (!safeDataUrl) continue;
            await placeImageAt(
              safeDataUrl,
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
      const safeTextSrc = text ? sanitizeSafeImageSrc(text) : '';
      if (safeTextSrc) {
        e.preventDefault();
        const domain = extractDomainLabel(safeTextSrc);
        await placeImageAt(
          safeTextSrc,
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

  // Two-finger touch pinch-to-zoom & pan tracking
  useEffect(() => {
    const onTouchMove = (e) => {
      if (e.pointerType !== 'touch' || !activePointersRef.current.has(e.pointerId)) {
        return;
      }
      activePointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });

      const p = pinchStateRef.current;
      if (!p || activePointersRef.current.size < 2) return;

      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(
        10,
        Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      );
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;

      const nextZoom = clamp(p.origZoom * (dist / p.startDist), 0.25, 2.5);
      const wx = (p.startMidX - p.origPanX) / p.origZoom;
      const wy = (p.startMidY - p.origPanY) / p.origZoom;

      const nextCam = {
        zoom: nextZoom,
        panX: midX - wx * nextZoom,
        panY: midY - wy * nextZoom,
      };
      latestCameraRef.current = nextCam;
      cameraTargetRef.current = nextCam;
      updateActiveBoard((b) => ({ ...b, camera: nextCam }));
    };

    const onTouchEnd = (e) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.delete(e.pointerId);
      }
      if (activePointersRef.current.size < 2) {
        pinchStateRef.current = null;
      }
    };

    window.addEventListener('pointermove', onTouchMove);
    window.addEventListener('pointerup', onTouchEnd);
    window.addEventListener('pointercancel', onTouchEnd);
    return () => {
      window.removeEventListener('pointermove', onTouchMove);
      window.removeEventListener('pointerup', onTouchEnd);
      window.removeEventListener('pointercancel', onTouchEnd);
    };
  }, [updateActiveBoard]);

  // Active pointer interaction
  useEffect(() => {
    if (!interaction) return;
    const step = activeBoard.patternSize || DOT_GRID_SIZE;

    const onPointerMove = (e) => {
      if (pinchStateRef.current) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      if (interaction.kind === 'pan') {
        stopZoomAnimation();
        const dx = e.clientX - interaction.startClientX;
        const dy = e.clientY - interaction.startClientY;
        const panCam = {
          ...activeBoard.camera,
          panX: interaction.origPanX + dx,
          panY: interaction.origPanY + dy,
        };
        cameraTargetRef.current = panCam;
        latestCameraRef.current = panCam;
        if (worldLayerRef.current) {
          worldLayerRef.current.style.transform = `translate3d(${panCam.panX}px, ${panCam.panY}px, 0) scale(${panCam.zoom})`;
        }
        if (canvasRef.current && (activeBoard.bgPattern || 'dots') !== 'blank') {
          canvasRef.current.style.backgroundPosition = `${panCam.panX}px ${panCam.panY}px`;
        }
        const panDelta = Math.hypot(
          panCam.panX - lastSyncedPanRef.current.panX,
          panCam.panY - lastSyncedPanRef.current.panY
        );
        if (panDelta >= 220) {
          lastSyncedPanRef.current = panCam;
          updateActiveBoard((b) => ({ ...b, camera: panCam }));
        }
        return;
      }

      const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);

      if (
        interaction.kind === 'marquee' ||
        interaction.kind === 'textbox' ||
        interaction.kind === 'sectionbox'
      ) {
        setInteraction((prev) =>
          prev &&
          (prev.kind === 'marquee' ||
            prev.kind === 'textbox' ||
            prev.kind === 'sectionbox')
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
          handleUpdateItem(target.id, {
            sx: nx,
            sy: ny,
            fromShapeId: undefined,
            fromAnchor: undefined,
          });
        } else if (interaction.pointKey === 'end') {
          handleUpdateItem(target.id, {
            ex: nx,
            ey: ny,
            toShapeId: undefined,
            toAnchor: undefined,
          });
        } else if (typeof interaction.pointKey === 'number') {
          const nextBends = [...(target.bends || [])];
          nextBends[interaction.pointKey] = { nx, ny };
          handleUpdateItem(target.id, { bends: nextBends });
        }
        return;
      }

      if (interaction.kind === 'shapeConnect') {
        const shapeTargets = [...activeBoard.items]
          .filter(
            (it) =>
              it.type === 'shape' &&
              !it.hidden &&
              it.id !== interaction.fromId
          )
          .sort((a, b) => b.zIndex - a.zIndex);

        let hitShape = null;
        const pad = 26;
        for (const sh of shapeTargets) {
          if (
            world.x >= sh.x - pad &&
            world.x <= sh.x + sh.width + pad &&
            world.y >= sh.y - pad &&
            world.y <= sh.y + sh.height + pad
          ) {
            hitShape = sh;
            break;
          }
        }

        if (hitShape) {
          const snapAnchor = findNearestShapeAnchor(hitShape, world.x, world.y);
          const snapPt = getShapeAnchorWorld(hitShape, snapAnchor);
          setInteraction((prev) =>
            prev && prev.kind === 'shapeConnect'
              ? {
                  ...prev,
                  currX: snapPt.x,
                  currY: snapPt.y,
                  targetId: hitShape.id,
                  targetAnchor: snapAnchor,
                }
              : prev
          );
        } else {
          setInteraction((prev) =>
            prev && prev.kind === 'shapeConnect'
              ? {
                  ...prev,
                  currX: world.x,
                  currY: world.y,
                  targetId: null,
                  targetAnchor: null,
                }
              : prev
          );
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

        const livePos = {};
        const nextItems = activeBoard.items.map((it) => {
          const orig = interaction.origins[it.id];
          if (!orig) return it;
          const nx = snapValue(orig.x + dx, activeBoard.snapToGrid, step);
          const ny = snapValue(orig.y + dy, activeBoard.snapToGrid, step);
          livePos[it.id] = { x: nx, y: ny };
          return { ...it, x: nx, y: ny };
        });
        liveDragPositionsRef.current = livePos;

        const hasConnectedArrows = activeBoard.items.some(
          (it) =>
            it.type === 'arrow' &&
            ((it.fromShapeId && interaction.origins[it.fromShapeId]) ||
              (it.toShapeId && interaction.origins[it.toShapeId]))
        );

        if (hasConnectedArrows || !worldLayerRef.current) {
          const syncedNext = syncConnectedArrows(nextItems);
          updateActiveBoard((b) => ({
            ...b,
            items: syncConnectedArrows(
              b.items.map((it) => {
                const pos = livePos[it.id];
                return pos ? { ...it, x: pos.x, y: pos.y } : it;
              })
            ),
          }));
          nextItems.splice(0, nextItems.length, ...syncedNext);
        } else {
          for (const [dragId, pos] of Object.entries(livePos)) {
            const el = worldLayerRef.current.querySelector(
              `[data-canvas-item-id="${dragId}"]`
            );
            if (el) {
              const rot = interaction.origins[dragId]?.rotation || 0;
              el.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${rot}deg)`;
            }
          }
        }

        // Check permanent recycle bin (Clear Page button) drop target first
        const trashBtn = document.querySelector('[data-trash-drop-target="true"]');
        const trashRect = trashBtn?.getBoundingClientRect();
        const overTrash = Boolean(
          trashRect &&
            e.clientX >= trashRect.left - 10 &&
            e.clientX <= trashRect.right + 10 &&
            e.clientY >= trashRect.top - 10 &&
            e.clientY <= trashRect.bottom + 10
        );

        if (overTrash) {
          setIsTrashDropHovered(true);
          setIsBgDropHovered(false);
          setMixTargetId(null);
          setColorDropTargetId(null);
          setFontDropTargetId(null);
          setHoveredCollageSlot(null);
          setSectionDropTargetId(null);
          return;
        }
        setIsTrashDropHovered(false);

        // Detect live drop targets for Color Box, Font Card, Image, or Section
        const draggedIds = Object.keys(interaction.origins);
        const primaryDragged = nextItems.find(
          (it) => it.id === interaction.itemId
        );
        const draggingSection = draggedIds.some(
          (did) => nextItems.find((it) => it.id === did)?.type === 'section'
        );

        if (draggedIds.length === 1) {
          const dragged = nextItems.find((it) => it.id === draggedIds[0]);
          if (dragged?.type === 'colorBox') {
            const bgBtn = document.querySelector('[data-bg-drop-target="true"]');
            const bgRect = bgBtn?.getBoundingClientRect();
            const overBg = Boolean(
              bgRect &&
                e.clientX >= bgRect.left - 8 &&
                e.clientX <= bgRect.right + 8 &&
                e.clientY >= bgRect.top - 8 &&
                e.clientY <= bgRect.bottom + 8
            );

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
            setFontDropTargetId(null);
            setHoveredCollageSlot(null);
          } else if (dragged?.type === 'fontBox' && dragged.fontFamily) {
            setFontDropTargetId(findFontDropTarget(dragged, nextItems));
            setMixTargetId(null);
            setColorDropTargetId(null);
            setIsBgDropHovered(false);
            setHoveredCollageSlot(null);
          } else if (dragged?.type === 'image') {
            const slotHit = findCollageSlotAtWorld(nextItems, world.x, world.y);
            setHoveredCollageSlot((prev) =>
              prev?.collageId === slotHit?.collageId &&
              prev?.slotId === slotHit?.slotId
                ? prev
                : slotHit
            );
            setMixTargetId(null);
            setColorDropTargetId(null);
            setFontDropTargetId(null);
            setIsBgDropHovered(false);
          } else {
            setMixTargetId(null);
            setColorDropTargetId(null);
            setFontDropTargetId(null);
            setIsBgDropHovered(false);
            setHoveredCollageSlot(null);
          }
        } else {
          setMixTargetId(null);
          setColorDropTargetId(null);
          setFontDropTargetId(null);
          setIsBgDropHovered(false);
          setHoveredCollageSlot(null);
        }

        if (!draggingSection && primaryDragged && primaryDragged.type !== 'section') {
          const hoverSec = findContainingSection(primaryDragged, nextItems);
          setSectionDropTargetId(hoverSec ? hoverSec.id : null);
        } else {
          setSectionDropTargetId(null);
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

        if (
          interaction.isImage &&
          interaction.aspectLocked &&
          isCorner &&
          !e.shiftKey
        ) {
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
      if (interaction.kind === 'pan') {
        const finalCam = latestCameraRef.current;
        lastSyncedPanRef.current = finalCam;
        updateActiveBoard((b) => ({ ...b, camera: finalCam }));
        setInteraction(null);
        return;
      }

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
        const containingSec = findContainingSection(textItem, activeBoard.items);
        if (containingSec) {
          textItem.sectionId = containingSec.id;
          if (textItem.zIndex <= containingSec.zIndex) {
            textItem.zIndex = containingSec.zIndex + 1;
          }
        }
        setItemsWithHistory((items) => [...items, textItem]);
        setSelectedIds([id]);
        setActiveTool(null);
      } else if (interaction.kind === 'sectionbox') {
        const minX = Math.min(interaction.startX, interaction.currX);
        const minY = Math.min(interaction.startY, interaction.currY);
        const rawW = Math.abs(interaction.currX - interaction.startX);
        const rawH = Math.abs(interaction.currY - interaction.startY);
        const width = rawW >= 48 ? Math.round(rawW) : 520;
        const height = rawH >= 48 ? Math.round(rawH) : 360;
        const id = uid('section');
        const secItem = {
          id,
          type: 'section',
          name: 'Section',
          text: 'Section',
          x: snapValue(minX, activeBoard.snapToGrid, step),
          y: snapValue(minY, activeBoard.snapToGrid, step),
          width,
          height,
          rotation: 0,
          zIndex: 1,
          bgColor: '#2563EB',
        };
        setItemsWithHistory((items) => [
          secItem,
          ...items.map((it) => ({
            ...it,
            zIndex: (it.zIndex || 1) + 1,
            sectionId:
              it.type !== 'section' &&
              !it.hidden &&
              isItemCenterInsideSection(it, secItem)
                ? id
                : it.sectionId,
          })),
        ]);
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
      } else if (interaction.kind === 'shapeConnect') {
        const fromShape = activeBoard.items.find(
          (it) => it.id === interaction.fromId
        );
        const toShape = interaction.targetId
          ? activeBoard.items.find((it) => it.id === interaction.targetId)
          : null;

        if (fromShape && toShape && interaction.targetAnchor) {
          const patch = computeFlowchartArrowPatch(
            fromShape,
            interaction.fromAnchor,
            toShape,
            interaction.targetAnchor
          );
          const arrowId = uid('arrow');
          const arrowItem = {
            id: arrowId,
            type: 'arrow',
            name: 'Connector Arrow',
            ...patch,
            rotation: 0,
            zIndex: getNextZIndex(activeBoard.items),
            color: inkColor,
            strokeWidth: 2.5,
            strokeStyle: 'solid',
            headStyle: 'filled',
            fromShapeId: fromShape.id,
            fromAnchor: interaction.fromAnchor,
            toShapeId: toShape.id,
            toAnchor: interaction.targetAnchor,
          };
          setItemsWithHistory((items) => [...items, arrowItem]);
          setSelectedIds([arrowId]);
          showToast('Connected shapes');
        } else if (
          fromShape &&
          Math.hypot(
            interaction.currX - interaction.startX,
            interaction.currY - interaction.startY
          ) >= 24
        ) {
          const start = { x: interaction.startX, y: interaction.startY };
          const end = { x: interaction.currX, y: interaction.currY };
          const pad = 16;
          const minX = Math.min(start.x, end.x) - pad;
          const minY = Math.min(start.y, end.y) - pad;
          const maxX = Math.max(start.x, end.x) + pad;
          const maxY = Math.max(start.y, end.y) + pad;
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
            sx: (start.x - minX) / width,
            sy: (start.y - minY) / height,
            ex: (end.x - minX) / width,
            ey: (end.y - minY) / height,
            bends: [],
            color: inkColor,
            strokeWidth: 2.5,
            strokeStyle: 'solid',
            headStyle: 'filled',
          };
          setItemsWithHistory((items) => [...items, arrowItem]);
          setSelectedIds([arrowId]);
        }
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
        const livePos = liveDragPositionsRef.current;
        liveDragPositionsRef.current = null;

        const settledItems = livePos
          ? syncConnectedArrows(
              activeBoard.items.map((it) => {
                const p = livePos[it.id];
                return p ? { ...it, x: p.x, y: p.y } : it;
              })
            )
          : activeBoard.items;

        const restoreOriginalDomTransforms = () => {
          if (!livePos || !worldLayerRef.current) return;
          for (const dragId of Object.keys(livePos)) {
            const orig = interaction.origins[dragId];
            if (!orig) continue;
            const el = worldLayerRef.current.querySelector(
              `[data-canvas-item-id="${dragId}"]`
            );
            if (el) {
              el.style.transform = `translate3d(${orig.x}px, ${orig.y}px, 0) rotate(${orig.rotation || 0}deg)`;
            }
          }
        };

        const dragged = settledItems.find(
          (it) => it.id === interaction.itemId
        );
        const origPos = interaction.origins[interaction.itemId];

        if (isTrashDropHovered) {
          const draggedIds = Object.keys(interaction.origins);
          const idSet = new Set(draggedIds);
          pushHistory(interaction.snapshot);
          updateActiveBoard((b) => ({
            ...b,
            items: syncConnectedArrows(
              settledItems.filter((it) => !idSet.has(it.id))
            ),
          }));
          setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)));
          showToast(
            draggedIds.length > 1
              ? `Permanently deleted ${draggedIds.length} objects`
              : 'Permanently deleted object'
          );
        } else if (isBgDropHovered && dragged?.type === 'colorBox') {
          restoreOriginalDomTransforms();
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
          const target = settledItems.find((it) => it.id === mixTargetId);
          if (target) {
            const mixed = mixHexColors(dragged.color, target.color);
            pushHistory(interaction.snapshot);
            updateActiveBoard((b) => ({
              ...b,
              items: settledItems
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
          const target = settledItems.find(
            (it) => it.id === colorDropTargetId
          );
          restoreOriginalDomTransforms();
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
                targetType: target.type,
                color: dragged.color,
                snapshot: interaction.snapshot,
                clientX: clamp(e.clientX, 110, window.innerWidth - 110),
                clientY: clamp(e.clientY, 80, window.innerHeight - 100),
              });
            }
          }
        } else if (
          fontDropTargetId &&
          dragged?.type === 'fontBox' &&
          dragged.fontFamily
        ) {
          const target = settledItems.find(
            (it) => it.id === fontDropTargetId
          );
          restoreOriginalDomTransforms();
          if (origPos) {
            updateActiveBoard((b) => ({
              ...b,
              items: b.items.map((it) =>
                it.id === dragged.id ? { ...it, x: origPos.x, y: origPos.y } : it
              ),
            }));
          }
          if (target) {
            pushHistory(interaction.snapshot);
            handleUpdateItem(target.id, {
              fontFamily: dragged.fontFamily,
              fontDataUrl: dragged.fontDataUrl || '',
            });
            setSelectedIds([target.id]);
            showToast(`Applied "${dragged.fontName || 'Custom Font'}"`);
          }
        } else if (hoveredCollageSlot) {
          if (dragged?.type === 'image') {
            pushHistory(interaction.snapshot);
            updateActiveBoard((b) => ({
              ...b,
              items: settledItems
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
        } else {
          // Commit final GPU-dragged coordinates & auto-assign/detach section membership
          const draggedIds = Object.keys(interaction.origins);
          const draggingSection = draggedIds.some(
            (did) => settledItems.find((it) => it.id === did)?.type === 'section'
          );
          let finalItems = settledItems;
          if (!draggingSection && draggedIds.length > 0) {
            const draggedSet = new Set(draggedIds);
            finalItems = settledItems.map((it) => {
              if (!draggedSet.has(it.id) || it.type === 'section') return it;
              const sec = findContainingSection(it, settledItems);
              const nextSecId = sec ? sec.id : undefined;
              const nextZ =
                sec && it.zIndex <= sec.zIndex ? sec.zIndex + 1 : it.zIndex;
              if (it.sectionId !== nextSecId || it.zIndex !== nextZ) {
                return { ...it, sectionId: nextSecId, zIndex: nextZ };
              }
              return it;
            });
          }

          const movedAny =
            Boolean(livePos) &&
            Object.entries(livePos).some(([did, p]) => {
              const o = interaction.origins[did];
              return o && (o.x !== p.x || o.y !== p.y);
            });

          if (movedAny || finalItems !== activeBoard.items) {
            updateActiveBoard((b) => ({ ...b, items: finalItems }));
          }
          if (
            movedAny ||
            JSON.stringify(interaction.snapshot) !== JSON.stringify(finalItems)
          ) {
            pushHistory(interaction.snapshot);
          }
        }
        setMixTargetId(null);
        setColorDropTargetId(null);
        setFontDropTargetId(null);
        setSectionDropTargetId(null);
        setIsBgDropHovered(false);
        setIsTrashDropHovered(false);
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
    fontDropTargetId,
    getNextZIndex,
    handleUpdateItem,
    highlighterColor,
    hoveredCollageSlot,
    inkColor,
    inkWidth,
    interaction,
    isBgDropHovered,
    isTrashDropHovered,
    mixTargetId,
    pushHistory,
    setItemsWithHistory,
    showToast,
    stopZoomAnimation,
    textPrefs,
    updateActiveBoard,
  ]);

  const handleCanvasPointerDownCapture = (e) => {
    if (e.pointerType !== 'touch') return;
    activePointersRef.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
    });
    if (activePointersRef.current.size === 2) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pts = Array.from(activePointersRef.current.values());
      const startDist = Math.max(
        10,
        Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      );
      const startMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const startMidY = (pts[0].y + pts[1].y) / 2 - rect.top;
      stopZoomAnimation();
      setInteraction(null);
      pinchStateRef.current = {
        startDist,
        startMidX,
        startMidY,
        origZoom: latestCameraRef.current.zoom,
        origPanX: latestCameraRef.current.panX,
        origPanY: latestCameraRef.current.panY,
      };
    }
  };

  const handleCanvasPointerDown = (e) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (e.pointerType === 'touch' && activePointersRef.current.size >= 2) {
      return;
    }
    if (e.button !== 0 && e.button !== 1) return;

    if (colorChoicePrompt) setColorChoicePrompt(null);
    if (copyDesignTargetId) setCopyDesignTargetId(null);

    // Clicking outside Layers / Background panel into notebook space automatically closes it
    if (rightPanel) {
      setRightPanel(null);
    }

    if (e.pointerType !== 'touch') {
      focusEmojiCatcher();
    }

    // Middle-click (scroll wheel click), Space+click, OR single-finger touch on canvas when no tool active -> Pan!
    if (
      e.button === 1 ||
      spaceHeld ||
      (e.pointerType === 'touch' && !activeTool)
    ) {
      e.preventDefault();
      if (e.pointerType === 'touch') setSelectedIds([]);
      lastSyncedPanRef.current = activeBoard.camera;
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

    if (activeTool === 'section') {
      setSelectedIds([]);
      setInteraction({
        kind: 'sectionbox',
        startX: world.x,
        startY: world.y,
        currX: world.x,
        currY: world.y,
      });
      return;
    }

    // Default mouse left-drag on empty space -> Marquee Selection!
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
    if (e.pointerType === 'touch' && activePointersRef.current.size >= 2) {
      return;
    }

    // Allow middle-click pan anywhere even over items
    if (e.button === 1 || spaceHeld) {
      e.preventDefault();
      e.stopPropagation();
      lastSyncedPanRef.current = activeBoard.camera;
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
      activeTool === 'text' ||
      activeTool === 'section'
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
    if (e.pointerType !== 'touch' && tag !== 'input' && tag !== 'textarea') {
      focusEmojiCatcher();
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);

    // Alt + Drag -> Duplicate selected/clicked object(s) and drag the copies!
    if (e.altKey) {
      const targetIds = selectedIds.includes(item.id)
        ? selectedIds
        : item.groupId
          ? activeBoard.items
              .filter((it) => !it.hidden && it.groupId === item.groupId)
              .map((it) => it.id)
          : [item.id];
      const sources = activeBoard.items.filter((it) => targetIds.includes(it.id));
      let nextZ = getNextZIndex(activeBoard.items);
      const cloneIds = [];
      const origins = {};
      const groupIdMap = new Map();
      const clones = sources.map((src) => {
        const cloneId = uid(src.type);
        cloneIds.push(cloneId);
        origins[cloneId] = { x: src.x, y: src.y };
        let mappedGroupId;
        if (src.groupId) {
          if (!groupIdMap.has(src.groupId)) {
            groupIdMap.set(src.groupId, uid('grp'));
          }
          mappedGroupId = groupIdMap.get(src.groupId);
        }
        const clone = {
          ...src,
          id: cloneId,
          name: `${src.name} copy`,
          zIndex: nextZ++,
          locked: false,
          groupId: mappedGroupId,
          sectionId: undefined,
        };
        if (clone.type === 'arrow') {
          delete clone.fromShapeId;
          delete clone.fromAnchor;
          delete clone.toShapeId;
          delete clone.toAnchor;
        }
        return clone;
      });

      const snapshot = activeBoard.items;
      const clonesWithOrigins = clones.map((c) => {
        origins[c.id] = { x: c.x, y: c.y, rotation: c.rotation || 0 };
        return c;
      });
      updateActiveBoard((b) => ({ ...b, items: [...b.items, ...clonesWithOrigins] }));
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
      if (item.groupId) {
        nextSelected = activeBoard.items
          .filter((it) => !it.hidden && it.groupId === item.groupId)
          .map((it) => it.id);
      } else {
        nextSelected = [item.id];
      }
      setSelectedIds(nextSelected);
    }

    if (item.locked) return;

    const origins = {};
    for (const it of activeBoard.items) {
      if (nextSelected.includes(it.id) && !it.locked) {
        origins[it.id] = { x: it.x, y: it.y, rotation: it.rotation || 0 };
      }
    }

    // If dragging any Section container, also drag all unlocked items belonging to or resting inside it
    const draggedSections = activeBoard.items.filter(
      (it) => origins[it.id] && it.type === 'section'
    );
    if (draggedSections.length > 0) {
      for (const sec of draggedSections) {
        for (const child of activeBoard.items) {
          if (
            child.type !== 'section' &&
            !child.hidden &&
            !child.locked &&
            !origins[child.id] &&
            (child.sectionId === sec.id || isItemCenterInsideSection(child, sec))
          ) {
            origins[child.id] = { x: child.x, y: child.y, rotation: child.rotation || 0 };
          }
        }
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
      aspectLocked: item.aspectLocked !== false,
      snapshot: activeBoard.items,
    });
  };

  const handleRotatePointerDown = (e, item) => {
    if (item.locked || item.type === 'section') return;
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

  const handleStartShapeConnect = (e, shapeItem, anchor) => {
    if (shapeItem.locked) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const startPt = getShapeAnchorWorld(shapeItem, anchor);
    const world = screenToWorld(e.clientX, e.clientY, rect, activeBoard.camera);
    setInteraction({
      kind: 'shapeConnect',
      fromId: shapeItem.id,
      fromAnchor: anchor,
      startX: startPt.x,
      startY: startPt.y,
      currX: world.x,
      currY: world.y,
      targetId: null,
      targetAnchor: null,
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

  // Non-passive scroll zoom with smooth easing + scrollable todo passthrough
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e) => {
      const targetEl = e.target instanceof Element ? e.target : null;
      const scrollTodo = targetEl?.closest?.('[data-scrollable-todo="true"]');
      if (scrollTodo && scrollTodo.scrollHeight > scrollTodo.clientHeight + 1) {
        return;
      }

      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const base = isZoomAnimatingRef.current
        ? cameraTargetRef.current
        : latestCameraRef.current;

      const delta = clamp(-e.deltaY, -120, 120);
      const factor = Math.exp(delta * 0.0014);
      const nextZoom = clamp(base.zoom * factor, 0.25, 2.5);
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const wx = (cursorX - base.panX) / base.zoom;
      const wy = (cursorY - base.panY) / base.zoom;

      animateCameraTo({
        zoom: nextZoom,
        panX: cursorX - wx * nextZoom,
        panY: cursorY - wy * nextZoom,
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [animateCameraTo]);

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

    const droppedFiles = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
    const fontFiles = droppedFiles.filter((f) => isFontFile(f));
    if (fontFiles.length > 0) {
      let nextZ = getNextZIndex(activeBoard.items);
      const createdFonts = [];
      for (let i = 0; i < fontFiles.length; i++) {
        try {
          const info = await loadFontFromFile(fontFiles[i]);
          const id = uid('fontBox');
          createdFonts.push({
            id,
            type: 'fontBox',
            name: info.fontName,
            x: Math.round(world.x - 88 + i * 28),
            y: Math.round(world.y - 82 + i * 28),
            width: 176,
            height: 164,
            rotation: 0,
            zIndex: nextZ++,
            fontName: info.fontName,
            fontFamily: info.fontFamily,
            fontDataUrl: info.fontDataUrl,
            formatExt: info.formatExt,
          });
        } catch (err) {
          showToast(err?.message || 'Could not load dropped font');
        }
      }
      if (createdFonts.length > 0) {
        setItemsWithHistory((items) => [...items, ...createdFonts]);
        setSelectedIds([createdFonts[createdFonts.length - 1].id]);
        showToast(
          createdFonts.length > 1
            ? `Loaded ${createdFonts.length} font cards`
            : `Loaded font "${createdFonts[0].fontName}"`
        );
      }
      return;
    }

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
    const base = isZoomAnimatingRef.current
      ? cameraTargetRef.current
      : latestCameraRef.current;
    const nextZoom = clamp(targetZoom, 0.25, 2.5);
    const wx = (cx - base.panX) / base.zoom;
    const wy = (cy - base.panY) / base.zoom;

    animateCameraTo({
      zoom: nextZoom,
      panX: cx - wx * nextZoom,
      panY: cy - wy * nextZoom,
    });
  };

  const handleFitView = () => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || activeBoard.items.length === 0) {
      animateCameraTo({ panX: 40, panY: 40, zoom: 1 });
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
    animateCameraTo({
      zoom: nextZoom,
      panX: rect.width / 2 - (minX + cw / 2) * nextZoom,
      panY: rect.height / 2 - (minY + ch / 2) * nextZoom,
    });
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
          activeTool === 'text' ||
          activeTool === 'section'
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
  const sizeTestItem = useMemo(
    () =>
      sizeTestItemId
        ? activeBoard.items.find(
            (it) => it.id === sizeTestItemId && it.type === 'image'
          ) || null
        : null,
    [activeBoard.items, sizeTestItemId]
  );

  const handleOpenReplaceImage = useCallback((id) => {
    setReplaceTargetId(id);
    setQuickAddOpen(true);
  }, []);

  // Viewport virtualization / frustum culling with generous 420px screen buffer so panning is seamless
  const visibleItems = useMemo(() => {
    const VIEWPORT_BUFFER_PX = 420;
    const items = activeBoard.items || [];
    const cam = activeBoard.camera || { panX: 0, panY: 0, zoom: 1 };
    const z = Math.max(0.1, cam.zoom || 1);
    const viewLeft = (-cam.panX - VIEWPORT_BUFFER_PX) / z;
    const viewTop = (-cam.panY - VIEWPORT_BUFFER_PX) / z;
    const viewRight = (canvasSize.width - cam.panX + VIEWPORT_BUFFER_PX) / z;
    const viewBottom = (canvasSize.height - cam.panY + VIEWPORT_BUFFER_PX) / z;

    const selectedSet = new Set(selectedIds);
    const originMap = interaction?.origins || null;
    const activeItemId =
      interaction && 'itemId' in interaction ? interaction.itemId : null;
    const connectFromId =
      interaction?.kind === 'shapeConnect' ? interaction.fromId : null;

    return items.filter((item) => {
      if (item.hidden) return false;
      if (
        selectedSet.has(item.id) ||
        (originMap && originMap[item.id]) ||
        activeItemId === item.id ||
        connectFromId === item.id ||
        mixTargetId === item.id ||
        colorDropTargetId === item.id ||
        fontDropTargetId === item.id ||
        sectionDropTargetId === item.id ||
        sizeTestItemId === item.id
      ) {
        return true;
      }
      const rotPad = item.rotation ? Math.max(item.width, item.height) * 0.28 : 48;
      const minX = item.x - rotPad;
      const minY = item.y - rotPad - (item.type === 'section' ? 40 : 0);
      const maxX = item.x + item.width + rotPad;
      const maxY = item.y + item.height + rotPad + (item.showCaption ? 48 : 0);
      return (
        maxX >= viewLeft &&
        minX <= viewRight &&
        maxY >= viewTop &&
        minY <= viewBottom
      );
    });
  }, [
    activeBoard.items,
    activeBoard.camera,
    canvasSize.width,
    canvasSize.height,
    selectedIds,
    interaction,
    mixTargetId,
    colorDropTargetId,
    fontDropTargetId,
    sectionDropTargetId,
    sizeTestItemId,
  ]);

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
        activeBoard={rootBoard}
        currentScopeBoard={activeBoard}
        notebookTrail={notebookTrail}
        onNavigateBreadcrumb={handleNavigateBreadcrumb}
        isExportingImage={isExportingImage}
        onSelectBoard={(id) => {
          stopZoomAnimation();
          setNotebookPath([]);
          setActiveBoardId(id);
          setSelectedIds([]);
          setUndoStack([]);
          setRedoStack([]);
        }}
        onCreateBoard={() => {
          stopZoomAnimation();
          const nb = createBlankBoard(`Notebook ${boards.length + 1}`);
          setBoards((prev) => [...prev, nb]);
          setNotebookPath([]);
          setActiveBoardId(nb.id);
          setSelectedIds([]);
          setUndoStack([]);
          setRedoStack([]);
          showToast(`Created "${nb.title}"`);
        }}
        onDeleteBoard={(id) => {
          if (boards.length <= 1) return;
          stopZoomAnimation();
          const remaining = boards.filter((b) => b.id !== id);
          setBoards(remaining);
          if (activeBoardId === id) {
            setNotebookPath([]);
            setActiveBoardId(remaining[0].id);
            setSelectedIds([]);
          }
        }}
        onRenameBoard={(title) => updateActiveBoard((b) => ({ ...b, title }))}
        onExportJson={() => {
          try {
            exportBoardToJson(rootBoard);
            showToast(`Exported "${rootBoard.title}" (.json)`);
          } catch {
            showToast('Failed to export board JSON');
          }
        }}
        onImportJson={async (file) => {
          try {
            if (!file || file.size > 25 * 1024 * 1024) {
              throw new Error('Board JSON file is too large (max 25 MB).');
            }
            const rawText = await file.text();
            const imported = parseImportedBoardJson(rawText);
            registerFontsFromBoards([imported]);
            stopZoomAnimation();
            cameraTargetRef.current = imported.camera;
            latestCameraRef.current = imported.camera;
            setBoards((prev) => [...prev, imported]);
            setNotebookPath([]);
            setActiveBoardId(imported.id);
            setSelectedIds([]);
            setUndoStack([]);
            setRedoStack([]);
            showToast(`Imported "${imported.title}"`);
          } catch (err) {
            showToast(
              err?.message || 'Invalid or corrupted JSON board file'
            );
          }
        }}
        onExportImage={async (format = 'png') => {
          setIsExportingImage(true);
          try {
            const res = await exportBoardToImage(activeBoard, {
              format,
              scale: 2,
            });
            if (res.blockedCorsCount > 0) {
              showToast(
                `Saved .${res.format} (${res.blockedCorsCount} remote image${res.blockedCorsCount > 1 ? 's' : ''} blocked CORS)`
              );
            } else {
              showToast(`Saved board as .${res.format}`);
            }
          } catch (err) {
            showToast(err?.message || 'Could not render board image');
          } finally {
            setIsExportingImage(false);
          }
        }}
      />

      {/* Top-Left Vertical Icon-Only Canvas Actions (Hover shows label on right; dragging item onto Clear Page turns it into Delete Object) */}
      <div className="fixed top-20 left-5 z-30 flex flex-col gap-2">
        <div className="group/tip relative">
          <button
            type="button"
            aria-label="Sample Spread"
            onClick={() => {
              stopZoomAnimation();
              const sample = createStarterBoard();
              cameraTargetRef.current = sample.camera;
              latestCameraRef.current = sample.camera;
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
            data-trash-drop-target="true"
            aria-label={isTrashDropHovered ? 'Delete Object' : 'Clear Page'}
            onClick={() => {
              if (activeBoard.items.length === 0) return;
              setItemsWithHistory(() => []);
              setSelectedIds([]);
              showToast('Cleared notebook page');
            }}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-md backdrop-blur-sm transition-all ${
              isTrashDropHovered
                ? 'scale-110 border-rose-500 bg-rose-50 text-rose-600 ring-2 ring-rose-500/40'
                : 'border-zinc-200/90 bg-white/95 text-zinc-700 hover:bg-rose-50 hover:text-rose-700'
            }`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <span
            className={`pointer-events-none absolute top-1/2 left-full ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium text-white shadow-md transition-opacity duration-150 ${
              isTrashDropHovered
                ? 'opacity-100 bg-rose-600'
                : 'opacity-0 bg-zinc-900 group-hover/tip:opacity-100'
            }`}
          >
            {isTrashDropHovered
              ? Object.keys(interaction?.origins || {}).length > 1
                ? 'Delete Objects'
                : 'Delete Object'
              : 'Clear Page'}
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
        onUpdateCollageSlotProps={handleUpdateCollageSlotProps}
        onBringCollageSlotForward={handleBringCollageSlotForward}
        onLoadFontFile={handleLoadFontFile}
        onOpenSizeTest={(it) => setSizeTestItemId(it.id)}
        onGroupSelected={handleGroupSelected}
        onUngroupSelected={handleUngroupSelected}
        onOpenNotebook={handleOpenNotebook}
        onCreateBranchNotebook={handleCreateBranchNotebook}
        onReleaseSectionItems={handleReleaseSectionItems}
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
        onPointerDownCapture={handleCanvasPointerDownCapture}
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
          ref={worldLayerRef}
          style={{
            transform: `translate3d(${activeBoard.camera.panX}px, ${activeBoard.camera.panY}px, 0) scale(${activeBoard.camera.zoom})`,
            transformOrigin: '0 0',
            willChange: 'transform',
          }}
          className="absolute top-0 left-0 h-0 w-0"
        >
          {visibleItems.map((item) => (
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
              isFontDropTarget={fontDropTargetId === item.id}
              isSectionDropTarget={sectionDropTargetId === item.id}
              connectTargetAnchor={
                interaction?.kind === 'shapeConnect' &&
                interaction.targetId === item.id
                  ? interaction.targetAnchor
                  : null
              }
              activeCollageSlotId={activeCollageSlotId}
              hoveredCollageSlot={hoveredCollageSlot}
              onSelectCollageSlot={setActiveCollageSlotId}
              onItemPointerDown={handleItemPointerDown}
              onResizePointerDown={handleResizePointerDown}
              onRotatePointerDown={handleRotatePointerDown}
              onStartShapeConnect={handleStartShapeConnect}
              onArrowPointPointerDown={handleArrowPointPointerDown}
              onAddArrowBendAtPointer={handleAddArrowBendAtPointer}
              onRemoveArrowBend={handleRemoveArrowBend}
              onUpdateItem={handleUpdateItem}
              onLoadFontFile={handleLoadFontFile}
              onOpenReplaceImage={handleOpenReplaceImage}
              onOpenNotebook={handleOpenNotebook}
              onCreateBranchNotebook={handleCreateBranchNotebook}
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

          {/* Live Flowchart Shape Connector Preview */}
          {interaction?.kind === 'shapeConnect' && (() => {
            const fromShape = activeBoard.items.find(
              (it) => it.id === interaction.fromId
            );
            if (!fromShape) return null;
            const toShape = interaction.targetId
              ? activeBoard.items.find((it) => it.id === interaction.targetId)
              : null;

            let svgData;
            if (toShape && interaction.targetAnchor) {
              const patch = computeFlowchartArrowPatch(
                fromShape,
                interaction.fromAnchor,
                toShape,
                interaction.targetAnchor
              );
              const start = {
                x: patch.x + patch.sx * patch.width,
                y: patch.y + patch.sy * patch.height,
              };
              const end = {
                x: patch.x + patch.ex * patch.width,
                y: patch.y + patch.ey * patch.height,
              };
              const bends = (patch.bends || []).map((b) => ({
                x: patch.x + b.nx * patch.width,
                y: patch.y + b.ny * patch.height,
              }));
              svgData = buildBendableArrowSvg(start, bends, end, 'filled', 2.5);
            } else {
              svgData = buildBendableArrowSvg(
                { x: interaction.startX, y: interaction.startY },
                [],
                { x: interaction.currX, y: interaction.currY },
                'filled',
                2.5
              );
            }

            return (
              <svg
                className="pointer-events-none overflow-visible"
                style={{ position: 'absolute', left: 0, top: 0, zIndex: 9999 }}
              >
                <path
                  d={svgData.shaft}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={interaction.targetId ? undefined : '6 4'}
                />
                {svgData.headPath && (
                  <path
                    d={svgData.headPath}
                    fill="#2563EB"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            );
          })()}

          {/* Live Drag-to-Create Text Box or Section Preview */}
          {(interaction?.kind === 'textbox' ||
            interaction?.kind === 'sectionbox') && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(interaction.startX, interaction.currX),
                top: Math.min(interaction.startY, interaction.currY),
                width: Math.max(2, Math.abs(interaction.currX - interaction.startX)),
                height: Math.max(2, Math.abs(interaction.currY - interaction.startY)),
                zIndex: 9999,
              }}
              className={`pointer-events-none border-2 border-dashed border-blue-600 bg-blue-600/5 ${
                interaction.kind === 'sectionbox' ? 'rounded-2xl' : ''
              }`}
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
                Drop image or font onto dotnote
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Drop images onto the canvas or collage boxes, or drop .ttf/.otf/.woff font files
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
                const patch =
                  colorChoicePrompt.targetType === 'shape'
                    ? { fillColor: colorChoicePrompt.color }
                    : { bgColor: colorChoicePrompt.color };
                handleUpdateItem(colorChoicePrompt.targetId, patch);
                setSelectedIds([colorChoicePrompt.targetId]);
                showToast(
                  `Set ${colorChoicePrompt.targetType === 'shape' ? 'fill' : 'background'} to ${colorChoicePrompt.color}`
                );
                setColorChoicePrompt(null);
              }}
              className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap"
            >
              {colorChoicePrompt.targetType === 'shape' ? 'Fill' : 'Background'}
            </button>
            <button
              type="button"
              onClick={() => {
                pushHistory(colorChoicePrompt.snapshot);
                const patch =
                  colorChoicePrompt.targetType === 'shape'
                    ? { strokeColor: colorChoicePrompt.color }
                    : { inkColor: colorChoicePrompt.color };
                handleUpdateItem(colorChoicePrompt.targetId, patch);
                setSelectedIds([colorChoicePrompt.targetId]);
                showToast(
                  `Set ${colorChoicePrompt.targetType === 'shape' ? 'border' : 'text color'} to ${colorChoicePrompt.color}`
                );
                setColorChoicePrompt(null);
              }}
              className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              {colorChoicePrompt.targetType === 'shape' ? 'Border' : 'Text Color'}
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
        onOpenQuickAdd={(subMode = null) => {
          setReplaceTargetId(null);
          setQuickAddInitialSubMode(
            typeof subMode === 'string' ? subMode : null
          );
          setQuickAddOpen(true);
        }}
        onAddQuickBlock={(blockType) => handleAddBlock(blockType)}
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
        initialSubMode={quickAddInitialSubMode}
        onClose={() => {
          setQuickAddOpen(false);
          setQuickAddInitialSubMode(null);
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

      <SizeTestModal
        item={sizeTestItem}
        onClose={() => setSizeTestItemId(null)}
        onGenerateAssets={handlePlaceGeneratedSizeAssets}
      />
    </div>
  );
}
