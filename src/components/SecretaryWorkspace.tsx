import { memo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  Calendar,
  Check,
  CheckSquare,
  Download,
  ExternalLink,
  FileText,
  Film,
  Gamepad2,
  Image as ImageIcon,
  Link2,
  Mail,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Spade,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  getCurrentTimeShort,
  getPriorityLabel,
} from '../shared/secretaryData';
import type {
  SecretaryAttachment,
  SecretaryEvent,
  SecretaryMessage,
  SecretaryNote,
  SecretaryTab,
  SecretaryWorkspaceState,
} from '../shared/secretaryData';
import {
  ALARM_LEAD_OPTIONS,
  MEMORY_CATEGORY_SHORT,
  formatBosnianDateShort,
  formatBytes,
  searchMemories,
} from '../shared/memoryData';
import type {
  AlarmLeadMinutes,
  AlarmRecord,
  MemoryCategory,
  MemoryItem,
} from '../shared/memoryData';
import type { UnoColor, UnoGameState } from '../shared/unoGame';
import { UnoGamePanel } from './UnoGamePanel';
import type {
  ZandariGameState,
  ZandariHistoryRecord,
  ZandariRules,
  ZandariStats,
} from '../shared/zandariEngine';
import { ZandariGamePanel } from './ZandariGamePanel';
import { downloadShiftIcs } from '../lib/alarmManager';

interface SecretaryWorkspaceProps {
  workspace: SecretaryWorkspaceState;
  activeTab: SecretaryTab;
  onTabChange: (tab: SecretaryTab) => void;
  hasGoogleToken?: boolean;
  isLoadingGoogle?: boolean;
  googleError?: string | null;
  onRefreshGoogle?: () => void;
  onRequestReauth?: () => void;
  onReplyMessage: (msg: SecretaryMessage, replyText: string) => void;
  onMarkMessageRead: (msg: SecretaryMessage) => void;
  onDeleteMessage: (msg: SecretaryMessage) => void;
  onSearchGmail?: (query: string) => void;
  onOpenEmailLink?: (url: string) => void;
  onOpenAttachment?: (msg: SecretaryMessage, att: SecretaryAttachment) => void;
  onAnalyzeMessage?: (msg: SecretaryMessage) => void;
  onGenerateDraft?: (msg: SecretaryMessage) => Promise<string | null>;
  onSaveGmailDraft?: (msg: SecretaryMessage, draftText: string) => void;
  isSearchingGmail?: boolean;
  onAddTask: (title: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddEvent: (evt: Omit<SecretaryEvent, 'id'>) => void;
  onDeleteEvent: (evt: SecretaryEvent) => void;
  onAddNote: (note: Omit<SecretaryNote, 'id' | 'updatedAt'>) => void;
  onDeleteNote: (id: string) => void;
  memories?: MemoryItem[];
  alarms?: AlarmRecord[];
  defaultAlarmLeadMinutes?: AlarmLeadMinutes;
  notificationPermission?: NotificationPermission | 'unsupported';
  storageUsageBytes?: number;
  onOpenMemory?: (item: MemoryItem) => void;
  onDeleteMemoryRequest?: (item: MemoryItem) => void;
  onChangeAlarmLead?: (mins: AlarmLeadMinutes) => void;
  onToggleAlarm?: (id: string) => void;
  onDeleteAlarm?: (id: string) => void;
  onRequestNotificationPermission?: () => void;
  onTriggerAttach?: () => void;
  onClearConversationMemories?: () => void;
  unoGame: UnoGameState;
  onUnoStart: () => void;
  onUnoPlayCard: (cardId: string) => void;
  onUnoChooseWildColor: (color: UnoColor) => void;
  onUnoDraw: () => void;
  onUnoPass: () => void;
  onUnoCallUno: () => void;
  zandariGame?: ZandariGameState;
  zandariRules?: ZandariRules;
  zandariHistory?: ZandariHistoryRecord[];
  zandariStats?: ZandariStats;
  zandariSoundEnabled?: boolean;
  onZandariToggleSound?: () => void;
  onZandariStartMatch?: (rules: ZandariRules) => void;
  onZandariUpdateRules?: (rules: ZandariRules) => void;
  onZandariCutDeck?: (fraction: number) => void;
  onZandariSelectCard?: (cardId: string | null) => void;
  onZandariPlayMove?: (cardId: string, selectedTableIds: string[], expectedSeq: number) => void;
  onZandariNextHand?: () => void;
  onZandariResetToMenu?: () => void;
  onZandariClearHistory?: () => void;
  onZandariDismissVoiceConfirm?: () => void;
  onZandariInvalidMove?: (reason: string) => void;
}

function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2 animate-pulse" aria-label="Učitavanje...">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="glass-item rounded-2xl px-3.5 py-3 space-y-2"
        >
          <div className="flex justify-between gap-4">
            <div className="h-3.5 w-32 rounded bg-white/[0.12]" />
            <div className="h-3 w-12 rounded bg-white/[0.08]" />
          </div>
          <div className="h-3 w-48 rounded bg-white/[0.09]" />
          <div className="h-2.5 w-full rounded bg-white/[0.06]" />
        </div>
      ))}
    </div>
  );
}

export const SecretaryWorkspace = memo(function SecretaryWorkspace({
  workspace,
  activeTab,
  onTabChange,
  hasGoogleToken = true,
  isLoadingGoogle = false,
  googleError = null,
  onRefreshGoogle,
  onRequestReauth,
  onReplyMessage,
  onMarkMessageRead,
  onDeleteMessage,
  onSearchGmail,
  onOpenEmailLink,
  onOpenAttachment,
  onAnalyzeMessage,
  onGenerateDraft,
  onSaveGmailDraft,
  isSearchingGmail = false,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddEvent,
  onDeleteEvent,
  onAddNote,
  onDeleteNote,
  memories = [],
  alarms = [],
  defaultAlarmLeadMinutes = 45,
  notificationPermission = 'default',
  storageUsageBytes = 0,
  onOpenMemory,
  onDeleteMemoryRequest,
  onChangeAlarmLead,
  onToggleAlarm,
  onDeleteAlarm,
  onRequestNotificationPermission,
  onTriggerAttach,
  onClearConversationMemories,
  unoGame,
  onUnoStart,
  onUnoPlayCard,
  onUnoChooseWildColor,
  onUnoDraw,
  onUnoPass,
  onUnoCallUno,
  zandariGame,
  zandariRules,
  zandariHistory = [],
  zandariStats,
  zandariSoundEnabled = true,
  onZandariToggleSound,
  onZandariStartMatch,
  onZandariUpdateRules,
  onZandariCutDeck,
  onZandariSelectCard,
  onZandariPlayMove,
  onZandariNextHand,
  onZandariResetToMenu,
  onZandariClearHistory,
  onZandariDismissVoiceConfirm,
  onZandariInvalidMove,
}: SecretaryWorkspaceProps) {
  const [expandedMsgId, setExpandedMsgId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [gmailQuery, setGmailQuery] = useState('');
  const [draftBusyId, setDraftBusyId] = useState<string | null>(null);

  const [newTaskTitle, setNewTaskTitle] = useState('');

  const [showAddEvent, setShowAddEvent] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDate, setEvtDate] = useState('Danas');
  const [evtTime, setEvtTime] = useState('14:00');
  const [evtLocation, setEvtLocation] = useState('');

  const [showAddNote, setShowAddNote] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [memorySearch, setMemorySearch] = useState('');
  const [memoryFilter, setMemoryFilter] = useState<MemoryCategory | 'sve' | 'alarmi'>('sve');

  const unreadCount = workspace.messages.filter((m) => m.unread).length;
  const openTasksCount = workspace.tasks.filter((t) => !t.done).length;
  const memoryCount = memories.length > 0 ? memories.length : workspace.notes.length;
  const activeAlarmsCount = alarms.filter((a) => a.enabled && !a.triggered).length;

  const tabs: Array<{ id: SecretaryTab; label: string; count?: number; Icon: typeof Mail }> = [
    { id: 'poruke', label: 'Poruke', count: unreadCount || undefined, Icon: Mail },
    { id: 'raspored', label: 'Kalendar', count: workspace.events.length || undefined, Icon: Calendar },
    { id: 'zadaci', label: 'Zadaci', count: openTasksCount || undefined, Icon: CheckSquare },
    { id: 'biljeske', label: 'Bilješke', count: memoryCount || undefined, Icon: StickyNote },
    {
      id: 'uno',
      label: 'UNO',
      count: unoGame.started && !unoGame.winner ? unoGame.playerHand.length : undefined,
      Icon: Gamepad2,
    },
    {
      id: 'zandari',
      label: 'Žandari',
      count:
        zandariGame && zandariGame.phase === 'PLAYING'
          ? zandariGame.players.find((p) => p.isHuman)?.hand.length
          : undefined,
      Icon: Spade,
    },
  ];

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddTask(newTaskTitle.trim());
    setNewTaskTitle('');
  };

  const handleSubmitEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim()) return;
    onAddEvent({
      title: evtTitle.trim(),
      date: evtDate.trim() || 'Danas',
      time: evtTime.trim() || '12:00',
      location: evtLocation.trim() || undefined,
      source: 'calendar',
    });
    setEvtTitle('');
    setEvtLocation('');
    setShowAddEvent(false);
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    onAddNote({
      title: noteTitle.trim() || 'Bilješka',
      content: noteContent.trim(),
    });
    setNoteTitle('');
    setNoteContent('');
    setShowAddNote(false);
  };

  const handleSendReply = (msg: SecretaryMessage) => {
    const text = (replyDrafts[msg.id] ?? '').trim();
    if (!text) return;
    onReplyMessage(msg, text);
    setReplyDrafts((prev) => ({ ...prev, [msg.id]: '' }));
  };

  const handleDraftWithAi = async (msg: SecretaryMessage) => {
    if (!onGenerateDraft) return;
    setDraftBusyId(msg.id);
    try {
      const drafted = await onGenerateDraft(msg);
      if (drafted) {
        setReplyDrafts((prev) => ({ ...prev, [msg.id]: drafted }));
      }
    } finally {
      setDraftBusyId(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchGmail?.(gmailQuery.trim());
  };

  return (
    <section
      aria-label="Radni sto sekretarice i UNO igra"
      className="glass-panel flex min-h-0 flex-1 flex-col rounded-3xl overflow-hidden"
    >
      {activeTab === 'uno' ? (
        <UnoGamePanel
          game={unoGame}
          onClose={() => onTabChange('poruke')}
          onStartGame={onUnoStart}
          onPlayCard={onUnoPlayCard}
          onChooseWildColor={onUnoChooseWildColor}
          onDrawCard={onUnoDraw}
          onPassTurn={onUnoPass}
          onCallUno={onUnoCallUno}
        />
      ) : activeTab === 'zandari' && zandariGame && zandariRules && zandariStats ? (
        <ZandariGamePanel
          game={zandariGame}
          savedRules={zandariRules}
          history={zandariHistory}
          stats={zandariStats}
          soundEnabled={zandariSoundEnabled}
          onToggleSound={() => onZandariToggleSound?.()}
          onClose={() => onTabChange('poruke')}
          onStartMatch={(r) => onZandariStartMatch?.(r)}
          onUpdateRules={(r) => onZandariUpdateRules?.(r)}
          onCutDeck={(f) => onZandariCutDeck?.(f)}
          onSelectCard={(id) => onZandariSelectCard?.(id)}
          onPlayMove={(cId, tIds, seq) => onZandariPlayMove?.(cId, tIds, seq)}
          onNextHand={() => onZandariNextHand?.()}
          onResetToMenu={() => onZandariResetToMenu?.()}
          onClearHistory={() => onZandariClearHistory?.()}
          onDismissVoiceConfirm={() => onZandariDismissVoiceConfirm?.()}
          onInvalidMove={(reason) => onZandariInvalidMove?.(reason)}
        />
      ) : (
        <>
          {/* Glass 6-Tab Segmented Bar */}
          <div className="shrink-0 p-1 sm:p-1.5 border-b border-white/[0.1]">
            <div className="grid grid-cols-6 gap-0.5 rounded-2xl bg-black/25 p-0.5 sm:p-1 border border-white/[0.06]">
              {tabs.map(({ id, label, count, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onTabChange(id)}
                    className={`flex min-h-[36px] sm:min-h-[38px] min-w-0 items-center justify-center gap-0.5 sm:gap-1 rounded-xl px-0.5 sm:px-1.5 text-[10px] sm:text-[11px] font-medium transition-all duration-200 whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white/[0.15] text-[#fff6f0] border border-white/22 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28)]'
                        : 'text-[#cdb5aa] border border-transparent hover:text-[#faf1ea] hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 hidden md:block" />
                    <span className="truncate">{label}</span>
                    {count !== undefined && (
                      <span
                        className={`font-mono-num text-[9px] sm:text-[10px] shrink-0 ${
                          active ? 'text-[#f2c6af]' : 'text-[#9e8378]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Google API Error Banner */}
          {googleError && (
            <div className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#ff9da6]/35 bg-[#c4343e]/20 px-3 py-2 text-[11px] text-[#ffd4d8] shrink-0">
              <span className="truncate">{googleError}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {onRefreshGoogle && (
                  <button
                    type="button"
                    onClick={onRefreshGoogle}
                    className="rounded-lg bg-white/[0.12] px-2 py-1 text-[10px] font-medium hover:bg-white/[0.2]"
                  >
                    Pokušaj
                  </button>
                )}
                {onRequestReauth && (
                  <button
                    type="button"
                    onClick={onRequestReauth}
                    className="rounded-lg bg-white/[0.16] px-2 py-1 text-[10px] font-medium hover:bg-white/[0.24]"
                  >
                    Sinhronizuj
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2.5 sm:px-3.5 py-2 sm:py-2.5 space-y-2">
            {activeTab === 'poruke' && (
              <>
                <div className="flex items-center justify-between gap-2 pb-0.5">
                  <p className="text-[11px] text-[#c9aca0]">
                    {isLoadingGoogle
                      ? 'Učitavam Gmail...'
                      : !hasGoogleToken
                        ? 'Gmail · Potrebno osvježenje veze'
                        : unreadCount === 0
                          ? 'Gmail · Sve pročitano'
                          : `Gmail · ${unreadCount} nepročitan${unreadCount === 1 ? 'a' : 'ih'}`}
                  </p>
                  {hasGoogleToken && onRefreshGoogle && (
                    <button
                      type="button"
                      onClick={onRefreshGoogle}
                      disabled={isLoadingGoogle}
                      aria-label="Osvježi Gmail"
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/[0.08] border border-white/[0.12] px-2 text-[11px] text-[#f1ded4] hover:bg-white/[0.14] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${isLoadingGoogle ? 'animate-spin' : ''}`} />
                      Osvježi
                    </button>
                  )}
                </div>

                {hasGoogleToken && onSearchGmail && (
                  <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#a88c80]" />
                      <input
                        type="text"
                        value={gmailQuery}
                        onChange={(e) => setGmailQuery(e.target.value)}
                        placeholder="Pretraži nove i stare poruke..."
                        className="h-8 w-full rounded-xl bg-black/28 border border-white/[0.11] pl-7 pr-2.5 text-[11px] text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isSearchingGmail}
                      className="h-8 shrink-0 rounded-xl bg-white/[0.08] border border-white/[0.12] px-2.5 text-[11px] text-[#f1ded4] hover:bg-white/[0.14] disabled:opacity-45 cursor-pointer"
                    >
                      {isSearchingGmail ? '...' : 'Traži'}
                    </button>
                  </form>
                )}

                {!hasGoogleToken && !isLoadingGoogle ? (
                  <div className="glass-item rounded-2xl p-4 text-center space-y-2.5 my-2">
                    <p className="text-xs text-[#e6cfc4] leading-relaxed">
                      Prijavljen si, ali pregledač traži jedno dodirivanje za učitavanje svježih poruka iz Gmail-a.
                    </p>
                    {onRequestReauth && (
                      <button
                        type="button"
                        onClick={onRequestReauth}
                        className="glass-pill-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[#fff6f0] cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Učitaj Gmail i Kalendar
                      </button>
                    )}
                  </div>
                ) : isLoadingGoogle && workspace.messages.length === 0 ? (
                <ListSkeleton rows={3} />
              ) : workspace.messages.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#b99c90]">
                  Nema poruka u Gmail sandučetu.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {workspace.messages.map((msg) => {
                    const expanded = expandedMsgId === msg.id;
                    return (
                      <li
                        key={msg.id}
                        className={`glass-item rounded-2xl transition ${
                          msg.unread ? 'border-white/22 bg-white/[0.08]' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedMsgId(expanded ? null : msg.id)}
                          className="w-full px-3 py-2.5 text-left"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span
                              className={`text-xs truncate ${
                                msg.unread
                                  ? 'font-semibold text-[#fff7f2]'
                                  : 'font-medium text-[#e4d0c6]'
                              }`}
                            >
                              {msg.sender}
                            </span>
                            <span className="font-mono-num text-[10px] text-[#b49689] shrink-0">
                              {msg.timestamp}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#dfc6ba] truncate">
                            {msg.important ? 'Važno · ' : ''}
                            {msg.subject}
                            {msg.replied ? ' · Odgovoreno' : msg.unread ? ' · Novo' : ''}
                            {msg.links && msg.links.length > 0 ? ` · ${msg.links.length} link` : ''}
                            {msg.attachments && msg.attachments.length > 0
                              ? ` · ${msg.attachments.length} prilog`
                              : ''}
                          </p>
                          {!expanded && (
                            <p className="mt-0.5 text-[11px] text-[#ad8f83] line-clamp-1">
                              {msg.body}
                            </p>
                          )}
                        </button>

                        {expanded && (
                          <div className="px-3 pb-3 pt-1 space-y-2 border-t border-white/[0.08]">
                            <p className="text-xs leading-relaxed text-[#f1e0d6] whitespace-pre-wrap">
                              {msg.body}
                            </p>

                            {/* Detected Links & PDFs in Email */}
                            {msg.links && msg.links.length > 0 && onOpenEmailLink && (
                              <div className="space-y-1">
                                <p className="inline-flex items-center gap-1 text-[10px] text-[#d5b5a5]">
                                  <Link2 className="h-3 w-3" />
                                  Linkovi u poruci ({msg.links.length})
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.links.slice(0, 6).map((lnk) => (
                                    <button
                                      key={lnk.url}
                                      type="button"
                                      onClick={() => onOpenEmailLink(lnk.url)}
                                      className="inline-flex max-w-full items-center gap-1 rounded-lg border border-white/[0.14] bg-black/28 px-2 py-1 text-[10px] text-[#f4d4c2] hover:bg-white/[0.12] cursor-pointer"
                                    >
                                      {lnk.isPdf ? (
                                        <FileText className="h-3 w-3 shrink-0 text-[#f0c0a5]" />
                                      ) : (
                                        <ExternalLink className="h-3 w-3 shrink-0 text-[#f0c0a5]" />
                                      )}
                                      <span className="truncate max-w-[180px]">{lnk.label}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Email Attachments */}
                            {msg.attachments && msg.attachments.length > 0 && onOpenAttachment && (
                              <div className="space-y-1">
                                <p className="inline-flex items-center gap-1 text-[10px] text-[#d5b5a5]">
                                  <Paperclip className="h-3 w-3" />
                                  Prilozi ({msg.attachments.length})
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.attachments.map((att) => (
                                    <button
                                      key={att.attachmentId}
                                      type="button"
                                      onClick={() => onOpenAttachment(msg, att)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-[#f0c0a5]/30 bg-[#f0c0a5]/[0.08] px-2 py-1 text-[10px] text-[#ffdfcd] hover:bg-[#f0c0a5]/[0.16] cursor-pointer"
                                    >
                                      <FileText className="h-3 w-3 shrink-0" />
                                      <span className="truncate max-w-[180px]">{att.filename}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {msg.replyText && (
                              <div className="rounded-xl bg-black/25 border border-white/[0.08] px-2.5 py-1.5">
                                <p className="text-[10px] text-[#e7b89c]">Poslan odgovor:</p>
                                <p className="mt-0.5 text-[11px] text-[#f3e4db]">{msg.replyText}</p>
                              </div>
                            )}

                            {/* Reply Input (triggers explicit confirmation dialog before Gmail send!) */}
                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="text"
                                value={replyDrafts[msg.id] ?? ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({ ...prev, [msg.id]: e.target.value }))
                                }
                                placeholder="Napiši odgovor za Gmail..."
                                className="min-w-0 flex-1 h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2.5 text-[11px] text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleSendReply(msg)}
                                disabled={!(replyDrafts[msg.id] ?? '').trim()}
                                aria-label="Pošalji odgovor"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.14] border border-white/20 text-[#fff6f0] hover:bg-white/[0.22] disabled:opacity-40"
                              >
                                <Send className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {onAnalyzeMessage && (
                                <button
                                  type="button"
                                  onClick={() => onAnalyzeMessage(msg)}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[10px] text-[#f2c8b0] hover:bg-white/[0.08] cursor-pointer"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  Sažmi
                                </button>
                              )}
                              {onGenerateDraft && (
                                <button
                                  type="button"
                                  onClick={() => void handleDraftWithAi(msg)}
                                  disabled={draftBusyId === msg.id}
                                  className="h-7 rounded-lg px-2 text-[10px] text-[#e6c4b1] hover:bg-white/[0.08] disabled:opacity-45 cursor-pointer"
                                >
                                  {draftBusyId === msg.id ? 'Pišem...' : 'AI nacrt'}
                                </button>
                              )}
                              {onSaveGmailDraft && (replyDrafts[msg.id] ?? '').trim() && (
                                <button
                                  type="button"
                                  onClick={() => onSaveGmailDraft(msg, (replyDrafts[msg.id] ?? '').trim())}
                                  className="h-7 rounded-lg px-2 text-[10px] text-[#e6c4b1] hover:bg-white/[0.08] cursor-pointer"
                                >
                                  Spremi nacrt
                                </button>
                              )}
                              {msg.unread && (
                                <button
                                  type="button"
                                  onClick={() => onMarkMessageRead(msg)}
                                  className="h-7 rounded-lg px-2 text-[11px] text-[#e6c4b1] hover:bg-white/[0.08]"
                                >
                                  Označi pročitano
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteMessage(msg)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] text-[#c7a598] hover:bg-white/[0.07] hover:text-[#f7a8a0]"
                              >
                                <Trash2 className="h-3 w-3" />
                                U smeće
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          {activeTab === 'raspored' && (
            <>
              <div className="flex items-center justify-between pb-0.5 gap-2">
                <p className="text-[11px] text-[#c9aca0]">
                  {isLoadingGoogle
                    ? 'Učitavam kalendar...'
                    : !hasGoogleToken
                      ? 'Kalendar · Potrebno osvježenje veze'
                      : `Google Kalendar · ${workspace.events.length}`}
                </p>
                <div className="flex items-center gap-1.5">
                  {hasGoogleToken && onRefreshGoogle && (
                    <button
                      type="button"
                      onClick={onRefreshGoogle}
                      disabled={isLoadingGoogle}
                      aria-label="Osvježi kalendar"
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.08] border border-white/[0.12] text-[#f1ded4] hover:bg-white/[0.14] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${isLoadingGoogle ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAddEvent((v) => !v)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/[0.08] border border-white/[0.14] px-2 text-[11px] font-medium text-[#faf1ea] transition hover:bg-white/[0.14] whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3" />
                    Termin
                  </button>
                </div>
              </div>

              {showAddEvent && (
                <form
                  onSubmit={handleSubmitEvent}
                  className="glass-item rounded-2xl p-2.5 space-y-2"
                >
                  <input
                    type="text"
                    value={evtTitle}
                    onChange={(e) => setEvtTitle(e.target.value)}
                    placeholder="Naziv događaja"
                    className="w-full h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2.5 text-xs text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={evtDate}
                      onChange={(e) => setEvtDate(e.target.value)}
                      placeholder="Dan (Danas/Sutra)"
                      className="h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2.5 text-xs text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={evtTime}
                      onChange={(e) => setEvtTime(e.target.value)}
                      placeholder="14:00"
                      className="h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2.5 text-xs font-mono-num text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={evtLocation}
                    onChange={(e) => setEvtLocation(e.target.value)}
                    placeholder="Lokacija (opcionalno)"
                    className="w-full h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2.5 text-xs text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddEvent(false)}
                      className="h-7 rounded-lg px-2.5 text-[11px] text-[#c9aca0] hover:text-white"
                    >
                      Odustani
                    </button>
                    <button
                      type="submit"
                      className="h-7 rounded-lg bg-white/[0.16] border border-white/25 px-3 text-[11px] font-medium text-white hover:bg-white/[0.24]"
                    >
                      Zakaži
                    </button>
                  </div>
                </form>
              )}

              {!hasGoogleToken && !isLoadingGoogle ? (
                <div className="glass-item rounded-2xl p-4 text-center space-y-2.5 my-2">
                  <p className="text-xs text-[#e6cfc4] leading-relaxed">
                    Prijavljen si, ali pregledač traži jedno dodirivanje za učitavanje Google Kalendara.
                  </p>
                  {onRequestReauth && (
                    <button
                      type="button"
                      onClick={onRequestReauth}
                      className="glass-pill-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[#fff6f0] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Učitaj Gmail i Kalendar
                    </button>
                  )}
                </div>
              ) : isLoadingGoogle && workspace.events.length === 0 ? (
                <ListSkeleton rows={3} />
              ) : workspace.events.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#b99c90]">
                  Nema nadolazećih događaja u Google Kalendaru.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {workspace.events.map((evt) => (
                    <li
                      key={evt.id}
                      className="glass-item flex items-center gap-2.5 rounded-2xl px-3 py-2.5"
                    >
                      <div className="w-[54px] shrink-0 text-center rounded-xl bg-black/25 border border-white/[0.08] py-1">
                        <p className="font-mono-num text-[11px] font-semibold text-[#f3ccb4]">
                          {evt.time}
                        </p>
                        <p className="text-[9px] text-[#b49689] truncate px-0.5">{evt.date}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[#faf1ea] truncate">{evt.title}</p>
                        {evt.location && (
                          <p className="mt-0.5 text-[10px] text-[#b49689] truncate">{evt.location}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(evt)}
                        aria-label="Ukloni termin"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9e8378] hover:bg-white/[0.08] hover:text-[#f7a8a0]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {activeTab === 'zadaci' && (
            <>
              <form onSubmit={handleSubmitTask} className="flex items-center gap-2 pb-0.5">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Novi zadatak ili recite Amini..."
                  className="min-w-0 flex-1 h-9 rounded-xl bg-black/28 border border-white/[0.12] px-3 text-xs text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Dodaj zadatak"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.12] border border-white/20 text-[#faf1ea] transition hover:bg-white/[0.2] active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>

              {workspace.tasks.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#b99c90]">
                  Nemate aktivnih zadataka.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {workspace.tasks.map((task) => (
                    <li
                      key={task.id}
                      className="glass-item flex items-center gap-2.5 rounded-2xl px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        aria-label={task.done ? 'Označi kao nezavršeno' : 'Označi kao završeno'}
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                          task.done
                            ? 'bg-[#e2a788]/30 border-[#e2a788]/60 text-[#fff6f0]'
                            : 'bg-black/20 border-white/25 hover:border-white/45'
                        }`}
                      >
                        {task.done && <Check className="h-3 w-3" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs leading-snug ${
                            task.done ? 'line-through text-[#9e8378]' : 'text-[#faf1ea]'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#b49689]">
                          {getPriorityLabel(task.priority)}
                          {task.due ? ` · ${task.due}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label="Obriši zadatak"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9e8378] hover:bg-white/[0.08] hover:text-[#f7a8a0]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {activeTab === 'biljeske' && (
            <>
              <div className="flex items-center justify-between gap-2 pb-0.5">
                <p className="text-[11px] text-[#c9aca0] truncate">
                  {memoryFilter === 'alarmi'
                    ? `${activeAlarmsCount} aktivn${activeAlarmsCount === 1 ? 'i alarm' : 'ih alarma'}`
                    : `${memories.length} memorij${memories.length === 1 ? 'a' : 'a'}${storageUsageBytes > 0 ? ` · ${formatBytes(storageUsageBytes)}` : ''}`}
                </p>
                <div className="flex items-center gap-1 shrink-0">
                  {onClearConversationMemories &&
                    memoryFilter !== 'alarmi' &&
                    memories.some((m) => !m.mediaId && (m.category === 'vazni_razgovori' || m.source === 'live_voice')) && (
                      <button
                        type="button"
                        onClick={onClearConversationMemories}
                        title="Očisti memoriju razgovora"
                        aria-label="Očisti memoriju razgovora"
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/[0.06] border border-white/[0.12] px-2 text-[11px] font-medium text-[#e0b8b8] transition hover:bg-[#7d2631]/45 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Očisti
                      </button>
                    )}
                  {onTriggerAttach && (
                    <button
                      type="button"
                      onClick={onTriggerAttach}
                      aria-label="Pošalji sliku, video ili PDF"
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/[0.08] border border-white/[0.14] px-2 text-[11px] font-medium text-[#f4d4c2] transition hover:bg-white/[0.14] whitespace-nowrap cursor-pointer"
                    >
                      <Paperclip className="h-3 w-3" />
                      Prilog
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAddNote((v) => !v)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/[0.08] border border-white/[0.14] px-2 text-[11px] font-medium text-[#faf1ea] transition hover:bg-white/[0.14] whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Nova
                  </button>
                </div>
              </div>

              {/* Natural-language memory search */}
              {memoryFilter !== 'alarmi' && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#a88c80]" />
                  <input
                    type="text"
                    value={memorySearch}
                    onChange={(e) => setMemorySearch(e.target.value)}
                    placeholder="Pretraži slike, video, PDF, rasporede..."
                    className="h-8 w-full rounded-xl bg-black/28 border border-white/[0.11] pl-7 pr-2.5 text-[11px] text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                  />
                </div>
              )}

              {/* Organized Category Chips + Alarms */}
              <div className="flex gap-1 overflow-x-auto pb-0.5 thin-scroll">
                <button
                  type="button"
                  onClick={() => setMemoryFilter('sve')}
                  className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-medium transition cursor-pointer ${
                    memoryFilter === 'sve'
                      ? 'bg-white/[0.16] border-white/25 text-[#fff6f0]'
                      : 'bg-black/20 border-white/[0.08] text-[#c7aca0] hover:bg-white/[0.08]'
                  }`}
                >
                  Sve
                </button>
                <button
                  type="button"
                  onClick={() => setMemoryFilter('alarmi')}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium transition cursor-pointer ${
                    memoryFilter === 'alarmi'
                      ? 'bg-[#f0c0a5]/25 border-[#f0c0a5]/55 text-[#fff6f0]'
                      : 'bg-black/20 border-white/[0.08] text-[#f0c8b0] hover:bg-white/[0.08]'
                  }`}
                >
                  <AlarmClock className="h-3 w-3" />
                  Alarmi{activeAlarmsCount > 0 ? ` (${activeAlarmsCount})` : ''}
                </button>
                {(Object.keys(MEMORY_CATEGORY_SHORT) as MemoryCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMemoryFilter(cat)}
                    className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-medium transition cursor-pointer ${
                      memoryFilter === cat
                        ? 'bg-white/[0.16] border-white/25 text-[#fff6f0]'
                        : 'bg-black/20 border-white/[0.08] text-[#c7aca0] hover:bg-white/[0.08]'
                    }`}
                  >
                    {MEMORY_CATEGORY_SHORT[cat]}
                  </button>
                ))}
              </div>

              {showAddNote && (
                <form
                  onSubmit={handleSubmitNote}
                  className="glass-item rounded-2xl p-2.5 space-y-2"
                >
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Naslov bilješke"
                    className="w-full h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2.5 text-xs text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none"
                  />
                  <textarea
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    rows={2}
                    placeholder="Sadržaj..."
                    className="w-full rounded-xl bg-black/30 border border-white/[0.12] px-2.5 py-1.5 text-xs text-[#faf1ea] placeholder:text-[#9c8177] focus:border-[#f0c0a5]/60 focus:outline-none resize-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddNote(false)}
                      className="h-7 rounded-lg px-2.5 text-[11px] text-[#c9aca0] hover:text-white"
                    >
                      Odustani
                    </button>
                    <button
                      type="submit"
                      className="h-7 rounded-lg bg-white/[0.16] border border-white/25 px-3 text-[11px] font-medium text-white hover:bg-white/[0.24]"
                    >
                      Spremi
                    </button>
                  </div>
                </form>
              )}

              {memoryFilter === 'alarmi' ? (
                <div className="space-y-2">
                  <div className="glass-item rounded-2xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium text-[#f4d4c2]">
                        Alarm prije posla: {defaultAlarmLeadMinutes} min
                      </p>
                      {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && onRequestNotificationPermission && (
                        <button
                          type="button"
                          onClick={onRequestNotificationPermission}
                          className="rounded-lg bg-white/[0.12] border border-white/20 px-2 py-1 text-[10px] text-[#fff4ec] hover:bg-white/[0.2] cursor-pointer"
                        >
                          Dozvoli obavijesti
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {ALARM_LEAD_OPTIONS.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => onChangeAlarmLead?.(mins)}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-medium cursor-pointer ${
                            defaultAlarmLeadMinutes === mins
                              ? 'bg-[#f0c0a5]/25 border-[#f0c0a5]/60 text-[#fff6f0]'
                              : 'bg-black/25 border-white/[0.1] text-[#cdb5aa] hover:bg-white/[0.08]'
                          }`}
                        >
                          {mins} min
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] leading-snug text-[#b99c90]">
                      Alarmi se čuvaju trajno i zvone uz obavijest dok je aplikacija otvorena ili u pozadini preglednika. Za sistemski alarm i kada je telefon ugašen, preuzmi .ics datoteku u Google Kalendar.
                    </p>
                  </div>

                  {alarms.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#b99c90]">
                      Nema postavljenih alarma. Reci Amini ili pošalji raspored rada.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {alarms.map((alarm) => (
                        <li
                          key={alarm.id}
                          className="glass-item flex items-center gap-2 rounded-2xl px-3 py-2"
                        >
                          <div className="w-[54px] shrink-0 text-center rounded-xl bg-black/25 border border-white/[0.08] py-1">
                            <p className="font-mono-num text-[11px] font-semibold text-[#f3ccb4]">
                              {alarm.time}
                            </p>
                            <p className="text-[9px] text-[#b49689] truncate px-0.5">
                              {formatBosnianDateShort(alarm.dateIso)}
                            </p>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-medium truncate ${alarm.enabled ? 'text-[#faf1ea]' : 'text-[#9e8378] line-through'}`}>
                              {alarm.title}
                            </p>
                            <p className="text-[10px] text-[#b49689] truncate">
                              {alarm.shiftStartTime ? `Smjena u ${alarm.shiftStartTime} (-${alarm.leadMinutes} min)` : `${alarm.leadMinutes} min ranije`}
                              {alarm.triggered ? ' · Odzvonilo' : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              downloadShiftIcs(
                                {
                                  dateIso: alarm.dateIso,
                                  startTime: alarm.shiftStartTime || alarm.time,
                                  label: alarm.shiftTitle || alarm.title,
                                },
                                alarm.leadMinutes,
                              )
                            }
                            aria-label="Preuzmi .ics alarm"
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#c9aca0] hover:bg-white/[0.08] hover:text-white cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleAlarm?.(alarm.id)}
                            aria-label={alarm.enabled ? 'Isključi alarm' : 'Uključi alarm'}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#e7b89c] hover:bg-white/[0.08] cursor-pointer"
                          >
                            {alarm.enabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5 text-[#9e8378]" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAlarm?.(alarm.id)}
                            aria-label="Obriši alarm"
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9e8378] hover:bg-white/[0.08] hover:text-[#f7a8a0] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (() => {
                const filteredMemories = searchMemories(
                  memories,
                  memorySearch,
                  memoryFilter === 'sve' ? 'sve' : memoryFilter,
                );
                if (memories.length === 0 && workspace.notes.length === 0) {
                  return (
                    <p className="py-8 text-center text-xs text-[#b99c90]">
                      Nema sačuvanih bilješki ni priloga. Reci &quot;Amina, zapamti ovo&quot; ili pošalji sliku, video ili PDF.
                    </p>
                  );
                }
                if (filteredMemories.length === 0 && memories.length > 0) {
                  return (
                    <p className="py-6 text-center text-xs text-[#b99c90]">
                      Nije pronađen nijedan zapis za &quot;{memorySearch}&quot;.
                    </p>
                  );
                }
                if (filteredMemories.length > 0) {
                  return (
                    <ul className="space-y-1.5">
                      {filteredMemories.map((item) => (
                        <li key={item.id} className="glass-item rounded-2xl px-3 py-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenMemory?.(item)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-1.5 text-[9px] text-[#e7b89c]">
                                {item.mediaKind === 'image' && <ImageIcon className="h-3 w-3 shrink-0" />}
                                {item.mediaKind === 'video' && <Film className="h-3 w-3 shrink-0" />}
                                {item.mediaKind === 'pdf' && <FileText className="h-3 w-3 shrink-0" />}
                                <span>{MEMORY_CATEGORY_SHORT[item.category]}</span>
                                <span>·</span>
                                <span className="font-mono-num">{formatBosnianDateShort(item.createdAt.slice(0, 10))}</span>
                                {item.shifts && item.shifts.length > 0 && (
                                  <span className="text-[#f7cf9c]">· {item.shifts.length} smjena</span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs font-medium text-[#faf1ea] truncate">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-[#dfc6ba] line-clamp-2">
                                {item.summary || item.content}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMemoryRequest?.(item)}
                              aria-label="Obriši iz memorije"
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9e8378] hover:bg-white/[0.08] hover:text-[#f7a8a0] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  );
                }
                // Legacy fallback display if notes exist before migration finishes
                return (
                  <ul className="space-y-1.5">
                    {workspace.notes.map((note) => (
                      <li key={note.id} className="glass-item rounded-2xl px-3 py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#faf1ea] truncate">
                              {note.title}
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-[#dfc6ba] whitespace-pre-wrap">
                              {note.content}
                            </p>
                            <p className="mt-1 font-mono-num text-[9px] text-[#a98d81]">
                              {note.updatedAt || getCurrentTimeShort()}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteNote(note.id)}
                            aria-label="Obriši bilješku"
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9e8378] hover:bg-white/[0.08] hover:text-[#f7a8a0]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                );
              })()}
            </>
          )}
          </div>
        </>
      )}
    </section>
  );
});
