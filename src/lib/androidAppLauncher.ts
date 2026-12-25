import {
  buildSafeAndroidIntentUrl,
  detectSensitiveAutomatedRequest,
  findKnownAppByPackageOrAction,
  isAllowedSystemIntentAction,
  isValidAndroidPackageName,
  KNOWN_ANDROID_APPS,
  matchAndroidAppCandidates,
} from '../shared/androidAppRegistry';
import type {
  AndroidLaunchResult,
  InstalledAppDescriptor,
} from '../shared/androidAppRegistry';

/**
 * Native JavaScript interface injected by the Android Kotlin module
 * (`android-module/app/src/main/java/ai/amina/launcher/AminaAppLauncherModule.kt`).
 */
export interface AminaNativeAndroidBridge {
  getPlatformInfo?: () => string;
  listLaunchableApps?: () => string;
  isAppInstalled?: (packageOrAction: string) => boolean;
  launchApp?: (packageOrAction: string) => string;
  returnToAmina?: () => string;
}

declare global {
  interface Window {
    AminaAndroidBridge?: AminaNativeAndroidBridge;
  }
}

const APP_RESUME_STATE_KEY = 'amina_background_resume_state_v1';

export interface BackgroundResumeSnapshot {
  savedAtMs: number;
  activeTab: string;
  browserOpen: boolean;
  browserAddress: string;
  lastRequestedApp?: string;
}

export function saveBackgroundResumeState(snapshot: Omit<BackgroundResumeSnapshot, 'savedAtMs'>): void {
  try {
    const payload: BackgroundResumeSnapshot = {
      ...snapshot,
      savedAtMs: Date.now(),
    };
    sessionStorage.setItem(APP_RESUME_STATE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadBackgroundResumeState(): BackgroundResumeSnapshot | null {
  try {
    const raw = sessionStorage.getItem(APP_RESUME_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BackgroundResumeSnapshot;
    if (!parsed || typeof parsed.savedAtMs !== 'number') return null;
    if (Date.now() - parsed.savedAtMs > 6 * 60 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getActiveBridge(overrideBridge?: AminaNativeAndroidBridge | null): AminaNativeAndroidBridge | null {
  if (overrideBridge !== undefined) return overrideBridge;
  if (typeof window === 'undefined') return null;
  return window.AminaAndroidBridge ?? null;
}

export function hasNativeAndroidBridge(overrideBridge?: AminaNativeAndroidBridge | null): boolean {
  const b = getActiveBridge(overrideBridge);
  return Boolean(b && typeof b.launchApp === 'function');
}

export function getInstalledAndroidApps(
  overrideBridge?: AminaNativeAndroidBridge | null,
): { mode: 'native_android' | 'web_pwa'; apps: InstalledAppDescriptor[] } {
  const bridge = getActiveBridge(overrideBridge);
  if (!bridge || typeof bridge.listLaunchableApps !== 'function') {
    return { mode: 'web_pwa', apps: [] };
  }
  try {
    const raw = bridge.listLaunchableApps();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return { mode: 'native_android', apps: [] };
    const safeApps: InstalledAppDescriptor[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const pkg = typeof e.packageName === 'string' ? e.packageName.trim() : '';
      const label = typeof e.label === 'string' ? e.label.trim() : pkg;
      const action = typeof e.intentAction === 'string' ? e.intentAction.trim() : undefined;
      if (pkg && isValidAndroidPackageName(pkg)) {
        safeApps.push({
          label: label.slice(0, 80),
          packageName: pkg,
          intentAction: action && isAllowedSystemIntentAction(action) ? action : undefined,
        });
      }
    }
    return { mode: 'native_android', apps: safeApps };
  } catch {
    return { mode: 'native_android', apps: [] };
  }
}

function parseNativeLaunchResponse(raw: string): {
  ok: boolean;
  launched?: boolean;
  packageName?: string;
  intentAction?: string;
  appName?: string;
  error?: string;
} {
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    return {
      ok: Boolean(obj.ok),
      launched: Boolean(obj.launched ?? obj.ok),
      packageName: typeof obj.packageName === 'string' ? obj.packageName : undefined,
      intentAction: typeof obj.intentAction === 'string' ? obj.intentAction : undefined,
      appName: typeof obj.appName === 'string' ? obj.appName : undefined,
      error: typeof obj.error === 'string' ? obj.error : undefined,
    };
  } catch {
    return { ok: false, launched: false, error: 'Neispravan odgovor Android modula.' };
  }
}

/**
 * Attempts to locate and launch an Android app safely and honestly.
 * - On native Android (with `window.AminaAndroidBridge`), uses real `PackageManager`
 *   visibility checks & `Intent` launching and ONLY confirms success after Android responds OK.
 * - On Web/PWA without the native bridge, NEVER lies about installation or launch status:
 *   returns `mode: 'web_pwa'` with a safe manual launch link (`https://` / allowlisted `intent://`).
 */
export function requestOpenAndroidApp(params: {
  query: string;
  packageName?: string;
  intentAction?: string;
  overrideBridge?: AminaNativeAndroidBridge | null;
  onBeforeExternalLaunch?: (appLabel: string) => void;
}): AndroidLaunchResult {
  const rawQuery = (params.query ?? '').trim();
  const explicitPkg = params.packageName?.trim();
  const explicitAction = params.intentAction?.trim();

  // Security guardrail: never perform automated messaging, payments, or settings mutation
  const sensitiveWarning = detectSensitiveAutomatedRequest(rawQuery);
  if (sensitiveWarning && !explicitPkg && !explicitAction) {
    return {
      ok: false,
      mode: hasNativeAndroidBridge(params.overrideBridge) ? 'native_android' : 'web_pwa',
      launched: false,
      verified: false,
      reason: 'blocked_sensitive_action',
      message: sensitiveWarning,
    };
  }

  const bridge = getActiveBridge(params.overrideBridge);
  const isNative = Boolean(bridge && typeof bridge.launchApp === 'function');

  // Direct match by explicit validated packageName or system intentAction (e.g. after disambiguation)
  if (explicitPkg || explicitAction) {
    if (explicitPkg && !isValidAndroidPackageName(explicitPkg)) {
      return {
        ok: false,
        mode: isNative ? 'native_android' : 'web_pwa',
        launched: false,
        verified: false,
        reason: 'unknown_app',
        message: 'Neispravan identifikator Android aplikacije.',
      };
    }
    if (explicitAction && !isAllowedSystemIntentAction(explicitAction)) {
      return {
        ok: false,
        mode: isNative ? 'native_android' : 'web_pwa',
        launched: false,
        verified: false,
        reason: 'blocked_sensitive_action',
        message: 'Ta sistemska radnja nije dozvoljena bez izričite potvrde.',
      };
    }

    const known = findKnownAppByPackageOrAction(explicitPkg, explicitAction);
    const label = known?.displayName ?? explicitPkg ?? explicitAction ?? 'Aplikacija';
    const targetKey = explicitAction ?? explicitPkg!;

    if (isNative && bridge?.launchApp) {
      if (typeof bridge.isAppInstalled === 'function' && !bridge.isAppInstalled(targetKey)) {
        return {
          ok: false,
          mode: 'native_android',
          launched: false,
          verified: true,
          reason: 'not_installed',
          appName: label,
          packageName: explicitPkg,
          intentAction: explicitAction,
          message: `${label} nije instaliran na telefonu.`,
        };
      }
      params.onBeforeExternalLaunch?.(label);
      const res = parseNativeLaunchResponse(bridge.launchApp(targetKey));
      if (res.ok && res.launched) {
        return {
          ok: true,
          mode: 'native_android',
          launched: true,
          verified: true,
          appName: res.appName ?? label,
          packageName: res.packageName ?? explicitPkg,
          intentAction: res.intentAction ?? explicitAction,
          message: `Naravno, otvaram ${res.appName ?? label}.`,
        };
      }
      return {
        ok: false,
        mode: 'native_android',
        launched: false,
        verified: true,
        reason: /not installed|nije instal/i.test(res.error ?? '') ? 'not_installed' : 'launch_failed',
        appName: label,
        packageName: explicitPkg,
        intentAction: explicitAction,
        message: res.error || `Nisam uspjela otvoriti ${label} na ovom telefonu.`,
      };
    }

    return {
      ok: false,
      mode: 'web_pwa',
      launched: false,
      verified: false,
      reason: 'web_runtime_limited',
      appName: label,
      packageName: explicitPkg,
      intentAction: explicitAction,
      webFallbackUrl: known?.webFallbackUrl,
      androidIntentUrl: buildSafeAndroidIntentUrl(explicitPkg, known?.webFallbackUrl),
      message: known?.webFallbackUrl
        ? `U web/PWA verziji ne mogu direktno provjeriti niti automatski pokrenuti ${label} preko Android sistema. Prikazala sam sigurno dugme na ekranu da ga otvoriš jednim dodirom.`
        : `Otvaranje aplikacije ${label} zahtijeva nativni Android modul (web/PWA verzija nema pristup Android PackageManager-u).`,
    };
  }

  // Match natural-language query
  const { apps: installedApps } = getInstalledAndroidApps(bridge);
  const registryMatches = matchAndroidAppCandidates(rawQuery);
  const installedMatches =
    isNative && installedApps.length > 0
      ? matchAndroidAppCandidates(rawQuery, installedApps)
      : [];

  // Handle "Vrati me u Amina AI"
  const selfCandidate = (isNative ? installedMatches : registryMatches).find((c) => c.isSelf)
    ?? registryMatches.find((c) => c.isSelf && c.score >= 60);
  if (selfCandidate) {
    if (isNative && bridge?.returnToAmina) {
      const res = parseNativeLaunchResponse(bridge.returnToAmina());
      if (res.ok) {
        return {
          ok: true,
          mode: 'native_android',
          launched: true,
          verified: true,
          appName: 'Amina AI',
          message: 'Vratila sam te u Amina AI. Nastavljamo gdje smo stali.',
        };
      }
      return {
        ok: false,
        mode: 'native_android',
        launched: false,
        verified: true,
        reason: 'launch_failed',
        appName: 'Amina AI',
        message: res.error || 'Nisam uspjela vratiti Amina AI u prvi plan.',
      };
    }
    if (typeof window !== 'undefined' && typeof window.focus === 'function') {
      window.focus();
    }
    return {
      ok: true,
      mode: 'web_pwa',
      launched: true,
      verified: true,
      appName: 'Amina AI',
      message: 'Već si u Amina AI. Nastavljamo razgovor gdje smo stali.',
    };
  }

  if (isNative && bridge?.launchApp) {
    if (installedMatches.length > 1) {
      return {
        ok: false,
        mode: 'native_android',
        launched: false,
        verified: true,
        reason: 'multiple_matches',
        candidates: installedMatches.map((c) => ({
          label: c.displayName,
          packageName: c.packageName,
          intentAction: c.intentAction,
        })),
        message: `Pronašla sam ${installedMatches.length} aplikacije sa sličnim nazivom: ${installedMatches
          .map((c) => c.displayName)
          .join(', ')}. Koju želiš otvoriti?`,
      };
    }

    if (installedMatches.length === 1) {
      const target = installedMatches[0];
      const launchKey = target.intentAction ?? target.packageName;
      if (!launchKey) {
        return {
          ok: false,
          mode: 'native_android',
          launched: false,
          verified: true,
          reason: 'unknown_app',
          message: `Nisam pronašla način da pokrenem ${target.displayName}.`,
        };
      }
      if (typeof bridge.isAppInstalled === 'function' && !bridge.isAppInstalled(launchKey)) {
        return {
          ok: false,
          mode: 'native_android',
          launched: false,
          verified: true,
          reason: 'not_installed',
          appName: target.displayName,
          packageName: target.packageName,
          intentAction: target.intentAction,
          message: `${target.displayName} nije instaliran na telefonu.`,
        };
      }
      params.onBeforeExternalLaunch?.(target.displayName);
      const res = parseNativeLaunchResponse(bridge.launchApp(launchKey));
      if (res.ok && res.launched) {
        return {
          ok: true,
          mode: 'native_android',
          launched: true,
          verified: true,
          appName: res.appName ?? target.displayName,
          packageName: res.packageName ?? target.packageName,
          intentAction: res.intentAction ?? target.intentAction,
          message: `Naravno, otvaram ${res.appName ?? target.displayName}.`,
        };
      }
      return {
        ok: false,
        mode: 'native_android',
        launched: false,
        verified: true,
        reason: /not installed|nije instal/i.test(res.error ?? '') ? 'not_installed' : 'launch_failed',
        appName: target.displayName,
        packageName: target.packageName,
        intentAction: target.intentAction,
        message: res.error || `Nisam uspjela otvoriti ${target.displayName}.`,
      };
    }

    // Known app asked for, but PackageManager didn't find it installed on device
    if (registryMatches.length >= 1) {
      const topMissing = registryMatches[0];
      return {
        ok: false,
        mode: 'native_android',
        launched: false,
        verified: true,
        reason: 'not_installed',
        appName: topMissing.displayName,
        packageName: topMissing.packageName,
        intentAction: topMissing.intentAction,
        message: `${topMissing.displayName} nije instaliran na telefonu.`,
      };
    }

    return {
      ok: false,
      mode: 'native_android',
      launched: false,
      verified: true,
      reason: 'unknown_app',
      message: `Nisam pronašla instaliranu aplikaciju "${rawQuery}" na telefonu.`,
    };
  }

  // Web / PWA fallback (honest: cannot query PackageManager or confirm Android launch)
  if (registryMatches.length > 1 && registryMatches[0].score < 100) {
    return {
      ok: false,
      mode: 'web_pwa',
      launched: false,
      verified: false,
      reason: 'multiple_matches',
      candidates: registryMatches.map((c) => ({
        label: c.displayName,
        packageName: c.packageName,
        intentAction: c.intentAction,
      })),
      message: `Pronašla sam više sličnih aplikacija: ${registryMatches
        .map((c) => c.displayName)
        .join(', ')}. Koju želiš otvoriti?`,
    };
  }

  if (registryMatches.length >= 1) {
    const match = registryMatches[0];
    return {
      ok: false,
      mode: 'web_pwa',
      launched: false,
      verified: false,
      reason: 'web_runtime_limited',
      appName: match.displayName,
      packageName: match.packageName,
      intentAction: match.intentAction,
      webFallbackUrl: match.webFallbackUrl,
      androidIntentUrl: buildSafeAndroidIntentUrl(match.packageName, match.webFallbackUrl),
      message: match.webFallbackUrl
        ? `U web/PWA verziji ne mogu provjeriti da li je ${match.displayName} instaliran niti ga automatski pokrenuti preko Android sistema. Prikazala sam sigurno dugme na ekranu za ručno otvaranje.`
        : `Otvaranje aplikacije ${match.displayName} na telefonu zahtijeva ugrađeni Android modul (web/PWA verzija ne može pokrenuti ${match.displayName} direktno).`,
    };
  }

  return {
    ok: false,
    mode: 'web_pwa',
    launched: false,
    verified: false,
    reason: 'unknown_app',
    message: `U web/PWA verziji ne mogu provjeriti instalirane aplikacije za "${rawQuery}". Poveži nativni Android modul da Amina koristi stvarni PackageManager.`,
  };
}

export function getKnownAppCatalogSummary() {
  return KNOWN_ANDROID_APPS.filter((a) => !a.isSelf).map((a) => ({
    id: a.id,
    displayName: a.displayName,
    packageName: a.packageName,
    intentAction: a.intentAction,
    category: a.category,
  }));
}
