export type TaskPriority = 'visok' | 'srednji' | 'nizak';
export type MessageChannel = 'email' | 'poruka';
export type SecretaryTab = 'poruke' | 'zadaci' | 'raspored' | 'biljeske' | 'uno' | 'zandari';

export interface SecretaryEmailLink {
  url: string;
  label: string;
  isPdf: boolean;
}

export interface SecretaryAttachment {
  attachmentId: string;
  filename: string;
  mimeType: string;
  size: number;
  isPdf: boolean;
}

export interface SecretaryMessage {
  id: string;
  sender: string;
  senderEmail?: string;
  threadId?: string;
  rfcMessageId?: string;
  subject: string;
  body: string;
  timestamp: string;
  dateIso?: string;
  channel: MessageChannel;
  unread: boolean;
  important?: boolean;
  replied?: boolean;
  replyText?: string;
  source?: 'gmail' | 'local';
  links?: SecretaryEmailLink[];
  attachments?: SecretaryAttachment[];
}

export interface SecretaryTask {
  id: string;
  title: string;
  priority: TaskPriority;
  done: boolean;
  due?: string;
}

export interface SecretaryEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  startIso?: string;
  endIso?: string;
  location?: string;
  source?: 'calendar' | 'local';
}

export interface SecretaryNote {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface SecretaryWorkspaceState {
  messages: SecretaryMessage[];
  tasks: SecretaryTask[];
  events: SecretaryEvent[];
  notes: SecretaryNote[];
}

export type WebErrorKind =
  | 'network'
  | 'timeout'
  | 'auth_required'
  | 'captcha_or_blocked'
  | 'http_error'
  | 'invalid_url';

export interface WebInteractiveItem {
  index: number;
  kind: 'app' | 'link' | 'button' | 'search_result' | 'media' | 'pdf';
  label: string;
  url: string;
  subtitle?: string;
  meta?: string;
  imageUrl?: string;
}

export interface WebMediaItem {
  kind: 'image' | 'video' | 'pdf';
  url: string;
  label: string;
}

export type BrowserControlAction =
  | 'back'
  | 'forward'
  | 'reload'
  | 'close'
  | 'open'
  | 'scroll_down'
  | 'scroll_up'
  | 'scroll_top'
  | 'scroll_bottom'
  | 'next_chunk'
  | 'prev_chunk'
  | 'find_in_page';

export interface WebSource {
  url: string;
  title: string;
  snippet?: string;
  trust?: 'visoko' | 'srednje' | 'oprez';
}

export interface WebPageSnapshot {
  url: string;
  finalUrl: string;
  title: string;
  contentType: string;
  isPdf: boolean;
  text: string;
  summary?: string;
  headings: string[];
  links: SecretaryEmailLink[];
  interactiveItems?: WebInteractiveItem[];
  media?: WebMediaItem[];
  searchUrlTemplate?: string;
  chunkIndex?: number;
  totalChunks?: number;
  totalChars?: number;
  hasMore?: boolean;
  iframeBlocked?: boolean;
  requiresAuth?: boolean;
  requiresCaptcha?: boolean;
  errorKind?: WebErrorKind;
  fetchedAt: string;
  usedFallback?: boolean;
  error?: string;
}

export interface AgentStepLog {
  step: string;
  detail: string;
  status: 'done' | 'error';
}

export interface WebAgentResult {
  query: string;
  answer: string;
  sources: WebSource[];
  steps: AgentStepLog[];
  createdAt: string;
}

export interface BrowserHistoryEntry {
  url: string;
  title: string;
  kind: 'page' | 'pdf' | 'search' | 'agent' | 'play_search';
  timestamp: string;
}

// Empty by default — Gmail and Calendar items are strictly fetched from real Google APIs after sign-in.
export const EMPTY_WORKSPACE: SecretaryWorkspaceState = {
  messages: [],
  tasks: [],
  events: [],
  notes: [],
};

export function normalizeBosnian(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'dj')
    .trim();
}

export function getPriorityLabel(priority: TaskPriority): string {
  switch (priority) {
    case 'visok':
      return 'Visok prioritet';
    case 'srednji':
      return 'Srednji';
    case 'nizak':
      return 'Nizak';
  }
}

export function getCurrentTimeShort(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isPdfUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return /\.pdf($|\?)/i.test(parsed.pathname + parsed.search);
  } catch {
    return /\.pdf(\b|$)/i.test(raw);
  }
}

export function extractLinksFromText(text: string, maxLinks = 20): SecretaryEmailLink[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>"')\]}]+/gi) ?? [];
  const seen = new Set<string>();
  const out: SecretaryEmailLink[] = [];

  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?)]+$/, '');
    if (!isSafeHttpUrl(cleaned) || seen.has(cleaned)) continue;
    seen.add(cleaned);
    let label = cleaned;
    try {
      const u = new URL(cleaned);
      const shortPath = u.pathname === '/' ? '' : u.pathname.slice(0, 32);
      label = `${u.hostname.replace(/^www\./, '')}${shortPath}`;
    } catch {
      // keep raw
    }
    out.push({
      url: cleaned,
      label,
      isPdf: isPdfUrl(cleaned),
    });
    if (out.length >= maxLinks) break;
  }
  return out;
}

export function detectUrgentEmail(subject: string, body: string, importantLabel = false): boolean {
  if (importantLabel) return true;
  const hay = normalizeBosnian(`${subject} ${body.slice(0, 400)}`);
  return /(hitno|urgent|odmah|vazno|important|rok|deadline|faktura|racun|placanje|upozorenje|sigurnosn|verification|potvrda|ugovor|sud|banka)/i.test(
    hay,
  );
}
