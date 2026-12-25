import type {
  SecretaryTab,
  SecretaryWorkspaceState,
  WebAgentResult,
  WebPageSnapshot,
} from '../shared/secretaryData';
import type {
  AlarmLeadMinutes,
  AlarmRecord,
  MemoryItem,
  WorkShiftEntry,
} from '../shared/memoryData';
import type {
  LocationSnapshot,
  PersonalitySettings,
  WeatherSnapshot,
} from '../shared/personalityData';
import type { UnoGameState } from '../shared/unoGame';
import type { ZandariGameState } from '../shared/zandariEngine';

export type AssistantPhase =
  | 'idle'
  | 'connecting'
  | 'reconnecting'
  | 'listening'
  | 'speaking'
  | 'thinking'
  | 'working'
  | 'error';

export interface AudioLevels {
  outputRms: number;
  outputLow: number;
  outputMid: number;
  outputHigh: number;
  inputRms: number;
  isOutputActive: boolean;
  isInputActive: boolean;
}

export type PendingVoiceGoogleAction =
  | {
      kind: 'reply_email';
      messageId: string;
      replyText: string;
    }
  | {
      kind: 'mark_read_all';
    }
  | {
      kind: 'add_calendar_event';
      title: string;
      date: string;
      time: string;
      location?: string;
    }
  | {
      kind: 'delete_calendar_event';
      eventId: string;
    }
  | {
      kind: 'draft_email';
      messageId: string;
      draftText: string;
    }
  | {
      kind: 'update_calendar_event';
      eventId: string;
      newTitle?: string;
      newDate?: string;
      newTime?: string;
    };

export interface LiveVoiceCallbacks {
  onPhaseChange: (phase: AssistantPhase) => void;
  onWorkspaceUpdate: (workspace: SecretaryWorkspaceState, focusTab?: SecretaryTab) => void;
  onUnoUpdate: (unoGame: UnoGameState, focusTab?: boolean) => void;
  onZandariUpdate?: (zandariGame: ZandariGameState, focusTab?: boolean) => void;
  onPendingGoogleAction: (action: PendingVoiceGoogleAction) => void;
  onBrowserPage?: (page: WebPageSnapshot, openOverlay: boolean) => void;
  onBrowserAgent?: (result: WebAgentResult, openOverlay: boolean) => void;
  onBrowserControl?: (action: string, query?: string) => void;
  onSearchGmailRequest?: (query: string) => void;
  onMemorySave?: (item: MemoryItem) => void;
  onMemoryOpen?: (memoryId: string) => void;
  onScheduleRequest?: (shift: Partial<WorkShiftEntry>, leadMinutes: AlarmLeadMinutes) => void;
  onAlarmRequest?: (alarm: Omit<AlarmRecord, 'id' | 'enabled' | 'triggered' | 'createdAt'>) => void;
  onAlarmDelete?: (alarmId: string) => void;
  onClientToolRequest?: (requestId: string, tool: string, args: Record<string, unknown>) => void;
  onTranscript: (role: 'user' | 'assistant', text: string) => void;
  onToolLabel: (label: string, active: boolean) => void;
  onError: (message: string) => void;
  onDisconnected: () => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export class LiveVoiceClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private silentGain: GainNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private outputGain: GainNode | null = null;

  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private muted = false;
  private userStopped = true;
  private startInFlight = false;
  private micRecovering = false;
  private sessionSeq = 0;
  private wsReady = false;
  private wsOpenedAt = 0;
  private resumeHandle: string | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private connectWatchdogTimer: number | null = null;
  private thinkingWatchdogTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private toolTimer: number | null = null;
  private isWorking = false;
  private isModelThinking = false;
  private currentPhase: AssistantPhase = 'idle';

  // Prevents colliding or duplicate notifyText turns while Amina is speaking/thinking
  private queuedSystemText: string | null = null;
  private lastSentNotifyText = '';
  private lastSentNotifyAt = 0;

  private inputTimeBuf: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private outputFreqBuf: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private outputTimeBuf: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));

  private latestWorkspace: SecretaryWorkspaceState | null = null;
  private latestGmailConnected = false;
  private latestUno: UnoGameState | null = null;
  private latestZandari: ZandariGameState | null = null;
  private latestActiveTab: SecretaryTab = 'poruke';
  private latestMemories: MemoryItem[] = [];
  private latestAlarms: AlarmRecord[] = [];
  private latestAlarmLeadMinutes: AlarmLeadMinutes = 45;
  private latestPersonality: PersonalitySettings | null = null;
  private latestLocation: LocationSnapshot | null = null;
  private latestWeather: WeatherSnapshot | null = null;
  private callbacks: LiveVoiceCallbacks;
  private lifecycleAttached = false;

  constructor(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  private handleVisibilityOrFocus = () => {
    if (this.userStopped) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    void this.ensureAudioHealthyAndConnected();
  };

  private handleNetworkOnline = () => {
    if (this.userStopped) return;
    this.reconnectAttempts = 0;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.openWebSocket(true);
    } else {
      void this.ensureAudioHealthyAndConnected();
    }
  };

  private attachLifecycleListeners() {
    if (this.lifecycleAttached || typeof window === 'undefined') return;
    this.lifecycleAttached = true;
    document.addEventListener('visibilitychange', this.handleVisibilityOrFocus);
    window.addEventListener('focus', this.handleVisibilityOrFocus);
    window.addEventListener('online', this.handleNetworkOnline);
  }

  private detachLifecycleListeners() {
    if (!this.lifecycleAttached || typeof window === 'undefined') return;
    this.lifecycleAttached = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityOrFocus);
    window.removeEventListener('focus', this.handleVisibilityOrFocus);
    window.removeEventListener('online', this.handleNetworkOnline);
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (!muted && !this.userStopped) {
      void this.ensureAudioHealthyAndConnected();
    } else {
      this.updateDerivedPhase();
    }
  }

  public syncWorkspace(workspace: SecretaryWorkspaceState, gmailConnected?: boolean) {
    this.latestWorkspace = workspace;
    if (typeof gmailConnected === 'boolean') {
      this.latestGmailConnected = gmailConnected;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'sync_workspace',
          workspace,
          gmailConnected: this.latestGmailConnected,
        }),
      );
    }
  }

  public syncUno(unoGame: UnoGameState) {
    this.latestUno = unoGame;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'sync_uno', unoGame }));
    }
  }

  public syncZandari(zandariGame: ZandariGameState) {
    this.latestZandari = zandariGame;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'sync_zandari', zandariGame }));
    }
  }

  public syncActiveTab(activeTab: SecretaryTab) {
    this.latestActiveTab = activeTab;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'sync_tab', activeTab }));
    }
  }

  public syncBrowserPage(page: WebPageSnapshot | null) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'sync_browser_page', page }));
    }
  }

  public syncMemory(
    memories: MemoryItem[],
    alarms: AlarmRecord[],
    defaultAlarmLeadMinutes: AlarmLeadMinutes,
  ) {
    this.latestMemories = memories;
    this.latestAlarms = alarms;
    this.latestAlarmLeadMinutes = defaultAlarmLeadMinutes;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'sync_memory',
          memories,
          alarms,
          defaultAlarmLeadMinutes,
        }),
      );
    }
  }

  public syncPersonality(personality: PersonalitySettings) {
    this.latestPersonality = personality;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'sync_personality', personality }));
    }
  }

  public syncLocation(location: LocationSnapshot | null, weather: WeatherSnapshot | null) {
    this.latestLocation = location;
    this.latestWeather = weather;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'sync_location', location, weather }));
    }
  }

  public sendClientToolResult(requestId: string, result: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'tool_client_result',
          requestId,
          result,
        }),
      );
    }
  }

  public notifyText(text: string) {
    const clean = text.trim();
    if (!clean || this.userStopped) return;

    const now = Date.now();
    if (clean === this.lastSentNotifyText && now - this.lastSentNotifyAt < 2500) {
      return;
    }

    // If Amina is currently speaking or finishing a turn, wait until she finishes
    // instead of interrupting or triggering duplicate turns!
    if (
      !this.ws ||
      this.ws.readyState !== WebSocket.OPEN ||
      !this.wsReady ||
      this.activeSources.size > 0 ||
      this.isModelThinking
    ) {
      this.queuedSystemText = clean;
      return;
    }

    this.lastSentNotifyText = clean;
    this.lastSentNotifyAt = now;
    this.queuedSystemText = null;
    this.ws.send(JSON.stringify({ type: 'text', text: clean }));
  }

  private flushQueuedTextIfIdle() {
    if (
      !this.queuedSystemText ||
      this.userStopped ||
      !this.ws ||
      this.ws.readyState !== WebSocket.OPEN ||
      !this.wsReady ||
      this.activeSources.size > 0 ||
      this.isModelThinking
    ) {
      return;
    }
    const next = this.queuedSystemText;
    this.queuedSystemText = null;
    this.notifyText(next);
  }

  private setPhase(phase: AssistantPhase) {
    if (this.currentPhase !== phase) {
      this.currentPhase = phase;
      this.callbacks.onPhaseChange(phase);
    }
  }

  private hasLiveMicTrack(): boolean {
    if (!this.mediaStream) return false;
    return this.mediaStream.getAudioTracks().some((t) => t.readyState === 'live');
  }

  private isMicActuallyActive(): boolean {
    if (this.muted) return true;
    return (
      Boolean(this.inputCtx && this.inputCtx.state === 'running') &&
      Boolean(this.workletNode) &&
      this.hasLiveMicTrack()
    );
  }

  private updateDerivedPhase() {
    if (this.userStopped) {
      this.setPhase('idle');
      return;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.wsReady) {
      if (this.currentPhase !== 'reconnecting') {
        this.setPhase('connecting');
      }
      return;
    }
    if (this.isWorking) {
      this.setPhase('working');
      return;
    }
    if (this.activeSources.size > 0) {
      this.setPhase('speaking');
      return;
    }
    if (this.isModelThinking) {
      this.setPhase('thinking');
      return;
    }
    // Never falsely claim "Slušam" if the microphone or Input AudioContext is actually paused/dead!
    if (!this.isMicActuallyActive()) {
      this.setPhase('connecting');
      void this.ensureAudioHealthyAndConnected();
      return;
    }
    this.setPhase('listening');
    this.flushQueuedTextIfIdle();
  }

  private clearWatchdogs() {
    if (this.connectWatchdogTimer !== null) {
      window.clearTimeout(this.connectWatchdogTimer);
      this.connectWatchdogTimer = null;
    }
    if (this.thinkingWatchdogTimer !== null) {
      window.clearTimeout(this.thinkingWatchdogTimer);
      this.thinkingWatchdogTimer = null;
    }
  }

  private armThinkingWatchdog() {
    if (this.thinkingWatchdogTimer !== null) {
      window.clearTimeout(this.thinkingWatchdogTimer);
    }
    this.thinkingWatchdogTimer = window.setTimeout(() => {
      this.thinkingWatchdogTimer = null;
      if (this.isModelThinking && this.activeSources.size === 0 && !this.isWorking) {
        this.isModelThinking = false;
        this.updateDerivedPhase();
      }
    }, 15_000);
  }

  private async ensureAudioHealthyAndConnected() {
    if (this.userStopped) return;
    if (this.outputCtx && this.outputCtx.state === 'suspended') {
      await this.outputCtx.resume().catch(() => {});
    }
    if (this.inputCtx && this.inputCtx.state === 'suspended') {
      await this.inputCtx.resume().catch(() => {});
    }
    if (!this.muted && !this.hasLiveMicTrack() && !this.micRecovering) {
      await this.recoverMicrophone();
    }
    if ((!this.ws || this.ws.readyState === WebSocket.CLOSED) && this.reconnectTimer === null) {
      this.openWebSocket(true);
    } else {
      this.updateDerivedPhase();
    }
  }

  private async attachMicStreamToInputCtx(stream: MediaStream) {
    const inputCtx = this.inputCtx;
    if (!inputCtx) return;

    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      try {
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }
    if (this.inputSource) {
      try {
        this.inputSource.disconnect();
      } catch {
        // ignore
      }
      this.inputSource = null;
    }
    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // ignore
      }
      this.silentGain = null;
    }

    const source = inputCtx.createMediaStreamSource(stream);
    const inputAnalyser = inputCtx.createAnalyser();
    inputAnalyser.fftSize = 256;
    inputAnalyser.smoothingTimeConstant = 0.72;

    const workletNode = new AudioWorkletNode(inputCtx, 'pcm-16k-processor');
    workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      if (this.muted || this.userStopped || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
        return;
      }
      const base64 = arrayBufferToBase64(event.data);
      this.ws.send(JSON.stringify({ type: 'audio', audio: base64 }));
    };

    source.connect(inputAnalyser);
    inputAnalyser.connect(workletNode);
    const silentGain = inputCtx.createGain();
    silentGain.gain.value = 0;
    workletNode.connect(silentGain);
    silentGain.connect(inputCtx.destination);

    this.inputSource = source;
    this.inputAnalyser = inputAnalyser;
    this.workletNode = workletNode;
    this.silentGain = silentGain;
    this.inputTimeBuf = new Uint8Array(new ArrayBuffer(inputAnalyser.frequencyBinCount));

    for (const track of stream.getAudioTracks()) {
      track.onended = () => {
        if (!this.userStopped && !this.micRecovering) {
          this.updateDerivedPhase();
          void this.recoverMicrophone();
        }
      };
    }
  }

  private async recoverMicrophone() {
    if (this.userStopped || this.micRecovering) return;
    if (!navigator.mediaDevices?.getUserMedia) return;
    this.micRecovering = true;
    try {
      if (this.mediaStream) {
        for (const t of this.mediaStream.getTracks()) {
          t.onended = null;
          t.stop();
        }
        this.mediaStream = null;
      }
      if (!this.inputCtx || this.inputCtx.state === 'closed') {
        const inputCtx = new AudioContext();
        await inputCtx.resume();
        await inputCtx.audioWorklet.addModule('/pcm-processor.js');
        inputCtx.onstatechange = () => {
          if (!this.userStopped) {
            if (inputCtx.state === 'suspended' && typeof document !== 'undefined' && !document.hidden) {
              void inputCtx.resume().catch(() => {});
            }
            this.updateDerivedPhase();
          }
        };
        this.inputCtx = inputCtx;
      } else if (this.inputCtx.state === 'suspended') {
        await this.inputCtx.resume().catch(() => {});
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (this.userStopped) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      this.mediaStream = stream;
      await this.attachMicStreamToInputCtx(stream);
      this.updateDerivedPhase();
    } catch {
      // Permission revoked or hardware temporarily busy
    } finally {
      this.micRecovering = false;
    }
  }

  public async start(
    workspace: SecretaryWorkspaceState,
    unoGame: UnoGameState,
    gmailConnected = false,
  ) {
    // Prevent duplicate concurrent start() calls or spawning multiple mic sessions
    if (this.startInFlight || (!this.userStopped && this.ws && this.ws.readyState <= WebSocket.OPEN)) {
      return;
    }
    this.startInFlight = true;
    const mySeq = ++this.sessionSeq;

    // Ensure any previous leftover session resources are completely torn down first
    this.cleanupSocketOnly();
    this.cleanupAudio();

    this.userStopped = false;
    this.wsReady = false;
    this.isWorking = false;
    this.isModelThinking = false;
    this.queuedSystemText = null;
    this.resumeHandle = null;
    this.reconnectAttempts = 0;
    this.latestWorkspace = workspace;
    this.latestGmailConnected = gmailConnected;
    this.latestUno = unoGame;
    this.setPhase('connecting');
    this.attachLifecycleListeners();

    try {
      await this.initAudio();
      if (this.userStopped || mySeq !== this.sessionSeq) {
        this.cleanupAudio();
        return;
      }
      this.openWebSocket(false);
    } catch (err) {
      if (mySeq !== this.sessionSeq) return;
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Dozvolite pristup mikrofonu kako biste započeli razgovor.'
          : err instanceof Error
            ? err.message
            : 'Nije moguće pokrenuti mikrofon.';
      this.userStopped = true;
      this.detachLifecycleListeners();
      this.setPhase('error');
      this.callbacks.onError(msg);
      this.cleanupAudio();
    } finally {
      this.startInFlight = false;
    }
  }

  public stop() {
    this.userStopped = true;
    this.sessionSeq += 1;
    this.startInFlight = false;
    this.wsReady = false;
    this.queuedSystemText = null;
    this.detachLifecycleListeners();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.toolTimer !== null) {
      window.clearTimeout(this.toolTimer);
      this.toolTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.clearWatchdogs();
    this.isWorking = false;
    this.isModelThinking = false;
    this.clearAudioQueue();
    this.cleanupSocketOnly();
    this.cleanupAudio();
    this.setPhase('idle');
    this.callbacks.onDisconnected();
  }

  private cleanupSocketOnly() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.connectWatchdogTimer !== null) {
      window.clearTimeout(this.connectWatchdogTimer);
      this.connectWatchdogTimer = null;
    }
    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
      try {
        socket.close(1000, 'Session closed');
      } catch {
        // ignore
      }
    }
  }

  public getAudioLevels(): AudioLevels {
    let outputRms = 0;
    let outputLow = 0;
    let outputMid = 0;
    let outputHigh = 0;
    let inputRms = 0;

    if (this.outputAnalyser && this.activeSources.size > 0) {
      this.outputAnalyser.getByteTimeDomainData(this.outputTimeBuf);
      this.outputAnalyser.getByteFrequencyData(this.outputFreqBuf);

      let sumSq = 0;
      for (let i = 0; i < this.outputTimeBuf.length; i++) {
        const v = (this.outputTimeBuf[i] - 128) / 128;
        sumSq += v * v;
      }
      outputRms = Math.min(1, Math.sqrt(sumSq / this.outputTimeBuf.length) * 3.2);

      let low = 0;
      for (let i = 1; i <= 5; i++) low += this.outputFreqBuf[i];
      outputLow = Math.min(1, low / (5 * 195));

      let mid = 0;
      for (let i = 6; i <= 18; i++) mid += this.outputFreqBuf[i];
      outputMid = Math.min(1, mid / (13 * 165));

      let high = 0;
      for (let i = 19; i <= 40; i++) high += this.outputFreqBuf[i];
      outputHigh = Math.min(1, high / (22 * 130));
    }

    if (this.inputAnalyser && !this.muted && this.inputCtx?.state === 'running') {
      this.inputAnalyser.getByteTimeDomainData(this.inputTimeBuf);
      let sumSq = 0;
      for (let i = 0; i < this.inputTimeBuf.length; i++) {
        const v = (this.inputTimeBuf[i] - 128) / 128;
        sumSq += v * v;
      }
      inputRms = Math.min(1, Math.sqrt(sumSq / this.inputTimeBuf.length) * 3.8);
    }

    return {
      outputRms,
      outputLow,
      outputMid,
      outputHigh,
      inputRms,
      isOutputActive: this.activeSources.size > 0 && outputRms > 0.03,
      isInputActive: !this.muted && this.inputCtx?.state === 'running' && inputRms > 0.055,
    };
  }

  private async initAudio() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Vaš preglednik ne podržava snimanje zvuka.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    this.mediaStream = stream;

    const inputCtx = new AudioContext();
    await inputCtx.resume();
    this.inputCtx = inputCtx;
    inputCtx.onstatechange = () => {
      if (!this.userStopped) {
        if (inputCtx.state === 'suspended' && typeof document !== 'undefined' && !document.hidden) {
          void inputCtx.resume().catch(() => {});
        }
        this.updateDerivedPhase();
      }
    };

    await inputCtx.audioWorklet.addModule('/pcm-processor.js');
    await this.attachMicStreamToInputCtx(stream);

    const outputCtx = new AudioContext({ sampleRate: 24000 });
    await outputCtx.resume();
    outputCtx.onstatechange = () => {
      if (!this.userStopped && outputCtx.state === 'suspended' && typeof document !== 'undefined' && !document.hidden) {
        void outputCtx.resume().catch(() => {});
      }
    };

    const outputGain = outputCtx.createGain();
    outputGain.gain.value = 1;
    const outputAnalyser = outputCtx.createAnalyser();
    outputAnalyser.fftSize = 256;
    outputAnalyser.smoothingTimeConstant = 0.6;

    outputGain.connect(outputAnalyser);
    outputAnalyser.connect(outputCtx.destination);

    this.outputCtx = outputCtx;
    this.outputGain = outputGain;
    this.outputAnalyser = outputAnalyser;
    this.outputFreqBuf = new Uint8Array(new ArrayBuffer(outputAnalyser.frequencyBinCount));
    this.outputTimeBuf = new Uint8Array(new ArrayBuffer(outputAnalyser.frequencyBinCount));
    this.nextStartTime = outputCtx.currentTime;
  }

  private openWebSocket(isReconnect: boolean) {
    if (this.userStopped) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.cleanupSocketOnly();
    this.wsReady = false;
    this.isModelThinking = false;
    this.isWorking = false;
    this.wsOpenedAt = Date.now();

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = this.resumeHandle
      ? `?resumeHandle=${encodeURIComponent(this.resumeHandle)}`
      : '';
    const ws = new WebSocket(`${protocol}//${window.location.host}/live${qs}`);
    this.ws = ws;

    this.setPhase(isReconnect ? 'reconnecting' : 'connecting');

    // Never allow socket handshake to hang indefinitely in "Povezivanje..."
    this.connectWatchdogTimer = window.setTimeout(() => {
      if (this.ws === ws && !this.wsReady && !this.userStopped) {
        this.resumeHandle = null;
        this.scheduleReconnect();
      }
    }, 12_000);

    ws.onopen = () => {
      if (this.ws !== ws || this.userStopped) return;
      this.wsOpenedAt = Date.now();

      if (this.latestWorkspace) {
        ws.send(
          JSON.stringify({
            type: 'sync_workspace',
            workspace: this.latestWorkspace,
            gmailConnected: this.latestGmailConnected,
          }),
        );
      }
      if (this.latestUno) {
        ws.send(JSON.stringify({ type: 'sync_uno', unoGame: this.latestUno }));
      }
      if (this.latestZandari) {
        ws.send(JSON.stringify({ type: 'sync_zandari', zandariGame: this.latestZandari }));
      }
      ws.send(JSON.stringify({ type: 'sync_tab', activeTab: this.latestActiveTab }));
      ws.send(
        JSON.stringify({
          type: 'sync_memory',
          memories: this.latestMemories,
          alarms: this.latestAlarms,
          defaultAlarmLeadMinutes: this.latestAlarmLeadMinutes,
        }),
      );
      if (this.latestPersonality) {
        ws.send(JSON.stringify({ type: 'sync_personality', personality: this.latestPersonality }));
      }
      if (this.latestLocation || this.latestWeather) {
        ws.send(
          JSON.stringify({
            type: 'sync_location',
            location: this.latestLocation,
            weather: this.latestWeather,
          }),
        );
      }

      this.heartbeatTimer = window.setInterval(() => {
        if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 18_000);
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws || this.userStopped) return;
      try {
        const msg = JSON.parse(event.data as string);
        this.handleServerMessage(msg);
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.wsReady = false;
      if (this.heartbeatTimer !== null) {
        window.clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
      if (!this.userStopped) {
        // If socket died almost immediately on resume, drop stale handle before retrying
        if (Date.now() - this.wsOpenedAt < 4000) {
          this.resumeHandle = null;
        }
        this.scheduleReconnect();
      }
    };

    ws.onerror = () => {
      // handled cleanly by onclose
    };
  }

  private scheduleReconnect() {
    if (this.userStopped || this.reconnectTimer !== null) return;
    if (this.reconnectAttempts >= 6) {
      this.clearWatchdogs();
      this.setPhase('error');
      this.callbacks.onError('Veza je prekinuta. Pritisnite dugme za novi razgovor.');
      this.cleanupAudio();
      this.callbacks.onDisconnected();
      return;
    }

    this.reconnectAttempts += 1;
    this.wsReady = false;
    this.isModelThinking = false;
    this.isWorking = false;
    this.setPhase('reconnecting');
    // After 2 failed attempts with a resume handle, force a clean fresh session
    if (this.reconnectAttempts >= 2) {
      this.resumeHandle = null;
    }
    const delay = Math.min(600 * Math.pow(1.5, this.reconnectAttempts - 1), 4500);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureAudioHealthyForReconnect().then(() => {
        this.openWebSocket(true);
      });
    }, delay);
  }

  private async ensureAudioHealthyForReconnect() {
    if (this.userStopped) return;
    if (this.outputCtx && this.outputCtx.state === 'suspended') {
      await this.outputCtx.resume().catch(() => {});
    }
    if (this.inputCtx && this.inputCtx.state === 'suspended') {
      await this.inputCtx.resume().catch(() => {});
    }
    if (!this.muted && !this.hasLiveMicTrack()) {
      await this.recoverMicrophone();
    }
  }

  private handleServerMessage(msg: Record<string, unknown>) {
    switch (msg.type) {
      case 'pong': {
        break;
      }
      case 'ready': {
        this.wsReady = true;
        this.reconnectAttempts = 0;
        if (this.connectWatchdogTimer !== null) {
          window.clearTimeout(this.connectWatchdogTimer);
          this.connectWatchdogTimer = null;
        }
        if (this.inputCtx && this.inputCtx.state === 'suspended') {
          void this.inputCtx.resume().then(() => this.updateDerivedPhase()).catch(() => {});
        }
        if (this.outputCtx && this.outputCtx.state === 'suspended') {
          void this.outputCtx.resume().catch(() => {});
        }
        this.updateDerivedPhase();
        break;
      }
      case 'session_handle': {
        if (typeof msg.handle === 'string') {
          this.resumeHandle = msg.handle;
        }
        break;
      }
      case 'go_away': {
        if (typeof msg.handle === 'string') {
          this.resumeHandle = msg.handle;
        }
        if (!this.userStopped && this.ws) {
          this.openWebSocket(true);
        }
        break;
      }
      case 'upstream_closed': {
        if (msg.clearResume) {
          this.resumeHandle = null;
        } else if (typeof msg.handle === 'string') {
          this.resumeHandle = msg.handle;
        }
        if (!this.userStopped) {
          if (Date.now() - this.wsOpenedAt < 4000) {
            this.resumeHandle = null;
          }
          this.scheduleReconnect();
        }
        break;
      }
      case 'audio': {
        if (typeof msg.data === 'string') {
          this.enqueuePcm24k(msg.data);
        }
        break;
      }
      case 'interrupted': {
        this.clearAudioQueue();
        this.isModelThinking = false;
        this.isWorking = false;
        if (this.thinkingWatchdogTimer !== null) {
          window.clearTimeout(this.thinkingWatchdogTimer);
          this.thinkingWatchdogTimer = null;
        }
        this.updateDerivedPhase();
        break;
      }
      case 'interaction_status': {
        this.isModelThinking = msg.status === 'in_progress';
        if (this.isModelThinking) {
          this.armThinkingWatchdog();
        } else if (this.thinkingWatchdogTimer !== null) {
          window.clearTimeout(this.thinkingWatchdogTimer);
          this.thinkingWatchdogTimer = null;
        }
        this.updateDerivedPhase();
        break;
      }
      case 'tool_status': {
        const label = String(msg.label ?? 'Radim...');
        if (msg.active) {
          if (this.toolTimer !== null) {
            window.clearTimeout(this.toolTimer);
            this.toolTimer = null;
          }
          this.isWorking = true;
          this.callbacks.onToolLabel(label, true);
          this.updateDerivedPhase();
        } else {
          this.toolTimer = window.setTimeout(() => {
            this.isWorking = false;
            this.toolTimer = null;
            this.callbacks.onToolLabel('', false);
            this.updateDerivedPhase();
          }, 450);
        }
        break;
      }
      case 'workspace_update': {
        if (msg.workspace) {
          const ws = msg.workspace as SecretaryWorkspaceState;
          const focusTab = msg.focusTab as SecretaryTab | undefined;
          this.latestWorkspace = ws;
          this.callbacks.onWorkspaceUpdate(ws, focusTab);
        }
        break;
      }
      case 'pending_google_action': {
        if (msg.action) {
          this.callbacks.onPendingGoogleAction(msg.action as PendingVoiceGoogleAction);
        }
        break;
      }
      case 'uno_update': {
        if (msg.unoGame) {
          const nextUno = msg.unoGame as UnoGameState;
          this.latestUno = nextUno;
          this.callbacks.onUnoUpdate(nextUno, Boolean(msg.focusTab));
        }
        break;
      }
      case 'zandari_update': {
        if (msg.zandariGame) {
          const nextZ = msg.zandariGame as ZandariGameState;
          this.latestZandari = nextZ;
          this.callbacks.onZandariUpdate?.(nextZ, Boolean(msg.focusTab));
        }
        break;
      }
      case 'browser_page': {
        if (msg.page) {
          this.callbacks.onBrowserPage?.(msg.page as WebPageSnapshot, Boolean(msg.open));
        }
        break;
      }
      case 'browser_agent': {
        if (msg.result) {
          this.callbacks.onBrowserAgent?.(msg.result as WebAgentResult, Boolean(msg.open));
        }
        break;
      }
      case 'browser_control': {
        if (typeof msg.action === 'string' && msg.action.length > 0) {
          const query = typeof msg.query === 'string' ? msg.query : undefined;
          this.callbacks.onBrowserControl?.(msg.action, query);
        }
        break;
      }
      case 'search_gmail_request': {
        if (typeof msg.query === 'string') {
          this.callbacks.onSearchGmailRequest?.(msg.query);
        }
        break;
      }
      case 'memory_save': {
        if (msg.item) {
          this.callbacks.onMemorySave?.(msg.item as MemoryItem);
        }
        break;
      }
      case 'memory_open': {
        if (typeof msg.memoryId === 'string') {
          this.callbacks.onMemoryOpen?.(msg.memoryId);
        }
        break;
      }
      case 'schedule_request': {
        if (msg.shift) {
          const rawLead = Number(msg.leadMinutes ?? this.latestAlarmLeadMinutes);
          const lead = ([15, 30, 45, 60, 90].includes(rawLead)
            ? rawLead
            : this.latestAlarmLeadMinutes) as AlarmLeadMinutes;
          this.callbacks.onScheduleRequest?.(msg.shift as Partial<WorkShiftEntry>, lead);
        }
        break;
      }
      case 'alarm_request': {
        if (msg.alarm) {
          this.callbacks.onAlarmRequest?.(
            msg.alarm as Omit<AlarmRecord, 'id' | 'enabled' | 'triggered' | 'createdAt'>,
          );
        }
        break;
      }
      case 'alarm_delete': {
        if (typeof msg.alarmId === 'string') {
          this.callbacks.onAlarmDelete?.(msg.alarmId);
        }
        break;
      }
      case 'request_client_tool': {
        if (typeof msg.requestId === 'string' && typeof msg.tool === 'string') {
          this.callbacks.onClientToolRequest?.(
            msg.requestId,
            msg.tool,
            (msg.args && typeof msg.args === 'object' ? msg.args : {}) as Record<string, unknown>,
          );
        }
        break;
      }
      case 'input_transcript': {
        if (typeof msg.text === 'string' && msg.text.trim()) {
          this.callbacks.onTranscript('user', msg.text);
        }
        break;
      }
      case 'output_transcript': {
        if (typeof msg.text === 'string' && msg.text.trim()) {
          this.callbacks.onTranscript('assistant', msg.text);
        }
        break;
      }
      case 'turn_complete': {
        // Always clear thinking flag on turn_complete so mic never gets stuck in Razmišljam...
        this.isModelThinking = false;
        if (this.thinkingWatchdogTimer !== null) {
          window.clearTimeout(this.thinkingWatchdogTimer);
          this.thinkingWatchdogTimer = null;
        }
        if (this.inputCtx && this.inputCtx.state === 'suspended' && typeof document !== 'undefined' && !document.hidden) {
          void this.inputCtx.resume().then(() => this.updateDerivedPhase()).catch(() => {});
        }
        this.updateDerivedPhase();
        break;
      }
      case 'error': {
        const message =
          typeof msg.message === 'string' ? msg.message : 'Došlo je do greške u komunikaciji.';
        this.userStopped = true;
        this.detachLifecycleListeners();
        this.clearWatchdogs();
        this.clearAudioQueue();
        this.cleanupSocketOnly();
        this.cleanupAudio();
        this.setPhase('error');
        this.callbacks.onError(message);
        break;
      }
    }
  }

  private enqueuePcm24k(base64: string) {
    const ctx = this.outputCtx;
    const gain = this.outputGain;
    if (!ctx || !gain) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const pcm16 = base64ToInt16Array(base64);
    const float32 = new Float32Array(pcm16.length);
    for (let i = 0; i < pcm16.length; i++) {
      float32[i] = pcm16[i] / (pcm16[i] < 0 ? 0x8000 : 0x7fff);
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gain);

    const now = ctx.currentTime;
    if (this.nextStartTime < now + 0.015) {
      this.nextStartTime = now + 0.02;
    }

    const startAt = this.nextStartTime;
    this.nextStartTime += audioBuffer.duration;

    this.activeSources.add(source);
    if (!this.isWorking) {
      this.setPhase('speaking');
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.isModelThinking = false;
        if (this.inputCtx && this.inputCtx.state === 'suspended' && typeof document !== 'undefined' && !document.hidden) {
          void this.inputCtx.resume().then(() => this.updateDerivedPhase()).catch(() => {});
        } else {
          this.updateDerivedPhase();
        }
      }
    };

    source.start(startAt);
  }

  private clearAudioQueue() {
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    } else {
      this.nextStartTime = 0;
    }
  }

  private cleanupAudio() {
    this.clearAudioQueue();
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      try {
        this.workletNode.disconnect();
      } catch {
        // ignore
      }
      this.workletNode = null;
    }
    if (this.inputSource) {
      try {
        this.inputSource.disconnect();
      } catch {
        // ignore
      }
      this.inputSource = null;
    }
    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // ignore
      }
      this.silentGain = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      this.inputCtx.onstatechange = null;
      void this.inputCtx.close();
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      this.outputCtx.onstatechange = null;
      void this.outputCtx.close();
      this.outputCtx = null;
    }
    this.inputAnalyser = null;
    this.outputAnalyser = null;
    this.outputGain = null;
  }
}
