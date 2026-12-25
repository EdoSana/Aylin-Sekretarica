import { useEffect, useState } from 'react';
import { AlarmClock, Calendar, Check, Download, AlertTriangle, X } from 'lucide-react';
import {
  ALARM_LEAD_OPTIONS,
  computeAlarmTime,
  formatBosnianDateShort,
  formatDurationHm,
  formatLocalDateIso,
} from '../shared/memoryData';
import type { AlarmLeadMinutes, WorkShiftEntry } from '../shared/memoryData';
import { downloadShiftIcs } from '../lib/alarmManager';

export interface PendingScheduleConfirmation {
  shift: WorkShiftEntry;
  memoryId?: string;
  duplicateTitle?: string;
}

interface ScheduleConfirmModalProps {
  pending: PendingScheduleConfirmation | null;
  defaultLeadMinutes: AlarmLeadMinutes;
  hasGoogleToken: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (opts: {
    shift: WorkShiftEntry;
    addToCalendar: boolean;
    addBreakEvent: boolean;
    setAlarm: boolean;
    leadMinutes: AlarmLeadMinutes;
  }) => void;
}

export function ScheduleConfirmModal({
  pending,
  defaultLeadMinutes,
  hasGoogleToken,
  busy = false,
  onCancel,
  onConfirm,
}: ScheduleConfirmModalProps) {
  const [dateIso, setDateIso] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [breakStart, setBreakStart] = useState('');
  const [breakEnd, setBreakEnd] = useState('');
  const [label, setLabel] = useState('Radna smjena');
  const [leadMinutes, setLeadMinutes] = useState<AlarmLeadMinutes>(defaultLeadMinutes);
  const [addToCalendar, setAddToCalendar] = useState(hasGoogleToken);
  const [addBreakEvent, setAddBreakEvent] = useState(true);
  const [setAlarm, setSetAlarm] = useState(true);

  useEffect(() => {
    if (!pending) return;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setDateIso(pending.shift.dateIso || formatLocalDateIso(tomorrow));
    setStartTime(pending.shift.startTime || '');
    setEndTime(pending.shift.endTime || '');
    setBreakStart(pending.shift.breakStart || '');
    setBreakEnd(pending.shift.breakEnd || '');
    setLabel(pending.shift.label || 'Radna smjena');
    setLeadMinutes(defaultLeadMinutes);
    setAddToCalendar(hasGoogleToken);
    setAddBreakEvent(Boolean(pending.shift.breakStart && pending.shift.breakEnd));
    setSetAlarm(true);
  }, [pending, defaultLeadMinutes, hasGoogleToken]);

  if (!pending) return null;

  const alarmPreview = dateIso && startTime ? computeAlarmTime(dateIso, startTime, leadMinutes) : null;
  const canConfirm = Boolean(dateIso && startTime) && (addToCalendar || setAlarm);

  const builtShift: WorkShiftEntry = {
    ...pending.shift,
    dateIso,
    startTime,
    endTime: endTime || undefined,
    breakStart: breakStart || undefined,
    breakEnd: breakEnd || undefined,
    label: label.trim() || 'Radna smjena',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Potvrda rasporeda i alarma"
    >
      <div className="glass-panel w-full max-w-md rounded-3xl p-5 text-[#faf1ea] space-y-3.5 animate-sheet-up max-h-[90dvh] overflow-y-auto thin-scroll">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#f2c4ab]/35 bg-[#e6ad8d]/20 text-[#f4cfb9]">
              <Calendar className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#fff6f0]">
                Raspored rada i alarm
              </h2>
              <p className="text-[11px] text-[#cfb2a6]">
                Provjeri podatke prije unosa u kalendar i postavljanja alarma
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Zatvori"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#bfa296] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(pending.shift.uncertainFields?.length || pending.duplicateTitle) && (
          <div className="rounded-2xl border border-[#f0c0a5]/35 bg-[#8f442d]/25 px-3 py-2 text-[11px] text-[#ffdfd0] space-y-1">
            {pending.shift.uncertainFields && pending.shift.uncertainFields.length > 0 && (
              <p className="flex items-start gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#f7b28f]" />
                <span>
                  Provjeri nečitljiva polja: {pending.shift.uncertainFields.join(', ')}. Nisam ništa izmislila.
                </span>
              </p>
            )}
            {pending.duplicateTitle && (
              <p className="text-[#ffd2a6]">
                U kalendaru već postoji sličan termin: &quot;{pending.duplicateTitle}&quot;.
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Naziv smjene"
            className="w-full h-9 rounded-xl bg-black/30 border border-white/[0.12] px-3 text-xs text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none"
          />
          <div className="grid grid-cols-3 gap-1.5">
            <label className="col-span-3 sm:col-span-1 text-[10px] text-[#c9aca0]">
              Datum
              <input
                type="date"
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                className="mt-0.5 w-full h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2 text-xs text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none"
              />
            </label>
            <label className="text-[10px] text-[#c9aca0]">
              Početak
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-0.5 w-full h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2 text-xs font-mono-num text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none"
              />
            </label>
            <label className="text-[10px] text-[#c9aca0]">
              Kraj
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-0.5 w-full h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2 text-xs font-mono-num text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="text-[10px] text-[#c9aca0]">
              Pauza od (opcionalno)
              <input
                type="time"
                value={breakStart}
                onChange={(e) => setBreakStart(e.target.value)}
                className="mt-0.5 w-full h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2 text-xs font-mono-num text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none"
              />
            </label>
            <label className="text-[10px] text-[#c9aca0]">
              Pauza do
              <input
                type="time"
                value={breakEnd}
                onChange={(e) => setBreakEnd(e.target.value)}
                className="mt-0.5 w-full h-8 rounded-xl bg-black/30 border border-white/[0.12] px-2 text-xs font-mono-num text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none"
              />
            </label>
          </div>
          {pending.shift.durationMinutes && (
            <p className="text-[10px] text-[#c9aca0]">
              Trajanje smjene: {formatDurationHm(pending.shift.durationMinutes)}
              {pending.shift.breakDurationMinutes ? ` · Pauza: ${pending.shift.breakDurationMinutes} min` : ''}
            </p>
          )}
        </div>

        {/* Action Toggles */}
        <div className="glass-item rounded-2xl p-3 space-y-2.5 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={addToCalendar}
              disabled={!hasGoogleToken}
              onChange={(e) => setAddToCalendar(e.target.checked)}
              className="accent-[#e8b498]"
            />
            <span className={hasGoogleToken ? 'text-[#fff4ec]' : 'text-[#9e8378]'}>
              Upiši smjenu u Google Kalendar
              {!hasGoogleToken ? ' (prvo učitaj Google vezu)' : ''}
            </span>
          </label>
          {breakStart && breakEnd && addToCalendar && (
            <label className="flex items-center gap-2 pl-5 cursor-pointer">
              <input
                type="checkbox"
                checked={addBreakEvent}
                onChange={(e) => setAddBreakEvent(e.target.checked)}
                className="accent-[#e8b498]"
              />
              <span className="text-[#dfc6ba]">
                Upiši i pauzu ({breakStart}–{breakEnd})
              </span>
            </label>
          )}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={setAlarm}
              onChange={(e) => setSetAlarm(e.target.checked)}
              className="accent-[#e8b498]"
            />
            <span className="inline-flex items-center gap-1 text-[#fff4ec]">
              <AlarmClock className="h-3.5 w-3.5 text-[#f0c0a5]" />
              Postavi alarm &quot;Vrijeme za posao&quot;
            </span>
          </label>

          {setAlarm && (
            <div className="pl-5 space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {ALARM_LEAD_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setLeadMinutes(mins)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-medium border transition cursor-pointer ${
                      leadMinutes === mins
                        ? 'bg-[#f0c0a5]/25 border-[#f0c0a5]/60 text-[#fff6f0]'
                        : 'bg-black/25 border-white/[0.1] text-[#cdb5aa] hover:bg-white/[0.08]'
                    }`}
                  >
                    -{mins} min
                  </button>
                ))}
              </div>
              {alarmPreview && (
                <p className="text-[11px] text-[#f2c8b0]">
                  Alarm: {formatBosnianDateShort(alarmPreview.alarmDateIso)} u{' '}
                  <strong className="font-mono-num">{alarmPreview.alarmTime}</strong>
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => downloadShiftIcs(builtShift, leadMinutes)}
            disabled={!dateIso || !startTime}
            className="inline-flex h-9 items-center gap-1 rounded-full border border-white/[0.14] bg-white/[0.05] px-3 text-[11px] text-[#e6cfc4] hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            .ics alarm za telefon
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="h-9 rounded-full border border-white/[0.15] bg-white/[0.06] px-4 text-xs font-medium text-[#e7cfc4] hover:bg-white/[0.12] cursor-pointer"
            >
              Odustani
            </button>
            <button
              type="button"
              disabled={!canConfirm || busy}
              onClick={() =>
                onConfirm({
                  shift: builtShift,
                  addToCalendar: addToCalendar && hasGoogleToken,
                  addBreakEvent: addToCalendar && hasGoogleToken && addBreakEvent && Boolean(breakStart && breakEnd),
                  setAlarm,
                  leadMinutes,
                })
              }
              className="glass-pill-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[#fff6f0] disabled:opacity-45 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {busy ? 'Izvršavam...' : 'Potvrdi'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
