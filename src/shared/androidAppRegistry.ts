import { normalizeBosnian } from './secretaryData.ts';

export type AndroidAppCategory =
  | 'media'
  | 'navigation'
  | 'communication'
  | 'system'
  | 'store'
  | 'utility'
  | 'self';

export interface KnownAndroidApp {
  id: string;
  displayName: string;
  packageName?: string;
  /** Safe read-only / launcher Intent action when no fixed package is required (e.g. Camera, Settings). */
  intentAction?: string;
  /** Safe official HTTPS fallback URL for Web/PWA mode. */
  webFallbackUrl?: string;
  category: AndroidAppCategory;
  /** Search/disambiguation group (e.g. "youtube" groups YouTube, YouTube Music, YouTube Kids). */
  groupKey?: string;
  aliases: string[];
  isSelf?: boolean;
}

export interface InstalledAppDescriptor {
  label: string;
  packageName: string;
  intentAction?: string;
  versionName?: string;
}

export interface AppMatchCandidate {
  id: string;
  displayName: string;
  packageName?: string;
  intentAction?: string;
  webFallbackUrl?: string;
  category: AndroidAppCategory;
  isSelf?: boolean;
  score: number;
  source: 'installed' | 'registry';
}

export type AndroidLaunchResult =
  | {
      ok: true;
      mode: 'native_android' | 'web_pwa';
      launched: true;
      verified: boolean;
      appName: string;
      packageName?: string;
      intentAction?: string;
      message: string;
    }
  | {
      ok: false;
      mode: 'native_android' | 'web_pwa';
      launched: false;
      verified: boolean;
      reason:
        | 'not_installed'
        | 'multiple_matches'
        | 'web_runtime_limited'
        | 'launch_failed'
        | 'unknown_app'
        | 'blocked_sensitive_action';
      appName?: string;
      packageName?: string;
      intentAction?: string;
      webFallbackUrl?: string;
      androidIntentUrl?: string;
      candidates?: Array<{ label: string; packageName?: string; intentAction?: string }>;
      message: string;
    };

/**
 * Explicitly allowlisted Android apps & safe read-only system actions.
 * No SMS-sending, call-placing, payment, or settings-mutation actions are included.
 */
export const KNOWN_ANDROID_APPS: readonly KnownAndroidApp[] = [
  {
    id: 'youtube',
    displayName: 'YouTube',
    packageName: 'com.google.android.youtube',
    webFallbackUrl: 'https://www.youtube.com',
    category: 'media',
    groupKey: 'youtube',
    aliases: ['youtube', 'jutjub', 'yt', 'you tube', 'ju tjub', 'ju tub', 'gledati youtube', 'pusti youtube', 'pusti mi youtube'],
  },
  {
    id: 'youtube_music',
    displayName: 'YouTube Music',
    packageName: 'com.google.android.apps.youtube.music',
    webFallbackUrl: 'https://music.youtube.com',
    category: 'media',
    groupKey: 'youtube',
    aliases: ['youtube music', 'yt music', 'jutjub muzika', 'youtube muzika'],
  },
  {
    id: 'youtube_kids',
    displayName: 'YouTube Kids',
    packageName: 'com.google.android.apps.youtube.kids',
    webFallbackUrl: 'https://www.youtubekids.com',
    category: 'media',
    groupKey: 'youtube',
    aliases: ['youtube kids', 'yt kids', 'djeciji youtube', 'djecji youtube'],
  },
  {
    id: 'spotify',
    displayName: 'Spotify',
    packageName: 'com.spotify.music',
    webFallbackUrl: 'https://open.spotify.com',
    category: 'media',
    aliases: ['spotify', 'spotifaj', 'spotfy', 'spotifi'],
  },
  {
    id: 'google_maps',
    displayName: 'Google Maps',
    packageName: 'com.google.android.apps.maps',
    webFallbackUrl: 'https://maps.google.com',
    category: 'navigation',
    aliases: ['google maps', 'maps', 'mape', 'mapa', 'mapu', 'karte', 'kartu', 'google karte', 'navigacija', 'navigaciju', 'google mape', 'karta'],
  },
  {
    id: 'gmail',
    displayName: 'Gmail',
    packageName: 'com.google.android.gm',
    webFallbackUrl: 'https://mail.google.com',
    category: 'communication',
    aliases: ['gmail', 'g-mail', 'g mail', 'dzimejl', 'mejlov', 'mejl', 'email', 'e-mail', 'mail', 'posta', 'postu', 'e posta'],
  },
  {
    id: 'whatsapp',
    displayName: 'WhatsApp',
    packageName: 'com.whatsapp',
    webFallbackUrl: 'https://web.whatsapp.com',
    category: 'communication',
    groupKey: 'whatsapp',
    aliases: ['whatsapp', 'whats app', 'whatsap', 'watsap', 'vacap', 'wacap', 'vatsap', 'wa'],
  },
  {
    id: 'whatsapp_business',
    displayName: 'WhatsApp Business',
    packageName: 'com.whatsapp.w4b',
    webFallbackUrl: 'https://web.whatsapp.com',
    category: 'communication',
    groupKey: 'whatsapp',
    aliases: ['whatsapp business', 'wa business', 'poslovni whatsapp', 'biznis whatsapp'],
  },
  {
    id: 'camera',
    displayName: 'Kamera',
    intentAction: 'android.media.action.STILL_IMAGE_CAMERA',
    category: 'system',
    aliases: ['kamera', 'kameru', 'kamere', 'camera', 'fotoaparat', 'slikaj', 'uslikaj', 'kamera telefona', 'fotic'],
  },
  {
    id: 'settings',
    displayName: 'Postavke telefona',
    intentAction: 'android.settings.SETTINGS',
    category: 'system',
    aliases: ['postavke', 'postavki', 'postavkama', 'postavke telefona', 'podesavanja', 'podesavanja telefona', 'settings', 'sistemske postavke', 'android postavke'],
  },
  {
    id: 'play_store',
    displayName: 'Google Play Store',
    packageName: 'com.android.vending',
    webFallbackUrl: 'https://play.google.com/store',
    category: 'store',
    aliases: ['google play store', 'play store', 'google play', 'play prodavnica', 'play trgovina', 'trgovina play', 'prodavnica aplikacija', 'app store'],
  },
  {
    id: 'amina_ai',
    displayName: 'Amina AI',
    category: 'self',
    isSelf: true,
    aliases: ['amina', 'amina ai', 'vrati me u aminu', 'vrati me u amina ai', 'nazad u aminu', 'otvori aminu', 'vrati se u aminu'],
  },
  {
    id: 'viber',
    displayName: 'Viber',
    packageName: 'com.viber.voip',
    webFallbackUrl: 'https://www.viber.com',
    category: 'communication',
    aliases: ['viber', 'vajber'],
  },
  {
    id: 'telegram',
    displayName: 'Telegram',
    packageName: 'org.telegram.messenger',
    webFallbackUrl: 'https://web.telegram.org',
    category: 'communication',
    aliases: ['telegram', 'tg'],
  },
  {
    id: 'instagram',
    displayName: 'Instagram',
    packageName: 'com.instagram.android',
    webFallbackUrl: 'https://www.instagram.com',
    category: 'media',
    aliases: ['instagram', 'insta', 'ig'],
  },
  {
    id: 'chrome',
    displayName: 'Google Chrome',
    packageName: 'com.android.chrome',
    webFallbackUrl: 'https://www.google.com',
    category: 'utility',
    aliases: ['chrome', 'google chrome', 'hrom', 'krome', 'preglednik', 'browser'],
  },
  {
    id: 'clock',
    displayName: 'Sat',
    intentAction: 'android.intent.action.SHOW_ALARMS',
    category: 'utility',
    aliases: ['sat', 'clock', 'budilica', 'alarmi telefona'],
  },
  {
    id: 'calculator',
    displayName: 'Kalkulator',
    packageName: 'com.google.android.calculator',
    category: 'utility',
    aliases: ['kalkulator', 'calculator', 'digitron'],
  },
];

export const ALLOWED_SYSTEM_INTENT_ACTIONS: ReadonlySet<string> = new Set([
  'android.media.action.STILL_IMAGE_CAMERA',
  'android.settings.SETTINGS',
  'android.intent.action.SHOW_ALARMS',
]);

const PACKAGE_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;

export function isValidAndroidPackageName(raw: string): boolean {
  return typeof raw === 'string' && raw.length <= 160 && PACKAGE_NAME_RE.test(raw.trim());
}

export function isAllowedSystemIntentAction(raw: string): boolean {
  return typeof raw === 'string' && ALLOWED_SYSTEM_INTENT_ACTIONS.has(raw.trim());
}

/**
 * Checks whether a natural-language request asks for a prohibited automated
 * action (sending messages, buying/paying, or changing system settings silently).
 */
export function detectSensitiveAutomatedRequest(rawQuery: string): string | null {
  const norm = normalizeBosnian(rawQuery);
  if (
    /(posalji poruku|posalji sms|send message|send sms|posalji na whatsapp|uplati|kupi|plati|placanje|transakcij|buy |purchase |pay |promijeni postavke|ugasi wifi|upali wifi|iskljuci bluetooth|ukljuci bluetooth|resetuj telefon|obrisi aplikaciju|deinstaliraj)/i.test(
      norm,
    )
  ) {
    return 'Mogu otvoriti aplikaciju umjesto tebe, ali radi tvoje sigurnosti ne šaljem poruke, ne vršim plaćanja/kupovine i ne mijenjam sistemske postavke bez tvoje izričite potvrde.';
  }
  return null;
}

const COMMAND_STOP_PHRASES = [
  'vrati me u',
  'vrati se u',
  'vrati nazad u',
  'prebaci me na',
  'prebaci se na',
  'pokreni mi',
  'pokreni',
  'otvori mi',
  'otvori',
  'pusti mi',
  'pusti',
  'upali mi',
  'upali',
  'ukljuci',
  'hocu gledati',
  'zelim gledati',
  'hocu da gledam',
  'zelim da gledam',
  'hocu slusati',
  'zelim slusati',
  'hocu da slusam',
  'zelim da slusam',
  'zeli otvoriti',
  'molim te',
  'amina',
  'aplikaciju',
  'aplikacija',
  'app',
  'na telefonu',
  'na mobitelu',
  'u telefonu',
];

/**
 * Strips Bosnian/English conversational filler verbs around the app name so
 * "Pusti mi YouTube", "Hoću gledati YouTube", "Pokreni YouTube aplikaciju"
 * all normalize cleanly to "youtube".
 */
export function normalizeAppQuery(rawQuery: string): string {
  let clean = normalizeBosnian(rawQuery)
    .replace(/[.,!?;:"'„“()\[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Check self-return phrase early before stripping "vrati me u"
  if (/(vrati me u amin|vrati se u amin|nazad u amin|otvori amin)/.test(clean)) {
    return 'amina ai';
  }

  for (const phrase of COMMAND_STOP_PHRASES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'g'), ' ');
  }
  return clean.replace(/\s+/g, ' ').trim();
}

function scoreAliasMatch(queryNorm: string, aliasRaw: string): number {
  const alias = normalizeBosnian(aliasRaw);
  if (!queryNorm || !alias) return 0;
  if (queryNorm === alias) return 100;
  if (alias.startsWith(queryNorm) && queryNorm.length >= 3) {
    return 72 - Math.min(20, alias.length - queryNorm.length);
  }
  if (queryNorm.startsWith(alias) && alias.length >= 3) {
    return 68 - Math.min(20, queryNorm.length - alias.length);
  }
  const qWords = queryNorm.split(' ').filter((w) => w.length >= 2);
  const aWords = alias.split(' ').filter((w) => w.length >= 2);
  const overlap = qWords.filter((w) => aWords.includes(w)).length;
  if (overlap > 0) {
    return Math.round((overlap / Math.max(qWords.length, aWords.length)) * 65);
  }
  if (queryNorm.length >= 3 && alias.includes(queryNorm)) return 48;
  if (alias.length >= 4 && queryNorm.includes(alias)) return 44;
  return 0;
}

/**
 * Matches a natural-language app request against the allowlisted known app registry
 * and optionally against real installed apps returned by Android PackageManager.
 */
export function matchAndroidAppCandidates(
  rawQuery: string,
  installedApps?: InstalledAppDescriptor[],
): AppMatchCandidate[] {
  const qRawNorm = normalizeBosnian(rawQuery);
  const qNorm = normalizeAppQuery(rawQuery);
  const searchKey = qNorm || qRawNorm;
  if (!searchKey) return [];

  const installedByPkg = new Map<string, InstalledAppDescriptor>();
  if (installedApps && installedApps.length > 0) {
    for (const app of installedApps) {
      if (app.packageName) installedByPkg.set(app.packageName.toLowerCase(), app);
    }
  }

  const results = new Map<string, AppMatchCandidate>();

  // 1) Score against curated registry (supports Bosnian aliases like "vacap", "jutjub", "postavke")
  for (const app of KNOWN_ANDROID_APPS) {
    let best = scoreAliasMatch(searchKey, app.displayName);
    for (const alias of app.aliases) {
      const s = scoreAliasMatch(searchKey, alias);
      if (s > best) best = s;
    }
    if (best < 40) continue;

    // When we know the real installed list, check presence strictly
    const hasInstalledList = Array.isArray(installedApps) && installedApps.length > 0;
    const isInstalledReal =
      app.isSelf ||
      Boolean(app.intentAction) ||
      (app.packageName ? installedByPkg.has(app.packageName.toLowerCase()) : false);

    if (hasInstalledList && !isInstalledReal) {
      continue;
    }

    const key = app.intentAction?.toLowerCase() ?? app.packageName?.toLowerCase() ?? app.id;
    results.set(key, {
      id: app.id,
      displayName: app.displayName,
      packageName: app.packageName,
      intentAction: app.intentAction,
      webFallbackUrl: app.webFallbackUrl,
      category: app.category,
      isSelf: app.isSelf,
      score: best,
      source: hasInstalledList ? 'installed' : 'registry',
    });
  }

  // 2) Score directly against arbitrary launchable apps discovered by PackageManager
  if (installedApps && installedApps.length > 0) {
    for (const inst of installedApps) {
      if (!inst.packageName || !isValidAndroidPackageName(inst.packageName)) continue;
      const key = (inst.intentAction ?? inst.packageName).toLowerCase();
      const sLabel = scoreAliasMatch(searchKey, inst.label);
      const sPkg = scoreAliasMatch(searchKey, inst.packageName.split('.').slice(-1)[0] ?? '');
      const best = Math.max(sLabel, sPkg);
      if (best < 44) continue;
      const existing = results.get(key);
      if (!existing || best > existing.score) {
        results.set(key, {
          id: key,
          displayName: inst.label || inst.packageName,
          packageName: inst.packageName,
          intentAction: inst.intentAction,
          category: existing?.category ?? 'utility',
          score: Math.max(best, existing?.score ?? 0),
          source: 'installed',
        });
      }
    }
  }

  const sorted = Array.from(results.values()).sort((a, b) => b.score - a.score);
  if (sorted.length === 0) return [];

  // Exact single match wins cleanly (e.g. "YouTube" shouldn't confuse with "YouTube Music" unless scores tie)
  const top = sorted[0];
  if (top.score === 100) {
    const alsoExact = sorted.filter((c) => c.score === 100);
    return alsoExact;
  }

  // Keep candidates close to the top score so genuinely ambiguous requests ask the user
  return sorted.filter((c) => c.score >= Math.max(44, top.score - 18)).slice(0, 6);
}

/**
 * Builds a safe Chrome `intent://` link ONLY from validated allowlisted package names
 * and fallback HTTPS URLs. Never accepts arbitrary raw schemes or untrusted intent strings.
 */
export function buildSafeAndroidIntentUrl(
  packageName: string | undefined,
  webFallbackUrl: string | undefined,
): string | undefined {
  if (!packageName || !isValidAndroidPackageName(packageName)) return undefined;
  let safeFallback = '';
  if (webFallbackUrl) {
    try {
      const parsed = new URL(webFallbackUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        safeFallback = `;S.browser_fallback_url=${encodeURIComponent(parsed.toString())}`;
      }
    } catch {
      // omit invalid fallback
    }
  }
  return `intent://#Intent;package=${packageName};action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER${safeFallback};end`;
}

export function findKnownAppByPackageOrAction(
  packageName?: string,
  intentAction?: string,
): KnownAndroidApp | undefined {
  if (packageName) {
    const found = KNOWN_ANDROID_APPS.find(
      (a) => a.packageName?.toLowerCase() === packageName.toLowerCase(),
    );
    if (found) return found;
  }
  if (intentAction) {
    return KNOWN_ANDROID_APPS.find((a) => a.intentAction === intentAction);
  }
  return undefined;
}
