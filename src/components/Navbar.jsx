import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Download,
  FileDown,
  FileUp,
  ImageDown,
  Mail,
  Plus,
  Trash2,
} from 'lucide-react';

export function Navbar({
  boards,
  activeBoard,
  currentScopeBoard,
  notebookTrail = [],
  onNavigateBreadcrumb,
  isExportingImage,
  onSelectBoard,
  onCreateBoard,
  onDeleteBoard,
  onRenameBoard,
  onExportJson,
  onImportJson,
  onExportImage,
}) {
  const scopeTitle = currentScopeBoard?.title || activeBoard.title;
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [imageFormat, setImageFormat] = useState('png');
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(scopeTitle);

  const titleInputRef = useRef(null);
  const importInputRef = useRef(null);
  const singleTapTimerRef = useRef(null);
  const lastTapTimeRef = useRef(0);

  useEffect(() => {
    if (!editingTitle) {
      setDraftTitle(scopeTitle);
    }
  }, [scopeTitle, editingTitle]);

  useEffect(() => {
    if (editingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [editingTitle]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    };
  }, []);

  const enterRenameMode = () => {
    if (singleTapTimerRef.current) {
      clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    setDraftTitle(scopeTitle);
    setBoardMenuOpen(false);
    setExportMenuOpen(false);
    setEditingTitle(true);
  };

  const commitRename = () => {
    const clean = draftTitle.trim();
    if (clean) {
      onRenameBoard(clean);
    } else {
      setDraftTitle(scopeTitle);
    }
    setEditingTitle(false);
  };

  // Distinguishes single click (switch notebook) from double-click / touch double-tap (rename)
  const handleTitleTap = () => {
    const now = Date.now();
    if (now - lastTapTimeRef.current < 320) {
      lastTapTimeRef.current = 0;
      enterRenameMode();
      return;
    }
    lastTapTimeRef.current = now;
    if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = setTimeout(() => {
      singleTapTimerRef.current = null;
      setBoardMenuOpen((v) => !v);
      setExportMenuOpen(false);
    }, 230);
  };

  const handleFileChosen = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    onImportJson(file);
    setExportMenuOpen(false);
  };

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-8 border-b border-zinc-200/90 bg-white/95 px-5 backdrop-blur-sm">
      {/* Zone 1: Brand Wordmark */}
      <div className="flex flex-1 items-center min-w-0">
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0"
        >
          dotnote
        </a>
      </div>

      {/* Zone 2: Centered File Name / Nested Notebook Breadcrumbs */}
      <nav className="flex items-center justify-center text-sm font-medium text-zinc-600 min-w-0">
        <div className="relative flex items-center gap-1 shrink-0 min-w-0">
          {notebookTrail.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateBreadcrumb?.(notebookTrail.length - 1)}
              title="Back up one notebook level"
              className="flex h-8 w-8 sm:w-auto sm:px-2 items-center justify-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-700 hover:bg-zinc-100 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Back</span>
            </button>
          )}

          {notebookTrail.length > 0 && (
            <div className="hidden lg:flex items-center gap-0.5 text-xs text-zinc-400">
              <button
                type="button"
                onClick={() => onNavigateBreadcrumb?.(0)}
                className="max-w-[110px] truncate rounded px-1.5 py-0.5 hover:bg-zinc-100 hover:text-zinc-800"
              >
                {activeBoard.title}
              </button>
              {notebookTrail.slice(0, -1).map((crumb, idx) => (
                <React.Fragment key={crumb.id}>
                  <ChevronRight className="h-3 w-3 shrink-0" />
                  <button
                    type="button"
                    onClick={() => onNavigateBreadcrumb?.(idx + 1)}
                    className="max-w-[110px] truncate rounded px-1.5 py-0.5 hover:bg-zinc-100 hover:text-zinc-800"
                  >
                    {crumb.title}
                  </button>
                </React.Fragment>
              ))}
              <ChevronRight className="h-3 w-3 shrink-0" />
            </div>
          )}

          {editingTitle ? (
            <input
              ref={titleInputRef}
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setDraftTitle(scopeTitle);
                  setEditingTitle(false);
                }
              }}
              aria-label="Notebook file name"
              className="w-40 sm:w-48 rounded-md border border-blue-600 bg-white px-2.5 py-1 text-center text-sm font-medium text-zinc-900 outline-none shadow-xs"
            />
          ) : (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handleTitleTap}
                onDoubleClick={enterRenameMode}
                title="Double-tap or double-click to rename · Click to switch notebooks"
                className="rounded-md px-2 py-1 text-zinc-900 hover:bg-zinc-100/80 hover:text-blue-600 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[130px] sm:max-w-[220px] truncate block">
                  {scopeTitle}
                </span>
              </button>
              <button
                type="button"
                aria-label="Open notebooks list"
                onClick={() => {
                  setBoardMenuOpen((v) => !v);
                  setExportMenuOpen(false);
                }}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {boardMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setBoardMenuOpen(false)}
              />
              <div className="absolute top-full left-1/2 -translate-x-1/2 z-50 mt-2 w-64 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl">
                <div className="px-2.5 py-1.5 text-xs font-medium text-zinc-500">
                  Saved Notebooks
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
                    onClick={enterRenameMode}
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
                  <div className="my-1 border-t border-zinc-100" />
                  <a
                    href="https://mail.google.com/mail/?view=cm&fs=1&to=dipshansharma390@gmail.com&su=Mood%20Board%20App%20Feedback"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setBoardMenuOpen(false)}
                    className="flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  >
                    <Mail className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                    <span>Give Feedback to the Creator</span>
                  </a>
                </div>
              </div>
            </>
          )}
        </div>
      </nav>

      {/* Zone 3: Minimalist Board Management Controls */}
      <div className="relative flex flex-1 items-center justify-end gap-2 shrink-0">
        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChosen}
          className="hidden"
        />

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setExportMenuOpen((v) => !v);
              setBoardMenuOpen(false);
            }}
            title="Save as image or export/import JSON backup"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-blue-600" />
            <span className="hidden sm:inline">Save & Export</span>
            <ChevronDown className="h-3 w-3 text-zinc-400" />
          </button>

          {exportMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setExportMenuOpen(false)}
              />
              <div className="absolute top-full right-0 z-50 mt-2 w-64 rounded-xl border border-zinc-200 bg-white p-2 shadow-xl">
                <div className="px-2 py-1 text-[11px] font-medium text-zinc-500">
                  Save Image
                </div>

                {/* Optimal image format selector */}
                <div className="mx-1 mb-1.5 flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5">
                  {[
                    { id: 'png', label: 'PNG (Optimal)' },
                    { id: 'webp', label: 'WebP' },
                    { id: 'jpeg', label: 'JPEG' },
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setImageFormat(fmt.id)}
                      className={`flex-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        imageFormat === fmt.id
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={isExportingImage}
                  onClick={() => {
                    onExportImage(imageFormat);
                    setExportMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                >
                  <ImageDown className="h-4 w-4 text-blue-600 shrink-0" />
                  <span>
                    {isExportingImage
                      ? 'Rendering image...'
                      : `Export as Image (.${imageFormat === 'jpeg' ? 'jpg' : imageFormat})`}
                  </span>
                </button>

                <div className="my-1.5 border-t border-zinc-100" />

                <div className="px-2 py-1 text-[11px] font-medium text-zinc-500">
                  Portable Backup
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onExportJson();
                    setExportMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  <FileDown className="h-4 w-4 text-zinc-500 shrink-0" />
                  <span>Export Board (.json)</span>
                </button>

                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  <FileUp className="h-4 w-4 text-zinc-500 shrink-0" />
                  <span>Import Board (.json)</span>
                </button>

                <div className="mt-1.5 border-t border-zinc-100 px-2 pt-2 pb-0.5 text-[11px] text-zinc-400">
                  Saved privately in this browser
                </div>
              </div>
            </>
          )}
        </div>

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
