import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import type {
  BrowserHistoryEntry,
  WebAgentResult,
  WebPageSnapshot,
} from '../shared/secretaryData';
import { isSafeHttpUrl } from '../shared/secretaryData';

export type BrowserViewMode = 'reader' | 'frame' | 'agent';

export interface BrowserNavEntry {
  input: string;
  mode: 'page' | 'search' | 'agent' | 'play_search';
  target?: 'play_store' | 'google' | 'site';
  baseUrl?: string;
}

export interface BrowserScrollSignal {
  id: number;
  action: 'scroll_down' | 'scroll_up' | 'scroll_top' | 'scroll_bottom' | 'find_in_page';
  query?: string;
}

export interface BrowserState {
  open: boolean;
  mode: BrowserViewMode;
  address: string;
  loading: boolean;
  error: string | null;
  page: WebPageSnapshot | null;
  agentResult: WebAgentResult | null;
  analysis: string | null;
  analyzing: boolean;
  historyStack: BrowserNavEntry[];
  historyIndex: number;
  savedHistory: BrowserHistoryEntry[];
  scrollSignal?: BrowserScrollSignal | null;
}

interface IntegratedBrowserProps {
  state: BrowserState;
  isCallActive: boolean;
  onCloseToChat: () => void;
  onNavigateInput: (
    input: string,
    preferredMode?: 'auto' | 'page' | 'search' | 'agent' | 'play_search',
    options?: { target?: 'play_store' | 'google' | 'site'; baseUrl?: string },
  ) => void;
  onLoadChunk: (chunkIndex: number) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onModeChange: (mode: BrowserViewMode) => void;
  onAnalyzeCurrentPage: (question?: string) => void;
  onRunAgentFollowUp: (followUp: string) => void;
  onOpenFromHistory: (entry: BrowserHistoryEntry) => void;
  onClearHistory: () => void;
  onSendSummaryToVoice: (text: string) => void;
}

function getTrustBadge(trust?: 'visoko' | 'srednje' | 'oprez'): {
  label: string;
  cls: string;
} {
  switch (trust) {
    case 'visoko':
      return {
        label: 'Pouzdan izvor',
        cls: 'border-emerald-300/30 bg-emerald-500/15 text-emerald-200',
      };
    case 'oprez':
      return {
        label: 'Provjeriti',
        cls: 'border-amber-300/30 bg-amber-500/15 text-amber-200',
      };
    default:
      return {
        label: 'Standardni izvor',
        cls: 'border-white/15 bg-white/[0.06] text-[#dfc6ba]',
      };
  }
}

export function IntegratedBrowser({
  state,
  isCallActive,
  onCloseToChat,
  onNavigateInput,
  onLoadChunk,
  onBack,
  onForward,
  onReload,
  onModeChange,
  onAnalyzeCurrentPage,
  onRunAgentFollowUp,
  onOpenFromHistory,
  onClearHistory,
  onSendSummaryToVoice,
}: IntegratedBrowserProps) {
  const [inputVal, setInputVal] = useState(state.address);
  const [questionVal, setQuestionVal] = useState('');
  const [followUpVal, setFollowUpVal] = useState('');
  const [siteSearchVal, setSiteSearchVal] = useState('');
  const [inPageFindVal, setInPageFindVal] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const readerScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setInputVal(state.address);
  }, [state.address]);

  // Reset transient find bar when switching pages
  useEffect(() => {
    setInPageFindVal('');
    if (readerScrollRef.current) {
      readerScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [state.page?.finalUrl, state.page?.chunkIndex]);

  // Respond to voice or UI scroll/find signals smoothly
  useEffect(() => {
    const sig = state.scrollSignal;
    if (!sig) return;
    if (sig.action === 'find_in_page' && sig.query) {
      setInPageFindVal(sig.query);
      return;
    }
    const el = readerScrollRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientHeight * 0.72));
    if (sig.action === 'scroll_down') {
      el.scrollBy({ top: step, behavior: 'smooth' });
    } else if (sig.action === 'scroll_up') {
      el.scrollBy({ top: -step, behavior: 'smooth' });
    } else if (sig.action === 'scroll_top') {
      el.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (sig.action === 'scroll_bottom') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [state.scrollSignal]);

  const filteredLines = useMemo(() => {
    const raw = state.page?.text ?? '';
    const q = inPageFindVal.trim().toLowerCase();
    if (!q) return null;
    return raw
      .split('\n')
      .filter((line) => line.toLowerCase().includes(q))
      .slice(0, 40);
  }, [state.page?.text, inPageFindVal]);

  if (!state.open) return null;

  const canGoBack = state.historyIndex > 0;
  const canGoForward = state.historyIndex >= 0 && state.historyIndex < state.historyStack.length - 1;
  const safePageUrl =
    state.page?.finalUrl && isSafeHttpUrl(state.page.finalUrl) ? state.page.finalUrl : null;

  const isPlayStore = Boolean(safePageUrl && /play\.google\.com/i.test(safePageUrl));
  const isGoogle = Boolean(safePageUrl && /google\./i.test(safePageUrl) && !isPlayStore);
  const canSiteSearch = Boolean(
    safePageUrl && (isPlayStore || isGoogle || state.page?.searchUrlTemplate),
  );

  const totalChunks = state.page?.totalChunks ?? 1;
  const currentChunk = state.page?.chunkIndex ?? 0;

  const handleSubmitBar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    setShowHistory(false);
    onNavigateInput(inputVal.trim(), 'auto');
  };

  const handleAskPage = (e: React.FormEvent) => {
    e.preventDefault();
    onAnalyzeCurrentPage(questionVal.trim() || undefined);
    setQuestionVal('');
  };

  const handleSiteSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteSearchVal.trim()) return;
    const target: 'play_store' | 'google' | 'site' = isPlayStore
      ? 'play_store'
      : isGoogle
        ? 'google'
        : 'site';
    onNavigateInput(siteSearchVal.trim(), 'play_search', {
      target,
      baseUrl: safePageUrl ?? undefined,
    });
    setSiteSearchVal('');
  };

  const handleFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpVal.trim()) return;
    onRunAgentFollowUp(followUpVal.trim());
    setFollowUpVal('');
  };

  const scrollReader = (dir: 'up' | 'down') => {
    const el = readerScrollRef.current;
    if (!el) return;
    const delta = Math.max(240, Math.round(el.clientHeight * 0.7)) * (dir === 'down' ? 1 : -1);
    el.scrollBy({ top: delta, behavior: 'smooth' });
  };

  const safeMedia = (state.page?.media ?? []).filter((m) => isSafeHttpUrl(m.url));
  const safeInteractiveItems = (state.page?.interactiveItems ?? []).filter((it) =>
    isSafeHttpUrl(it.url),
  );

  return (
    <div
      role="dialog"
      aria-label="Integrisani internet preglednik"
      className="fixed inset-0 z-40 flex flex-col bg-[#12080a] text-[#faf1ea]"
    >
      {/* Ambient mahogany background glow matching main app */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-[-10%] h-[380px] w-[380px] rounded-full bg-[#6e1f28]/40 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[-100px] right-[-10%] h-[360px] w-[360px] rounded-full bg-[#8f442d]/26 blur-[110px]"
      />

      {/* Top Glass Browser Toolbar */}
      <header className="pt-safe relative z-20 shrink-0 border-b border-white/[0.12] bg-[#1a0b0d]/85 backdrop-blur-2xl px-2.5 py-2 lg:px-4">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onCloseToChat}
            className="glass-pill-btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs font-medium text-[#fff6f0] cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#f0c0a5]" />
            <span className="hidden sm:inline">Nazad u razgovor</span>
            <span className="sm:hidden">Razgovor</span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onBack}
              disabled={!canGoBack}
              aria-label="Nazad"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#f1ded4] hover:bg-white/[0.12] disabled:opacity-35 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onForward}
              disabled={!canGoForward}
              aria-label="Naprijed"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#f1ded4] hover:bg-white/[0.12] disabled:opacity-35 cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onReload}
              disabled={state.loading}
              aria-label="Osvježi"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#f1ded4] hover:bg-white/[0.12] disabled:opacity-45 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${state.loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Unified Address / Search Bar */}
          <form onSubmit={handleSubmitBar} className="flex min-w-[160px] flex-1 items-center gap-1.5">
            <div className="relative flex flex-1 items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#ba9d91]" />
              <input
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder="Unesi URL (npr. play.google.com/store) ili pojam..."
                className="h-9 w-full rounded-xl border border-white/[0.14] bg-black/35 pl-9 pr-3 text-xs text-[#fff6f0] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={state.loading || !inputVal.trim()}
              className="h-9 shrink-0 rounded-xl border border-white/20 bg-white/[0.12] px-3 text-xs font-medium text-[#fff6f0] hover:bg-white/[0.2] disabled:opacity-40 cursor-pointer"
            >
              Idi
            </button>
          </form>

          {/* View Modes */}
          <div className="flex items-center gap-1 rounded-xl bg-black/30 p-0.5 border border-white/[0.08] shrink-0">
            <button
              type="button"
              onClick={() => onModeChange('reader')}
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 sm:px-2.5 text-[11px] font-medium transition cursor-pointer ${
                state.mode === 'reader'
                  ? 'bg-white/[0.16] text-[#fff6f0]'
                  : 'text-[#c9aca0] hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Čitač</span>
            </button>
            <button
              type="button"
              onClick={() => onModeChange('frame')}
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 sm:px-2.5 text-[11px] font-medium transition cursor-pointer ${
                state.mode === 'frame'
                  ? 'bg-white/[0.16] text-[#fff6f0]'
                  : 'text-[#c9aca0] hover:text-white'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Pregled</span>
            </button>
            <button
              type="button"
              onClick={() => onModeChange('agent')}
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 sm:px-2.5 text-[11px] font-medium transition cursor-pointer ${
                state.mode === 'agent'
                  ? 'bg-white/[0.16] text-[#fff6f0]'
                  : 'text-[#c9aca0] hover:text-white'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span className="hidden md:inline">AI Agent</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-label="Historija pretraživanja"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition cursor-pointer ${
              showHistory
                ? 'border-white/25 bg-white/[0.16] text-white'
                : 'border-white/[0.12] bg-white/[0.06] text-[#e6cfc3] hover:bg-white/[0.12]'
            }`}
          >
            <History className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 gap-3 p-2 pb-safe sm:p-2.5 lg:p-4">
        <div className="glass-panel relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl">
          {state.error && (
            <div className="m-3 flex items-start gap-2.5 rounded-2xl border border-[#ff9da6]/35 bg-[#c4343e]/20 px-4 py-3 text-xs text-[#ffd4d8]">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <p>{state.error}</p>
                {inputVal.trim() && (
                  <button
                    type="button"
                    onClick={() => onReload()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-white/20 cursor-pointer"
                  >
                    Pokušaj ponovo
                  </button>
                )}
              </div>
            </div>
          )}

          {state.loading && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#f0c0a5]" />
              <p className="text-sm text-[#e6cfc4]">
                {state.mode === 'agent'
                  ? 'Amina pretražuje internet, čita izvore i priprema analizu...'
                  : 'Učitavam složenu stranicu i interaktivne elemente...'}
              </p>
            </div>
          )}

          {!state.loading && state.mode === 'frame' && (
            <div className="flex min-h-0 flex-1 flex-col">
              {safePageUrl ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.1] bg-black/30 px-3.5 py-2 text-[11px] text-[#d9bfb3]">
                    <span className="flex-1 min-w-[200px]">
                      {state.page?.iframeBlocked ? (
                        <>
                          <strong className="text-[#ffd2b8]">Napomena o sigurnosti sajta:</strong> Ova stranica ne dozvoljava ugrađeni okvir (<code className="text-[10px]">X-Frame-Options</code>). Koristi{' '}
                          <button
                            type="button"
                            onClick={() => onModeChange('reader')}
                            className="underline text-[#f4c3a7] cursor-pointer"
                          >
                            Čitač
                          </button>{' '}
                          ili otvori u vanjskom tabu.
                        </>
                      ) : (
                        <>
                          Ako stranica ne prikazuje sadržaj u okviru, prebaci na karticu <strong>Čitač</strong> ili otvori direktno.
                        </>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onModeChange('reader')}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.1] px-2.5 py-1 text-[11px] text-[#fff6f0] hover:bg-white/[0.18] cursor-pointer"
                      >
                        <FileText className="h-3 w-3" />
                        Čitač
                      </button>
                      <a
                        href={safePageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.08] px-2.5 py-1 text-[11px] text-[#fff6f0] hover:bg-white/[0.16]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Vanjski tab
                      </a>
                    </div>
                  </div>
                  <iframe
                    src={safePageUrl}
                    title={state.page?.title || 'Web pregled'}
                    sandbox="allow-scripts allow-forms allow-popups"
                    referrerPolicy="no-referrer"
                    className="h-full w-full flex-1 bg-white"
                  />
                </>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-xs text-[#cbb0a3]">
                  <Globe className="h-9 w-9 text-[#eab89b]/70" />
                  <p>Unesi web adresu u traku iznad ili otvori link iz e-maila.</p>
                </div>
              )}
            </div>
          )}

          {!state.loading && state.mode === 'reader' && (
            <div
              ref={readerScrollRef}
              className="thin-scroll min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 lg:p-6 space-y-4"
            >
              {!state.page ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-4 text-center">
                  <Globe className="h-10 w-10 text-[#eab89b]/75" />
                  <div className="space-y-1 max-w-md">
                    <h2 className="font-display text-lg font-semibold text-[#fff6f0]">
                      Napredni web preglednik i čitač
                    </h2>
                    <p className="text-xs leading-relaxed text-[#d7bbb0]">
                      Otvori Google Play Store, Google, web prodavnice, složene stranice ili PDF dokumente. Možeš pretraživati, klikati rezultate, listati dijelove i razgovarati s Aminom uživo.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateInput('https://play.google.com/store', 'page')}
                      className="glass-item inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs text-[#f3e1d8] hover:bg-white/[0.12] cursor-pointer"
                    >
                      <ShoppingBag className="h-3.5 w-3.5 text-[#f0c0a5]" />
                      Google Play Store
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateInput('https://www.google.com', 'page')}
                      className="glass-item inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs text-[#f3e1d8] hover:bg-white/[0.12] cursor-pointer"
                    >
                      <Globe className="h-3.5 w-3.5 text-[#f0c0a5]" />
                      Google
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateInput('Spotify', 'play_search', { target: 'play_store' })
                      }
                      className="glass-item inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs text-[#f3e1d8] hover:bg-white/[0.12] cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5 text-[#f0c0a5]" />
                      Spotify na Play Store-u
                    </button>
                    <button
                      type="button"
                      onClick={() => onModeChange('agent')}
                      className="glass-item rounded-xl px-3.5 py-2 text-xs text-[#f3e1d8] hover:bg-white/[0.12] cursor-pointer"
                    >
                      Pokreni AI agenta
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Page Header & Scroll/Analyze Controls */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.1] pb-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isPlayStore && (
                          <span className="rounded-md border border-emerald-300/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                            Google Play Store
                          </span>
                        )}
                        {state.page.isPdf && (
                          <span className="rounded-md border border-[#f0c0a5]/40 bg-[#f0c0a5]/15 px-2 py-0.5 text-[10px] font-semibold text-[#ffd9c4]">
                            PDF
                          </span>
                        )}
                        {state.page.usedFallback && (
                          <span className="rounded-md border border-white/20 bg-white/[0.08] px-2 py-0.5 text-[10px] text-[#e7cfc4]">
                            AI prikaz dinamičke stranice
                          </span>
                        )}
                        {totalChunks > 1 && (
                          <span className="rounded-md border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] text-[#f0c0a5]">
                            Dio {currentChunk + 1} od {totalChunks}
                          </span>
                        )}
                        <span className="font-mono-num text-[10px] text-[#b49689]">
                          {state.page.fetchedAt}
                        </span>
                      </div>
                      <h1 className="font-display text-base sm:text-lg font-semibold text-[#fff6f0] leading-snug">
                        {state.page.title}
                      </h1>
                      <p className="text-[11px] text-[#c7a89a] break-all">{state.page.finalUrl}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => scrollReader('up')}
                        aria-label="Pomakni stranicu gore"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-[#f1ded4] hover:bg-white/[0.14] cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollReader('down')}
                        aria-label="Pomakni stranicu dolje"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-[#f1ded4] hover:bg-white/[0.14] cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onAnalyzeCurrentPage()}
                        disabled={state.analyzing || Boolean(state.page.requiresAuth)}
                        className="glass-pill-btn inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[11px] font-medium text-[#fff6f0] cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#f0c0a5]" />
                        {state.analyzing ? 'Analiziram...' : 'Pročitaj i analiziraj'}
                      </button>
                      {safePageUrl && (
                        <a
                          href={safePageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Otvori u vanjskom tabu"
                          className="inline-flex h-8 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.08] px-2.5 text-[11px] text-[#f1ded4] hover:bg-white/[0.14]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Honest Auth / CAPTCHA Security Banners */}
                  {state.page.requiresAuth && (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/35 bg-amber-500/15 px-4 py-3 text-xs text-amber-100">
                      <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                      <div className="space-y-1">
                        <p className="font-semibold">Potrebna prijava korisnika</p>
                        <p className="text-[11px] text-amber-100/90">
                          {state.page.text}
                        </p>
                      </div>
                    </div>
                  )}

                  {state.page.requiresCaptcha && (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/35 bg-amber-500/15 px-4 py-3 text-xs text-amber-100">
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                      <div className="space-y-1">
                        <p className="font-semibold">Sigurnosna provjera (CAPTCHA / zaštita sajta)</p>
                        <p className="text-[11px] text-amber-100/90">
                          {state.page.text}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* In-Site / Play Store Search Bar + Find-in-Page Bar */}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {canSiteSearch && (
                      <form onSubmit={handleSiteSearchSubmit} className="flex items-center gap-1.5">
                        <div className="relative flex-1 min-w-0">
                          <ShoppingBag className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#f0c0a5]" />
                          <input
                            type="text"
                            value={siteSearchVal}
                            onChange={(e) => setSiteSearchVal(e.target.value)}
                            placeholder={
                              isPlayStore
                                ? 'Pretraži aplikacije na Google Play-u (npr. Spotify)...'
                                : isGoogle
                                  ? 'Pretraži putem Google-a...'
                                  : 'Pretraži na ovoj stranici...'
                            }
                            className="h-9 w-full rounded-xl border border-white/[0.14] bg-black/30 pl-8 pr-2.5 text-xs text-[#fff6f0] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={!siteSearchVal.trim()}
                          className="h-9 shrink-0 rounded-xl border border-white/20 bg-white/[0.12] px-3 text-xs font-medium text-[#fff6f0] hover:bg-white/[0.2] disabled:opacity-40 cursor-pointer"
                        >
                          Nađi
                        </button>
                      </form>
                    )}

                    <div className={`flex items-center gap-1.5 ${canSiteSearch ? '' : 'sm:col-span-2'}`}>
                      <div className="relative flex-1 min-w-0">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#ba9d91]" />
                        <input
                          type="text"
                          value={inPageFindVal}
                          onChange={(e) => setInPageFindVal(e.target.value)}
                          placeholder="Filtriraj tekst na otvorenoj stranici..."
                          className="h-9 w-full rounded-xl border border-white/[0.12] bg-black/25 pl-8 pr-2.5 text-xs text-[#fff6f0] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                        />
                      </div>
                      {inPageFindVal && (
                        <button
                          type="button"
                          onClick={() => setInPageFindVal('')}
                          className="h-9 shrink-0 rounded-xl border border-white/15 bg-white/[0.08] px-2.5 text-[11px] text-[#e6cfc3] hover:bg-white/[0.14] cursor-pointer"
                        >
                          Očisti
                        </button>
                      )}
                    </div>
                  </div>

                  {/* AI Page Analysis Box */}
                  {state.analysis && (
                    <div className="glass-item rounded-2xl border-[#f0c0a5]/30 bg-[#f0c0a5]/[0.06] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f4c3a7]">
                          <Sparkles className="h-3.5 w-3.5" />
                          Aminina analiza
                        </p>
                        {isCallActive && (
                          <button
                            type="button"
                            onClick={() => onSendSummaryToVoice(state.analysis ?? '')}
                            className="rounded-lg bg-white/[0.12] px-2.5 py-1 text-[10px] text-[#fff6f0] hover:bg-white/[0.2] cursor-pointer"
                          >
                            Pročitaj naglas
                          </button>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-[#f7eae2] whitespace-pre-wrap">
                        {state.analysis}
                      </p>
                    </div>
                  )}

                  {/* Ask Question About Current Page */}
                  <form onSubmit={handleAskPage} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={questionVal}
                      onChange={(e) => setQuestionVal(e.target.value)}
                      placeholder="Pitaj Aminu o ovoj stranici ili PDF-u (npr. 'Pronađi cijene, ocjene ili kontakt')..."
                      className="h-9 min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-black/30 px-3 text-xs text-[#fff6f0] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={state.analyzing}
                      className="h-9 shrink-0 rounded-xl border border-white/20 bg-white/[0.12] px-3 text-xs font-medium text-[#fff6f0] hover:bg-white/[0.2] disabled:opacity-45 cursor-pointer"
                    >
                      Pitaj
                    </button>
                  </form>

                  {/* Interactive Apps / Results / Action Links */}
                  {safeInteractiveItems.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-medium text-[#c9aca0]">
                        {isPlayStore
                          ? `Aplikacije i stavke na stranici (${safeInteractiveItems.length})`
                          : `Interaktivni rezultati i linkovi (${safeInteractiveItems.length})`}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {safeInteractiveItems.slice(0, 24).map((item) => (
                          <button
                            key={`${item.index}-${item.url}`}
                            type="button"
                            onClick={() => onNavigateInput(item.url, 'page')}
                            className="glass-item flex items-center gap-2.5 rounded-2xl p-2.5 text-left hover:bg-white/[0.12] cursor-pointer"
                          >
                            {item.imageUrl && isSafeHttpUrl(item.imageUrl) ? (
                              <img
                                src={item.imageUrl}
                                alt={item.label}
                                loading="lazy"
                                className="h-10 w-10 shrink-0 rounded-xl object-cover border border-white/10 bg-black/30"
                              />
                            ) : (
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/30 font-mono-num text-[11px] font-semibold text-[#f0c0a5]">
                                {item.index}
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-[#fff6f0] truncate">
                                <span className="text-[#f0c0a5] mr-1">#{item.index}</span>
                                {item.label}
                              </p>
                              {(item.subtitle || item.meta) && (
                                <p className="text-[10px] text-[#cbb0a3] truncate">
                                  {[item.subtitle, item.meta].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#eab89b]" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Extracted Headings */}
                  {state.page.headings.length > 0 && !state.page.isPdf && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-[#c9aca0]">Glavne sekcije</p>
                      <div className="flex flex-wrap gap-1.5">
                        {state.page.headings.slice(0, 12).map((h, idx) => (
                          <span
                            key={idx}
                            className="rounded-lg border border-white/[0.1] bg-black/25 px-2.5 py-1 text-[11px] text-[#e7d2c8]"
                          >
                            {h}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Media & Documents Preview */}
                  {safeMedia.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-[#c9aca0]">
                        Slike, video i dokumenti ({safeMedia.length})
                      </p>
                      <div className="flex gap-2 overflow-x-auto pb-1 thin-scroll">
                        {safeMedia.slice(0, 8).map((m, idx) => (
                          <a
                            key={`${m.url}-${idx}`}
                            href={m.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="glass-item flex w-36 shrink-0 flex-col gap-1.5 rounded-xl p-2 hover:bg-white/[0.12]"
                          >
                            {m.kind === 'image' ? (
                              <img
                                src={m.url}
                                alt={m.label}
                                loading="lazy"
                                className="h-16 w-full rounded-lg object-cover bg-black/30"
                              />
                            ) : (
                              <div className="flex h-16 w-full items-center justify-center rounded-lg bg-black/30 text-[#f0c0a5]">
                                {m.kind === 'video' ? (
                                  <Video className="h-5 w-5" />
                                ) : (
                                  <ImageIcon className="h-5 w-5" />
                                )}
                              </div>
                            )}
                            <span className="text-[10px] text-[#e7d2c8] truncate">{m.label}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Extracted Readable Text (Filtered if find-in-page active) */}
                  <div className="rounded-2xl border border-white/[0.08] bg-black/25 p-3.5 sm:p-4 space-y-3">
                    {filteredLines ? (
                      <>
                        <p className="text-[11px] text-[#f0c0a5]">
                          Pronađeno podudaranja na ovoj stranici: {filteredLines.length}
                        </p>
                        {filteredLines.length === 0 ? (
                          <p className="text-xs text-[#cbb0a3]">
                            Nema rezultata za "{inPageFindVal}" u ovom dijelu stranice.
                          </p>
                        ) : (
                          <p className="text-xs leading-relaxed text-[#f0dfd6] whitespace-pre-wrap">
                            {filteredLines.join('\n')}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-xs leading-relaxed text-[#f0dfd6] whitespace-pre-wrap">
                        {state.page.text}
                      </p>
                    )}

                    {/* Progressive Chunk Pagination Controls for Huge Pages */}
                    {totalChunks > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
                        <span className="text-[11px] text-[#cbb0a3]">
                          Prikazan dio {currentChunk + 1} od {totalChunks}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={currentChunk <= 0}
                            onClick={() => onLoadChunk(currentChunk - 1)}
                            className="inline-flex h-8 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.08] px-3 text-[11px] text-[#fff6f0] hover:bg-white/[0.14] disabled:opacity-35 cursor-pointer"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            Prethodni dio
                          </button>
                          <button
                            type="button"
                            disabled={currentChunk >= totalChunks - 1}
                            onClick={() => onLoadChunk(currentChunk + 1)}
                            className="inline-flex h-8 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.08] px-3 text-[11px] text-[#fff6f0] hover:bg-white/[0.14] disabled:opacity-35 cursor-pointer"
                          >
                            Sljedeći dio
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {!state.loading && state.mode === 'agent' && (
            <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-4 lg:p-6 space-y-4">
              {!state.agentResult ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-4 text-center">
                  <Bot className="h-10 w-10 text-[#eab89b]/80" />
                  <div className="max-w-md space-y-1">
                    <h2 className="font-display text-lg font-semibold text-[#fff6f0]">
                      Samostalni AI internet agent
                    </h2>
                    <p className="text-xs leading-relaxed text-[#d7bbb0]">
                      Zadaj višekoračni zadatak — Amina će pretražiti internet, otvoriti relevatne stranice, provjeriti kontakte, uporediti izvore i dati jasan zaključak.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateInput(
                        'Pronađi najbolje IT kompanije u Sarajevu, provjeri čime se bave, pronađi kontakte i uporedi usluge.',
                        'agent',
                      )
                    }
                    className="glass-item max-w-sm rounded-xl px-3.5 py-2.5 text-xs text-[#f3e1d8] hover:bg-white/[0.12] cursor-pointer"
                  >
                    Primjer: Pronađi IT kompanije u Sarajevu i uporedi usluge
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.1] pb-2.5">
                    <div>
                      <p className="text-[11px] text-[#c9aca0]">Zadatak · {state.agentResult.createdAt}</p>
                      <h2 className="font-display text-base font-semibold text-[#fff6f0]">
                        {state.agentResult.query}
                      </h2>
                    </div>
                    {isCallActive && (
                      <button
                        type="button"
                        onClick={() => onSendSummaryToVoice(state.agentResult?.answer ?? '')}
                        className="glass-pill-btn rounded-xl px-3 py-1.5 text-[11px] text-[#fff6f0] cursor-pointer"
                      >
                        Pročitaj zaključak naglas
                      </button>
                    )}
                  </div>

                  {/* Step Progress Log */}
                  <div className="flex flex-wrap gap-2">
                    {state.agentResult.steps.map((s, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/[0.1] bg-black/25 px-3 py-1.5 text-[11px] text-[#dfc6ba]"
                      >
                        <span className="font-medium text-[#f4c3a7]">{s.step}:</span> {s.detail}
                      </div>
                    ))}
                  </div>

                  {/* Answer */}
                  <div className="rounded-2xl border border-white/[0.1] bg-black/28 p-4">
                    <p className="text-xs leading-relaxed text-[#f7eae2] whitespace-pre-wrap">
                      {state.agentResult.answer}
                    </p>
                  </div>

                  {/* Sources with Direct Links & Trust Indicators */}
                  {state.agentResult.sources.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-medium text-[#c9aca0]">
                        Izvori i direktni linkovi ({state.agentResult.sources.length})
                      </p>
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {state.agentResult.sources
                          .filter((src) => isSafeHttpUrl(src.url))
                          .map((src) => {
                            const badge = getTrustBadge(src.trust);
                            return (
                              <li
                                key={src.url}
                                className="glass-item flex flex-col justify-between gap-2 rounded-2xl p-3"
                              >
                                <div className="space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="text-xs font-medium text-[#fff6f0] line-clamp-2">
                                      {src.title}
                                    </p>
                                    <span
                                      className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-medium ${badge.cls}`}
                                    >
                                      {badge.label}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-[#b49689] truncate">{src.url}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onNavigateInput(src.url, 'page')}
                                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/[0.12] px-2.5 text-[11px] text-[#fff6f0] hover:bg-white/[0.2] cursor-pointer"
                                  >
                                    Otvori ovdje
                                  </button>
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.12] px-2.5 text-[11px] text-[#dfc6ba] hover:bg-white/[0.08]"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                    Link
                                  </a>
                                </div>
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  )}

                  {/* Continue Task Without Re-explaining */}
                  <form onSubmit={handleFollowUp} className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={followUpVal}
                      onChange={(e) => setFollowUpVal(e.target.value)}
                      placeholder="Nastavi zadatak (npr. 'Pronađi njihove cijene' ili 'Uporedi detaljnije')..."
                      className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.14] bg-black/35 px-3 text-xs text-[#fff6f0] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={state.loading || !followUpVal.trim()}
                      className="glass-pill-btn h-10 shrink-0 rounded-xl px-4 text-xs font-medium text-[#fff6f0] disabled:opacity-45 cursor-pointer"
                    >
                      Nastavi
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>

        {/* History Drawer */}
        {showHistory && (
          <aside className="glass-panel fixed inset-y-16 right-3 z-30 flex w-72 shrink-0 flex-col overflow-hidden rounded-3xl sm:static sm:inset-auto">
            <div className="flex items-center justify-between border-b border-white/[0.1] px-3.5 py-2.5">
              <p className="text-xs font-semibold text-[#fff6f0]">Historija</p>
              {state.savedHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onClearHistory}
                  aria-label="Obriši historiju"
                  className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[10px] text-[#c9aca0] hover:bg-white/[0.08] hover:text-[#f7a8a0] cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Očisti
                </button>
              )}
            </div>
            <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {state.savedHistory.length === 0 ? (
                <p className="py-8 text-center text-[11px] text-[#b49689]">
                  Nema historije pretraživanja.
                </p>
              ) : (
                state.savedHistory.map((item, idx) => (
                  <button
                    key={`${item.url}-${idx}`}
                    type="button"
                    onClick={() => {
                      setShowHistory(false);
                      onOpenFromHistory(item);
                    }}
                    className="glass-item w-full rounded-xl px-3 py-2 text-left hover:bg-white/[0.1] cursor-pointer"
                  >
                    <p className="text-[11px] font-medium text-[#fff6f0] truncate">{item.title}</p>
                    <p className="mt-0.5 text-[10px] text-[#b49689] truncate">
                      {item.kind === 'agent'
                        ? 'AI Agent'
                        : item.kind === 'play_search'
                          ? 'Play / Sajt pretraga'
                          : item.kind === 'search'
                            ? 'Pretraga'
                            : item.kind === 'pdf'
                              ? 'PDF'
                              : 'Stranica'}{' '}
                      · {item.timestamp}
                    </p>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
