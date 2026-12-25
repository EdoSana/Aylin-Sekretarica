export type MemoryCategory =
  | 'licne_biljeske'
  | 'radni_rasporedi'
  | 'fotografije'
  | 'videozapisi'
  | 'pdf_dokumenti'
  | 'vazni_razgovori'
  | 'zadaci_podsjetnici'
  | 'kalendar_termini';

export type AlarmLeadMinutes = 15 | 30 | 45 | 60 | 90;

export const ALARM_LEAD_OPTIONS: AlarmLeadMinutes[] = [15, 30, 45, 60, 90];

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  licne_biljeske: 'Lične bilješke',
  radni_rasporedi: 'Radni rasporedi',
  fotografije: 'Fotografije i opisi',
  videozapisi: 'Videozapisi i opisi',
  pdf_dokumenti: 'PDF dokumenti',
  vazni_razgovori: 'Važni razgovori',
  zadaci_podsjetnici: 'Zadaci i podsjetnici',
  kalendar_termini: 'Kalendar i termini',
};

export const MEMORY_CATEGORY_SHORT: Record<MemoryCategory, string> = {
  licne_biljeske: 'Bilješke',
  radni_rasporedi: 'Rasporedi',
  fotografije: 'Slike',
  videozapisi: 'Video',
  pdf_dokumenti: 'PDF',
  vazni_razgovori: 'Razgovori',
  zadaci_podsjetnici: 'Zadaci',
  kalendar_termini: 'Kalendar',
};

export interface WorkShiftEntry {
  dateIso: string; // YYYY-MM-DD (or empty if unreadable — never invented!)
  dayOfWeek?: string;
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  durationMinutes?: number;
  breakStart?: string; // HH:mm
  breakEnd?: string; // HH:mm
  breakDurationMinutes?: number;
  label?: string;
  location?: string;
  notes?: string;
  uncertainFields?: string[];
}

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  title: string;
  summary: string;
  content: string;
  extractedText?: string;
  transcript?: string;
  objectsAndDetails?: string;
  tags: string[];
  createdAt: string; // ISO timestamp
  updatedAt: string; // short or ISO
  dateIso?: string; // YYYY-MM-DD reference date
  mediaId?: string;
  mediaKind?: 'image' | 'video' | 'pdf';
  mediaMimeType?: string;
  mediaName?: string;
  mediaSize?: number;
  shifts?: WorkShiftEntry[];
  source: 'live_voice' | 'upload' | 'manual' | 'gmail';
}

export interface AlarmRecord {
  id: string;
  title: string;
  dateIso: string; // YYYY-MM-DD
  time: string; // HH:mm (actual alarm ring time)
  leadMinutes: AlarmLeadMinutes;
  shiftStartTime?: string;
  shiftTitle?: string;
  triggerAtMs: number;
  enabled: boolean;
  triggered: boolean;
  linkedMemoryId?: string;
  linkedEventId?: string;
  createdAt: string;
}

export interface MultimodalAnalysisResult {
  title: string;
  summary: string;
  description: string;
  extractedText: string;
  transcript?: string;
  objectsAndDetails?: string;
  category: MemoryCategory;
  tags: string[];
  isWorkSchedule: boolean;
  shifts: WorkShiftEntry[];
  spokenReply: string;
}

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'dj')
    .trim();
}

export function formatLocalDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatBosnianDateShort(dateIso: string): string {
  const match = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateIso;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(d.getTime())) return dateIso;
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (formatLocalDateIso(d) === formatLocalDateIso(today)) return 'Danas';
  if (formatLocalDateIso(d) === formatLocalDateIso(tomorrow)) return 'Sutra';
  if (formatLocalDateIso(d) === formatLocalDateIso(yesterday)) return 'Jučer';
  return d.toLocaleDateString('bs-BA', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function getBosnianDayName(dateIso: string): string {
  const match = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('bs-BA', { weekday: 'long' });
}

export function calculateDurationMinutes(startTime?: string, endTime?: string): number | undefined {
  if (!startTime || !endTime) return undefined;
  const sm = startTime.match(/^(\d{1,2}):(\d{2})$/);
  const em = endTime.match(/^(\d{1,2}):(\d{2})$/);
  if (!sm || !em) return undefined;
  let startMin = Number(sm[1]) * 60 + Number(sm[2]);
  let endMin = Number(em[1]) * 60 + Number(em[2]);
  if (endMin <= startMin) {
    // Overnight shift
    endMin += 24 * 60;
  }
  const diff = endMin - startMin;
  return diff > 0 && diff <= 24 * 60 ? diff : undefined;
}

export function formatDurationHm(minutes?: number): string {
  if (!minutes || minutes <= 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export function computeAlarmTime(
  dateIso: string,
  shiftStartTime: string,
  leadMinutes: number,
): { alarmDateIso: string; alarmTime: string; triggerAtMs: number } | null {
  const dm = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = shiftStartTime.match(/^(\d{1,2}):(\d{2})$/);
  if (!dm || !tm) return null;
  const dt = new Date(
    Number(dm[1]),
    Number(dm[2]) - 1,
    Number(dm[3]),
    Number(tm[1]),
    Number(tm[2]),
    0,
    0,
  );
  if (Number.isNaN(dt.getTime())) return null;
  dt.setMinutes(dt.getMinutes() - leadMinutes);
  return {
    alarmDateIso: formatLocalDateIso(dt),
    alarmTime: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
    triggerAtMs: dt.getTime(),
  };
}

export function parseNaturalDateToIso(raw: string): string | null {
  const n = norm(raw);
  const now = new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(n)) return n;
  if (/prekosutra/.test(n)) {
    const d = new Date(now);
    d.setDate(now.getDate() + 2);
    return formatLocalDateIso(d);
  }
  if (/sutra/.test(n)) {
    const d = new Date(now);
    d.setDate(now.getDate() + 1);
    return formatLocalDateIso(d);
  }
  if (/jucer|juce|prekucer/.test(n)) {
    const d = new Date(now);
    d.setDate(now.getDate() - (/prek/.test(n) ? 2 : 1));
    return formatLocalDateIso(d);
  }
  if (/danas/.test(n)) {
    return formatLocalDateIso(now);
  }
  const dm = n.match(/(\d{1,2})\.(\d{1,2})\.?(\d{4})?/);
  if (dm) {
    const day = Number(dm[1]);
    const month = Number(dm[2]);
    const year = dm[3] ? Number(dm[3]) : now.getFullYear();
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const dayNames: Record<string, number> = {
    nedjelj: 0,
    ponedjelj: 1,
    utor: 2,
    srijed: 3,
    cetvrt: 4,
    pet: 5,
    subot: 6,
  };
  const found = Object.entries(dayNames).find(([p]) => n.includes(p));
  if (found) {
    const targetDow = found[1];
    let diff = (targetDow - now.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    const d = new Date(now);
    d.setDate(now.getDate() + diff);
    return formatLocalDateIso(d);
  }
  return null;
}

const STOP_WORDS = new Set([
  'sta', 'sto', 'je', 'sam', 'ti', 'mi', 'si', 'su', 'na', 'u', 'od', 'do', 'za', 'o',
  'sa', 's', 'i', 'ili', 'da', 'ne', 'kako', 'gdje', 'kada', 'koji', 'koja', 'koje',
  'poslao', 'poslala', 'ranije', 'bilo', 'pise', 'receno', 'amina', 'molim', 'pronađi',
  'pronadji', 'nadji', 'pokazi', 'prikazi', 'procitaj', 'ovu', 'ovaj', 'ono', 'taj', 'tu',
  'imam', 'ima', 'li',
]);

export function searchMemories(
  items: MemoryItem[],
  query: string,
  category?: MemoryCategory | 'sve',
): MemoryItem[] {
  let pool = items;
  if (category && category !== 'sve') {
    pool = pool.filter((it) => it.category === category);
  }
  const clean = norm(query);
  if (!clean) {
    return [...pool].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const now = new Date();
  let dateFilter: ((iso: string) => boolean) | null = null;
  if (/jucer|juce/.test(clean)) {
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    const yIso = formatLocalDateIso(y);
    dateFilter = (iso) => iso.slice(0, 10) === yIso;
  } else if (/sutra/.test(clean)) {
    const t = new Date(now);
    t.setDate(now.getDate() + 1);
    const tIso = formatLocalDateIso(t);
    dateFilter = (iso) => iso.slice(0, 10) === tIso;
  } else if (/danas/.test(clean)) {
    const dIso = formatLocalDateIso(now);
    dateFilter = (iso) => iso.slice(0, 10) === dIso;
  } else if (/prosle sedmice|prosli tjedan|proslu sedmicu/.test(clean)) {
    const start = now.getTime() - 14 * 86_400_000;
    const end = now.getTime() - 3 * 86_400_000;
    dateFilter = (iso) => {
      const ms = new Date(iso).getTime();
      return ms >= start && ms <= end;
    };
  } else if (/proslog mjeseca|prosli mjesec/.test(clean)) {
    const start = now.getTime() - 62 * 86_400_000;
    const end = now.getTime() - 10 * 86_400_000;
    dateFilter = (iso) => {
      const ms = new Date(iso).getTime();
      return ms >= start && ms <= end;
    };
  }

  let typeHint: MemoryItem['mediaKind'] | null = null;
  if (/(slik|fotografij|foto)/.test(clean)) typeHint = 'image';
  else if (/(video|snimak|klip)/.test(clean)) typeHint = 'video';
  else if (/(pdf|dokument)/.test(clean)) typeHint = 'pdf';

  const keywords = clean
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
    .filter((w) => !/(jucer|juce|sutra|danas|slik|fotografij|foto|video|snimak|klip|pdf|dokument|prosle|proslog|prosli|sedmice|tjedan|mjeseca|mjesec)/.test(w));

  const scored = pool.map((item) => {
    let score = 0;
    const haystack = norm(
      [
        item.title,
        item.summary,
        item.content,
        item.extractedText ?? '',
        item.transcript ?? '',
        item.objectsAndDetails ?? '',
        item.mediaName ?? '',
        item.tags.join(' '),
        MEMORY_CATEGORY_LABELS[item.category],
        (item.shifts ?? [])
          .map((s) => `${s.dateIso} ${s.dayOfWeek ?? ''} ${s.startTime ?? ''} ${s.endTime ?? ''} ${s.label ?? ''}`)
          .join(' '),
      ].join(' '),
    );

    if (typeHint) {
      if (item.mediaKind === typeHint) score += 6;
      else if (typeHint === 'image' && item.category === 'fotografije') score += 5;
      else if (typeHint === 'video' && item.category === 'videozapisi') score += 5;
      else if (typeHint === 'pdf' && item.category === 'pdf_dokumenti') score += 5;
      else score -= 3;
    }

    if (/raspored|smjen|posao|radim|pauz/.test(clean)) {
      if (item.category === 'radni_rasporedi' || (item.shifts && item.shifts.length > 0)) {
        score += 5;
      }
    }

    if (dateFilter) {
      const matchCreated = dateFilter(item.createdAt);
      const matchShift = (item.shifts ?? []).some((s) => s.dateIso && dateFilter!(s.dateIso));
      const matchDate = item.dateIso ? dateFilter(item.dateIso) : false;
      if (matchCreated || matchShift || matchDate) score += 6;
    }

    for (const kw of keywords) {
      if (haystack.includes(kw)) score += 3;
    }

    if (keywords.length === 0 && (typeHint || dateFilter || /raspored|smjen|posao|pauz/.test(clean))) {
      return { item, score };
    }
    return { item, score };
  });

  const filtered = scored.filter((s) => s.score > 0);
  if (filtered.length > 0) {
    return filtered
      .sort((a, b) => b.score - a.score || b.item.createdAt.localeCompare(a.item.createdAt))
      .map((s) => s.item);
  }
  // If user filtered only by natural date/type and none strictly matched, return newest matching typeHint
  if (typeHint) {
    return pool
      .filter((it) => it.mediaKind === typeHint)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return [];
}

export function buildShiftIcsString(shift: WorkShiftEntry, leadMinutes: number): string {
  const dm = shift.dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const sm = (shift.startTime ?? '').match(/^(\d{1,2}):(\d{2})$/);
  if (!dm || !sm) return '';

  const start = new Date(
    Number(dm[1]),
    Number(dm[2]) - 1,
    Number(dm[3]),
    Number(sm[1]),
    Number(sm[2]),
    0,
  );
  let end: Date;
  const em = (shift.endTime ?? '').match(/^(\d{1,2}):(\d{2})$/);
  if (em) {
    end = new Date(
      Number(dm[1]),
      Number(dm[2]) - 1,
      Number(dm[3]),
      Number(em[1]),
      Number(em[2]),
      0,
    );
    if (end <= start) end.setDate(end.getDate() + 1);
  } else {
    end = new Date(start.getTime() + 8 * 60 * 60 * 1000);
  }

  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;

  const escapeIcs = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const title = shift.label || 'Radna smjena';
  const desc = [
    shift.breakStart && shift.breakEnd ? `Pauza: ${shift.breakStart} - ${shift.breakEnd}` : '',
    shift.notes ?? '',
  ]
    .filter(Boolean)
    .join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AI Sekretarica Amina//BS',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:amina-${shift.dateIso}-${shift.startTime?.replace(':', '')}@sekretarica.local`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${escapeIcs(title)}`,
    shift.location ? `LOCATION:${escapeIcs(shift.location)}` : '',
    desc ? `DESCRIPTION:${escapeIcs(desc)}` : '',
    'BEGIN:VALARM',
    `TRIGGER:-PT${leadMinutes}M`,
    'ACTION:DISPLAY',
    'DESCRIPTION:Vrijeme za posao',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  return lines.join('\r\n');
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function summarizeMemoriesForPrompt(memories: MemoryItem[], alarms: AlarmRecord[]): string {
  const memLines = memories
    .slice(0, 28)
    .map((m) => {
      const mediaTag = m.mediaKind ? `[${m.mediaKind.toUpperCase()}: ${m.mediaName ?? 'prilog'}]` : '';
      const shiftTag =
        m.shifts && m.shifts.length > 0
          ? ` | Smjene: ${m.shifts
              .map(
                (s) =>
                  `${s.dateIso} ${s.startTime ?? '?'}-${s.endTime ?? '?'}${s.breakStart ? ` (pauza ${s.breakStart}-${s.breakEnd ?? '?'})` : ''}`,
              )
              .join('; ')}`
          : '';
      const extraText = (m.extractedText || m.transcript || '').replace(/\s+/g, ' ').slice(0, 140);
      return `- (${m.createdAt.slice(0, 10)} | ${MEMORY_CATEGORY_SHORT[m.category]}) ${mediaTag} "${m.title}": ${m.summary.slice(0, 180)}${shiftTag}${extraText ? ` | Sadržaj: ${extraText}` : ''}`;
    })
    .join('\n');

  const alarmLines = alarms
    .filter((a) => a.enabled && !a.triggered)
    .slice(0, 12)
    .map(
      (a) =>
        `- ${a.dateIso} u ${a.time}: "${a.title}" (${a.leadMinutes} min prije${a.shiftStartTime ? ` posla u ${a.shiftStartTime}` : ''})`,
    )
    .join('\n');

  return `DUGOROČNA TRAJNA MEMORIJA (${memories.length} zapisa — dostupna uvijek u razgovoru Uživo):
${memLines || 'Još nema sačuvanih dugoročnih memorija.'}

AKTIVNI ALARMI (${alarms.filter((a) => a.enabled && !a.triggered).length}):
${alarmLines || 'Nema aktivnih alarma.'}`;
}
