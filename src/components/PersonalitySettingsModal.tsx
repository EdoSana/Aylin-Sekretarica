import { useEffect, useState } from 'react';
import { Check, Download, Loader2, MapPin, ShieldAlert, Smartphone, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_PERSONALITY_SETTINGS,
  PERSONALITY_MODE_DESCRIPTIONS,
  PERSONALITY_MODE_LABELS,
  PERSONALITY_MODE_PRESETS,
} from '../shared/personalityData';
import type {
  LocationSnapshot,
  PersonalityMode,
  PersonalitySettings,
  WeatherSnapshot,
} from '../shared/personalityData';

interface PersonalitySettingsModalProps {
  open: boolean;
  settings: PersonalitySettings;
  location: LocationSnapshot | null;
  weather: WeatherSnapshot | null;
  locationLoading: boolean;
  locationError: string | null;
  onClose: () => void;
  onSave: (next: PersonalitySettings) => void;
  onCheckLocation: () => void;
}

const MODES: PersonalityMode[] = [
  'djevojka',
  'sekretarica',
  'prijateljica',
  'asistent',
  'prilagodjeno',
];

const SLIDERS: Array<{
  key: 'romantic' | 'gentle' | 'direct' | 'humor' | 'serious' | 'spontaneous';
  label: string;
}> = [
  { key: 'romantic', label: 'Romantičnost' },
  { key: 'gentle', label: 'Nježnost' },
  { key: 'direct', label: 'Direktnost' },
  { key: 'humor', label: 'Humor' },
  { key: 'serious', label: 'Ozbiljnost' },
  { key: 'spontaneous', label: 'Spontanost' },
];

export function PersonalitySettingsModal({
  open,
  settings,
  location,
  weather,
  locationLoading,
  locationError,
  onClose,
  onSave,
  onCheckLocation,
}: PersonalitySettingsModalProps) {
  const [draft, setDraft] = useState<PersonalitySettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft({ ...DEFAULT_PERSONALITY_SETTINGS, ...settings });
      setSavedNotice(false);
    }
  }, [open, settings]);

  if (!open) return null;

  const applyMode = (mode: PersonalityMode) => {
    const preset = PERSONALITY_MODE_PRESETS[mode];
    setDraft((prev) => ({
      ...prev,
      mode,
      character: mode === 'prilagodjeno' ? prev.character : (preset.character ?? prev.character),
      behaviorTowardUser:
        mode === 'prilagodjeno'
          ? prev.behaviorTowardUser
          : (preset.behaviorTowardUser ?? prev.behaviorTowardUser),
      expressionStyle:
        mode === 'prilagodjeno'
          ? prev.expressionStyle
          : (preset.expressionStyle ?? prev.expressionStyle),
      romantic: preset.romantic ?? prev.romantic,
      gentle: preset.gentle ?? prev.gentle,
      direct: preset.direct ?? prev.direct,
      humor: preset.humor ?? prev.humor,
      serious: preset.serious ?? prev.serious,
      spontaneous: preset.spontaneous ?? prev.spontaneous,
    }));
  };

  const handleSave = () => {
    onSave({
      ...draft,
      updatedAt: new Date().toISOString(),
    });
    setSavedNotice(true);
    window.setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 550);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ličnost i postavke Amine"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-md"
    >
      <div className="glass-panel flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/[0.14] bg-[#1c0c0f]/95 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.10] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 shrink-0 text-[#f2c4ab]" />
            <h2 className="truncate font-display text-base font-semibold text-[#fff6f0]">
              Moja Amina · Ličnost
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#d6bab0] hover:bg-white/[0.12] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-xs text-[#efe0d8] thin-scroll">
          {/* Mode selector */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#d4b0a0]">
              Način ponašanja
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {MODES.map((m) => {
                const active = draft.mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => applyMode(m)}
                    className={`rounded-2xl border px-3 py-2 text-left transition cursor-pointer ${
                      active
                        ? 'border-[#f2c4ab]/55 bg-[#7a2a33]/45 text-[#fff6f0]'
                        : 'border-white/[0.10] bg-black/25 text-[#d7bbb0] hover:bg-white/[0.06]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{PERSONALITY_MODE_LABELS[m]}</p>
                    <p className="mt-0.5 text-[10px] leading-snug text-[#c8aca0]">
                      {PERSONALITY_MODE_DESCRIPTIONS[m]}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-[#ba9c90]">
              Promjena odmah mijenja ponašanje u razgovoru bez brisanja historije ili memorije.
            </p>
          </div>

          {/* Location & Live Weather quick check */}
          <div className="space-y-2 rounded-2xl border border-white/[0.10] bg-black/25 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#f2c4ab]" />
                <span className="text-xs font-semibold text-[#fff6f0]">Lokacija i vrijeme</span>
              </div>
              <button
                type="button"
                onClick={onCheckLocation}
                disabled={locationLoading}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.16] bg-white/[0.08] px-2.5 text-[11px] font-medium text-[#fff6f0] hover:bg-white/[0.14] disabled:opacity-60 cursor-pointer"
              >
                {locationLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                {location ? 'Osvježi GPS' : 'Dozvoli lokaciju'}
              </button>
            </div>
            {locationError && (
              <p className="text-[11px] text-[#ffadb5]">{locationError}</p>
            )}
            {location && !locationError && (
              <div className="space-y-0.5 text-[11px] text-[#dec4b8]">
                <p>
                  Trenutno: <strong className="text-[#fff6f0]">{location.displayName}</strong>
                </p>
                {weather && (
                  <p>
                    Vrijeme: {weather.temperatureC}°C ({weather.conditionText}), vjetar {weather.windKmh} km/h
                  </p>
                )}
              </div>
            )}
            {!location && !locationError && (
              <p className="text-[10px] text-[#ba9c90]">
                Lokacija se traži samo na zahtjev i ne prati se stalno u pozadini.
              </p>
            )}
          </div>

          {/* Sliders */}
          <div className="space-y-2 rounded-2xl border border-white/[0.10] bg-black/25 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#d4b0a0]">
              Intenzitet osobina
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SLIDERS.map(({ key, label }) => (
                <label key={key} className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#e6cfc3]">{label}</span>
                    <span className="font-mono-num text-[#f2c4ab]">{draft[key]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft[key]}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#e3a787]"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Custom text fields */}
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#d4b0a0]">Karakter Amine</span>
              <input
                type="text"
                value={draft.character}
                onChange={(e) => setDraft((p) => ({ ...p, character: e.target.value }))}
                placeholder="npr. topla, duhovita, smirena, odana..."
                className="h-9 w-full rounded-xl border border-white/[0.11] bg-black/30 px-3 text-xs text-[#fff6f0] placeholder:text-[#8f746a] focus:border-[#f2c4ab]/60 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#d4b0a0]">Šta voli</span>
                <input
                  type="text"
                  value={draft.likes}
                  onChange={(e) => setDraft((p) => ({ ...p, likes: e.target.value }))}
                  placeholder="npr. iskrenost, muziku, putovanja..."
                  className="h-9 w-full rounded-xl border border-white/[0.11] bg-black/30 px-3 text-xs text-[#fff6f0] placeholder:text-[#8f746a] focus:border-[#f2c4ab]/60 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#d4b0a0]">Šta ne voli</span>
                <input
                  type="text"
                  value={draft.dislikes}
                  onChange={(e) => setDraft((p) => ({ ...p, dislikes: e.target.value }))}
                  placeholder="npr. ukočenost, laži, žurbu..."
                  className="h-9 w-full rounded-xl border border-white/[0.11] bg-black/30 px-3 text-xs text-[#fff6f0] placeholder:text-[#8f746a] focus:border-[#f2c4ab]/60 focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#d4b0a0]">Kako se ponaša prema meni</span>
              <input
                type="text"
                value={draft.behaviorTowardUser}
                onChange={(e) => setDraft((p) => ({ ...p, behaviorTowardUser: e.target.value }))}
                placeholder="npr. nježno, pažljivo, direktno, s puno podrške..."
                className="h-9 w-full rounded-xl border border-white/[0.11] bg-black/30 px-3 text-xs text-[#fff6f0] placeholder:text-[#8f746a] focus:border-[#f2c4ab]/60 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#d4b0a0]">Način izražavanja</span>
              <input
                type="text"
                value={draft.expressionStyle}
                onChange={(e) => setDraft((p) => ({ ...p, expressionStyle: e.target.value }))}
                placeholder="npr. prirodan bosanski (ijekavica), opušteno i toplo..."
                className="h-9 w-full rounded-xl border border-white/[0.11] bg-black/30 px-3 text-xs text-[#fff6f0] placeholder:text-[#8f746a] focus:border-[#f2c4ab]/60 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#d4b0a0]">
                Posebne upute (opiši tačno kako želiš da se ponaša)
              </span>
              <textarea
                rows={3}
                value={draft.customInstructions}
                onChange={(e) => setDraft((p) => ({ ...p, customInstructions: e.target.value }))}
                placeholder="Ovdje upiši dodatne želje, pravila i stil razgovora..."
                className="w-full resize-none rounded-xl border border-white/[0.11] bg-black/30 px-3 py-2 text-xs text-[#fff6f0] placeholder:text-[#8f746a] focus:border-[#f2c4ab]/60 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[#d4b0a0]">Jezik</span>
              <input
                type="text"
                value={draft.language}
                onChange={(e) => setDraft((p) => ({ ...p, language: e.target.value }))}
                className="h-9 w-full rounded-xl border border-white/[0.11] bg-black/30 px-3 text-xs text-[#fff6f0] focus:border-[#f2c4ab]/60 focus:outline-none"
              />
            </label>
          </div>

          {/* Adult conversation preferences */}
          <div className="space-y-2.5 rounded-2xl border border-white/[0.10] bg-black/25 p-3">
            <div className="flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-[#eab89b]" />
              <p className="text-xs font-semibold text-[#fff6f0]">Otvoreni i zreli razgovor (18+)</p>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-[11px] text-[#e0c8bc]">
                Dozvoli otvorene teme za odrasle (veze, intima, seksualno zdravlje, romantika)
              </span>
              <input
                type="checkbox"
                checked={draft.adultMode}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    adultMode: e.target.checked,
                    allowVulgarLanguage: e.target.checked ? p.allowVulgarLanguage : false,
                  }))
                }
                className="h-4 w-4 accent-[#e3a787]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span
                className={`text-[11px] ${draft.adultMode ? 'text-[#e0c8bc]' : 'text-[#8e746a]'}`}
              >
                Dozvoli vulgarne izraze kada to želim
              </span>
              <input
                type="checkbox"
                disabled={!draft.adultMode}
                checked={draft.allowVulgarLanguage}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, allowVulgarLanguage: e.target.checked }))
                }
                className="h-4 w-4 accent-[#e3a787] disabled:opacity-40"
              />
            </label>
            <p className="text-[10px] text-[#a98d82]">
              Važi samo za dobrovoljne teme punoljetnih osoba; zaštita od ilegalnih i štetnih sadržaja uvijek ostaje aktivna.
            </p>
          </div>

          {/* Android APK Project Export */}
          <div className="space-y-2 rounded-2xl border border-white/[0.10] bg-black/25 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-[#f2c4ab]" />
                <span className="text-xs font-semibold text-[#fff6f0]">
                  Android aplikacija (APK)
                </span>
              </div>
              <a
                href="/api/android/project.zip"
                download="Amina-AI-Android-Project.zip"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#f2c4ab]/40 bg-[#f2c4ab]/15 px-2.5 text-[11px] font-medium text-[#fff6f0] hover:bg-[#f2c4ab]/25"
              >
                <Download className="h-3 w-3" />
                Preuzmi projekat (.zip)
              </a>
            </div>
            <p className="text-[10px] leading-relaxed text-[#ba9c90]">
              Sadrži kompletan Android Studio / Gradle projekat sa mikrofonom, Google prijavom i nativnim pokretanjem aplikacija. Otvori u Android Studiju (Build → Build APK(s)) ili pokreni priloženi GitHub Actions workflow za generisanje .apk fajla.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-white/[0.10] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-medium text-[#e6cfc3] hover:bg-white/[0.12] cursor-pointer"
          >
            Otkaži
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#f2c4ab]/50 bg-[#8d333c]/85 px-4 text-xs font-semibold text-[#fff6f0] hover:bg-[#a23c46] cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            {savedNotice ? 'Sačuvano!' : 'Sačuvaj postavke'}
          </button>
        </div>
      </div>
    </div>
  );
}
