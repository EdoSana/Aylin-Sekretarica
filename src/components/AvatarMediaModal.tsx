import { useRef, useState } from 'react';
import { Film, Link2, Trash2, Upload, X } from 'lucide-react';
import type { AvatarVideoSlot, AvatarVideoState } from '../lib/avatarMediaStore';

interface AvatarMediaModalProps {
  open: boolean;
  onClose: () => void;
  videos: AvatarVideoState;
  onUploadFile: (slot: AvatarVideoSlot, file: File) => Promise<void>;
  onSaveUrl: (slot: AvatarVideoSlot, url: string) => Promise<void>;
  onClearSlot: (slot: AvatarVideoSlot) => Promise<void>;
}

interface SlotCardProps {
  slot: AvatarVideoSlot;
  title: string;
  description: string;
  current: { src: string; name: string; isObjectUrl: boolean } | null;
  onUploadFile: (slot: AvatarVideoSlot, file: File) => Promise<void>;
  onSaveUrl: (slot: AvatarVideoSlot, url: string) => Promise<void>;
  onClearSlot: (slot: AvatarVideoSlot) => Promise<void>;
}

function VideoSlotCard({
  slot,
  title,
  description,
  current,
  onUploadFile,
  onSaveUrl,
  onClearSlot,
}: SlotCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [urlValue, setUrlValue] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setLocalError('Molimo odaberite video datoteku (MP4, WebM ili MOV).');
      return;
    }
    setLocalError(null);
    setBusy(true);
    try {
      await onUploadFile(slot, file);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Greška pri učitavanju videa.');
    } finally {
      setBusy(false);
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlValue.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setLocalError('Unesite ispravan link koji počinje sa https:// ili http://');
      return;
    }
    setLocalError(null);
    setBusy(true);
    try {
      await onSaveUrl(slot, trimmed);
      setUrlValue('');
      setShowUrlInput(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Greška pri spremanju linka.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setLocalError(null);
    setBusy(true);
    try {
      await onClearSlot(slot);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#1d1d24] border border-white/[0.06] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold text-[#f5f2eb]">{title}</h3>
          <p className="mt-0.5 text-xs text-[#9d9890] leading-snug">{description}</p>
        </div>
        {current && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRemove()}
            aria-label={`Ukloni ${title}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#9d9890] transition hover:bg-white/[0.08] hover:text-[#f07d65] disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {current && (
        <div className="flex items-center gap-3 rounded-xl bg-[#141419] p-2 border border-white/[0.05]">
          <video
            src={current.src}
            muted
            loop
            autoPlay
            playsInline
            className="h-14 w-14 shrink-0 rounded-lg object-cover object-top bg-black"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[#f5f2eb] truncate">{current.name}</p>
            <p className="mt-0.5 text-[11px] text-[#7fd1a8]">Aktivno</p>
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#e85d35] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#d6502a] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
        >
          <Upload className="h-3.5 w-3.5" />
          {current ? 'Zamijeni video' : 'Odaberi video'}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setShowUrlInput((v) => !v);
            setLocalError(null);
          }}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-medium text-[#d8d3c9] transition hover:bg-white/[0.11] hover:text-[#f5f2eb] disabled:opacity-50 whitespace-nowrap"
        >
          <Link2 className="h-3.5 w-3.5" />
          Link
        </button>
      </div>

      {showUrlInput && (
        <form onSubmit={(e) => void handleUrlSubmit(e)} className="flex items-center gap-2 pt-1">
          <input
            type="url"
            value={urlValue}
            onChange={(e) => setUrlValue(e.target.value)}
            placeholder="https://.../video.mp4"
            className="min-w-0 flex-1 h-10 rounded-xl bg-[#141419] border border-white/[0.08] px-3 text-xs text-[#f5f2eb] placeholder:text-[#6f6b64] focus:border-[#e85d35] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !urlValue.trim()}
            className="h-10 shrink-0 rounded-xl bg-white/[0.1] px-3.5 text-xs font-medium text-[#f5f2eb] transition hover:bg-white/[0.16] disabled:opacity-40 whitespace-nowrap"
          >
            Spremi
          </button>
        </form>
      )}

      {localError && (
        <p className="text-xs text-[#f07d65] leading-snug">{localError}</p>
      )}
    </div>
  );
}

export function AvatarMediaModal({
  open,
  onClose,
  videos,
  onUploadFile,
  onSaveUrl,
  onClearSlot,
}: AvatarMediaModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Video klipovi avatara"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up glass-panel flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl px-5 pt-3 pb-safe sm:pb-5 overflow-hidden"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/15 sm:hidden shrink-0" />

        <div className="flex items-start justify-between gap-4 mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Film className="h-5 w-5 text-[#e85d35] shrink-0" />
            <div>
              <h2 className="font-display text-lg font-semibold leading-tight text-[#f5f2eb]">
                Video klipovi avatara
              </h2>
              <p className="mt-0.5 text-xs text-[#9d9890]">
                Video klipovi se čuvaju lokalno na vašem uređaju.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#9d9890] hover:bg-white/[0.08] hover:text-[#f5f2eb]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto space-y-3 pr-0.5">
          <VideoSlotCard
            slot="listening"
            title="Video za slušanje i mirovanje"
            description="Prikazuje se kada je Amina spremna, dok vas sluša ili razmišlja."
            current={videos.listening}
            onUploadFile={onUploadFile}
            onSaveUrl={onSaveUrl}
            onClearSlot={onClearSlot}
          />

          <VideoSlotCard
            slot="speaking"
            title="Video dok govori"
            description="Automatski se pokreće dok Amina odgovara glasom."
            current={videos.speaking}
            onUploadFile={onUploadFile}
            onSaveUrl={onSaveUrl}
            onClearSlot={onClearSlot}
          />

          <p className="pt-1 text-center text-[11px] leading-relaxed text-[#7c7770]">
            Ako nije postavljen video za određeno stanje, automatski se koristi zadana animirana fotografija.
          </p>
        </div>
      </div>
    </div>
  );
}
