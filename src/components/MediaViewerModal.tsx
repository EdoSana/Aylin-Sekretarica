import { useEffect, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Download,
  Edit3,
  FileText,
  Film,
  Image as ImageIcon,
  Trash2,
  X,
} from 'lucide-react';
import {
  MEMORY_CATEGORY_LABELS,
  formatBosnianDateShort,
  formatBytes,
  formatDurationHm,
} from '../shared/memoryData';
import type { MemoryCategory, MemoryItem, WorkShiftEntry } from '../shared/memoryData';
import { getStoredMediaBlob } from '../lib/memoryStore';

interface MediaViewerModalProps {
  item: MemoryItem | null;
  onClose: () => void;
  onUpdate: (updated: MemoryItem) => void;
  onDeleteRequest: (item: MemoryItem) => void;
  onScheduleShift?: (shift: WorkShiftEntry, memoryId: string) => void;
}

const ALL_CATEGORIES = Object.entries(MEMORY_CATEGORY_LABELS) as Array<[MemoryCategory, string]>;

export function MediaViewerModal({
  item,
  onClose,
  onUpdate,
  onDeleteRequest,
  onScheduleShift,
}: MediaViewerModalProps) {
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('licne_biljeske');

  useEffect(() => {
    setEditing(false);
    if (!item) {
      setMediaUrl(null);
      return;
    }
    setEditTitle(item.title);
    setEditContent(item.content || item.summary);
    setEditCategory(item.category);

    if (!item.mediaId) {
      setMediaUrl(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setLoadingMedia(true);
    getStoredMediaBlob(item.mediaId)
      .then((blob) => {
        if (cancelled) return;
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setMediaUrl(objectUrl);
        } else {
          setMediaUrl(null);
        }
      })
      .catch(() => {
        if (!cancelled) setMediaUrl(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingMedia(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item]);

  if (!item) return null;

  const handleSaveEdit = () => {
    onUpdate({
      ...item,
      title: editTitle.trim() || item.title,
      content: editContent.trim() || item.content,
      summary: editContent.trim().slice(0, 260) || item.summary,
      category: editCategory,
      updatedAt: new Date().toLocaleTimeString('bs-BA', { hour: '2-digit', minute: '2-digit' }),
    });
    setEditing(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div className="glass-panel flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-3xl overflow-hidden text-[#faf1ea]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.1] px-4 py-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] text-[#e7b89c]">
              {item.mediaKind === 'image' && <ImageIcon className="h-3 w-3" />}
              {item.mediaKind === 'video' && <Film className="h-3 w-3" />}
              {item.mediaKind === 'pdf' && <FileText className="h-3 w-3" />}
              <span>{MEMORY_CATEGORY_LABELS[item.category]}</span>
              <span>·</span>
              <span>{formatBosnianDateShort(item.createdAt.slice(0, 10))}</span>
              {item.mediaSize ? <span>· {formatBytes(item.mediaSize)}</span> : null}
            </div>
            <h2 className="mt-0.5 font-display text-base font-semibold text-[#fff6f0] truncate">
              {item.title}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              aria-label="Uredi zapis"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] border border-white/[0.12] text-[#e6cfc4] hover:bg-white/[0.14] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteRequest(item)}
              aria-label="Obriši zapis"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] border border-white/[0.12] text-[#d6a9a2] hover:bg-[#c4343e]/30 hover:text-[#ffd2d6] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Zatvori"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[#c7a99d] hover:bg-white/[0.1] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-4 space-y-3">
          {editing ? (
            <div className="space-y-2.5">
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full h-9 rounded-xl bg-black/30 border border-white/[0.14] px-3 text-xs text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none"
              />
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                className="w-full h-9 rounded-xl bg-[#1f0f12] border border-white/[0.14] px-3 text-xs text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none"
              >
                {ALL_CATEGORIES.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={5}
                className="w-full rounded-xl bg-black/30 border border-white/[0.14] px-3 py-2 text-xs text-[#fff6f0] focus:border-[#f0c0a5]/60 focus:outline-none resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="h-8 rounded-full px-3 text-xs text-[#d6b9ad] hover:text-white cursor-pointer"
                >
                  Odustani
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="glass-pill-btn inline-flex h-8 items-center gap-1 rounded-full px-4 text-xs font-semibold text-[#fff6f0] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Spremi izmjene
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Original Media Preview */}
              {loadingMedia && (
                <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-6 text-center text-xs text-[#c9aca0]">
                  Učitavam originalni dokument...
                </div>
              )}

              {!loadingMedia && mediaUrl && item.mediaKind === 'image' && (
                <div className="overflow-hidden rounded-2xl border border-white/[0.12] bg-black/40">
                  <img
                    src={mediaUrl}
                    alt={item.title}
                    className="max-h-[45dvh] w-full object-contain"
                  />
                </div>
              )}

              {!loadingMedia && mediaUrl && item.mediaKind === 'video' && (
                <div className="overflow-hidden rounded-2xl border border-white/[0.12] bg-black/50">
                  <video
                    src={mediaUrl}
                    controls
                    playsInline
                    className="max-h-[45dvh] w-full"
                  />
                </div>
              )}

              {!loadingMedia && mediaUrl && item.mediaKind === 'pdf' && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#f0c0a5]/25 bg-[#f0c0a5]/[0.07] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[#f0c0a5]" />
                    <span className="truncate text-xs text-[#ffdfcd]">
                      {item.mediaName || 'PDF dokument'}
                    </span>
                  </div>
                  <a
                    href={mediaUrl}
                    download={item.mediaName || 'dokument.pdf'}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-white/[0.14] px-3 text-[11px] font-medium text-white hover:bg-white/[0.22]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Preuzmi PDF
                  </a>
                </div>
              )}

              {/* Detected Work Shifts */}
              {item.shifts && item.shifts.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#f2c6af]">Prepoznate radne smjene</p>
                  {item.shifts.map((shift, idx) => (
                    <div
                      key={`${shift.dateIso}-${shift.startTime}-${idx}`}
                      className="glass-item flex items-center justify-between gap-2 rounded-2xl px-3 py-2"
                    >
                      <div className="min-w-0 text-xs">
                        <p className="font-medium text-[#fff4ec]">
                          {shift.dateIso ? formatBosnianDateShort(shift.dateIso) : 'Datum nije čitljiv'}{' '}
                          {shift.dayOfWeek ? `(${shift.dayOfWeek})` : ''} · {shift.startTime || '?'}–{shift.endTime || '?'}
                          {shift.durationMinutes ? ` (${formatDurationHm(shift.durationMinutes)})` : ''}
                        </p>
                        {(shift.breakStart || shift.breakEnd) && (
                          <p className="text-[11px] text-[#dfc6ba]">
                            Pauza: {shift.breakStart || '?'}–{shift.breakEnd || '?'}
                            {shift.breakDurationMinutes ? ` (${shift.breakDurationMinutes} min)` : ''}
                          </p>
                        )}
                        {shift.uncertainFields && shift.uncertainFields.length > 0 && (
                          <p className="text-[10px] text-[#f7b2a8]">
                            Provjeri ručno: {shift.uncertainFields.join(', ')}
                          </p>
                        )}
                      </div>
                      {onScheduleShift && (
                        <button
                          type="button"
                          onClick={() => onScheduleShift(shift, item.id)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-white/[0.12] border border-white/20 px-2.5 text-[11px] font-medium text-[#fff6f0] hover:bg-white/[0.2] cursor-pointer"
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-[#f0c0a5]" />
                          Kalendar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Summary & Content */}
              <div className="glass-item rounded-2xl p-3 space-y-1.5">
                <p className="text-[10px] uppercase tracking-wider text-[#d5b5a5]">Sažetak i opis</p>
                <p className="text-xs leading-relaxed text-[#f5e6de] whitespace-pre-wrap">
                  {item.content || item.summary}
                </p>
              </div>

              {item.objectsAndDetails && (
                <div className="glass-item rounded-2xl p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-[#d5b5a5]">Vidljivi detalji</p>
                  <p className="text-xs leading-relaxed text-[#e6cfc4] whitespace-pre-wrap">
                    {item.objectsAndDetails}
                  </p>
                </div>
              )}

              {item.extractedText && (
                <div className="glass-item rounded-2xl p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-[#d5b5a5]">
                    Pročitani tekst (OCR / dokument)
                  </p>
                  <p className="text-[11px] leading-relaxed text-[#e8d2c7] whitespace-pre-wrap max-h-56 overflow-y-auto thin-scroll">
                    {item.extractedText}
                  </p>
                </div>
              )}

              {item.transcript && (
                <div className="glass-item rounded-2xl p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-[#d5b5a5]">
                    Transkripcija govora
                  </p>
                  <p className="text-[11px] leading-relaxed text-[#e8d2c7] whitespace-pre-wrap">
                    {item.transcript}
                  </p>
                </div>
              )}

              {item.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg border border-white/[0.1] bg-black/25 px-2 py-0.5 text-[10px] text-[#d5b5a5]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
