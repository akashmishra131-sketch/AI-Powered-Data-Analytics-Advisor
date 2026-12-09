import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bookmark,
  Check,
  ChevronDown,
  Database,
  Download,
  FileText,
  LogIn,
  LogOut,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ProfileDashboard } from './components/ProfileDashboard';
import { RecommendationsDashboard } from './components/RecommendationsDashboard';
import { SavedAnalysesPanel } from './components/SavedAnalysesPanel';
import { UploadZone } from './components/UploadZone';
import { useAuth } from './contexts/AuthContext';
import {
  deleteSavedAnalysis,
  listSavedAnalyses,
  renameSavedAnalysis,
  saveAnalysisToFirestore,
  updateAnalysisRecommendations,
} from './services/firestoreAnalyses';
import type {
  AIRecommendations,
  DatasetProfile,
  ParsedWorkbook,
  SavedAnalysisRecord,
} from './types/analytics';
import { downloadMarkdownReport, downloadPdfReport } from './utils/exporter';
import { buildSampleWorkbook, parseDatasetFile } from './utils/parser';
import { buildCompactProfilePayload, profileDataset } from './utils/profiler';

type ActiveView = 'profile' | 'recommendations' | 'saved';

export default function App() {
  const {
    user,
    authReady,
    isSigningIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOutUser,
  } = useAuth();

  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('profile');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [recommendations, setRecommendations] = useState<AIRecommendations | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [recommendError, setRecommendError] = useState<string | null>(null);

  const [savedRecords, setSavedRecords] = useState<SavedAnalysisRecord[]>([]);
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [isSavingCurrent, setIsSavingCurrent] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [showReplaceUpload, setShowReplaceUpload] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const refreshSavedAnalyses = useCallback(async (uid: string) => {
    setIsLoadingSaved(true);
    setSavedError(null);
    try {
      const list = await listSavedAnalyses(uid);
      setSavedRecords(list);
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Unable to load saved analyses.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // Keep raw message
      }
      setSavedError(msg);
    } finally {
      setIsLoadingSaved(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setSavedRecords([]);
      setActiveSavedId(null);
      setSavedError(null);
      return;
    }
    void refreshSavedAnalyses(user.uid);
  }, [authReady, user, refreshSavedAnalyses]);

  const activateWorkbook = (parsed: ParsedWorkbook, sheetIndex = 0) => {
    const sheet = parsed.sheets[sheetIndex] ?? parsed.sheets[0];
    const computedProfile = profileDataset(parsed.fileName, parsed.fileSizeBytes, sheet);
    setWorkbook(parsed);
    setSelectedSheetIdx(sheetIndex);
    setProfile(computedProfile);
    setRecommendations(null);
    setRecommendError(null);
    setParseError(null);
    setActiveSavedId(null);
    setSaveFeedback(null);
    setShowReplaceUpload(false);
    setActiveView('profile');
  };

  const handleFileSelected = async (file: File) => {
    setIsParsing(true);
    setParseError(null);
    try {
      const parsed = await parseDatasetFile(file);
      activateWorkbook(parsed, 0);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while reading the file.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleLoadSample = (kind: 'churn' | 'supply_chain' | 'iot') => {
    setParseError(null);
    const sample = buildSampleWorkbook(kind);
    activateWorkbook(sample, 0);
  };

  const handleSheetChange = (idx: number) => {
    if (!workbook) return;
    activateWorkbook(workbook, idx);
  };

  const handleSaveCurrentAnalysis = async () => {
    if (!profile) return;
    let currentUser = user;
    if (!currentUser) {
      currentUser = await signInWithGoogle();
      if (!currentUser) return;
    }

    setIsSavingCurrent(true);
    setSaveFeedback(null);
    try {
      if (activeSavedId) {
        if (recommendations) {
          await updateAnalysisRecommendations(currentUser.uid, activeSavedId, recommendations);
        }
        setSaveFeedback('Updated in workspace');
      } else {
        const newId = await saveAnalysisToFirestore(
          currentUser.uid,
          profile,
          recommendations
        );
        setActiveSavedId(newId);
        setSaveFeedback('Saved to workspace');
      }
      await refreshSavedAnalyses(currentUser.uid);
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Could not save analysis.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // Keep raw
      }
      setSavedError(msg);
    } finally {
      setIsSavingCurrent(false);
    }
  };

  const handleGetRecommendations = async () => {
    if (!profile) return;
    setActiveView('recommendations');
    setIsGenerating(true);
    setRecommendError(null);

    try {
      const compactSummary = buildCompactProfilePayload(profile);
      const response = await fetch('/api/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileSummary: compactSummary }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.error || `Server returned status ${response.status}. Please try again.`
        );
      }

      if (!data.recommendations) {
        throw new Error('The AI advisor returned an unexpected empty response.');
      }

      const recs = data.recommendations as AIRecommendations;
      setRecommendations(recs);

      // Automatically persist to Firestore if signed in
      if (user) {
        try {
          if (activeSavedId) {
            await updateAnalysisRecommendations(user.uid, activeSavedId, recs);
            setSaveFeedback('Updated in workspace');
          } else {
            const newId = await saveAnalysisToFirestore(user.uid, profile, recs);
            setActiveSavedId(newId);
            setSaveFeedback('Saved to workspace');
          }
          await refreshSavedAnalyses(user.uid);
        } catch (persistErr) {
          console.error('Failed to auto-save AI recommendations:', persistErr);
        }
      }
    } catch (err) {
      setRecommendError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the AI advisor service. Please try again.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadSavedRecord = (record: SavedAnalysisRecord) => {
    setWorkbook(null);
    setSelectedSheetIdx(0);
    setProfile(record.profile);
    setRecommendations(record.recommendations);
    setRecommendError(null);
    setParseError(null);
    setActiveSavedId(record.id);
    setSaveFeedback('Loaded from workspace');
    setShowReplaceUpload(false);
    setActiveView(record.recommendations ? 'recommendations' : 'profile');
  };

  const handleRenameRecord = async (id: string, newTitle: string) => {
    if (!user) return;
    await renameSavedAnalysis(user.uid, id, newTitle);
    await refreshSavedAnalyses(user.uid);
  };

  const handleDeleteRecord = async (id: string) => {
    if (!user) return;
    await deleteSavedAnalysis(user.uid, id);
    if (activeSavedId === id) {
      setActiveSavedId(null);
      setSaveFeedback(null);
    }
    await refreshSavedAnalyses(user.uid);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones, single row, clean typography */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              if (profile) {
                setActiveView('profile');
              } else {
                setActiveView('profile');
              }
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            AI-Powered Data Analytics Advisor
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveView('profile')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'profile'
                  ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-600'
                  : 'hover:text-slate-900'
              }`}
            >
              {profile ? 'Data Profile' : 'Upload Dataset'}
            </button>
            <button
              type="button"
              disabled={!profile}
              onClick={() => setActiveView('recommendations')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                profile && activeView === 'recommendations'
                  ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-600'
                  : 'hover:text-slate-900'
              }`}
            >
              AI Recommendations
            </button>
            <button
              type="button"
              onClick={() => setActiveView('saved')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'saved'
                  ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-600'
                  : 'hover:text-slate-900'
              }`}
            >
              Saved Analyses{user && savedRecords.length > 0 ? ` (${savedRecords.length})` : ''}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">Loading...</span>
            ) : user ? (
              <div className="flex items-center gap-3">
                <span className="hidden sm:inline text-xs font-medium text-slate-700 truncate max-w-[160px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authError && (
          <div
            role="alert"
            className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between gap-4 text-xs text-red-800"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{authError}</span>
            </div>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-red-700 font-medium hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeView === 'saved' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setActiveView('profile')}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
              >
                ← Back to {profile ? 'active dataset' : 'upload'}
              </button>
            </div>
            <SavedAnalysesPanel
              isAuthenticated={Boolean(user)}
              authReady={authReady}
              isSigningIn={isSigningIn}
              records={savedRecords}
              activeRecordId={activeSavedId}
              isLoading={isLoadingSaved}
              error={savedError}
              onSignIn={() => void signInWithGoogle()}
              onRefresh={() => user && void refreshSavedAnalyses(user.uid)}
              onLoadRecord={handleLoadSavedRecord}
              onRenameRecord={handleRenameRecord}
              onDeleteRecord={handleDeleteRecord}
            />
          </div>
        ) : !profile ? (
          <UploadZone
            onFileSelected={handleFileSelected}
            onLoadSample={handleLoadSample}
            isParsing={isParsing}
            error={parseError}
          />
        ) : (
          <div className="space-y-6">
            {showReplaceUpload && (
              <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-4 sm:p-6">
                <UploadZone
                  onFileSelected={handleFileSelected}
                  onLoadSample={handleLoadSample}
                  isParsing={isParsing}
                  error={parseError}
                  compact
                />
              </div>
            )}

            {/* Workspace Toolbar: Dataset metadata, tabs, AI action, Save, and Report Export */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5 text-sm font-semibold text-slate-900">
                  <span className="truncate max-w-[260px] sm:max-w-md" title={profile.fileName}>
                    {profile.fileName}
                  </span>
                  {workbook && workbook.sheets.length > 1 && (
                    <select
                      aria-label="Select worksheet"
                      value={selectedSheetIdx}
                      onChange={(e) => handleSheetChange(Number(e.target.value))}
                      className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {workbook.sheets.map((s, idx) => (
                        <option key={s.name} value={idx}>
                          {s.name} ({s.rows.length} rows)
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowReplaceUpload((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    {showReplaceUpload ? 'Cancel' : 'Replace file'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  <span>{profile.rowCount.toLocaleString()} rows</span>
                  <span aria-hidden="true">·</span>
                  <span>{profile.columnCount.toLocaleString()} columns</span>
                  <span aria-hidden="true">·</span>
                  <span>{profile.completenessPct.toFixed(1)}% complete</span>
                  {saveFeedback && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans text-emerald-700 font-medium">
                        {saveFeedback}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Segmented Tabs for Profile and Recommendations */}
                <div
                  role="tablist"
                  aria-label="Analysis views"
                  className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeView === 'profile'}
                    onClick={() => setActiveView('profile')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeView === 'profile'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    Profile
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeView === 'recommendations'}
                    onClick={() => setActiveView('recommendations')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeView === 'recommendations'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Recommendations
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('saved')}
                    className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Saved
                  </button>
                </div>

                {/* Save to Database Button */}
                <button
                  type="button"
                  onClick={() => void handleSaveCurrentAnalysis()}
                  disabled={isSavingCurrent}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {activeSavedId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  {isSavingCurrent
                    ? 'Saving...'
                    : activeSavedId
                      ? 'Sync Save'
                      : user
                        ? 'Save Analysis'
                        : 'Sign in to Save'}
                </button>

                {/* Get AI Recommendations Button */}
                <button
                  type="button"
                  onClick={() => void handleGetRecommendations()}
                  disabled={isGenerating}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-wait"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isGenerating
                    ? 'Analyzing...'
                    : recommendations
                      ? 'Refresh AI Recommendations'
                      : 'Get AI Recommendations'}
                </button>

                {/* Download Report Dropdown (PDF / Markdown) */}
                <div className="relative" ref={exportMenuRef}>
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={exportMenuOpen}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Report
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {exportMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1.5 w-52 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-40"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          downloadPdfReport(profile, recommendations);
                          setExportMenuOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>Download PDF (.pdf)</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          downloadMarkdownReport(profile, recommendations);
                          setExportMenuOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500" />
                        <span>Download Markdown (.md)</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Active View */}
            {activeView === 'profile' ? (
              <ProfileDashboard profile={profile} />
            ) : (
              <RecommendationsDashboard
                profile={profile}
                recommendations={recommendations}
                isLoading={isGenerating}
                error={recommendError}
                onGenerate={() => void handleGetRecommendations()}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
