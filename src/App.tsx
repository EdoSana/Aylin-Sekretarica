import { useCallback, useEffect, useRef, useState } from 'react';
import { AlarmClock, Film, Globe, LogOut, Mic, MicOff, Paperclip, PhoneOff, Sparkles } from 'lucide-react';
import type { User } from 'firebase/auth';
import { ChefAvatar } from './components/ChefAvatar';
import { SecretaryWorkspace } from './components/SecretaryWorkspace';
import { AvatarMediaModal } from './components/AvatarMediaModal';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import type { PendingConfirmAction } from './components/ConfirmActionModal';
import { MediaViewerModal } from './components/MediaViewerModal';
import { ScheduleConfirmModal } from './components/ScheduleConfirmModal';
import type { PendingScheduleConfirmation } from './components/ScheduleConfirmModal';
import { PersonalitySettingsModal } from './components/PersonalitySettingsModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { IntegratedBrowser } from './components/IntegratedBrowser';
import type {
  BrowserNavEntry,
  BrowserState,
  BrowserViewMode,
} from './components/IntegratedBrowser';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AndroidAppLaunchNotice } from './components/AndroidAppLaunchNotice';
import {
  getInstalledAndroidApps,
  requestOpenAndroidApp,
  saveBackgroundResumeState,
} from './lib/androidAppLauncher';
import type { AndroidLaunchResult } from './shared/androidAppRegistry';
import { LiveVoiceClient } from './lib/liveVoiceClient';
import type {
  AssistantPhase,
  AudioLevels,
  PendingVoiceGoogleAction,
} from './lib/liveVoiceClient';
import {
  clearAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/googleAuth';
import {
  GoogleApiError,
  createCalendarEvent,
  createGmailDraft,
  deleteCalendarEvent,
  fetchCalendarEvents,
  fetchGmailAttachmentBase64,
  fetchGmailMessages,
  fetchGmailThreadMessages,
  hasDuplicateCalendarEvent,
  markGmailMessageRead,
  searchGmailMessages,
  sendGmailReply,
  trashGmailMessage,
  updateCalendarEvent,
} from './lib/googleWorkspaceApi';
import {
  deleteAvatarVideo,
  loadAllAvatarVideos,
  saveAvatarVideoBlob,
  saveAvatarVideoUrl,
} from './lib/avatarMediaStore';
import type { AvatarVideoSlot, AvatarVideoState } from './lib/avatarMediaStore';
import {
  clearConversationMemories,
  deleteAlarmRecord,
  deleteMemoryItem,
  getStorageUsageInfo,
  loadAlarmSettings,
  loadAllAlarms,
  loadAllMemories,
  loadPersonalitySettings,
  loadPersonalitySettingsSync,
  saveAlarmRecord,
  saveAlarmSettings,
  saveMemoryItem,
  savePersonalitySettings,
} from './lib/memoryStore';
import {
  fetchDistanceToPlace,
  fetchWeatherForCoords,
  getExactLocalClockInfo,
  requestFreshLocation,
} from './lib/locationWeather';
import type {
  LocationSnapshot,
  PersonalitySettings,
  WeatherSnapshot,
} from './shared/personalityData';
import {
  fireAlarmNotification,
  getNotificationPermissionStatus,
  requestAlarmNotificationPermission,
  startAlarmSound,
  stopAlarmSound,
} from './lib/alarmManager';
import {
  compressImageToJpegBase64,
  extractVideoKeyframes,
  fileToBase64,
} from './lib/videoFrameExtractor';
import {
  computeAlarmTime,
  formatLocalDateIso,
  getBosnianDayName,
} from './shared/memoryData';
import type {
  AlarmLeadMinutes,
  AlarmRecord,
  MemoryItem,
  MultimodalAnalysisResult,
  WorkShiftEntry,
} from './shared/memoryData';
import {
  EMPTY_WORKSPACE,
  getCurrentTimeShort,
} from './shared/secretaryData';
import type {
  BrowserHistoryEntry,
  SecretaryAttachment,
  SecretaryEvent,
  SecretaryMessage,
  SecretaryNote,
  SecretaryTab,
  SecretaryTask,
  SecretaryWorkspaceState,
  WebAgentResult,
  WebPageSnapshot,
} from './shared/secretaryData';
import {
  applyDrawCard,
  applyPassTurn,
  applyPlayCard,
  createIdleUnoState,
  pickAminaMove,
  startNewUnoGame,
} from './shared/unoGame';
import type { UnoColor, UnoGameState } from './shared/unoGame';
import {
  applyZandariMove,
  chooseAiMove,
  createIdleZandariState,
  getScoreLabelForKey,
  performInitialCut,
  startNewZandariMatch,
  startNextZandariHand,
} from './shared/zandariEngine';
import type {
  ZandariGameState,
  ZandariHistoryRecord,
  ZandariRules,
  ZandariStats,
} from './shared/zandariEngine';
import {
  appendZandariHistory,
  clearSavedZandariGame,
  clearZandariHistory,
  loadSavedZandariGame,
  loadZandariHistory,
  loadZandariRules,
  loadZandariStats,
  saveZandariGame,
  saveZandariRules,
  updateZandariStats,
} from './lib/zandariStorage';
import {
  playCaptureSound,
  playCardSlideSound,
  playDealSound,
  playWinSound,
} from './lib/zandariAudio';

const EMPTY_LEVELS: AudioLevels = {
  outputRms: 0,
  outputLow: 0,
  outputMid: 0,
  outputHigh: 0,
  inputRms: 0,
  isOutputActive: false,
  isInputActive: false,
};

function getPhaseLabel(phase: AssistantPhase, muted: boolean, toolLabel: string): string {
  switch (phase) {
    case 'idle':
      return 'Spremna';
    case 'connecting':
      return 'Povezivanje...';
    case 'reconnecting':
      return 'Ponovo povezivanje...';
    case 'listening':
      return muted ? 'Mikrofon isključen' : 'Slušam';
    case 'speaking':
      return 'Govorim';
    case 'thinking':
      return 'Razmišljam...';
    case 'working':
      return toolLabel || 'Obavljam zadatak...';
    case 'error':
      return 'Greška u vezi';
  }
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function CallDurationTimer({ isCallActive }: { isCallActive: boolean }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!isCallActive) {
      setSeconds(0);
      return;
    }
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isCallActive]);

  if (!isCallActive) return null;
  return (
    <div className="pointer-events-none absolute right-4 top-3 z-20 font-mono-num text-xs text-[#fff6f0]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
      {formatDuration(seconds)}
    </div>
  );
}

const LOCAL_NOTES_TASKS_KEY = 'amina_local_tasks_notes_v1';
const LOCAL_BROWSER_HISTORY_KEY = 'amina_browser_history_v1';

function loadBrowserHistory(): BrowserHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_BROWSER_HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BrowserHistoryEntry[];
      if (Array.isArray(parsed)) return parsed.slice(0, 40);
    }
  } catch {
    // ignore
  }
  return [];
}

function isLikelyUrl(raw: string): boolean {
  const t = raw.trim();
  if (!t || /\s/.test(t)) return false;
  if (/^https?:\/\//i.test(t)) return true;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(t);
}

function loadLocalTasksAndNotes(): { tasks: SecretaryTask[]; notes: SecretaryNote[] } {
  try {
    const raw = localStorage.getItem(LOCAL_NOTES_TASKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { tasks?: SecretaryTask[]; notes?: SecretaryNote[] };
      return {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      };
    }
  } catch {
    // ignore
  }
  return { tasks: [], notes: [] };
}

export default function App() {
  // Google Auth State (strictly in-memory access token)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Live Google API state
  const [isLoadingGoogle, setIsLoadingGoogle] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  // Explicit confirmation modal for any Gmail / Calendar mutation
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Voice & UI state
  const [phase, setPhase] = useState<AssistantPhase>('idle');
  const [muted, setMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toolLabel, setToolLabel] = useState('');
  const [caption, setCaption] = useState<{ role: 'user' | 'assistant'; text: string } | null>(
    null,
  );
  const [activeTab, setActiveTab] = useState<SecretaryTab>('poruke');
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [avatarVideos, setAvatarVideos] = useState<AvatarVideoState>({
    listening: null,
    speaking: null,
  });

  // Workspace: messages & events strictly from real Gmail & Calendar; tasks & notes persisted locally
  const [workspace, setWorkspace] = useState<SecretaryWorkspaceState>(() => {
    const local = loadLocalTasksAndNotes();
    return {
      ...EMPTY_WORKSPACE,
      tasks: local.tasks,
      notes: local.notes,
    };
  });

  // Interactive UNO game state (played with Amina via voice AND touch!)
  const [unoGame, setUnoGame] = useState<UnoGameState>(() => createIdleUnoState());

  // Independent Bosnian Žandari card game state (isolated storage, voice + touch)
  const [zandariRules, setZandariRules] = useState<ZandariRules>(() => loadZandariRules());
  const [zandariGame, setZandariGame] = useState<ZandariGameState>(
    () => loadSavedZandariGame() ?? createIdleZandariState(loadZandariRules()),
  );
  const [zandariHistory, setZandariHistory] = useState<ZandariHistoryRecord[]>(() =>
    loadZandariHistory(),
  );
  const [zandariStats, setZandariStats] = useState<ZandariStats>(() => loadZandariStats());
  const [zandariSoundEnabled, setZandariSoundEnabled] = useState(true);
  const zandariRef = useRef<ZandariGameState>(zandariGame);
  const zandariSoundRef = useRef(zandariSoundEnabled);
  const recordedMatchIdRef = useRef<string | null>(null);
  const zandariMoveLockRef = useRef(false);
  const zandariLastVoiceAtRef = useRef(0);
  const zandariNotifiedHandRef = useRef<string | null>(null);
  const zandariNotifiedMatchRef = useRef<string | null>(null);
  const zandariUserHighlightAtRef = useRef(0);

  // Persistent multimodal memory, schedule confirmation & alarms (IndexedDB)
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [alarms, setAlarms] = useState<AlarmRecord[]>([]);
  const [defaultAlarmLeadMinutes, setDefaultAlarmLeadMinutes] = useState<AlarmLeadMinutes>(45);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermissionStatus());
  const [storageUsageBytes, setStorageUsageBytes] = useState(0);
  const [activeMediaItem, setActiveMediaItem] = useState<MemoryItem | null>(null);
  const [pendingSchedule, setPendingSchedule] = useState<PendingScheduleConfirmation | null>(null);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmRecord | null>(null);
  const [isAnalyzingMedia, setIsAnalyzingMedia] = useState(false);
  const [mediaStatusLabel, setMediaStatusLabel] = useState('');

  // Personality settings & on-demand GPS location / live weather
  const [personality, setPersonality] = useState<PersonalitySettings>(() =>
    loadPersonalitySettingsSync(),
  );
  const [personalityModalOpen, setPersonalityModalOpen] = useState(false);
  const [locationSnapshot, setLocationSnapshot] = useState<LocationSnapshot | null>(null);
  const [weatherSnapshot, setWeatherSnapshot] = useState<WeatherSnapshot | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [androidLaunchNotice, setAndroidLaunchNotice] = useState<AndroidLaunchResult | null>(null);

  // Integrated Browser & Web Agent state (preserved when closing back to conversation)
  const [isSearchingGmail, setIsSearchingGmail] = useState(false);
  const [browserState, setBrowserState] = useState<BrowserState>(() => ({
    open: false,
    mode: 'reader',
    address: '',
    loading: false,
    error: null,
    page: null,
    agentResult: null,
    analysis: null,
    analyzing: false,
    historyStack: [],
    historyIndex: -1,
    savedHistory: loadBrowserHistory(),
    scrollSignal: null,
  }));

  const clientRef = useRef<LiveVoiceClient | null>(null);
  const workspaceRef = useRef<SecretaryWorkspaceState>(workspace);
  const unoRef = useRef<UnoGameState>(unoGame);
  const browserRef = useRef<BrowserState>(browserState);
  const activeTabRef = useRef<SecretaryTab>(activeTab);
  const tokenRef = useRef<string | null>(token);
  const memoriesRef = useRef<MemoryItem[]>(memories);
  const alarmsRef = useRef<AlarmRecord[]>(alarms);
  const alarmLeadRef = useRef<AlarmLeadMinutes>(defaultAlarmLeadMinutes);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const personalityRef = useRef<PersonalitySettings>(personality);
  const locationRef = useRef<LocationSnapshot | null>(locationSnapshot);
  const weatherRef = useRef<WeatherSnapshot | null>(weatherSnapshot);
  const callTranscriptRef = useRef<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const personalityDirtyRef = useRef(false);
  const lastSummarizedTurnCountRef = useRef(0);
  const summarizeCallRef = useRef<(clearAfter?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    browserRef.current = browserState;
  }, [browserState]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    workspaceRef.current = workspace;
    try {
      localStorage.setItem(
        LOCAL_NOTES_TASKS_KEY,
        JSON.stringify({ tasks: workspace.tasks, notes: workspace.notes }),
      );
    } catch {
      // ignore
    }
  }, [workspace]);

  useEffect(() => {
    unoRef.current = unoGame;
  }, [unoGame]);

  useEffect(() => {
    memoriesRef.current = memories;
    alarmsRef.current = alarms;
    alarmLeadRef.current = defaultAlarmLeadMinutes;
    clientRef.current?.syncMemory(memories, alarms, defaultAlarmLeadMinutes);
  }, [memories, alarms, defaultAlarmLeadMinutes]);

  useEffect(() => {
    personalityRef.current = personality;
    clientRef.current?.syncPersonality(personality);
  }, [personality]);

  useEffect(() => {
    locationRef.current = locationSnapshot;
    weatherRef.current = weatherSnapshot;
    if (locationSnapshot || weatherSnapshot) {
      clientRef.current?.syncLocation(locationSnapshot, weatherSnapshot);
    }
  }, [locationSnapshot, weatherSnapshot]);

  const updateWorkspace = useCallback(
    (updater: (prev: SecretaryWorkspaceState) => SecretaryWorkspaceState) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        clientRef.current?.syncWorkspace(next, Boolean(tokenRef.current));
        return next;
      });
    },
    [],
  );

  const updateUno = useCallback((next: UnoGameState) => {
    setUnoGame(next);
    clientRef.current?.syncUno(next);
  }, []);

  // Fetch real Gmail messages and Google Calendar events
  const loadGoogleData = useCallback(
    async (accessToken: string) => {
      setIsLoadingGoogle(true);
      setGoogleError(null);
      try {
        const [messages, events] = await Promise.all([
          fetchGmailMessages(accessToken, 15),
          fetchCalendarEvents(accessToken, 20),
        ]);
        updateWorkspace((prev) => ({
          ...prev,
          messages,
          events,
        }));
      } catch (err) {
        if (err instanceof GoogleApiError && err.status === 401) {
          clearAccessToken();
          setToken(null);
          setGoogleError('Osvježite vezu s Google računom za svježe podatke.');
        } else {
          setGoogleError(
            err instanceof Error ? err.message : 'Greška pri učitavanju Gmail i Kalendar podataka.',
          );
        }
      } finally {
        setIsLoadingGoogle(false);
      }
    },
    [updateWorkspace],
  );

  // Firebase Auth listener — keeps signed-in user logged in across closes!
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        if (accessToken) {
          setToken(accessToken);
          void loadGoogleData(accessToken);
        } else {
          setToken(null);
        }
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
        setWorkspace((prev) => ({ ...prev, messages: [], events: [] }));
      },
    );
    return unsubscribe;
  }, [loadGoogleData]);

  const handleLogin = useCallback(async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setGoogleError(null);
    try {
      const result = await googleSignIn(user?.email);
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      await loadGoogleData(result.accessToken);
    } catch {
      setAuthNotice('Prijava nije završena. Dozvolite iskačući prozor i pokušajte ponovo.');
    } finally {
      setIsLoggingIn(false);
    }
  }, [loadGoogleData, user?.email]);

  const handleLogout = useCallback(async () => {
    clientRef.current?.stop();
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setWorkspace((prev) => ({ ...prev, messages: [], events: [] }));
  }, []);

  // Load persisted custom avatar videos from IndexedDB
  useEffect(() => {
    let cancelled = false;
    let loaded: AvatarVideoState | null = null;
    loadAllAvatarVideos()
      .then((res) => {
        loaded = res;
        if (!cancelled) setAvatarVideos(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (loaded?.listening?.isObjectUrl) URL.revokeObjectURL(loaded.listening.src);
      if (loaded?.speaking?.isObjectUrl) URL.revokeObjectURL(loaded.speaking.src);
    };
  }, []);

  const refreshStorageUsage = useCallback(async () => {
    try {
      const est = await getStorageUsageInfo();
      setStorageUsageBytes(est.usageBytes);
    } catch {
      // ignore
    }
  }, []);

  // Load unified persistent memory, alarms & settings from IndexedDB (+ migrate legacy localStorage notes once)
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      loadAllMemories(),
      loadAllAlarms(),
      loadAlarmSettings(),
      getStorageUsageInfo(),
      loadPersonalitySettings(),
    ])
      .then(async ([loadedMemories, loadedAlarms, settings, storage, loadedPersonality]) => {
        if (cancelled) return;
        let finalMemories = loadedMemories;
        const legacyNotes = workspaceRef.current.notes;
        if (loadedMemories.length === 0 && legacyNotes.length > 0) {
          const migrated: MemoryItem[] = legacyNotes.map((n) => ({
            id: `legacy-${n.id}`,
            category: 'licne_biljeske',
            title: n.title,
            summary: n.content.slice(0, 220),
            content: n.content,
            source: 'manual',
            tags: ['bilješka'],
            createdAt: new Date().toISOString(),
            updatedAt: n.updatedAt || new Date().toISOString(),
          }));
          for (const item of migrated) {
            await saveMemoryItem(item).catch(() => {});
          }
          finalMemories = migrated;
        }
        if (cancelled) return;
        setMemories(finalMemories);
        setAlarms(loadedAlarms);
        setDefaultAlarmLeadMinutes(settings.defaultLeadMinutes);
        setStorageUsageBytes(storage.usageBytes);
        if (!personalityDirtyRef.current) {
          setPersonality(loadedPersonality);
          clientRef.current?.syncPersonality(loadedPersonality);
        }
        clientRef.current?.syncMemory(finalMemories, loadedAlarms, settings.defaultLeadMinutes);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Persistent alarm checker (runs every 15s while app is open/backgrounded)
  useEffect(() => {
    const checkAlarms = () => {
      const now = Date.now();
      const due = alarmsRef.current.find(
        (a) => a.enabled && !a.triggered && a.triggerAtMs <= now && now - a.triggerAtMs < 6 * 3600_000,
      );
      if (!due) return;
      const updated: AlarmRecord = { ...due, triggered: true };
      setAlarms((prev) => prev.map((x) => (x.id === due.id ? updated : x)));
      void saveAlarmRecord(updated).catch(() => {});
      setRingingAlarm(updated);
      startAlarmSound();
      void fireAlarmNotification(updated);
    };
    const timer = window.setInterval(checkAlarms, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const isCallActive = phase !== 'idle' && phase !== 'error';

  useEffect(() => {
    return () => {
      stopAlarmSound();
      clientRef.current?.stop();
    };
  }, []);

  // Automatic Amina UNO turn execution with natural thinking pause
  useEffect(() => {
    if (!unoGame.started || unoGame.winner || unoGame.turn !== 'amina') return;
    const timer = window.setTimeout(() => {
      const current = unoRef.current;
      if (!current.started || current.winner || current.turn !== 'amina') return;

      const move = pickAminaMove(current);
      if (move) {
        const res = applyPlayCard(current, 'amina', move.card.id, move.chosenColor);
        if (res.ok) {
          updateUno(res.nextState);
          clientRef.current?.notifyText(
            `[Sistemsko obavještenje za UNO] Upravo si ti (Amina) odigrala svoj potez: ${res.nextState.lastAction}. Kratko i duhovito ga prokomentariši na bosanskom (ijekavica, 1 rečenica).`,
          );
        }
      } else {
        const drawRes = applyDrawCard(current, 'amina');
        updateUno(drawRes.nextState);
        if (drawRes.playableDrawn && drawRes.drawnCard) {
          // Amina will play it in the next effect cycle
        } else {
          clientRef.current?.notifyText(
            `[Sistemsko obavještenje za UNO] Nisi imala odgovarajuću kartu pa si vukla jednu iz špila. Sad je red na korisnika. Kratko prokomentariši.`,
          );
        }
      }
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [unoGame.started, unoGame.winner, unoGame.turn, unoGame.aminaHand.length, unoGame.discard.length, updateUno]);

  useEffect(() => {
    zandariRef.current = zandariGame;
    saveZandariGame(zandariGame);
    if (zandariGame.phase === 'MATCH_OVER' && recordedMatchIdRef.current !== zandariGame.matchId) {
      recordedMatchIdRef.current = zandariGame.matchId;
      const userWon = zandariGame.winnerKey === 'user' || zandariGame.winnerKey === 'team-0';
      const userScore =
        zandariGame.rules.playerCount === 4
          ? zandariGame.scores['team-0'] ?? 0
          : zandariGame.scores.user ?? 0;
      const nextHistory = appendZandariHistory({
        id: zandariGame.matchId,
        finishedAt: new Date().toISOString(),
        playerCount: zandariGame.rules.playerCount,
        difficulty: zandariGame.rules.difficulty,
        targetScore: zandariGame.rules.targetScore,
        winnerName: zandariGame.winnerName ?? '—',
        userWon,
        scores: Object.entries(zandariGame.scores).map(([k, v]) => ({
          label: getScoreLabelForKey(k, zandariGame.players, zandariGame.rules.playerCount),
          score: v,
        })),
        handsPlayed: zandariGame.handNumber,
      });
      setZandariHistory(nextHistory);
      const nextStats = updateZandariStats((prev) => ({
        ...prev,
        matchesPlayed: prev.matchesPlayed + 1,
        matchesWon: prev.matchesWon + (userWon ? 1 : 0),
        matchesLost: prev.matchesLost + (userWon ? 0 : 1),
        bestScore: Math.max(prev.bestScore, userScore),
      }));
      setZandariStats(nextStats);
      playWinSound(zandariSoundRef.current);
    }
  }, [zandariGame]);

  useEffect(() => {
    zandariSoundRef.current = zandariSoundEnabled;
  }, [zandariSoundEnabled]);

  useEffect(() => {
    clientRef.current?.syncActiveTab(activeTab);
  }, [activeTab]);

  // Uses the EXACT SAME existing Amina voice pipeline (clientRef.current.notifyText -> /live WS -> Kore) as UNO!
  const notifyZandariVoice = useCallback((prompt: string, minGapMs = 1100) => {
    if (!clientRef.current) return;
    const now = Date.now();
    if (now - zandariLastVoiceAtRef.current < minGapMs) return;
    zandariLastVoiceAtRef.current = now;
    clientRef.current.notifyText(prompt);
  }, []);

  const describeZandariSpecial = useCallback((playedRank: string | undefined, captured: Array<{ suit: string; rank: string }>) => {
    const notes: string[] = [];
    if (playedRank === 'J' && captured.length > 0) notes.push('žandar čisti cijeli sto');
    if (captured.some((c) => c.suit === 'clubs' && c.rank === '2')) notes.push('Mala (2 tref)');
    if (captured.some((c) => c.suit === 'diamonds' && c.rank === '10')) notes.push('Velika (10 karo)');
    return notes.join(', ');
  }, []);

  const commitZandariState = useCallback(
    (next: ZandariGameState) => {
      zandariRef.current = next;
      setZandariGame(next);
      clientRef.current?.syncZandari(next);

      if (next.phase === 'HAND_OVER' && next.handSummary) {
        const key = `${next.matchId}-hand-${next.handNumber}`;
        if (zandariNotifiedHandRef.current !== key) {
          zandariNotifiedHandRef.current = key;
          const userPts = next.handSummary.pointsAdded.user ?? 0;
          const aminaPts = next.handSummary.pointsAdded.amina ?? 0;
          const totalUser = next.scores.user ?? 0;
          const totalAmina = next.scores.amina ?? 0;
          notifyZandariVoice(
            `[Sistemsko obavještenje za Žandare] Završena je ruka ${next.handNumber}! Bodovi u ovoj ruci: Ti (korisnik) +${userPts}, Amina +${aminaPts}. Ukupni rezultat: Ti ${totalUser} – ${totalAmina} Amina. Kratko, prirodno i vedro prokomentariši kraj ruke i bodove na bosanskom (ijekavica, 1-2 rečenice), i pozovi korisnika na sljedeće dijeljenje.`,
            300,
          );
        }
      } else if (next.phase === 'MATCH_OVER' && zandariNotifiedMatchRef.current !== next.matchId) {
        zandariNotifiedMatchRef.current = next.matchId;
        const totalUser = next.scores.user ?? 0;
        const totalAmina = next.scores.amina ?? 0;
        const winner = next.winnerName ?? 'pobjednik';
        notifyZandariVoice(
          `[Sistemsko obavještenje za Žandare] Gotova je partija Žandara! Pobjednik je ${winner}, konačni rezultat: Ti ${totalUser} – ${totalAmina} Amina. Kratko, toplo i duhovito čestitaj ili proslavi pobjedu na bosanskom (ijekavica, 1-2 rečenice) i pitaj želi li revanš.`,
          200,
        );
      }
    },
    [notifyZandariVoice],
  );

  // Automatic AI deck cut & AI turns for Žandari (strictly fair, zero hand peeking)
  useEffect(() => {
    if (zandariGame.phase === 'CUT') {
      const cutter = zandariGame.players[zandariGame.cutterIndex];
      if (!cutter || cutter.isHuman) return;
      const timer = window.setTimeout(() => {
        const cur = zandariRef.current;
        if (cur.phase !== 'CUT') return;
        const cutRes = performInitialCut(cur, 0.35 + Math.random() * 0.3);
        playDealSound(zandariSoundRef.current);
        commitZandariState(cutRes);
        const firstPlayer = cutRes.players[cutRes.turnIndex]?.name ?? 'Ti';
        const bonusNote = cutRes.cutBonusMessage ? ` ${cutRes.cutBonusMessage}` : '';
        notifyZandariVoice(
          `[Sistemsko obavještenje za Žandare] Upravo si ti (Amina) presjekla špil i karte su podijeljene.${bonusNote} Na potezu je: ${firstPlayer}. Kratko i veselo reci da si dobila karte (spomeni bonus ako si dobila bodove za žandara!) na bosanskom (ijekavica, 1 rečenica). Ne otkrivaj svoje karte.`,
          400,
        );
      }, 950);
      return () => window.clearTimeout(timer);
    }

    if (zandariGame.phase !== 'PLAYING') return;
    const active = zandariGame.players[zandariGame.turnIndex];
    if (!active || active.isHuman) return;

    const sinceUserHighlight = Date.now() - zandariUserHighlightAtRef.current;
    const pauseMs = sinceUserHighlight < 1600 ? 1900 : 1050;

    const timer = window.setTimeout(() => {
      const cur = zandariRef.current;
      if (cur.phase !== 'PLAYING') return;
      const turnPlayer = cur.players[cur.turnIndex];
      if (!turnPlayer || turnPlayer.isHuman) return;
      const choice = chooseAiMove(cur, turnPlayer.id);
      if (!choice) return;
      const res = applyZandariMove(cur, turnPlayer.id, choice.cardId, choice.tableIds, cur.moveSequence);
      if (res.ok) {
        if (res.captured.length > 0) {
          playCaptureSound(zandariSoundRef.current, res.playedCard?.rank === 'J');
        } else {
          playCardSlideSound(zandariSoundRef.current);
        }
        commitZandariState(res.nextState);
        if (!res.handEnded && !res.matchEnded) {
          const special = describeZandariSpecial(res.playedCard?.rank, res.captured);
          const actionMsg =
            res.captured.length > 0
              ? `Upravo si ti (Amina) odigrala svoj potez i pokupila karte: ${res.nextState.lastAction}${special ? ` (Posebno: ${special}!)` : ''}. Kratko i duhovito prokomentariši svoj potez i kupljenje na bosanskom (ijekavica, 1 rečenica).`
              : `Upravo si ti (Amina) odigrala svoj potez: ${res.nextState.lastAction}. Kratko i prirodno prokomentariši da si na potezu bila i da je sad korisnikov red (bosanski, ijekavica, 1 rečenica).`;
          notifyZandariVoice(`[Sistemsko obavještenje za Žandare] ${actionMsg}`, 1300);
        }
      }
    }, pauseMs);
    return () => window.clearTimeout(timer);
  }, [
    zandariGame.phase,
    zandariGame.cutterIndex,
    zandariGame.turnIndex,
    zandariGame.moveSequence,
    commitZandariState,
    describeZandariSpecial,
    notifyZandariVoice,
  ]);

  const handleZandariUpdateRules = useCallback((nextRules: ZandariRules) => {
    setZandariRules(nextRules);
    saveZandariRules(nextRules);
  }, []);

  const handleZandariStartMatch = useCallback(
    (rules: ZandariRules) => {
      setZandariRules(rules);
      saveZandariRules(rules);
      recordedMatchIdRef.current = null;
      zandariNotifiedHandRef.current = null;
      zandariNotifiedMatchRef.current = null;
      const next = startNewZandariMatch(rules);
      playDealSound(zandariSoundRef.current);
      commitZandariState(next);
      const cutterName = next.players[next.cutterIndex]?.name ?? 'Ti';
      notifyZandariVoice(
        `[Sistemsko obavještenje za Žandare] Upravo je počela nova partija Žandara (1 na 1 protiv tebe, do ${next.rules.targetScore} bodova). Špil siječe: ${cutterName}. Kratko, vedro i uzbuđeno pozdravi početak igre na bosanskom (ijekavica, 1 rečenica).`,
        300,
      );
    },
    [commitZandariState, notifyZandariVoice],
  );

  const handleZandariCutDeck = useCallback(
    (fraction: number) => {
      const cur = zandariRef.current;
      if (cur.phase !== 'CUT') return;
      const next = performInitialCut(cur, fraction);
      playDealSound(zandariSoundRef.current);
      commitZandariState(next);
      const firstPlayer = next.players[next.turnIndex]?.name ?? 'Ti';
      const bonusNote = next.cutBonusMessage ? ` ${next.cutBonusMessage}` : '';
      notifyZandariVoice(
        `[Sistemsko obavještenje za Žandare] Korisnik je presjekao špil i dobila si svoje karte.${bonusNote} Prvi igra: ${firstPlayer}. Kratko i veselo prokomentariši početak dijeljenja na bosanskom (ijekavica, 1 rečenica). Ne otkrivaj svoje karte.`,
        400,
      );
    },
    [commitZandariState, notifyZandariVoice],
  );

  const handleZandariSelectCard = useCallback(
    (cardId: string | null) => {
      const cur = zandariRef.current;
      if (cur.phase !== 'PLAYING') return;
      const hadVoiceConfirm = Boolean(cur.pendingVoiceConfirm);
      const next: ZandariGameState = { ...cur, selectedCardId: cardId, pendingVoiceConfirm: null };
      zandariRef.current = next;
      setZandariGame(next);
      if (hadVoiceConfirm) {
        clientRef.current?.syncZandari(next);
      }
    },
    [],
  );

  const handleZandariInvalidMove = useCallback(
    (reason: string) => {
      notifyZandariVoice(
        `[Sistemsko obavještenje za Žandare] Korisnik je napravio grešku u potezu: ${reason}. Kratko, ljubazno i vedro mu objasni pravilo na bosanskom (ijekavica, 1 rečenica).`,
        3500,
      );
    },
    [notifyZandariVoice],
  );

  const handleZandariPlayMove = useCallback(
    (cardId: string, selectedTableIds: string[], expectedSeq: number) => {
      if (zandariMoveLockRef.current) return;
      const cur = zandariRef.current;
      if (cur.phase !== 'PLAYING') return;
      const human = cur.players.find((p) => p.isHuman);
      if (!human) return;
      zandariMoveLockRef.current = true;
      try {
        const res = applyZandariMove(cur, human.id, cardId, selectedTableIds, expectedSeq);
        if (res.ok) {
          if (res.captured.length > 0) {
            playCaptureSound(zandariSoundRef.current, res.playedCard?.rank === 'J');
            setZandariStats(
              updateZandariStats((prev) => ({
                ...prev,
                totalCaptures: prev.totalCaptures + res.captured.length,
                totalJacksPlayed: prev.totalJacksPlayed + (res.playedCard?.rank === 'J' ? 1 : 0),
              })),
            );
            const special = describeZandariSpecial(res.playedCard?.rank, res.captured);
            if (!res.handEnded && !res.matchEnded && (special || res.captured.length >= 3)) {
              zandariUserHighlightAtRef.current = Date.now();
              notifyZandariVoice(
                `[Sistemsko obavještenje za Žandare] Korisnik je upravo odigrao sjajan potez! ${res.nextState.lastAction}${special ? ` (${special}!)` : ''} Kratko i oduševljeno ili duhovito ga pohvali na bosanskom (ijekavica, 1 kratka rečenica).`,
                900,
              );
            }
          } else {
            playCardSlideSound(zandariSoundRef.current);
          }
          commitZandariState(res.nextState);
        } else if (res.error) {
          handleZandariInvalidMove(res.error);
        }
      } finally {
        window.setTimeout(() => {
          zandariMoveLockRef.current = false;
        }, 120);
      }
    },
    [commitZandariState, describeZandariSpecial, handleZandariInvalidMove, notifyZandariVoice],
  );

  const handleZandariNextHand = useCallback(() => {
    const cur = zandariRef.current;
    const next = startNextZandariHand(cur);
    playDealSound(zandariSoundRef.current);
    commitZandariState(next);
    const cutterName = next.players[next.cutterIndex]?.name ?? 'Ti';
    notifyZandariVoice(
      `[Sistemsko obavještenje za Žandare] Počinje nova ruka (${next.handNumber}). Špil siječe: ${cutterName}. Kratko najavi novu ruku na bosanskom (ijekavica, 1 rečenica).`,
      400,
    );
  }, [commitZandariState, notifyZandariVoice]);

  const handleZandariResetToMenu = useCallback(() => {
    clearSavedZandariGame();
    zandariNotifiedHandRef.current = null;
    zandariNotifiedMatchRef.current = null;
    commitZandariState(createIdleZandariState(zandariRules));
  }, [commitZandariState, zandariRules]);

  const handleZandariClearHistory = useCallback(() => {
    clearZandariHistory();
    setZandariHistory([]);
    setZandariStats(loadZandariStats());
  }, []);

  const handleZandariDismissVoiceConfirm = useCallback(() => {
    const cur = zandariRef.current;
    commitZandariState({ ...cur, pendingVoiceConfirm: null, selectedCardId: null });
  }, [commitZandariState]);

  // Confirmation helper for mutating Gmail & Google Calendar operations
  const requestGoogleReply = useCallback(
    (msg: SecretaryMessage, replyText: string) => {
      setConfirmAction({
        id: `reply-${Date.now()}`,
        title: 'Poslati odgovor putem Gmail-a?',
        description: `Ovaj odgovor će biti poslan sa tvog Gmail računa direktno primaocu.`,
        details: [
          { label: 'Primalac', value: `${msg.sender} (${msg.senderEmail ?? 'nepoznato'})` },
          { label: 'Naslov', value: `Re: ${msg.subject}` },
          { label: 'Poruka', value: replyText },
        ],
        confirmLabel: 'Pošalji',
        onConfirm: async () => {
          const activeToken = tokenRef.current;
          if (!activeToken) return;
          await sendGmailReply(activeToken, msg, replyText);
          await loadGoogleData(activeToken);
        },
      });
    },
    [loadGoogleData],
  );

  const requestMarkAllRead = useCallback(() => {
    const unread = workspaceRef.current.messages.filter((m) => m.unread);
    if (unread.length === 0) return;
    setConfirmAction({
      id: `markall-${Date.now()}`,
      title: `Označiti ${unread.length} poruka pročitanim?`,
      description: 'Sve trenutno nepročitane poruke u Gmail sandučetu bit će označene kao pročitane.',
      confirmLabel: 'Potvrdi',
      onConfirm: async () => {
        const activeToken = tokenRef.current;
        if (!activeToken) return;
        await Promise.all(unread.map((m) => markGmailMessageRead(activeToken, m.id)));
        await loadGoogleData(activeToken);
      },
    });
  }, [loadGoogleData]);

  const requestCreateEvent = useCallback(
    (evt: Omit<SecretaryEvent, 'id'>) => {
      setConfirmAction({
        id: `addevent-${Date.now()}`,
        title: 'Dodati događaj u Google Kalendar?',
        description: 'Novi termin će biti upisan u tvoj glavni Google Kalendar.',
        details: [
          { label: 'Naziv', value: evt.title },
          { label: 'Kada', value: `${evt.date} u ${evt.time}` },
          ...(evt.location ? [{ label: 'Lokacija', value: evt.location }] : []),
        ],
        confirmLabel: 'Zakaži',
        onConfirm: async () => {
          const activeToken = tokenRef.current;
          if (!activeToken) return;
          await createCalendarEvent(activeToken, {
            title: evt.title,
            date: evt.date,
            time: evt.time,
            location: evt.location,
          });
          await loadGoogleData(activeToken);
        },
      });
    },
    [loadGoogleData],
  );

  const requestDeleteEvent = useCallback(
    (evt: SecretaryEvent) => {
      setConfirmAction({
        id: `delevent-${Date.now()}`,
        title: 'Obrisati događaj iz Google Kalendara?',
        description: `Ova radnja će ukloniti termin iz tvog Google Kalendara.`,
        details: [
          { label: 'Naziv', value: evt.title },
          { label: 'Termin', value: `${evt.date} u ${evt.time}` },
        ],
        confirmLabel: 'Obriši',
        destructive: true,
        onConfirm: async () => {
          const activeToken = tokenRef.current;
          if (!activeToken) return;
          await deleteCalendarEvent(activeToken, evt.id);
          await loadGoogleData(activeToken);
        },
      });
    },
    [loadGoogleData],
  );

  const requestUpdateEvent = useCallback(
    (evt: SecretaryEvent, patch: { newTitle?: string; newDate?: string; newTime?: string }) => {
      setConfirmAction({
        id: `updateevent-${Date.now()}`,
        title: 'Izmijeniti događaj u Google Kalendaru?',
        description: 'Potvrdi izmjenu postojećeg termina u svom Google Kalendaru.',
        details: [
          { label: 'Događaj', value: evt.title },
          ...(patch.newTitle ? [{ label: 'Novi naziv', value: patch.newTitle }] : []),
          ...(patch.newDate || patch.newTime
            ? [{ label: 'Novi termin', value: `${patch.newDate ?? evt.date} ${patch.newTime ?? evt.time}` }]
            : []),
        ],
        confirmLabel: 'Sačuvaj izmjenu',
        onConfirm: async () => {
          const activeToken = tokenRef.current;
          if (!activeToken) return;
          await updateCalendarEvent(activeToken, evt.id, {
            title: patch.newTitle,
            date: patch.newDate,
            time: patch.newTime,
          });
          await loadGoogleData(activeToken);
        },
      });
    },
    [loadGoogleData],
  );

  // Unified memory, work-schedule & alarm handlers
  const handleUpdateMemory = useCallback((updated: MemoryItem) => {
    setMemories((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    setActiveMediaItem((prev) => (prev?.id === updated.id ? updated : prev));
    void saveMemoryItem(updated).catch(() => {});
  }, []);

  const handleDeleteMemoryRequest = useCallback(
    (item: MemoryItem) => {
      setConfirmAction({
        id: `delmem-${Date.now()}`,
        title: 'Obrisati iz memorije?',
        description: item.mediaId
          ? 'Ova radnja će trajno obrisati stavku i sačuvani originalni fajl iz memorije.'
          : 'Ova radnja će trajno obrisati zapamćenu informaciju.',
        details: [
          { label: 'Naslov', value: item.title },
          ...(item.mediaName ? [{ label: 'Fajl', value: item.mediaName }] : []),
        ],
        confirmLabel: 'Obriši',
        destructive: true,
        onConfirm: async () => {
          await deleteMemoryItem(item.id, item.mediaId);
          setMemories((prev) => prev.filter((m) => m.id !== item.id));
          setActiveMediaItem((prev) => (prev?.id === item.id ? null : prev));
          await refreshStorageUsage();
        },
      });
    },
    [refreshStorageUsage],
  );

  const handleOpenScheduleForShift = useCallback(
    (shift: Partial<WorkShiftEntry>, leadOverride?: AlarmLeadMinutes, memoryId?: string) => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const dateIso = shift.dateIso || formatLocalDateIso(tomorrow);
      const startTime = shift.startTime || '';
      const label = shift.label || 'Radna smjena';
      const dup =
        dateIso && startTime
          ? hasDuplicateCalendarEvent(workspaceRef.current.events, label, dateIso, startTime)
          : undefined;
      if (leadOverride) {
        setDefaultAlarmLeadMinutes(leadOverride);
        void saveAlarmSettings({ defaultLeadMinutes: leadOverride }).catch(() => {});
      }
      setPendingSchedule({
        shift: {
          dateIso,
          dayOfWeek: shift.dayOfWeek || getBosnianDayName(dateIso),
          startTime,
          endTime: shift.endTime,
          breakStart: shift.breakStart,
          breakEnd: shift.breakEnd,
          breakDurationMinutes: shift.breakDurationMinutes,
          label,
          location: shift.location,
          notes: shift.notes,
          uncertainFields: shift.uncertainFields,
        },
        memoryId,
        duplicateTitle: dup ? `${dup.title} (${dup.time})` : undefined,
      });
    },
    [],
  );

  const handleConfirmSchedule = useCallback(
    async (opts: {
      shift: WorkShiftEntry;
      addToCalendar: boolean;
      addBreakEvent: boolean;
      setAlarm: boolean;
      leadMinutes: AlarmLeadMinutes;
    }) => {
      setScheduleBusy(true);
      const messagesDone: string[] = [];
      try {
        const activeToken = tokenRef.current;
        const startTimeStr = opts.shift.startTime || '';
        if (opts.addToCalendar && activeToken && startTimeStr) {
          const dup = hasDuplicateCalendarEvent(
            workspaceRef.current.events,
            opts.shift.label || 'Radna smjena',
            opts.shift.dateIso,
            startTimeStr,
          );
          if (!dup) {
            await createCalendarEvent(activeToken, {
              title: opts.shift.label || 'Radna smjena',
              date: opts.shift.dateIso,
              time: startTimeStr,
              endTime: opts.shift.endTime,
              description: opts.shift.breakStart
                ? `Pauza: ${opts.shift.breakStart}${opts.shift.breakEnd ? `–${opts.shift.breakEnd}` : ''}`
                : undefined,
            });
            messagesDone.push('smjena dodana u Google Kalendar');
          } else {
            messagesDone.push('smjena već postoji u Kalendaru');
          }

          if (opts.addBreakEvent && opts.shift.breakStart) {
            const breakDup = hasDuplicateCalendarEvent(
              workspaceRef.current.events,
              'Pauza na poslu',
              opts.shift.dateIso,
              opts.shift.breakStart,
            );
            if (!breakDup) {
              await createCalendarEvent(activeToken, {
                title: 'Pauza na poslu',
                date: opts.shift.dateIso,
                time: opts.shift.breakStart,
                endTime: opts.shift.breakEnd,
                durationMinutes: opts.shift.breakDurationMinutes || 30,
              });
            }
          }
          await loadGoogleData(activeToken);
        }

        if (opts.setAlarm && startTimeStr) {
          const computed = computeAlarmTime(
            opts.shift.dateIso,
            startTimeStr,
            opts.leadMinutes,
          );
          if (computed) {
            const alarm: AlarmRecord = {
              id: `alarm-${Date.now()}`,
              title: 'Vrijeme za posao',
              dateIso: computed.alarmDateIso,
              time: computed.alarmTime,
              leadMinutes: opts.leadMinutes,
              shiftStartTime: startTimeStr,
              shiftTitle: opts.shift.label || 'Radna smjena',
              triggerAtMs: computed.triggerAtMs,
              enabled: true,
              triggered: false,
              linkedMemoryId: pendingSchedule?.memoryId,
              createdAt: new Date().toISOString(),
            };
            await saveAlarmRecord(alarm);
            setAlarms((prev) => [...prev, alarm].sort((a, b) => a.triggerAtMs - b.triggerAtMs));
            setDefaultAlarmLeadMinutes(opts.leadMinutes);
            await saveAlarmSettings({ defaultLeadMinutes: opts.leadMinutes });
            messagesDone.push(`alarm postavljen za ${computed.alarmTime}`);
          }
        }

        setPendingSchedule(null);
        if (messagesDone.length > 0) {
          const summary = `Urađeno: ${messagesDone.join(' i ')}.`;
          setCaption({ role: 'assistant', text: summary });
          clientRef.current?.notifyText(
            `[Potvrđen raspored] ${summary} Kratko i toplo potvrdi korisniku na bosanskom (ijekavica, 1 rečenica).`,
          );
        }
      } catch (err) {
        setGoogleError(
          err instanceof Error ? err.message : 'Nije moguće sačuvati smjenu ili alarm.',
        );
        setPendingSchedule(null);
      } finally {
        setScheduleBusy(false);
      }
    },
    [loadGoogleData, pendingSchedule?.memoryId],
  );

  const handleStopRinging = useCallback(() => {
    stopAlarmSound();
    setRingingAlarm(null);
  }, []);

  const handleSnoozeRinging = useCallback(() => {
    stopAlarmSound();
    if (!ringingAlarm) return;
    const snoozeMs = Date.now() + 10 * 60_000;
    const d = new Date(snoozeMs);
    const updated: AlarmRecord = {
      ...ringingAlarm,
      dateIso: formatLocalDateIso(d),
      time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
      triggerAtMs: snoozeMs,
      enabled: true,
      triggered: false,
    };
    setAlarms((prev) => prev.map((a) => (a.id === updated.id ? updated : a)).sort((a, b) => a.triggerAtMs - b.triggerAtMs));
    void saveAlarmRecord(updated).catch(() => {});
    setRingingAlarm(null);
    setCaption({ role: 'assistant', text: `Alarm odgođen za 10 minuta (${updated.time}).` });
  }, [ringingAlarm]);

  const handleChangeAlarmLead = useCallback((mins: AlarmLeadMinutes) => {
    setDefaultAlarmLeadMinutes(mins);
    void saveAlarmSettings({ defaultLeadMinutes: mins }).catch(() => {});
  }, []);

  const handleToggleAlarm = useCallback((id: string) => {
    const target = alarmsRef.current.find((a) => a.id === id);
    if (!target) return;
    const updated: AlarmRecord = { ...target, enabled: !target.enabled };
    setAlarms((prev) => prev.map((a) => (a.id === id ? updated : a)));
    void saveAlarmRecord(updated).catch(() => {});
  }, []);

  const handleDeleteAlarm = useCallback((id: string) => {
    const target = alarmsRef.current.find((a) => a.id === id);
    if (!target) return;
    setConfirmAction({
      id: `delalarm-${Date.now()}`,
      title: 'Obrisati alarm?',
      description: `Alarm "${target.title}" zakazan za ${target.dateIso} u ${target.time} bit će uklonjen.`,
      confirmLabel: 'Obriši',
      destructive: true,
      onConfirm: async () => {
        await deleteAlarmRecord(id);
        setAlarms((prev) => prev.filter((a) => a.id !== id));
      },
    });
  }, []);

  const handleRequestNotificationPermission = useCallback(async () => {
    const status = await requestAlarmNotificationPermission();
    setNotificationPermission(status);
  }, []);

  const handleAttachFile = useCallback(
    async (file: File) => {
      const mime = file.type || '';
      const lowerName = file.name.toLowerCase();
      const isImage = mime.startsWith('image/');
      const isVideo = mime.startsWith('video/');
      const isPdf = mime === 'application/pdf' || lowerName.endsWith('.pdf');

      if (!isImage && !isVideo && !isPdf) {
        setErrorMsg('Podržane su samo slike, videozapisi i PDF dokumenti.');
        return;
      }
      if (isImage && file.size > 12 * 1024 * 1024) {
        setErrorMsg('Slika je prevelika (maksimalno 12 MB).');
        return;
      }
      if (isPdf && file.size > 10 * 1024 * 1024) {
        setErrorMsg('PDF dokument je prevelik (maksimalno 10 MB).');
        return;
      }

      setErrorMsg(null);
      setIsAnalyzingMedia(true);
      setMediaStatusLabel(
        isImage
          ? 'Analiziram sliku i čitam tekst...'
          : isVideo
            ? 'Izdvajam kadrove i analiziram video...'
            : 'Čitam PDF dokument (OCR ako je skeniran)...',
      );

      try {
        let analysis: MultimodalAnalysisResult;
        if (isImage) {
          const compressed = await compressImageToJpegBase64(file);
          const res = await fetch('/api/memory/analyze-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              base64: compressed.base64,
              mimeType: compressed.mimeType,
              filename: file.name,
              personality: personalityRef.current,
            }),
          });
          const data = (await res.json()) as MultimodalAnalysisResult & { error?: string };
          if (!res.ok) throw new Error(data.error || 'Analiza slike nije uspjela.');
          analysis = data;
        } else if (isVideo) {
          const extracted = await extractVideoKeyframes(file, 6);
          const videoBase64 =
            file.size <= 5 * 1024 * 1024 ? await fileToBase64(file) : undefined;
          const res = await fetch('/api/memory/analyze-video', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: file.name,
              durationSec: extracted.durationSec,
              frames: extracted.frames,
              videoBase64,
              videoMimeType: file.type || 'video/mp4',
              personality: personalityRef.current,
            }),
          });
          const data = (await res.json()) as MultimodalAnalysisResult & { error?: string };
          if (!res.ok) throw new Error(data.error || 'Analiza videa nije uspjela.');
          analysis = data;
        } else {
          const base64 = await fileToBase64(file);
          const res = await fetch('/api/memory/analyze-pdf', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              base64,
              filename: file.name,
              personality: personalityRef.current,
            }),
          });
          const data = (await res.json()) as MultimodalAnalysisResult & { error?: string };
          if (!res.ok) throw new Error(data.error || 'Čitanje PDF-a nije uspjelo.');
          analysis = data;
        }

        const nowIso = new Date().toISOString();
        const mediaId = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const newItem: MemoryItem = {
          id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: analysis.category || (isPdf ? 'pdf_dokumenti' : isVideo ? 'videozapisi' : 'fotografije'),
          title: analysis.title || file.name,
          summary: analysis.summary || `Analiziran prilog: ${file.name}`,
          content: analysis.description || analysis.extractedText || analysis.summary || '',
          extractedText: analysis.extractedText || undefined,
          transcript: analysis.transcript || undefined,
          objectsAndDetails: analysis.objectsAndDetails || undefined,
          tags: analysis.tags || [],
          createdAt: nowIso,
          updatedAt: nowIso,
          dateIso: analysis.shifts?.[0]?.dateIso || formatLocalDateIso(new Date()),
          mediaId,
          mediaKind: isImage ? 'image' : isVideo ? 'video' : 'pdf',
          mediaMimeType: file.type || (isPdf ? 'application/pdf' : isVideo ? 'video/mp4' : 'image/jpeg'),
          mediaName: file.name,
          mediaSize: file.size,
          shifts: analysis.shifts && analysis.shifts.length > 0 ? analysis.shifts : undefined,
          source: 'upload',
        };

        await saveMemoryItem(newItem, file);
        setMemories((prev) => [newItem, ...prev]);
        await refreshStorageUsage();
        setActiveTab('biljeske');

        const reply = analysis.spokenReply || `Sačuvala sam "${newItem.title}" u trajnu memoriju.`;
        setCaption({ role: 'assistant', text: reply });
        clientRef.current?.notifyText(
          `[Prilog analiziran i sačuvan u trajnu memoriju]\nNaslov: ${newItem.title}\nTip: ${newItem.mediaKind}\nSažetak: ${newItem.summary}\n${reply}\nPročitaj korisniku ovaj odgovor prirodno i toplo na bosanskom (ijekavica, najviše 2–3 rečenice). Ako je prepoznat raspored rada sa nečitljivim podacima, napomeni šta treba provjeriti.`,
        );

        if (analysis.isWorkSchedule && analysis.shifts && analysis.shifts.length > 0) {
          handleOpenScheduleForShift(analysis.shifts[0], undefined, newItem.id);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Obrada priloga nije uspjela.');
      } finally {
        setIsAnalyzingMedia(false);
        setMediaStatusLabel('');
      }
    },
    [handleOpenScheduleForShift, refreshStorageUsage],
  );

  const requestSaveGmailDraft = useCallback(
    (msg: SecretaryMessage, draftText: string) => {
      setConfirmAction({
        id: `draft-${Date.now()}`,
        title: 'Spremiti nacrt odgovora u Gmail?',
        description: 'Nacrt će biti spremljen u tvoje Gmail nacrte (neće biti poslan).',
        details: [
          { label: 'Primalac', value: `${msg.sender} (${msg.senderEmail ?? 'nepoznato'})` },
          { label: 'Naslov', value: `Re: ${msg.subject}` },
          { label: 'Tekst', value: draftText },
        ],
        confirmLabel: 'Spremi nacrt',
        onConfirm: async () => {
          const activeToken = tokenRef.current;
          if (!activeToken) return;
          await createGmailDraft(activeToken, msg, draftText);
        },
      });
    },
    [],
  );

  // Integrated Browser & Web Assistant handlers
  const pushBrowserHistory = useCallback((entry: BrowserHistoryEntry) => {
    setBrowserState((prev) => {
      const nextSaved = [entry, ...prev.savedHistory.filter((x) => x.url !== entry.url)].slice(
        0,
        40,
      );
      try {
        localStorage.setItem(LOCAL_BROWSER_HISTORY_KEY, JSON.stringify(nextSaved));
      } catch {
        // ignore
      }
      return { ...prev, savedHistory: nextSaved };
    });
  }, []);

  const handleBrowserNavigate = useCallback(
    async (
      rawInput: string,
      preferredMode: 'auto' | 'page' | 'search' | 'agent' | 'play_search' = 'auto',
      optionsOrSkip?:
        | boolean
        | { target?: 'play_store' | 'google' | 'site'; baseUrl?: string; skipStackPush?: boolean },
    ) => {
      const trimmed = rawInput.trim();
      if (!trimmed) return;

      const opts =
        typeof optionsOrSkip === 'boolean'
          ? { skipStackPush: optionsOrSkip }
          : (optionsOrSkip ?? {});
      const skipStackPush = Boolean(opts.skipStackPush);

      const resolvedMode: 'page' | 'search' | 'agent' | 'play_search' =
        preferredMode === 'auto'
          ? isLikelyUrl(trimmed)
            ? 'page'
            : 'search'
          : preferredMode;

      const pushNavEntry = (prev: BrowserState, entry: BrowserNavEntry) => {
        if (skipStackPush) {
          return { historyStack: prev.historyStack, historyIndex: prev.historyIndex };
        }
        const baseStack = prev.historyStack.slice(0, prev.historyIndex + 1);
        const nextStack = [...baseStack, entry].slice(-40);
        return { historyStack: nextStack, historyIndex: nextStack.length - 1 };
      };

      if (resolvedMode === 'play_search') {
        const target = opts.target ?? 'play_store';
        const baseUrl = opts.baseUrl ?? browserRef.current.page?.finalUrl;
        setBrowserState((prev) => {
          const nav = pushNavEntry(prev, {
            input: trimmed,
            mode: 'play_search',
            target,
            baseUrl,
          });
          return {
            ...prev,
            open: true,
            mode: 'reader',
            address: trimmed,
            loading: true,
            error: null,
            analysis: null,
            ...nav,
          };
        });
        try {
          const res = await fetch('/api/web/site-search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: trimmed, target, currentUrl: baseUrl }),
          });
          const data = (await res.json()) as WebPageSnapshot & { error?: string };
          if (!res.ok) throw new Error(data.error || 'Pretraga na stranici nije uspjela.');
          setBrowserState((prev) => ({
            ...prev,
            loading: false,
            page: data,
            address: data.finalUrl || trimmed,
            error: null,
          }));
          clientRef.current?.syncBrowserPage(data);
          pushBrowserHistory({
            url: data.finalUrl || trimmed,
            title: data.title || trimmed,
            kind: 'play_search',
            timestamp: getCurrentTimeShort(),
          });
        } catch (err) {
          setBrowserState((prev) => ({
            ...prev,
            loading: false,
            error: err instanceof Error ? err.message : 'Pretraga na stranici nije uspjela.',
          }));
        }
        return;
      }

      if (resolvedMode === 'page') {
        const targetUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        setBrowserState((prev) => {
          const nav = pushNavEntry(prev, { input: targetUrl, mode: 'page' });
          return {
            ...prev,
            open: true,
            mode: 'reader',
            address: targetUrl,
            loading: true,
            error: null,
            analysis: null,
            ...nav,
          };
        });

        try {
          const res = await fetch('/api/web/fetch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: targetUrl, chunkIndex: 0 }),
          });
          const data = (await res.json()) as WebPageSnapshot & { error?: string };
          if (!res.ok) throw new Error(data.error || 'Stranica nije mogla biti učitana.');
          setBrowserState((prev) => ({
            ...prev,
            loading: false,
            page: data,
            address: data.finalUrl || targetUrl,
            error: null,
          }));
          clientRef.current?.syncBrowserPage(data);
          pushBrowserHistory({
            url: data.finalUrl || targetUrl,
            title: data.title || targetUrl,
            kind: data.isPdf ? 'pdf' : 'page',
            timestamp: getCurrentTimeShort(),
          });
        } catch (err) {
          setBrowserState((prev) => ({
            ...prev,
            loading: false,
            error: err instanceof Error ? err.message : 'Stranica se nije mogla otvoriti.',
          }));
        }
        return;
      }

      // Web search or multi-step AI agent
      setBrowserState((prev) => {
        const nav = pushNavEntry(prev, {
          input: trimmed,
          mode: resolvedMode === 'agent' ? 'agent' : 'search',
        });
        return {
          ...prev,
          open: true,
          mode: 'agent',
          address: trimmed,
          loading: true,
          error: null,
          ...nav,
        };
      });
      try {
        const endpoint = resolvedMode === 'agent' ? '/api/web/agent' : '/api/web/search';
        const payload =
          resolvedMode === 'agent'
            ? {
                task: trimmed,
                previousContext: browserRef.current.agentResult?.answer,
                personality: personalityRef.current,
              }
            : { query: trimmed, personality: personalityRef.current };
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as WebAgentResult & { error?: string };
        if (!res.ok) throw new Error(data.error || 'Pretraživanje nije uspjelo.');
        setBrowserState((prev) => ({
          ...prev,
          loading: false,
          agentResult: data,
          error: null,
        }));
        pushBrowserHistory({
          url: trimmed,
          title: trimmed,
          kind: resolvedMode === 'agent' ? 'agent' : 'search',
          timestamp: getCurrentTimeShort(),
        });
      } catch (err) {
        setBrowserState((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : 'Pretraživanje trenutno nije dostupno.',
        }));
      }
    },
    [pushBrowserHistory],
  );

  const handleLoadBrowserChunk = useCallback(async (chunkIndex: number) => {
    const currPage = browserRef.current.page;
    if (!currPage) return;
    setBrowserState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const res = await fetch('/api/web/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: currPage.finalUrl, chunkIndex }),
      });
      const data = (await res.json()) as WebPageSnapshot & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Učitavanje dijela stranice nije uspjelo.');
      setBrowserState((prev) => ({
        ...prev,
        loading: false,
        page: data,
        error: null,
      }));
      clientRef.current?.syncBrowserPage(data);
    } catch (err) {
      setBrowserState((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Nije moguće učitati sljedeći dio stranice.',
      }));
    }
  }, []);

  const handleBrowserBack = useCallback(() => {
    const curr = browserRef.current;
    if (curr.historyIndex <= 0) return;
    const targetIdx = curr.historyIndex - 1;
    const entry = curr.historyStack[targetIdx];
    setBrowserState((prev) => ({ ...prev, historyIndex: targetIdx }));
    if (entry) {
      void handleBrowserNavigate(entry.input, entry.mode, {
        target: entry.target,
        baseUrl: entry.baseUrl,
        skipStackPush: true,
      });
    }
  }, [handleBrowserNavigate]);

  const handleBrowserForward = useCallback(() => {
    const curr = browserRef.current;
    if (curr.historyIndex >= curr.historyStack.length - 1) return;
    const targetIdx = curr.historyIndex + 1;
    const entry = curr.historyStack[targetIdx];
    setBrowserState((prev) => ({ ...prev, historyIndex: targetIdx }));
    if (entry) {
      void handleBrowserNavigate(entry.input, entry.mode, {
        target: entry.target,
        baseUrl: entry.baseUrl,
        skipStackPush: true,
      });
    }
  }, [handleBrowserNavigate]);

  const handleBrowserReload = useCallback(() => {
    const curr = browserRef.current;
    const activeEntry = curr.historyStack[curr.historyIndex];
    if (activeEntry) {
      void handleBrowserNavigate(activeEntry.input, activeEntry.mode, {
        target: activeEntry.target,
        baseUrl: activeEntry.baseUrl,
        skipStackPush: true,
      });
      return;
    }
    if (!curr.address) return;
    void handleBrowserNavigate(curr.address, curr.mode === 'agent' ? 'search' : 'page', {
      skipStackPush: true,
    });
  }, [handleBrowserNavigate]);

  const handleAnalyzeCurrentPage = useCallback(async (question?: string) => {
    const page = browserRef.current.page;
    if (!page) return;
    setBrowserState((prev) => ({ ...prev, analyzing: true, error: null }));
    try {
      const res = await fetch('/api/email/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'page',
          title: `${page.title} (${page.finalUrl})`,
          content: page.text,
          question,
          links: page.links.map((l) => l.url),
          personality: personalityRef.current,
        }),
      });
      const data = (await res.json()) as { analysis?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Analiza stranice nije uspjela.');
      setBrowserState((prev) => ({ ...prev, analyzing: false, analysis: data.analysis ?? null }));
    } catch (err) {
      setBrowserState((prev) => ({
        ...prev,
        analyzing: false,
        error: err instanceof Error ? err.message : 'Analiza nije uspjela.',
      }));
    }
  }, []);

  const handleSearchGmail = useCallback(
    async (query: string) => {
      const activeToken = tokenRef.current;
      if (!activeToken) return;
      setIsSearchingGmail(true);
      setGoogleError(null);
      try {
        const results = await searchGmailMessages(activeToken, query, 20);
        updateWorkspace((prev) => ({ ...prev, messages: results }));
      } catch (err) {
        if (err instanceof GoogleApiError && err.status === 401) {
          clearAccessToken();
          setToken(null);
          setGoogleError('Osvježite vezu s Google računom za pretragu Gmail-a.');
        } else {
          setGoogleError(err instanceof Error ? err.message : 'Pretraga Gmail-a nije uspjela.');
        }
      } finally {
        setIsSearchingGmail(false);
      }
    },
    [updateWorkspace],
  );

  const handleAnalyzeMessage = useCallback(async (msg: SecretaryMessage) => {
    setBrowserState((prev) => ({
      ...prev,
      open: true,
      mode: 'reader',
      loading: true,
      error: null,
      address: msg.subject,
      analysis: null,
    }));
    try {
      let threadContent = msg.body;
      const activeToken = tokenRef.current;
      if (activeToken && msg.threadId) {
        try {
          const threadMsgs = await fetchGmailThreadMessages(activeToken, msg.threadId);
          if (threadMsgs.length > 1) {
            threadContent = threadMsgs
              .map((tm) => `[${tm.sender} · ${tm.timestamp}]: ${tm.body}`)
              .join('\n\n---\n\n');
          }
        } catch {
          // fallback to single message body
        }
      }
      const res = await fetch('/api/email/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'email',
          sender: `${msg.sender} (${msg.senderEmail ?? ''})`,
          title: msg.subject,
          content: threadContent,
          links: (msg.links ?? []).map((l) => l.url),
          personality: personalityRef.current,
        }),
      });
      const data = (await res.json()) as { analysis?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Analiza poruke nije uspjela.');
      const snapshot: WebPageSnapshot = {
        url: `email:${msg.id}`,
        finalUrl: `E-mail · ${msg.sender}`,
        title: msg.subject,
        contentType: 'text/plain',
        isPdf: false,
        text: threadContent,
        headings: [msg.subject],
        links: msg.links ?? [],
        fetchedAt: getCurrentTimeShort(),
      };
      setBrowserState((prev) => ({
        ...prev,
        loading: false,
        page: snapshot,
        analysis: data.analysis ?? null,
      }));
      clientRef.current?.syncBrowserPage(snapshot);
    } catch (err) {
      setBrowserState((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Analiza poruke nije uspjela.',
      }));
    }
  }, []);

  const handleOpenAttachment = useCallback(
    async (msg: SecretaryMessage, att: SecretaryAttachment) => {
      const activeToken = tokenRef.current;
      if (!activeToken) return;
      setBrowserState((prev) => ({
        ...prev,
        open: true,
        mode: 'reader',
        loading: true,
        error: null,
        address: att.filename,
        analysis: null,
      }));
      try {
        const base64 = await fetchGmailAttachmentBase64(activeToken, msg.id, att.attachmentId);
        if (att.isPdf) {
          const res = await fetch('/api/email/analyze-pdf', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ base64, filename: att.filename }),
          });
          const data = (await res.json()) as { text?: string; summary?: string; error?: string };
          if (!res.ok) throw new Error(data.error || 'Čitanje PDF priloga nije uspjelo.');
          const snapshot: WebPageSnapshot = {
            url: `attachment:${att.attachmentId}`,
            finalUrl: `Prilog · ${msg.sender} · ${att.filename}`,
            title: att.filename,
            contentType: 'application/pdf',
            isPdf: true,
            text: data.text ?? '',
            summary: data.summary,
            headings: [att.filename],
            links: [],
            fetchedAt: getCurrentTimeShort(),
          };
          setBrowserState((prev) => ({ ...prev, loading: false, page: snapshot }));
          clientRef.current?.syncBrowserPage(snapshot);
        } else {
          setBrowserState((prev) => ({
            ...prev,
            loading: false,
            page: {
              url: `attachment:${att.attachmentId}`,
              finalUrl: `Prilog · ${att.filename}`,
              title: att.filename,
              contentType: att.mimeType,
              isPdf: false,
              text: `Prilog "${att.filename}" (${att.mimeType}, ${Math.round(att.size / 1024)} KB) je preuzet. Trenutno je podržano automatsko čitanje teksta za PDF dokumente.`,
              headings: [att.filename],
              links: [],
              fetchedAt: getCurrentTimeShort(),
            },
          }));
        }
      } catch (err) {
        setBrowserState((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : 'Prilog nije mogao biti otvoren.',
        }));
      }
    },
    [],
  );

  const handleGenerateDraft = useCallback(async (msg: SecretaryMessage): Promise<string | null> => {
    try {
      const res = await fetch('/api/email/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'draft',
          sender: msg.sender,
          title: msg.subject,
          content: msg.body,
          personality: personalityRef.current,
        }),
      });
      const data = (await res.json()) as { analysis?: string };
      return res.ok && data.analysis ? data.analysis : null;
    } catch {
      return null;
    }
  }, []);

  const handlePendingVoiceAction = useCallback(
    (action: PendingVoiceGoogleAction) => {
      if (action.kind === 'reply_email') {
        const target = workspaceRef.current.messages.find((m) => m.id === action.messageId);
        if (target) requestGoogleReply(target, action.replyText);
      } else if (action.kind === 'draft_email') {
        const target = workspaceRef.current.messages.find((m) => m.id === action.messageId);
        if (target) requestSaveGmailDraft(target, action.draftText);
      } else if (action.kind === 'mark_read_all') {
        requestMarkAllRead();
      } else if (action.kind === 'add_calendar_event') {
        requestCreateEvent({
          title: action.title,
          date: action.date,
          time: action.time,
          location: action.location,
          source: 'calendar',
        });
      } else if (action.kind === 'delete_calendar_event') {
        const target = workspaceRef.current.events.find((e) => e.id === action.eventId);
        if (target) requestDeleteEvent(target);
      } else if (action.kind === 'update_calendar_event') {
        const target = workspaceRef.current.events.find((e) => e.id === action.eventId);
        if (target) {
          requestUpdateEvent(target, {
            newTitle: action.newTitle,
            newDate: action.newDate,
            newTime: action.newTime,
          });
        }
      }
    },
    [
      requestCreateEvent,
      requestDeleteEvent,
      requestGoogleReply,
      requestMarkAllRead,
      requestSaveGmailDraft,
      requestUpdateEvent,
    ],
  );

  const handleConfirmExecute = useCallback(async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      await confirmAction.onConfirm();
      setConfirmAction(null);
    } catch (err) {
      if (err instanceof GoogleApiError && err.status === 401) {
        clearAccessToken();
        setToken(null);
        setNeedsAuth(true);
        setAuthNotice('Sesija je istekla. Prijavite se ponovo.');
      } else {
        setGoogleError(err instanceof Error ? err.message : 'Akcija nije uspjela.');
      }
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  }, [confirmAction]);

  const getAudioLevels = useCallback((): AudioLevels => {
    return clientRef.current ? clientRef.current.getAudioLevels() : EMPTY_LEVELS;
  }, []);

  const ensureClient = useCallback(() => {
    if (!clientRef.current) {
      clientRef.current = new LiveVoiceClient({
        onPhaseChange: (nextPhase) => {
          setPhase(nextPhase);
          if (nextPhase !== 'error') setErrorMsg(null);
        },
        onWorkspaceUpdate: (nextWorkspace, focusTab) => {
          setWorkspace(nextWorkspace);
          if (focusTab) setActiveTab(focusTab);
        },
        onUnoUpdate: (nextUno, focusTab) => {
          setUnoGame(nextUno);
          if (focusTab) setActiveTab('uno');
        },
        onZandariUpdate: (nextZ, focusTab) => {
          if (zandariMoveLockRef.current) return;
          zandariRef.current = nextZ;
          setZandariGame(nextZ);
          if (focusTab) setActiveTab('zandari');
        },
        onPendingGoogleAction: (action) => {
          handlePendingVoiceAction(action);
        },
        onBrowserPage: (page, openOverlay) => {
          setBrowserState((prev) => {
            const targetUrl = page.finalUrl || page.url;
            const currentEntry = prev.historyStack[prev.historyIndex];
            const isSamePageChunk = currentEntry?.mode === 'page' && currentEntry.input === targetUrl;
            const nextStack = isSamePageChunk
              ? prev.historyStack
              : [
                  ...prev.historyStack.slice(0, prev.historyIndex + 1),
                  { input: targetUrl, mode: 'page' as const },
                ].slice(-40);
            return {
              ...prev,
              open: openOverlay ? true : prev.open,
              mode: 'reader',
              address: targetUrl,
              page,
              loading: false,
              error: null,
              analysis: null,
              historyStack: nextStack,
              historyIndex: nextStack.length - 1,
            };
          });
          pushBrowserHistory({
            url: page.finalUrl || page.url,
            title: page.title || page.url,
            kind: page.isPdf ? 'pdf' : 'page',
            timestamp: getCurrentTimeShort(),
          });
        },
        onBrowserAgent: (result, openOverlay) => {
          setBrowserState((prev) => {
            const nextStack = [
              ...prev.historyStack.slice(0, prev.historyIndex + 1),
              { input: result.query, mode: 'agent' as const },
            ].slice(-40);
            return {
              ...prev,
              open: openOverlay ? true : prev.open,
              mode: 'agent',
              address: result.query,
              agentResult: result,
              loading: false,
              error: null,
              historyStack: nextStack,
              historyIndex: nextStack.length - 1,
            };
          });
          pushBrowserHistory({
            url: result.query,
            title: result.query,
            kind: 'agent',
            timestamp: getCurrentTimeShort(),
          });
        },
        onBrowserControl: (action, query) => {
          if (action === 'close') {
            setBrowserState((prev) => ({ ...prev, open: false, error: null }));
          } else if (action === 'open') {
            setBrowserState((prev) => ({ ...prev, open: true }));
          } else if (action === 'back') {
            handleBrowserBack();
          } else if (action === 'forward') {
            handleBrowserForward();
          } else if (action === 'reload') {
            handleBrowserReload();
          } else if (
            action === 'scroll_down' ||
            action === 'scroll_up' ||
            action === 'scroll_top' ||
            action === 'scroll_bottom' ||
            action === 'find_in_page'
          ) {
            setBrowserState((prev) => ({
              ...prev,
              open: true,
              mode: 'reader',
              scrollSignal: { id: Date.now(), action, query },
            }));
          }
        },
        onSearchGmailRequest: (query) => {
          void handleSearchGmail(query);
        },
        onMemorySave: (item) => {
          setMemories((prev) => [item, ...prev.filter((m) => m.id !== item.id)]);
          void saveMemoryItem(item).then(() => refreshStorageUsage()).catch(() => {});
        },
        onMemoryOpen: (memoryId) => {
          const found = memoriesRef.current.find((m) => m.id === memoryId);
          if (found) setActiveMediaItem(found);
        },
        onScheduleRequest: (shift, leadMinutes) => {
          handleOpenScheduleForShift(shift, leadMinutes);
        },
        onAlarmRequest: (alarmInput) => {
          setConfirmAction({
            id: `addalarm-${Date.now()}`,
            title: 'Postaviti alarm?',
            description: 'Amina želi postaviti novi trajni alarm u aplikaciji.',
            details: [
              { label: 'Naziv', value: alarmInput.title },
              { label: 'Kada', value: `${alarmInput.dateIso} u ${alarmInput.time}` },
            ],
            confirmLabel: 'Postavi alarm',
            onConfirm: async () => {
              const alarm: AlarmRecord = {
                ...alarmInput,
                id: `alarm-${Date.now()}`,
                enabled: true,
                triggered: false,
                createdAt: new Date().toISOString(),
              };
              await saveAlarmRecord(alarm);
              setAlarms((prev) => [...prev, alarm].sort((a, b) => a.triggerAtMs - b.triggerAtMs));
            },
          });
        },
        onAlarmDelete: (alarmId) => {
          const target = alarmsRef.current.find((a) => a.id === alarmId);
          if (!target) return;
          void deleteAlarmRecord(alarmId).catch(() => {});
          setAlarms((prev) => prev.filter((a) => a.id !== alarmId));
        },
        onClientToolRequest: (requestId, tool, args) => {
          void (async () => {
            try {
              if (tool === 'get_time') {
                clientRef.current?.sendClientToolResult(requestId, {
                  ok: true,
                  ...getExactLocalClockInfo(),
                });
                return;
              }
              if (tool === 'get_location') {
                const fresh = await requestFreshLocation();
                setLocationSnapshot(fresh);
                setLocationError(null);
                clientRef.current?.syncLocation(fresh, weatherRef.current);
                clientRef.current?.sendClientToolResult(requestId, {
                  ok: true,
                  city: fresh.city,
                  region: fresh.region,
                  country: fresh.country,
                  displayName: fresh.displayName,
                  latitude: fresh.latitude,
                  longitude: fresh.longitude,
                  accuracyMeters: fresh.accuracyMeters,
                });
                return;
              }
              if (tool === 'get_weather') {
                const cached = locationRef.current;
                const loc =
                  cached && Date.now() - cached.fetchedAtMs < 180_000
                    ? cached
                    : await requestFreshLocation();
                if (loc !== cached) {
                  setLocationSnapshot(loc);
                  setLocationError(null);
                }
                const w = await fetchWeatherForCoords(loc.latitude, loc.longitude, loc.displayName);
                setWeatherSnapshot(w);
                clientRef.current?.syncLocation(loc, w);
                clientRef.current?.sendClientToolResult(requestId, { ok: true, ...w });
                return;
              }
              if (tool === 'get_distance') {
                const destination = String(args.destination ?? '').trim();
                const cached = locationRef.current;
                const loc =
                  cached && Date.now() - cached.fetchedAtMs < 180_000
                    ? cached
                    : await requestFreshLocation();
                if (loc !== cached) {
                  setLocationSnapshot(loc);
                  setLocationError(null);
                }
                const dist = await fetchDistanceToPlace(loc.latitude, loc.longitude, destination);
                clientRef.current?.syncLocation(loc, weatherRef.current);
                clientRef.current?.sendClientToolResult(requestId, {
                  ok: true,
                  fromLocation: loc.displayName,
                  ...dist,
                });
                return;
              }
              if (tool === 'open_android_app') {
                const appQuery = String(args.appQuery ?? '').trim();
                const packageName =
                  typeof args.packageName === 'string' ? args.packageName.trim() : undefined;
                const intentAction =
                  typeof args.intentAction === 'string' ? args.intentAction.trim() : undefined;
                const launchRes = requestOpenAndroidApp({
                  query: appQuery,
                  packageName,
                  intentAction,
                  onBeforeExternalLaunch: (appLabel) => {
                    saveBackgroundResumeState({
                      activeTab: activeTabRef.current,
                      browserOpen: browserRef.current.open,
                      browserAddress: browserRef.current.address,
                      lastRequestedApp: appLabel,
                    });
                    void summarizeCallRef.current(false);
                  },
                });
                if (!launchRes.ok) {
                  setAndroidLaunchNotice(launchRes);
                } else {
                  setAndroidLaunchNotice(null);
                }
                clientRef.current?.sendClientToolResult(requestId, launchRes);
                return;
              }
              if (tool === 'list_installed_apps') {
                const { mode, apps } = getInstalledAndroidApps();
                const q = String(args.searchQuery ?? '').trim().toLowerCase();
                const filtered = q
                  ? apps.filter(
                      (a) =>
                        a.label.toLowerCase().includes(q) ||
                        a.packageName.toLowerCase().includes(q),
                    )
                  : apps;
                clientRef.current?.sendClientToolResult(requestId, {
                  ok: mode === 'native_android',
                  mode,
                  totalInstalled: apps.length,
                  apps: filtered.slice(0, 40),
                  message:
                    mode === 'native_android'
                      ? `Pronašla sam ${filtered.length} instaliranih aplikacija.`
                      : 'Web/PWA verzija nema pristup Android PackageManager-u i ne može provjeriti instalirane aplikacije na telefonu.',
                });
                return;
              }
              clientRef.current?.sendClientToolResult(requestId, {
                ok: false,
                error: 'Nepoznat zahtjev uređaja.',
              });
            } catch (err) {
              const msg =
                err instanceof Error ? err.message : 'Pristup lokaciji ili vremenu trenutno nije dostupan.';
              setLocationError(msg);
              clientRef.current?.sendClientToolResult(requestId, { ok: false, error: msg });
            }
          })();
        },
        onTranscript: (role, text) => {
          const clean = text.trim();
          if (clean) {
            const buf = callTranscriptRef.current;
            const last = buf[buf.length - 1];
            if (last && last.role === role && last.text.length < 350) {
              last.text = `${last.text} ${clean}`.trim();
            } else {
              buf.push({ role, text: clean });
              if (buf.length > 40) buf.shift();
            }
          }
          setCaption((prev) => {
            if (prev && prev.role === role && prev.text.length < 95) {
              return { role, text: (prev.text + ' ' + text).trim().slice(-140) };
            }
            return { role, text: text.trim().slice(-140) };
          });
        },
        onToolLabel: (label, active) => setToolLabel(active ? label : ''),
        onError: (msg) => setErrorMsg(msg),
        onDisconnected: () => {
          setToolLabel('');
          setMuted(false);
          void summarizeCallRef.current(true);
        },
      });
    }
    return clientRef.current;
  }, [
    handleBrowserBack,
    handleOpenScheduleForShift,
    handlePendingVoiceAction,
    handleSearchGmail,
    pushBrowserHistory,
    refreshStorageUsage,
  ]);

  const handleSavePersonality = useCallback((next: PersonalitySettings) => {
    personalityDirtyRef.current = true;
    setPersonality(next);
    void savePersonalitySettings(next).catch(() => {});
    clientRef.current?.syncPersonality(next);
  }, []);

  const handleCheckLocation = useCallback(async () => {
    setLocationLoading(true);
    setLocationError(null);
    try {
      const fresh = await requestFreshLocation();
      setLocationSnapshot(fresh);
      const w = await fetchWeatherForCoords(fresh.latitude, fresh.longitude, fresh.displayName).catch(
        () => null,
      );
      if (w) setWeatherSnapshot(w);
      clientRef.current?.syncLocation(fresh, w);
    } catch (err) {
      setLocationError(
        err instanceof Error ? err.message : 'Lokacija trenutno nije dostupna.',
      );
    } finally {
      setLocationLoading(false);
    }
  }, []);

  const handleClearConversationMemories = useCallback(() => {
    setConfirmAction({
      id: `clearconv-${Date.now()}`,
      title: 'Očistiti memoriju razgovora?',
      description:
        'Obrisat će se sačuvani sažeci i bilješke iz ranijih razgovora. Tvoje originalne slike, videi i PDF dokumenti ostaju sačuvani.',
      confirmLabel: 'Očisti memoriju',
      destructive: true,
      onConfirm: async () => {
        const deletedIds = await clearConversationMemories();
        if (deletedIds.length > 0) {
          const idSet = new Set(deletedIds);
          setMemories((prev) => prev.filter((m) => !idSet.has(m.id)));
          await refreshStorageUsage();
        }
      },
    });
  }, [refreshStorageUsage]);

  const handleSummarizeFinishedCall = useCallback(async (clearAfter = true) => {
    const turns = [...callTranscriptRef.current];
    const userTurnCount = turns.filter((t) => t.role === 'user').length;
    const alreadySummarized = turns.length <= lastSummarizedTurnCountRef.current;
    if (clearAfter) {
      callTranscriptRef.current = [];
      lastSummarizedTurnCountRef.current = 0;
    }
    if (userTurnCount < 2 || alreadySummarized) return;
    if (!clearAfter) {
      lastSummarizedTurnCountRef.current = turns.length;
    }
    try {
      const res = await fetch('/api/memory/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turns }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: MemoryItem[] };
      if (!Array.isArray(data.items) || data.items.length === 0) return;
      for (const item of data.items) {
        await saveMemoryItem(item).catch(() => {});
      }
      setMemories((prev) => [...data.items!, ...prev]);
      await refreshStorageUsage();
    } catch {
      // silent fallback
    }
  }, [refreshStorageUsage]);

  useEffect(() => {
    summarizeCallRef.current = handleSummarizeFinishedCall;
  }, [handleSummarizeFinishedCall]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        saveBackgroundResumeState({
          activeTab: activeTabRef.current,
          browserOpen: browserRef.current.open,
          browserAddress: browserRef.current.address,
        });
        void summarizeCallRef.current(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const handleToggleCall = useCallback(async () => {
    const client = ensureClient();
    if (isCallActive) {
      client.stop();
      setMuted(false);
      setCaption(null);
      void handleSummarizeFinishedCall(true);
      return;
    }
    callTranscriptRef.current = [];
    lastSummarizedTurnCountRef.current = 0;
    setErrorMsg(null);
    setCaption(null);
    setMuted(false);
    client.syncMemory(memoriesRef.current, alarmsRef.current, alarmLeadRef.current);
    client.syncPersonality(personalityRef.current);
    if (locationRef.current || weatherRef.current) {
      client.syncLocation(locationRef.current, weatherRef.current);
    }
    client.syncZandari(zandariRef.current);
    client.syncActiveTab(activeTab);
    await client.start(workspaceRef.current, unoRef.current, Boolean(tokenRef.current));
  }, [activeTab, ensureClient, handleSummarizeFinishedCall, isCallActive]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      clientRef.current?.setMuted(next);
      return next;
    });
  }, []);

  // Gmail & local workspace UI handlers
  const handleMarkSingleRead = useCallback(
    (msg: SecretaryMessage) => {
      const activeToken = tokenRef.current;
      if (!activeToken) return;
      void markGmailMessageRead(activeToken, msg.id)
        .then(() =>
          updateWorkspace((prev) => ({
            ...prev,
            messages: prev.messages.map((m) => (m.id === msg.id ? { ...m, unread: false } : m)),
          })),
        )
        .catch(() => setGoogleError('Nije moguće označiti poruku kao pročitanu.'));
    },
    [updateWorkspace],
  );

  const handleDeleteMessage = useCallback(
    (msg: SecretaryMessage) => {
      setConfirmAction({
        id: `trash-${Date.now()}`,
        title: 'Premjestiti poruku u smeće?',
        description: 'E-poruka će biti premještena u Gmail smeće.',
        details: [
          { label: 'Od', value: msg.sender },
          { label: 'Naslov', value: msg.subject },
        ],
        confirmLabel: 'U smeće',
        destructive: true,
        onConfirm: async () => {
          const activeToken = tokenRef.current;
          if (!activeToken) return;
          await trashGmailMessage(activeToken, msg.id);
          await loadGoogleData(activeToken);
        },
      });
    },
    [loadGoogleData],
  );

  const handleAddTask = useCallback(
    (title: string) => {
      updateWorkspace((prev) => ({
        ...prev,
        tasks: [
          {
            id: `task-${Date.now()}`,
            title,
            priority: 'srednji',
            done: false,
            due: 'Danas',
          },
          ...prev.tasks,
        ],
      }));
    },
    [updateWorkspace],
  );

  const handleToggleTask = useCallback(
    (id: string) => {
      updateWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
      }));
    },
    [updateWorkspace],
  );

  const handleDeleteTask = useCallback(
    (id: string) => {
      updateWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
      }));
    },
    [updateWorkspace],
  );

  const handleAddNote = useCallback(
    (note: Omit<SecretaryNote, 'id' | 'updatedAt'>) => {
      updateWorkspace((prev) => ({
        ...prev,
        notes: [
          { ...note, id: `note-${Date.now()}`, updatedAt: getCurrentTimeShort() },
          ...prev.notes,
        ],
      }));
    },
    [updateWorkspace],
  );

  const handleDeleteNote = useCallback(
    (id: string) => {
      updateWorkspace((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== id),
      }));
    },
    [updateWorkspace],
  );

  // Classic touch/click UNO handlers
  const handleUnoStart = useCallback(() => {
    const next = startNewUnoGame(unoRef.current);
    updateUno(next);
  }, [updateUno]);

  const handleUnoPlayCard = useCallback(
    (cardId: string) => {
      const res = applyPlayCard(unoRef.current, 'player', cardId);
      if (res.ok) updateUno(res.nextState);
    },
    [updateUno],
  );

  const handleUnoChooseWildColor = useCallback(
    (color: UnoColor) => {
      const current = unoRef.current;
      if (!current.pendingWildCardId) return;
      const res = applyPlayCard(current, 'player', current.pendingWildCardId, color);
      if (res.ok) updateUno(res.nextState);
    },
    [updateUno],
  );

  const handleUnoDraw = useCallback(() => {
    const res = applyDrawCard(unoRef.current, 'player');
    if (res.drawnCard) updateUno(res.nextState);
  }, [updateUno]);

  const handleUnoPass = useCallback(() => {
    updateUno(applyPassTurn(unoRef.current));
  }, [updateUno]);

  const handleUnoCallUno = useCallback(() => {
    updateUno({
      ...unoRef.current,
      playerCalledUno: true,
      lastAction: 'Viknuo si UNO!',
    });
  }, [updateUno]);

  // Avatar video management
  const handleUploadAvatarVideo = useCallback(async (slot: AvatarVideoSlot, file: File) => {
    const objectUrl = await saveAvatarVideoBlob(slot, file);
    setAvatarVideos((prev) => {
      const old = prev[slot];
      if (old?.isObjectUrl) URL.revokeObjectURL(old.src);
      return { ...prev, [slot]: { src: objectUrl, name: file.name, isObjectUrl: true } };
    });
  }, []);

  const handleSaveAvatarVideoUrl = useCallback(async (slot: AvatarVideoSlot, url: string) => {
    const saved = await saveAvatarVideoUrl(slot, url);
    let displayName = saved;
    try {
      const parsed = new URL(saved);
      displayName = parsed.pathname.split('/').filter(Boolean).pop() || parsed.hostname;
    } catch {
      // keep raw
    }
    setAvatarVideos((prev) => {
      const old = prev[slot];
      if (old?.isObjectUrl) URL.revokeObjectURL(old.src);
      return { ...prev, [slot]: { src: saved, name: displayName, isObjectUrl: false } };
    });
  }, []);

  const handleClearAvatarVideo = useCallback(async (slot: AvatarVideoSlot) => {
    await deleteAvatarVideo(slot);
    setAvatarVideos((prev) => {
      const old = prev[slot];
      if (old?.isObjectUrl) URL.revokeObjectURL(old.src);
      return { ...prev, [slot]: null };
    });
  }, []);

  const statusLabel = getPhaseLabel(phase, muted, toolLabel);
  const hasCustomVideos = Boolean(avatarVideos.listening || avatarVideos.speaking);

  // Loading auth splash
  if (isCheckingAuth) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#12080a] text-[#e7cfc4]">
        <p className="text-sm animate-pulse">Učitavanje...</p>
      </div>
    );
  }

  // Signed-Out Connect Screen (60% Avatar showcase + Gmail & Google Calendar connect)
  if (needsAuth) {
    return (
      <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#12080a] text-[#faf1ea]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-[-10%] h-[420px] w-[420px] rounded-full bg-[#6e1f28]/45 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[-100px] right-[-10%] h-[380px] w-[380px] rounded-full bg-[#8f442d]/30 blur-[110px]"
        />
        <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-3 p-3 pb-safe px-safe min-[640px]:landscape:grid min-[640px]:landscape:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] lg:grid lg:grid-cols-[minmax(0,6fr)_minmax(0,4fr)] lg:gap-6 lg:p-6">
          <div className="glass-panel relative h-[52dvh] min-h-[220px] w-full overflow-hidden rounded-3xl min-[640px]:landscape:h-full lg:h-full">
            <ChefAvatar
              phase="idle"
              getAudioLevels={getAudioLevels}
              muted={false}
              videos={avatarVideos}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#12080a]/90 via-[#12080a]/45 to-transparent" />
            <div className="pointer-events-none absolute bottom-5 left-5 right-5">
              <p className="font-display text-2xl font-semibold text-[#fff6f0]">AI Sekretarica</p>
              <p className="text-xs text-[#e0c5b8]">
                Amina · tvoja lična glasovna asistentica, UNO i Žandari partnerica
              </p>
            </div>
          </div>

          <section className="glass-panel flex flex-1 flex-col items-center justify-center rounded-3xl p-6 text-center gap-4">
            <h1 className="font-display text-xl font-semibold text-[#fff6f0]">
              Poveži Gmail i Google Kalendar
            </h1>
            <p className="max-w-sm text-sm leading-relaxed text-[#d7bbb0]">
              Prijavi se putem Google računa kako bi Amina, uz tvoju dozvolu, čitala i odgovarala na tvoje e-poruke, upravljala događajima u kalendaru te igrala UNO i Žandara s tobom glasom ili dodirom.
            </p>
            <GoogleSignInButton onClick={() => void handleLogin()} disabled={isLoggingIn} />
            {authNotice && (
              <p className="max-w-xs text-xs text-[#f7a8b0]">{authNotice}</p>
            )}
            <a
              href="/api/android/project.zip"
              download="Amina-AI-Android-Project.zip"
              className="mt-1 text-[11px] text-[#cbb0a3] underline decoration-white/20 underline-offset-4 hover:text-[#fff6f0]"
            >
              Preuzmi Android Studio projekat (.zip) za APK
            </a>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#12080a] text-[#faf1ea]">
      {/* Ambient mahogany depth orbs behind smoked glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-[-10%] h-[420px] w-[420px] rounded-full bg-[#6e1f28]/45 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[35%] right-[-14%] h-[380px] w-[380px] rounded-full bg-[#8f442d]/28 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[-120px] left-[28%] h-[340px] w-[340px] rounded-full bg-[#4a141c]/55 blur-[100px]"
      />

      <OfflineIndicator />

      {/* Hidden multimodal file picker (images, videos, PDFs) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked) void handleAttachFile(picked);
        }}
      />

      {/* Active Ringing Alarm Banner */}
      {ringingAlarm && (
        <div
          role="alertdialog"
          aria-live="assertive"
          className="fixed left-1/2 top-14 z-50 flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[#f2c4ab]/50 bg-[#2b1014]/92 px-4 py-3 shadow-2xl backdrop-blur-2xl"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <AlarmClock className="h-5 w-5 shrink-0 animate-bounce text-[#f2c4ab]" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#fff6f0]">
                {ringingAlarm.title || 'Vrijeme za posao'}
              </p>
              <p className="truncate text-xs text-[#e0c5b8]">
                {ringingAlarm.shiftStartTime
                  ? `Smjena u ${ringingAlarm.shiftStartTime} · Alarm ${ringingAlarm.time}`
                  : `Alarm u ${ringingAlarm.time}`}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleSnoozeRinging}
              className="rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-[#fff6f0] hover:bg-white/15 cursor-pointer"
            >
              Odgodi 10 min
            </button>
            <button
              type="button"
              onClick={handleStopRinging}
              className="rounded-xl border border-[#ffadb5]/40 bg-[#9b2c3b]/80 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#b23445] cursor-pointer"
            >
              Zaustavi
            </button>
          </div>
        </div>
      )}

      {/* Compact Frosted Glass Header */}
      <header className="pt-safe px-safe relative z-20 shrink-0 border-b border-white/[0.10] bg-[#1a0b0d]/55 backdrop-blur-2xl">
        <div className="mx-auto flex h-11 max-w-[1440px] items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-3.5 lg:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display text-sm sm:text-base font-semibold tracking-tight text-[#fff6f0] whitespace-nowrap">
              AI Sekretarica
            </span>
            {user?.email && (
              <span className="hidden sm:inline text-[11px] text-[#ba9d91] truncate max-w-[200px]">
                {user.email}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setBrowserState((prev) => ({ ...prev, open: true }))}
              aria-label="Otvori internet preglednik"
              className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2 sm:px-2.5 text-[11px] font-medium backdrop-blur-md transition whitespace-nowrap cursor-pointer ${
                browserState.page || browserState.agentResult
                  ? 'bg-white/[0.14] border-white/25 text-[#fff6f0]'
                  : 'bg-white/[0.06] border-white/[0.12] text-[#e6cfc3] hover:bg-white/[0.11]'
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-[#eab89b]" />
              <span className="hidden min-[375px]:inline">Web</span>
            </button>
            <button
              type="button"
              onClick={() => setPersonalityModalOpen(true)}
              aria-label="Ličnost i postavke Amine"
              className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2 sm:px-2.5 text-[11px] font-medium backdrop-blur-md transition whitespace-nowrap cursor-pointer ${
                personality.mode !== 'sekretarica' || personality.adultMode
                  ? 'bg-white/[0.14] border-white/25 text-[#fff6f0]'
                  : 'bg-white/[0.06] border-white/[0.12] text-[#e6cfc3] hover:bg-white/[0.11]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#eab89b]" />
              <span className="hidden min-[375px]:inline">Ličnost</span>
            </button>
            <button
              type="button"
              onClick={() => setMediaModalOpen(true)}
              aria-label="Video klipovi avatara"
              className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2 sm:px-2.5 text-[11px] font-medium backdrop-blur-md transition whitespace-nowrap ${
                hasCustomVideos
                  ? 'bg-white/[0.14] border-white/25 text-[#fff6f0]'
                  : 'bg-white/[0.06] border-white/[0.12] text-[#e6cfc3] hover:bg-white/[0.11]'
              }`}
            >
              <Film className="h-3.5 w-3.5 text-[#eab89b]" />
              <span className="hidden min-[375px]:inline">Video</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Odjavi se"
              title="Odjavi se"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#d6bab0] hover:bg-white/[0.12] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN LAYOUT — Avatar strictly occupies 60% on portrait & desktop, side-by-side on landscape phones & tablets! */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-2 p-2 pb-safe px-safe sm:gap-2.5 sm:p-2.5 min-[640px]:landscape:grid min-[640px]:landscape:grid-cols-[minmax(0,54fr)_minmax(0,46fr)] lg:grid lg:grid-cols-[minmax(0,6fr)_minmax(0,4fr)] lg:gap-5 lg:p-4">
        {/* 60% AVATAR STAGE with frosted-glass call controls overlaid smoothly on bottom scrim */}
        <div className="glass-panel relative flex-[55] sm:flex-[6] min-h-0 w-full overflow-hidden rounded-3xl min-[640px]:landscape:h-full lg:h-full">
          <ChefAvatar
            phase={phase}
            getAudioLevels={getAudioLevels}
            muted={muted}
            videos={avatarVideos}
          />

          {/* Subtle top role & timer overlay */}
          <div className="pointer-events-none absolute left-4 top-3 z-20 text-xs font-medium text-[#fff6f0]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
            {activeTab === 'zandari' ? 'Amina · Žandari' : 'Amina · UNO'}
          </div>

          <CallDurationTimer isCallActive={isCallActive} />

          {/* Bottom Glass Vignette Scrim holding status, caption, and translucent pill CTA */}
          <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 sm:gap-2 bg-gradient-to-t from-[#12080a]/92 via-[#12080a]/55 to-transparent px-3 pb-2.5 pt-10 sm:px-4 sm:pb-3.5 sm:pt-14 [@media(max-height:540px)]:pt-6 [@media(max-height:540px)]:pb-2 text-center">
            <div className="min-h-[30px] sm:min-h-[34px]">
              <p
                aria-live="polite"
                className={`font-display text-sm sm:text-base font-semibold tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${
                  phase === 'speaking'
                    ? 'text-[#f4c3a7]'
                    : phase === 'working' || phase === 'thinking'
                      ? 'text-[#eccb9b]'
                      : phase === 'error'
                        ? 'text-[#f7a2aa]'
                        : 'text-[#fff6f0]'
                }`}
              >
                {statusLabel}
              </p>
              {isAnalyzingMedia && mediaStatusLabel ? (
                <p className="mt-0.5 max-w-md text-[11px] text-[#f4c3a7] animate-pulse">
                  {mediaStatusLabel}
                </p>
              ) : errorMsg ? (
                <p className="mt-0.5 max-w-md text-[11px] text-[#ffadb5] leading-snug">
                  {errorMsg}
                </p>
              ) : caption ? (
                <p className="mt-0.5 max-w-md text-[11px] text-[#f0ddd3] line-clamp-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                  {caption.text}
                </p>
              ) : (
                <p className="mt-0.5 text-[11px] text-[#d4b9ad] line-clamp-1">
                  {isCallActive
                    ? 'Pitaj za Gmail, Kalendar ili reci "Igrajmo UNO" / "Igrajmo Žandara"'
                    : 'Dodirni dugme za glasovni razgovor sa Aminom'}
                </p>
              )}
            </div>

            <div className="flex items-center justify-center gap-2 sm:gap-2.5 w-full max-w-xs">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isAnalyzingMedia}
                aria-label="Pošalji sliku, video ili PDF"
                title="Pošalji sliku, video ili PDF"
                className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full glass-pill-btn text-[#fff6f0] transition active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <Paperclip className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-[#f2c4ab]" />
              </button>

              {isCallActive && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Uključi mikrofon' : 'Isključi mikrofon'}
                  className={`flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full transition active:scale-95 cursor-pointer ${
                    muted ? 'glass-pill-danger text-[#ffccd0]' : 'glass-pill-btn text-[#fff6f0]'
                  }`}
                >
                  {muted ? (
                    <MicOff className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                  ) : (
                    <Mic className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleToggleCall()}
                className={`group inline-flex h-10 sm:h-12 flex-1 max-w-[260px] items-center justify-center gap-2 sm:gap-2.5 rounded-full px-4 sm:px-6 text-xs sm:text-sm font-semibold tracking-wide transition-all duration-200 active:scale-[0.97] whitespace-nowrap cursor-pointer ${
                  isCallActive ? 'glass-pill-danger text-[#fff4f5]' : 'glass-pill-btn text-[#fff6f0]'
                }`}
              >
                {isCallActive ? (
                  <>
                    <PhoneOff className="h-4 w-4 text-[#ffcbd0]" />
                    Prekini poziv
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 text-[#f2c4ab] transition-transform duration-200 group-hover:scale-110" />
                    Započni razgovor
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* 40% WORKSPACE + GAMES PANEL */}
        <div className="flex-[45] sm:flex-[4] min-h-0 flex flex-col min-[640px]:landscape:h-full lg:h-full">
          <SecretaryWorkspace
            workspace={workspace}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            hasGoogleToken={Boolean(token)}
            isLoadingGoogle={isLoadingGoogle}
            googleError={googleError}
            onRefreshGoogle={token ? () => void loadGoogleData(token) : undefined}
            onRequestReauth={() => void handleLogin()}
            onReplyMessage={requestGoogleReply}
            onMarkMessageRead={handleMarkSingleRead}
            onDeleteMessage={handleDeleteMessage}
            onSearchGmail={(q) => void handleSearchGmail(q)}
            onOpenEmailLink={(url) => void handleBrowserNavigate(url, 'page')}
            onOpenAttachment={(msg, att) => void handleOpenAttachment(msg, att)}
            onAnalyzeMessage={(msg) => void handleAnalyzeMessage(msg)}
            onGenerateDraft={handleGenerateDraft}
            onSaveGmailDraft={requestSaveGmailDraft}
            isSearchingGmail={isSearchingGmail}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
            onDeleteTask={handleDeleteTask}
            onAddEvent={requestCreateEvent}
            onDeleteEvent={requestDeleteEvent}
            onAddNote={handleAddNote}
            onDeleteNote={handleDeleteNote}
            memories={memories}
            alarms={alarms}
            defaultAlarmLeadMinutes={defaultAlarmLeadMinutes}
            notificationPermission={notificationPermission}
            storageUsageBytes={storageUsageBytes}
            onOpenMemory={setActiveMediaItem}
            onDeleteMemoryRequest={handleDeleteMemoryRequest}
            onChangeAlarmLead={handleChangeAlarmLead}
            onToggleAlarm={handleToggleAlarm}
            onDeleteAlarm={handleDeleteAlarm}
            onRequestNotificationPermission={() => void handleRequestNotificationPermission()}
            onTriggerAttach={() => fileInputRef.current?.click()}
            onClearConversationMemories={handleClearConversationMemories}
            unoGame={unoGame}
            onUnoStart={handleUnoStart}
            onUnoPlayCard={handleUnoPlayCard}
            onUnoChooseWildColor={handleUnoChooseWildColor}
            onUnoDraw={handleUnoDraw}
            onUnoPass={handleUnoPass}
            onUnoCallUno={handleUnoCallUno}
            zandariGame={zandariGame}
            zandariRules={zandariRules}
            zandariHistory={zandariHistory}
            zandariStats={zandariStats}
            zandariSoundEnabled={zandariSoundEnabled}
            onZandariToggleSound={() => setZandariSoundEnabled((v) => !v)}
            onZandariStartMatch={handleZandariStartMatch}
            onZandariUpdateRules={handleZandariUpdateRules}
            onZandariCutDeck={handleZandariCutDeck}
            onZandariSelectCard={handleZandariSelectCard}
            onZandariPlayMove={handleZandariPlayMove}
            onZandariNextHand={handleZandariNextHand}
            onZandariResetToMenu={handleZandariResetToMenu}
            onZandariClearHistory={handleZandariClearHistory}
            onZandariDismissVoiceConfirm={handleZandariDismissVoiceConfirm}
            onZandariInvalidMove={handleZandariInvalidMove}
          />
        </div>
      </main>

      {/* Full-screen Integrated Browser & Web Research Agent */}
      <IntegratedBrowser
        state={browserState}
        isCallActive={isCallActive}
        onCloseToChat={() => setBrowserState((prev) => ({ ...prev, open: false, error: null }))}
        onNavigateInput={(input, mode, opts) => void handleBrowserNavigate(input, mode, opts)}
        onLoadChunk={(chunkIdx) => void handleLoadBrowserChunk(chunkIdx)}
        onBack={handleBrowserBack}
        onForward={handleBrowserForward}
        onReload={handleBrowserReload}
        onModeChange={(mode: BrowserViewMode) => setBrowserState((prev) => ({ ...prev, mode }))}
        onAnalyzeCurrentPage={(q) => void handleAnalyzeCurrentPage(q)}
        onRunAgentFollowUp={(q) => void handleBrowserNavigate(q, 'agent')}
        onOpenFromHistory={(entry) =>
          void handleBrowserNavigate(
            entry.url,
            entry.kind === 'agent'
              ? 'agent'
              : entry.kind === 'search'
                ? 'search'
                : 'page',
          )
        }
        onClearHistory={() => {
          setBrowserState((prev) => ({ ...prev, savedHistory: [] }));
          try {
            localStorage.removeItem(LOCAL_BROWSER_HISTORY_KEY);
          } catch {
            // ignore
          }
        }}
        onSendSummaryToVoice={(text) => {
          clientRef.current?.notifyText(
            `Pročitaj korisniku naglas sljedeći sažetak jasno i prirodno na bosanskom (ijekavica):\n${text.slice(0, 1200)}`,
          );
          setBrowserState((prev) => ({ ...prev, open: false }));
        }}
      />

      {/* Original Image / Video / PDF Memory Viewer Modal */}
      <MediaViewerModal
        item={activeMediaItem}
        onClose={() => setActiveMediaItem(null)}
        onUpdate={handleUpdateMemory}
        onDeleteRequest={handleDeleteMemoryRequest}
        onScheduleShift={(shift, memoryId) => {
          setActiveMediaItem(null);
          handleOpenScheduleForShift(shift, undefined, memoryId);
        }}
      />

      {/* Work Schedule & Alarm Confirmation Modal */}
      <ScheduleConfirmModal
        pending={pendingSchedule}
        defaultLeadMinutes={defaultAlarmLeadMinutes}
        hasGoogleToken={Boolean(token)}
        busy={scheduleBusy}
        onCancel={() => setPendingSchedule(null)}
        onConfirm={(opts) => void handleConfirmSchedule(opts)}
      />

      {/* Mandatory Confirmation Dialog for Gmail & Google Calendar mutations */}
      <ConfirmActionModal
        action={confirmAction}
        busy={confirmBusy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void handleConfirmExecute()}
      />

      {/* Custom Listening & Speaking Avatar Video Modal */}
      <AvatarMediaModal
        open={mediaModalOpen}
        onClose={() => setMediaModalOpen(false)}
        videos={avatarVideos}
        onUploadFile={handleUploadAvatarVideo}
        onSaveUrl={handleSaveAvatarVideoUrl}
        onClearSlot={handleClearAvatarVideo}
      />

      {/* Personality, Adult Conversation & Location Settings Modal */}
      <PersonalitySettingsModal
        open={personalityModalOpen}
        settings={personality}
        location={locationSnapshot}
        weather={weatherSnapshot}
        locationLoading={locationLoading}
        locationError={locationError}
        onClose={() => setPersonalityModalOpen(false)}
        onSave={handleSavePersonality}
        onCheckLocation={() => void handleCheckLocation()}
      />

      {/* Transient Android App Launch fallback / disambiguation card (hidden by default) */}
      <AndroidAppLaunchNotice
        result={androidLaunchNotice}
        onDismiss={() => setAndroidLaunchNotice(null)}
        onSelectCandidate={(cand) => {
          const nextRes = requestOpenAndroidApp({
            query: cand.label,
            packageName: cand.packageName,
            intentAction: cand.intentAction,
            onBeforeExternalLaunch: (appLabel) => {
              saveBackgroundResumeState({
                activeTab: activeTabRef.current,
                browserOpen: browserRef.current.open,
                browserAddress: browserRef.current.address,
                lastRequestedApp: appLabel,
              });
            },
          });
          setAndroidLaunchNotice(nextRes.ok ? null : nextRes);
          if (clientRef.current && isCallActive) {
            clientRef.current.notifyText(nextRes.message);
          }
        }}
      />
    </div>
  );
}
