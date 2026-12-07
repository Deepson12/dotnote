import React, { useState } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';

export function Navbar({
  boards,
  activeBoard,
  onSelectBoard,
  onCreateBoard,
  onDeleteBoard,
  onRenameBoard,
}) {
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(activeBoard.title);

  const commitRename = () => {
    const clean = draftTitle.trim();
    if (clean) {
      onRenameBoard(clean);
    } else {
      setDraftTitle(activeBoard.title);
    }
    setEditingTitle(false);
  };

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-8 border-b border-zinc-200/90 bg-white/95 px-5 backdrop-blur-sm">
      {/* Zone 1: Brand Wordmark */}
      <a
        href="#top"
        onClick={(e) => e.preventDefault()}
        className="text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0"
      >
        dotnote
      </a>

      {/* Zone 2: Notebook Switcher */}
      <nav className="flex items-center gap-6 text-sm font-medium text-zinc-600 min-w-0">
        <div className="relative flex items-center shrink-0">
          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setDraftTitle(activeBoard.title);
                  setEditingTitle(false);
                }
              }}
              className="w-44 rounded border border-blue-600 bg-white px-2 py-0.5 text-sm font-medium text-zinc-900 outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setBoardMenuOpen((v) => !v)}
              onDoubleClick={() => {
                setDraftTitle(activeBoard.title);
                setEditingTitle(true);
                setBoardMenuOpen(false);
              }}
              title="Click to switch notebooks · Double-click to rename"
              className="flex items-center gap-1.5 text-zinc-900 hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="max-w-[200px] truncate">
                {activeBoard.title}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
            </button>
          )}

          {boardMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setBoardMenuOpen(false)}
              />
              <div className="absolute top-full left-0 z-50 mt-2 w-64 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg">
                <div className="px-2.5 py-1.5 text-xs font-medium text-zinc-500">
                  Notebooks
                </div>
                <div className="max-h-56 overflow-y-auto thin-scroll">
                  {boards.map((b) => (
                    <div
                      key={b.id}
                      className={`group flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                        b.id === activeBoard.id
                          ? 'bg-blue-50 text-blue-700 font-medium'
                          : 'text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectBoard(b.id);
                          setBoardMenuOpen(false);
                        }}
                        className="flex-1 truncate text-left"
                      >
                        {b.title}
                      </button>
                      {boards.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Delete ${b.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteBoard(b.id);
                          }}
                          className="ml-2 rounded p-1 text-zinc-400 opacity-0 hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-1 border-t border-zinc-100 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTitle(activeBoard.title);
                      setEditingTitle(true);
                      setBoardMenuOpen(false);
                    }}
                    className="w-full rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-zinc-600 hover:bg-zinc-100"
                  >
                    Rename current notebook
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateBoard();
                      setBoardMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-blue-600 hover:bg-blue-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New blank notebook
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </nav>

      {/* Zone 3: New Notebook */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onCreateBoard}
          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
        >
          New Notebook
        </button>
      </div>
    </header>
  );
}
