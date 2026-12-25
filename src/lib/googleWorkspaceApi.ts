import type {
  SecretaryAttachment,
  SecretaryEmailLink,
  SecretaryEvent,
  SecretaryMessage,
} from '../shared/secretaryData';
import {
  detectUrgentEmail,
  extractLinksFromText,
  isPdfUrl,
  isSafeHttpUrl,
  normalizeBosnian,
} from '../shared/secretaryData';

export class GoogleApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function base64UrlDecodeUtf8(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function base64UrlEncodeUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeader(value: string): string {
  // Encode non-ASCII subjects safely per RFC 2047
  if (/^[\x20-\x7E]*$/.test(value)) return value;
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function extractHtmlBodyAndLinks(html: string): { text: string; links: SecretaryEmailLink[] } {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const links: SecretaryEmailLink[] = [];
  const seen = new Set<string>();
  const anchors = doc.querySelectorAll('a[href]');
  anchors.forEach((a) => {
    const rawHref = (a.getAttribute('href') ?? '').trim();
    if (!rawHref || !isSafeHttpUrl(rawHref) || seen.has(rawHref)) return;
    seen.add(rawHref);
    const labelRaw = (a.textContent ?? '').replace(/\s+/g, ' ').trim();
    let label = labelRaw;
    if (!label) {
      try {
        const u = new URL(rawHref);
        label = `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname.slice(0, 28)}`;
      } catch {
        label = rawHref;
      }
    }
    links.push({
      url: rawHref,
      label: label.slice(0, 80),
      isPdf: isPdfUrl(rawHref),
    });
  });
  const text = (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
  return { text, links };
}

interface GmailPayloadPart {
  mimeType?: string;
  filename?: string;
  body?: { data?: string; attachmentId?: string; size?: number };
  parts?: GmailPayloadPart[];
}

function collectAttachmentsFromPayload(payload?: GmailPayloadPart): SecretaryAttachment[] {
  const out: SecretaryAttachment[] = [];
  if (!payload) return out;
  const walk = (part: GmailPayloadPart) => {
    if (part.filename && part.filename.trim() && part.body?.attachmentId) {
      const mime = (part.mimeType ?? 'application/octet-stream').toLowerCase();
      out.push({
        attachmentId: part.body.attachmentId,
        filename: part.filename.trim(),
        mimeType: mime,
        size: Number(part.body.size ?? 0),
        isPdf: mime.includes('pdf') || /\.pdf$/i.test(part.filename),
      });
    }
    if (part.parts) {
      for (const child of part.parts) walk(child);
    }
  };
  walk(payload);
  return out;
}

function extractBodyAndLinksFromPayload(payload?: GmailPayloadPart): {
  body: string;
  links: SecretaryEmailLink[];
} {
  if (!payload) return { body: '', links: [] };
  let plainText = '';
  let htmlText = '';
  const htmlLinks: SecretaryEmailLink[] = [];

  const walk = (part: GmailPayloadPart) => {
    if (part.mimeType === 'text/plain' && part.body?.data && !plainText) {
      plainText = base64UrlDecodeUtf8(part.body.data).trim();
    } else if (part.mimeType === 'text/html' && part.body?.data && !htmlText) {
      const decoded = base64UrlDecodeUtf8(part.body.data);
      const parsed = extractHtmlBodyAndLinks(decoded);
      htmlText = parsed.text;
      htmlLinks.push(...parsed.links);
    } else if (!part.parts && part.body?.data && !part.filename && !plainText) {
      plainText = base64UrlDecodeUtf8(part.body.data).trim();
    }
    if (part.parts) {
      for (const child of part.parts) walk(child);
    }
  };
  walk(payload);

  const body = plainText || htmlText || '';
  const textLinks = extractLinksFromText(body, 20);
  const merged = new Map<string, SecretaryEmailLink>();
  for (const l of [...htmlLinks, ...textLinks]) {
    if (!merged.has(l.url)) merged.set(l.url, l);
    if (merged.size >= 25) break;
  }
  return { body, links: Array.from(merged.values()) };
}

function parseFromHeader(fromRaw: string): { name: string; email: string } {
  const match = fromRaw.match(/^\s*"?([^"<]+?)"?\s*<([^>]+)>/);
  if (match) {
    return { name: match[1].trim(), email: match[2].trim() };
  }
  const emailOnly = fromRaw.replace(/[<>"]/g, '').trim();
  return { name: emailOnly.split('@')[0] || emailOnly, email: emailOnly };
}

function formatEmailTimestamp(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isToday) {
    return d.toLocaleTimeString('bs-BA', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('bs-BA', { day: '2-digit', month: '2-digit' });
}

async function googleFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new GoogleApiError(
      res.status,
      res.status === 401
        ? 'Sesija je istekla. Molimo prijavite se ponovo.'
        : `Google greška (${res.status}): ${errText.slice(0, 140)}`,
    );
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function mapGmailMessageDetail(msg: {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: GmailPayloadPart & {
    headers?: Array<{ name: string; value: string }>;
  };
}): SecretaryMessage {
  const headers = msg.payload?.headers ?? [];
  const getHeader = (name: string) =>
    headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

  const fromParsed = parseFromHeader(getHeader('From'));
  const subject = getHeader('Subject') || '(Bez naslova)';
  const dateRaw = getHeader('Date');
  const rfcMessageId = getHeader('Message-ID') || getHeader('Message-Id');
  const extracted = extractBodyAndLinksFromPayload(msg.payload);
  const fullBody = extracted.body || msg.snippet || '';
  const attachments = collectAttachmentsFromPayload(msg.payload);
  const unread = Boolean(msg.labelIds?.includes('UNREAD'));
  const importantLabel = Boolean(msg.labelIds?.includes('IMPORTANT'));
  const important = detectUrgentEmail(subject, fullBody, importantLabel);

  return {
    id: msg.id,
    threadId: msg.threadId,
    rfcMessageId: rfcMessageId || undefined,
    sender: fromParsed.name,
    senderEmail: fromParsed.email,
    subject,
    body: fullBody.slice(0, 3200),
    timestamp: formatEmailTimestamp(dateRaw),
    dateIso: dateRaw ? new Date(dateRaw).toISOString().slice(0, 10) : undefined,
    channel: 'email',
    unread,
    important,
    source: 'gmail',
    links: extracted.links,
    attachments: attachments.length > 0 ? attachments : undefined,
  };
}

export async function fetchGmailMessages(token: string, maxResults = 15): Promise<SecretaryMessage[]> {
  const list = await googleFetch<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?labelIds=INBOX&maxResults=${maxResults}`,
    token,
  );
  const refs = list.messages ?? [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.map((ref) =>
      googleFetch<{
        id: string;
        threadId?: string;
        labelIds?: string[];
        snippet?: string;
        payload?: GmailPayloadPart & {
          headers?: Array<{ name: string; value: string }>;
        };
      }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
        token,
      ),
    ),
  );

  return details.map(mapGmailMessageDetail);
}

export async function searchGmailMessages(
  token: string,
  query: string,
  maxResults = 15,
): Promise<SecretaryMessage[]> {
  const clean = query.trim();
  if (!clean) return fetchGmailMessages(token, maxResults);
  const list = await googleFetch<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(clean)}&maxResults=${maxResults}`,
    token,
  );
  const refs = list.messages ?? [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.map((ref) =>
      googleFetch<{
        id: string;
        threadId?: string;
        labelIds?: string[];
        snippet?: string;
        payload?: GmailPayloadPart & {
          headers?: Array<{ name: string; value: string }>;
        };
      }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
        token,
      ),
    ),
  );

  return details.map(mapGmailMessageDetail);
}

export async function fetchGmailAttachmentBase64(
  token: string,
  messageId: string,
  attachmentId: string,
): Promise<string> {
  const data = await googleFetch<{ data?: string }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`,
    token,
  );
  if (!data.data) {
    throw new Error('Prilog nije dostupan.');
  }
  const padded = data.data.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return padded + '='.repeat(padLen);
}

export async function fetchGmailThreadMessages(
  token: string,
  threadId: string,
): Promise<SecretaryMessage[]> {
  const thread = await googleFetch<{
    messages?: Array<{
      id: string;
      threadId?: string;
      labelIds?: string[];
      snippet?: string;
      payload?: GmailPayloadPart & {
        headers?: Array<{ name: string; value: string }>;
      };
    }>;
  }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(threadId)}?format=full`,
    token,
  );
  return (thread.messages ?? []).map(mapGmailMessageDetail);
}

export async function createGmailDraft(
  token: string,
  target: SecretaryMessage,
  draftText: string,
): Promise<{ id: string }> {
  if (!target.senderEmail) {
    throw new Error('Nedostaje email adresa primaoca.');
  }
  const replySubject = /^re:/i.test(target.subject) ? target.subject : `Re: ${target.subject}`;
  const lines = [
    `To: ${target.senderEmail}`,
    `Subject: ${encodeMimeHeader(replySubject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];
  if (target.rfcMessageId) {
    lines.push(`In-Reply-To: ${target.rfcMessageId}`);
    lines.push(`References: ${target.rfcMessageId}`);
  }
  lines.push('', draftText);
  const raw = base64UrlEncodeUtf8(lines.join('\r\n'));

  return googleFetch<{ id: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        message: {
          raw,
          threadId: target.threadId,
        },
      }),
    },
  );
}

export async function markGmailMessageRead(token: string, messageId: string): Promise<void> {
  await googleFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/modify`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ removeLabelIds: ['UNREAD'] }),
    },
  );
}

export async function trashGmailMessage(token: string, messageId: string): Promise<void> {
  await googleFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/trash`,
    token,
    { method: 'POST' },
  );
}

export async function sendGmailReply(
  token: string,
  target: SecretaryMessage,
  replyText: string,
): Promise<void> {
  if (!target.senderEmail) {
    throw new Error('Nedostaje email adresa primaoca.');
  }
  const replySubject = /^re:/i.test(target.subject) ? target.subject : `Re: ${target.subject}`;
  const lines = [
    `To: ${target.senderEmail}`,
    `Subject: ${encodeMimeHeader(replySubject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];
  if (target.rfcMessageId) {
    lines.push(`In-Reply-To: ${target.rfcMessageId}`);
    lines.push(`References: ${target.rfcMessageId}`);
  }
  lines.push('', replyText);
  const raw = base64UrlEncodeUtf8(lines.join('\r\n'));

  await googleFetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        raw,
        threadId: target.threadId,
      }),
    },
  );

  if (target.unread) {
    await markGmailMessageRead(token, target.id).catch(() => {});
  }
}

export async function fetchCalendarEvents(token: string, maxResults = 20): Promise<SecretaryEvent[]> {
  const timeMin = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const res = await googleFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`,
    token,
  );

  const items = res.items ?? [];
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  return items.map((evt) => {
    const startRaw = evt.start?.dateTime ?? evt.start?.date ?? '';
    const isAllDay = Boolean(evt.start?.date && !evt.start?.dateTime);
    const startDate = startRaw ? new Date(startRaw) : null;

    let dateLabel = 'Uskoro';
    let timeLabel = isAllDay ? 'Cijeli dan' : '';
    if (startDate && !Number.isNaN(startDate.getTime())) {
      const sameDay = (a: Date, b: Date) =>
        a.getDate() === b.getDate() &&
        a.getMonth() === b.getMonth() &&
        a.getFullYear() === b.getFullYear();
      if (sameDay(startDate, now)) dateLabel = 'Danas';
      else if (sameDay(startDate, tomorrow)) dateLabel = 'Sutra';
      else {
        dateLabel = startDate.toLocaleDateString('bs-BA', {
          weekday: 'short',
          day: '2-digit',
          month: '2-digit',
        });
      }
      if (!isAllDay) {
        timeLabel = startDate.toLocaleTimeString('bs-BA', {
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }

    return {
      id: evt.id,
      title: evt.summary || '(Bez naziva)',
      date: dateLabel,
      time: timeLabel || '12:00',
      startIso: evt.start?.dateTime ?? evt.start?.date,
      endIso: evt.end?.dateTime ?? evt.end?.date,
      location: evt.location || undefined,
      source: 'calendar',
    };
  });
}

function parseBosnianDateToDate(dateStr: string, timeStr: string): Date {
  const now = new Date();
  const target = new Date(now);
  const norm = normalizeBosnian(dateStr);

  if (/prekosutra/.test(norm)) {
    target.setDate(now.getDate() + 2);
  } else if (/sutra/.test(norm)) {
    target.setDate(now.getDate() + 1);
  } else if (/danas/.test(norm) || !norm) {
    // keep today
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(norm)) {
    const [y, m, d] = norm.split('-').map(Number);
    target.setFullYear(y, m - 1, d);
  } else {
    const dayNames: Record<string, number> = {
      nedjelj: 0,
      ponedjelj: 1,
      utor: 2,
      srijed: 3,
      cetvrt: 4,
      pet: 5,
      subot: 6,
    };
    const matchedDay = Object.entries(dayNames).find(([prefix]) => norm.includes(prefix));
    if (matchedDay) {
      const targetDow = matchedDay[1];
      let diff = (targetDow - now.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      target.setDate(now.getDate() + diff);
    } else {
      const dmMatch = norm.match(/^(\d{1,2})\.(\d{1,2})\.?(\d{4})?$/);
      if (dmMatch) {
        const day = Number(dmMatch[1]);
        const month = Number(dmMatch[2]) - 1;
        const year = dmMatch[3] ? Number(dmMatch[3]) : now.getFullYear();
        target.setFullYear(year, month, day);
      }
    }
  }

  const timeMatch = timeStr.match(/(\d{1,2}):(\d{2})/);
  const hh = timeMatch ? Math.min(23, Number(timeMatch[1])) : 12;
  const mm = timeMatch ? Math.min(59, Number(timeMatch[2])) : 0;
  target.setHours(hh, mm, 0, 0);
  return target;
}

export async function createCalendarEvent(
  token: string,
  input: {
    title: string;
    date: string;
    time: string;
    endTime?: string;
    durationMinutes?: number;
    description?: string;
    location?: string;
  },
): Promise<SecretaryEvent> {
  const start = parseBosnianDateToDate(input.date, input.time);
  let end: Date;
  if (input.endTime && /(\d{1,2}):(\d{2})/.test(input.endTime)) {
    end = parseBosnianDateToDate(input.date, input.endTime);
    if (end <= start) end.setDate(end.getDate() + 1);
  } else {
    const mins = input.durationMinutes && input.durationMinutes > 0 ? input.durationMinutes : 60;
    end = new Date(start.getTime() + mins * 60 * 1000);
  }
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const created = await googleFetch<{ id: string; summary?: string; location?: string }>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: input.title,
        description: input.description || undefined,
        location: input.location || undefined,
        start: { dateTime: start.toISOString(), timeZone },
        end: { dateTime: end.toISOString(), timeZone },
      }),
    },
  );

  return {
    id: created.id,
    title: created.summary || input.title,
    date: input.date,
    time: start.toLocaleTimeString('bs-BA', { hour: '2-digit', minute: '2-digit' }),
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    location: created.location || input.location,
    source: 'calendar',
  };
}

export async function updateCalendarEvent(
  token: string,
  eventId: string,
  input: {
    title?: string;
    date?: string;
    time?: string;
    durationMinutes?: number;
    location?: string;
  },
): Promise<void> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const patch: Record<string, unknown> = {};
  if (input.title) patch.summary = input.title;
  if (input.location !== undefined) patch.location = input.location;
  if (input.date && input.time) {
    const start = parseBosnianDateToDate(input.date, input.time);
    const mins = input.durationMinutes && input.durationMinutes > 0 ? input.durationMinutes : 60;
    const end = new Date(start.getTime() + mins * 60 * 1000);
    patch.start = { dateTime: start.toISOString(), timeZone };
    patch.end = { dateTime: end.toISOString(), timeZone };
  }

  await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
}

export async function deleteCalendarEvent(token: string, eventId: string): Promise<void> {
  await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    token,
    { method: 'DELETE' },
  );
}

export function hasDuplicateCalendarEvent(
  events: SecretaryEvent[],
  title: string,
  dateIso: string,
  startTime: string,
): SecretaryEvent | undefined {
  const targetStart = parseBosnianDateToDate(dateIso, startTime);
  const normTitle = normalizeBosnian(title);
  return events.find((e) => {
    if (!e.startIso) return false;
    const existingStart = new Date(e.startIso);
    if (Number.isNaN(existingStart.getTime())) return false;
    const diffMinutes = Math.abs(existingStart.getTime() - targetStart.getTime()) / 60_000;
    if (diffMinutes > 10) return false;
    const existingTitle = normalizeBosnian(e.title);
    return existingTitle === normTitle || existingTitle.includes(normTitle) || normTitle.includes(existingTitle);
  });
}

export function findFreeTimeSlots(
  events: SecretaryEvent[],
  dateIso: string,
  dayStartHour = 8,
  dayEndHour = 21,
): Array<{ start: string; end: string }> {
  const dm = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dm) return [];
  const dayStart = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), dayStartHour, 0, 0, 0);
  const dayEnd = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), dayEndHour, 0, 0, 0);

  const busy: Array<[number, number]> = [];
  for (const e of events) {
    if (!e.startIso) continue;
    const s = new Date(e.startIso).getTime();
    const en = e.endIso ? new Date(e.endIso).getTime() : s + 60 * 60 * 1000;
    if (en <= dayStart.getTime() || s >= dayEnd.getTime()) continue;
    busy.push([Math.max(s, dayStart.getTime()), Math.min(en, dayEnd.getTime())]);
  }
  busy.sort((a, b) => a[0] - b[0]);

  const fmtHm = (ms: number) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const free: Array<{ start: string; end: string }> = [];
  let cursor = dayStart.getTime();
  for (const [s, e] of busy) {
    if (s - cursor >= 30 * 60_000) {
      free.push({ start: fmtHm(cursor), end: fmtHm(s) });
    }
    if (e > cursor) cursor = e;
  }
  if (dayEnd.getTime() - cursor >= 30 * 60_000) {
    free.push({ start: fmtHm(cursor), end: fmtHm(dayEnd.getTime()) });
  }
  return free;
}

