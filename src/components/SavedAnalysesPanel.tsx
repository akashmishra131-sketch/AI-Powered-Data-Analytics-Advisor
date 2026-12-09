import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Database,
  FolderOpen,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedAnalysisRecord } from '../types/analytics';

interface SavedAnalysesPanelProps {
  isAuthenticated: boolean;
  authReady: boolean;
  isSigningIn: boolean;
  records: SavedAnalysisRecord[];
  activeRecordId: string | null;
  isLoading: boolean;
  error: string | null;
  onSignIn: () => void;
  onRefresh: () => void;
  onLoadRecord: (record: SavedAnalysisRecord) => void;
  onRenameRecord: (id: string, newTitle: string) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
}

export function SavedAnalysesPanel({
  isAuthenticated,
  authReady,
  isSigningIn,
  records,
  activeRecordId,
  isLoading,
  error,
  onSignIn,
  onRefresh,
  onLoadRecord,
  onRenameRecord,
  onDeleteRecord,
}: SavedAnalysesPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!authReady) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse space-y-4">
        <div className="h-5 w-48 bg-slate-200 rounded" />
        <div className="h-12 w-full bg-slate-100 rounded" />
        <div className="h-12 w-full bg-slate-100 rounded" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto my-8">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto mb-4">
          <Database className="w-5 h-5" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          Sign in with Google to access Saved Analyses
        </h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Connect your Google account to save dataset profiles, statistical summaries, and Gemini AI recommendations privately to your Firestore workspace and reopen them anytime.
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition-colors cursor-pointer"
          >
            {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const filtered = records.filter(
    (r) =>
      !q ||
      r.title.toLowerCase().includes(q) ||
      r.fileName.toLowerCase().includes(q) ||
      (r.domainGuess?.toLowerCase().includes(q) ?? false)
  );

  const startEditing = (record: SavedAnalysisRecord) => {
    setEditingId(record.id);
    setDraftTitle(record.title);
  };

  const submitRename = async (id: string) => {
    if (!draftTitle.trim()) {
      setEditingId(null);
      return;
    }
    setBusyId(id);
    try {
      await onRenameRecord(id, draftTitle.trim());
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteRecord(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Saved Workspace Analyses</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dataset profiles and AI recommendation reports stored privately in your Firestore database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved analyses..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="m-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3 text-xs text-red-800">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-red-900">Unable to load saved analyses</div>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {isLoading && records.length === 0 ? (
        <div className="p-6 space-y-3 animate-pulse">
          <div className="h-14 bg-slate-100 rounded-lg" />
          <div className="h-14 bg-slate-100 rounded-lg" />
          <div className="h-14 bg-slate-100 rounded-lg" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center">
          <p className="text-sm font-medium text-slate-800">
            {records.length === 0 ? 'No saved analyses yet' : 'No analyses match your search'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {records.length === 0
              ? 'Upload or load a sample dataset, then click "Save Analysis" or generate AI recommendations to store it here.'
              : 'Try a different file name or domain keyword.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filtered.map((record) => {
            const isActive = activeRecordId === record.id;
            const isEditing = editingId === record.id;
            const isConfirmingDelete = confirmDeleteId === record.id;
            const isBusy = busyId === record.id;

            return (
              <div
                key={record.id}
                className={`p-5 sm:px-6 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                  isActive ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex items-center gap-2 max-w-md">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void submitRename(record.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        maxLength={160}
                        autoFocus
                        className="flex-1 text-sm font-semibold text-slate-900 bg-white border border-blue-500 rounded-md px-2.5 py-1 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void submitRename(record.id)}
                        className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                        aria-label="Save title"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1.5 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                        aria-label="Cancel rename"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 truncate max-w-md">
                        {record.title}
                      </h3>
                      {isActive && (
                        <span className="text-xs font-medium text-blue-700">
                          · Active in workspace
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                    <span className="font-mono text-slate-700">{record.fileName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {record.rowCount.toLocaleString()} rows
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {record.columnCount} cols
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {record.completenessPct.toFixed(1)}% complete
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        record.hasRecommendations ? 'text-emerald-700 font-medium' : 'text-slate-500'
                      }
                    >
                      {record.hasRecommendations
                        ? record.domainGuess || 'AI Recommendations attached'
                        : 'Profile only'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(record.updatedAtMs).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isConfirmingDelete ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-red-700 font-medium">Delete?</span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void confirmDelete(record.id)}
                        className="px-2.5 py-1.5 font-medium text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onLoadRecord(record)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditing(record)}
                        aria-label={`Rename ${record.title}`}
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(record.id)}
                        aria-label={`Delete ${record.title}`}
                        className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
