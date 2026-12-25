import { ExternalLink, Smartphone, X } from 'lucide-react';
import type { AndroidLaunchResult } from '../shared/androidAppRegistry';
import { isSafeHttpUrl } from '../shared/secretaryData';

interface AndroidAppLaunchNoticeProps {
  result: AndroidLaunchResult | null;
  onDismiss: () => void;
  onSelectCandidate?: (candidate: { label: string; packageName?: string; intentAction?: string }) => void;
}

function isSafeAllowlistedIntentUrl(raw?: string): boolean {
  if (!raw) return false;
  return /^intent:\/\/#Intent;package=[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+;action=android\.intent\.action\.MAIN;category=android\.intent\.category\.LAUNCHER(;S\.browser_fallback_url=https?%3A%2F%2F[^;]+)?;end$/.test(
    raw,
  );
}

/**
 * Minimal, non-invasive transient card shown ONLY when an app launch requires
 * user confirmation/tap (web/PWA fallback or multiple matching apps).
 * Renders null otherwise so the existing Amina AI interface stays 100% untouched.
 */
export function AndroidAppLaunchNotice({
  result,
  onDismiss,
  onSelectCandidate,
}: AndroidAppLaunchNoticeProps) {
  if (!result || (result.ok && result.launched)) return null;

  const isAndroidBrowser =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
  const safeIntentUrl =
    !result.ok && isAndroidBrowser && isSafeAllowlistedIntentUrl(result.androidIntentUrl)
      ? result.androidIntentUrl
      : undefined;
  const safeWebUrl =
    !result.ok && result.webFallbackUrl && isSafeHttpUrl(result.webFallbackUrl)
      ? result.webFallbackUrl
      : undefined;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl border border-white/[0.16] bg-[#1e0d10]/95 p-3.5 text-[#faf1ea] shadow-2xl backdrop-blur-2xl"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#f0c0a5]/30 bg-[#f0c0a5]/10 text-[#f0c0a5]">
          <Smartphone className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-[#fff6f0]">
              {!result.ok && result.reason === 'multiple_matches'
                ? 'Pronađeno više aplikacija'
                : !result.ok && result.appName
                  ? result.appName
                  : 'Otvaranje Android aplikacije'}
            </p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Zatvori obavještenje"
              className="rounded-lg p-0.5 text-[#cbb0a3] hover:bg-white/[0.1] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-[#e3ccc2]">{result.message}</p>

          {!result.ok && result.candidates && result.candidates.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {result.candidates.map((cand) => (
                <button
                  key={`${cand.packageName ?? cand.intentAction ?? cand.label}`}
                  type="button"
                  onClick={() => onSelectCandidate?.(cand)}
                  className="rounded-xl border border-white/20 bg-white/[0.1] px-2.5 py-1.5 text-[11px] font-medium text-[#fff6f0] hover:bg-white/[0.2] cursor-pointer"
                >
                  {cand.label}
                </button>
              ))}
            </div>
          )}

          {(safeIntentUrl || safeWebUrl) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {safeIntentUrl && (
                <a
                  href={safeIntentUrl}
                  onClick={onDismiss}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#f0c0a5]/40 bg-[#f0c0a5]/20 px-3 text-[11px] font-medium text-[#fff6f0] hover:bg-[#f0c0a5]/30"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Otvori aplikaciju
                </a>
              )}
              {safeWebUrl && (
                <a
                  href={safeWebUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onDismiss}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-3 text-[11px] text-[#f3e1d8] hover:bg-white/[0.16]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Web verzija
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
