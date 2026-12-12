import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CaseSensitive,
  CheckSquare,
  Eye,
  EyeOff,
  Frame,
  Layers,
  LayoutGrid,
  Link2,
  List,
  Lock,
  MessageCircle,
  PenTool,
  Shapes,
  StickyNote,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import { Emoji2D } from './Emoji2D';

export function LayersPanel({
  open,
  anyPanelOpen,
  items,
  selectedIds,
  onToggleOpen,
  onSelect,
  onLayerAction,
  onUpdateItem,
  onDelete,
}) {
  const sortedTopDown = [...items].sort((a, b) => b.zIndex - a.zIndex);

  const renderThumb = (item) => {
    if (item.type === 'image') {
      return (
        <img
          src={item.src}
          alt={item.name}
          referrerPolicy="no-referrer"
          className="h-8 w-8 rounded object-cover border border-zinc-200 bg-zinc-100 shrink-0"
        />
      );
    }
    if (item.type === 'emoji') {
      return (
        <div className="flex h-8 w-8 items-center justify-center rounded border border-zinc-200 bg-zinc-50 p-0.5 shrink-0">
          <Emoji2D emoji={item.emoji} size={20} />
        </div>
      );
    }
    if (item.type === 'colorBox') {
      return (
        <div
          className="h-8 w-8 rounded border border-zinc-200 shrink-0"
          style={{ backgroundColor: item.color }}
        />
      );
    }
    const iconMap = {
      note: <StickyNote className="h-4 w-4 text-amber-700" />,
      text: <Type className="h-4 w-4 text-zinc-700" />,
      heading: <Type className="h-4 w-4 text-zinc-900" />,
      list: <List className="h-4 w-4 text-zinc-700" />,
      todo: <CheckSquare className="h-4 w-4 text-blue-600" />,
      comment: <MessageCircle className="h-4 w-4 text-blue-600" />,
      link: <Link2 className="h-4 w-4 text-blue-600" />,
      arrow: <ArrowUpRight className="h-4 w-4 text-blue-600" />,
      collage: <LayoutGrid className="h-4 w-4 text-blue-600" />,
      shape: <Shapes className="h-4 w-4 text-blue-600" />,
      fontBox: <CaseSensitive className="h-4 w-4 text-blue-600" />,
      notebook: <BookOpen className="h-4 w-4 text-blue-600" />,
      section: <Frame className="h-4 w-4 text-zinc-700" />,
    };

    return (
      <div className="flex h-8 w-8 items-center justify-center rounded border border-zinc-200 bg-zinc-50 shrink-0">
        {item.type === 'stroke' ? (
          item.mode === 'highlighter' ? (
            <span
              className="h-3 w-5 rounded-sm opacity-70"
              style={{ backgroundColor: item.color }}
            />
          ) : (
            <PenTool className="h-4 w-4 text-zinc-700" />
          )
        ) : (
          iconMap[item.type] || <StickyNote className="h-4 w-4 text-zinc-600" />
        )}
      </div>
    );
  };

  return (
    <>
      {/* Show floating Layers button only when NO right panel is open */}
      {!anyPanelOpen && (
        <button
          type="button"
          onClick={onToggleOpen}
          title="Open Layers Panel"
          className="fixed top-20 right-5 z-30 flex items-center gap-2 rounded-xl border border-zinc-200/90 bg-white/95 px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-md backdrop-blur-sm transition-colors hover:bg-zinc-50"
        >
          <Layers className="h-4 w-4 text-blue-600" />
          <span>Layers</span>
        </button>
      )}

      {/* Animated Slide-Over Drawer */}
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
            <h2 className="text-sm font-semibold text-zinc-900">Layers</h2>
            <p className="text-[11px] text-zinc-500">
              Top layers sit above lower layers
            </p>
          </div>
          <button
            type="button"
            aria-label="Close layers"
            onClick={onToggleOpen}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 thin-scroll">
          {sortedTopDown.length === 0 ? (
            <div className="py-14 text-center px-4">
              <Layers className="mx-auto h-7 w-7 text-zinc-300 mb-2" />
              <p className="text-xs font-medium text-zinc-600">No layers yet</p>
              <p className="mt-1 text-[11px] text-zinc-400">
                Drag images or press Shift+A to add blocks.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {sortedTopDown.map((item, idx) => {
                const isSelected = selectedIds.includes(item.id);
                const displayName =
                  item.text && item.text.trim()
                    ? item.text.trim().split('\n')[0]
                    : item.title || item.name || item.type;

                return (
                  <div
                    key={item.id}
                    onClick={(e) => onSelect(item.id, e.shiftKey)}
                    className={`group flex items-center gap-2.5 rounded-lg px-2 py-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/90 ring-1 ring-blue-500/30'
                        : 'hover:bg-zinc-100/80'
                    } ${item.hidden ? 'opacity-50' : ''}`}
                  >
                    {renderThumb(item)}

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-zinc-800">
                        {displayName}
                      </p>
                      <p className="text-[11px] text-zinc-400 tabular-nums">
                        Layer {sortedTopDown.length - idx}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="Move up"
                        disabled={idx === 0}
                        onClick={() => onLayerAction(item.id, 'forward')}
                        className="rounded p-1 text-zinc-400 hover:bg-white hover:text-zinc-800 disabled:opacity-25"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Move down"
                        disabled={idx === sortedTopDown.length - 1}
                        onClick={() => onLayerAction(item.id, 'backward')}
                        className="rounded p-1 text-zinc-400 hover:bg-white hover:text-zinc-800 disabled:opacity-25"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={item.hidden ? 'Show' : 'Hide'}
                        onClick={() =>
                          onUpdateItem(item.id, { hidden: !item.hidden })
                        }
                        className="rounded p-1 text-zinc-400 hover:bg-white hover:text-zinc-800"
                      >
                        {item.hidden ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        title={item.locked ? 'Unlock' : 'Lock'}
                        onClick={() =>
                          onUpdateItem(item.id, { locked: !item.locked })
                        }
                        className={`rounded p-1 hover:bg-white ${
                          item.locked
                            ? 'text-amber-600'
                            : 'text-zinc-400 hover:text-zinc-800'
                        }`}
                      >
                        {item.locked ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => onDelete(item.id)}
                        className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
