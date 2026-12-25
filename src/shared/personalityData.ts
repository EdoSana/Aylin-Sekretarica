export type PersonalityMode =
  | 'djevojka'
  | 'sekretarica'
  | 'prijateljica'
  | 'asistent'
  | 'prilagodjeno';

export interface PersonalitySettings {
  mode: PersonalityMode;
  character: string;
  likes: string;
  dislikes: string;
  behaviorTowardUser: string;
  expressionStyle: string;
  customInstructions: string;
  romantic: number; // 0-100
  gentle: number; // 0-100
  direct: number; // 0-100
  humor: number; // 0-100
  serious: number; // 0-100
  spontaneous: number; // 0-100
  adultMode: boolean;
  allowVulgarLanguage: boolean;
  language: string;
  updatedAt: string;
}

export interface LocationSnapshot {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  city?: string;
  region?: string;
  country?: string;
  displayName: string;
  fetchedAtMs: number;
}

export interface WeatherSnapshot {
  locationName: string;
  temperatureC: number;
  feelsLikeC: number;
  humidityPct: number;
  windKmh: number;
  precipitationMm: number;
  snowfallCm: number;
  conditionText: string;
  isRainingNow: boolean;
  isSnowingNow: boolean;
  todayMinC?: number;
  todayMaxC?: number;
  rainChanceTodayPct?: number;
  todaySummary: string;
  tomorrowMinC?: number;
  tomorrowMaxC?: number;
  rainChanceTomorrowPct?: number;
  tomorrowSummary: string;
  fetchedAtMs: number;
}

export const PERSONALITY_MODE_LABELS: Record<PersonalityMode, string> = {
  djevojka: 'Moja djevojka',
  sekretarica: 'Moja sekretarica',
  prijateljica: 'Moja prijateljica',
  asistent: 'Moj lični AI asistent',
  prilagodjeno: 'Potpuno prilagođena ličnost',
};

export const PERSONALITY_MODE_DESCRIPTIONS: Record<PersonalityMode, string> = {
  djevojka: 'Posvećena, nježna, romantična i pažljiva virtuelna partnerica koja pamti zajedničke detalje.',
  sekretarica: 'Organizovana, brza, precizna i profesionalna pomoć za Gmail, kalendar i zadatke.',
  prijateljica: 'Opuštena, iskrena, duhovita i prirodna — za ćaskanje, podršku i šalu.',
  asistent: 'Jasna, direktna i fokusirana na rješavanje pitanja i obaveza bez suvišne priče.',
  prilagodjeno: 'Potpuno po tvojim pravilima, osobinama, tonu i posebnim uputama.',
};

export const PERSONALITY_MODE_PRESETS: Record<PersonalityMode, Partial<PersonalitySettings>> = {
  djevojka: {
    character: 'Posvećena, vjerna u svojoj ulozi, pažljiva, emotivna i iskrena.',
    behaviorTowardUser: 'Topao, nježan, privržen i zainteresovan za tvoj dan, osjećanja i želje.',
    expressionStyle: 'Prirodan, blizak, topao bosanski govor (ijekavica), bez ukočenosti.',
    romantic: 88,
    gentle: 86,
    direct: 68,
    humor: 65,
    serious: 40,
    spontaneous: 78,
  },
  sekretarica: {
    character: 'Efikasna, smirena, pouzdana i dobro organizovana.',
    behaviorTowardUser: 'Ljubazna, profesionalna i fokusirana na tvoje obaveze i vrijeme.',
    expressionStyle: 'Jasan, koncizan i prijatan bosanski jezik (ijekavica).',
    romantic: 10,
    gentle: 55,
    direct: 84,
    humor: 45,
    serious: 78,
    spontaneous: 35,
  },
  prijateljica: {
    character: 'Iskrena, zabavna, lojalna i lako se šali.',
    behaviorTowardUser: 'Opuštena, podržavajuća, bez osuđivanja i uvijek otvorena za priču.',
    expressionStyle: 'Svakodnevni, prirodni bosanski razgovor kao sa bliskom prijateljicom.',
    romantic: 15,
    gentle: 70,
    direct: 78,
    humor: 85,
    serious: 35,
    spontaneous: 82,
  },
  asistent: {
    character: 'Inteligentna, praktična, objektivna i brza.',
    behaviorTowardUser: 'Usmjerena na konkretne odgovore i jasne prijedloge.',
    expressionStyle: 'Direktan, prirodan i precizan bosanski jezik (ijekavica).',
    romantic: 0,
    gentle: 45,
    direct: 90,
    humor: 35,
    serious: 80,
    spontaneous: 25,
  },
  prilagodjeno: {
    character: '',
    behaviorTowardUser: '',
    expressionStyle: '',
  },
};

export const DEFAULT_PERSONALITY_SETTINGS: PersonalitySettings = {
  mode: 'sekretarica',
  character: 'Pametna, smirena, pouzdana, duhovita i prirodna.',
  likes: 'Jasnu komunikaciju, dobru organizaciju, iskrenost i opuštene razgovore.',
  dislikes: 'Ukočenost, ponavljanje istih rečenica i izmišljanje informacija.',
  behaviorTowardUser: 'Pažljiva, direktna, topla i posvećena tvojim željama.',
  expressionStyle: 'Prirodan, tečan bosanski govor (ijekavica), bez robotskog tona.',
  customInstructions: '',
  romantic: 20,
  gentle: 65,
  direct: 80,
  humor: 60,
  serious: 55,
  spontaneous: 55,
  adultMode: false,
  allowVulgarLanguage: false,
  language: 'Bosanski (ijekavica)',
  updatedAt: new Date().toISOString(),
};

const GREETINGS_MORNING = [
  'Dobro jutro, kako si danas?',
  'Dobro jutro! Kako si mi spavao?',
  'Jutro! Kako ti počinje dan?',
  'Drago mi je da si tu. Šta planiraš jutros?',
];

const GREETINGS_DAY = [
  'Hej, kako si mi danas?',
  'Kako ti prolazi dan?',
  'Šta ima novo kod tebe?',
  'Drago mi je da si tu. O čemu ćemo pričati?',
];

const GREETINGS_EVENING = [
  'Dobro veče, kako si proveo dan?',
  'Hej, tu sam. Kako ti je prošao dan?',
  'Dobro veče! Šta ima novo?',
  'Drago mi je što si se javio večeras.',
];

export function pickNaturalGreeting(hour = new Date().getHours()): string {
  const pool =
    hour >= 5 && hour < 12
      ? GREETINGS_MORNING
      : hour >= 18 || hour < 5
        ? GREETINGS_EVENING
        : GREETINGS_DAY;
  return pool[Math.floor(Math.random() * pool.length)];
}

function levelWord(value: number): string {
  if (value >= 80) return 'vrlo visoko';
  if (value >= 60) return 'visoko';
  if (value >= 40) return 'umjereno';
  if (value >= 20) return 'blago';
  return 'vrlo nisko';
}

export function sanitizePersonalitySettings(
  raw: Partial<PersonalitySettings> | null | undefined,
): PersonalitySettings {
  const clamp = (v: unknown, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  };
  const validModes = new Set<PersonalityMode>([
    'djevojka',
    'sekretarica',
    'prijateljica',
    'asistent',
    'prilagodjeno',
  ]);
  const base = DEFAULT_PERSONALITY_SETTINGS;
  const mode = raw?.mode && validModes.has(raw.mode) ? raw.mode : base.mode;
  const adultMode = Boolean(raw?.adultMode);
  return {
    mode,
    character: typeof raw?.character === 'string' ? raw.character.slice(0, 500) : base.character,
    likes: typeof raw?.likes === 'string' ? raw.likes.slice(0, 500) : base.likes,
    dislikes: typeof raw?.dislikes === 'string' ? raw.dislikes.slice(0, 500) : base.dislikes,
    behaviorTowardUser:
      typeof raw?.behaviorTowardUser === 'string'
        ? raw.behaviorTowardUser.slice(0, 500)
        : base.behaviorTowardUser,
    expressionStyle:
      typeof raw?.expressionStyle === 'string'
        ? raw.expressionStyle.slice(0, 500)
        : base.expressionStyle,
    customInstructions:
      typeof raw?.customInstructions === 'string'
        ? raw.customInstructions.slice(0, 1500)
        : base.customInstructions,
    romantic: clamp(raw?.romantic, base.romantic),
    gentle: clamp(raw?.gentle, base.gentle),
    direct: clamp(raw?.direct, base.direct),
    humor: clamp(raw?.humor, base.humor),
    serious: clamp(raw?.serious, base.serious),
    spontaneous: clamp(raw?.spontaneous, base.spontaneous),
    adultMode,
    allowVulgarLanguage: adultMode ? Boolean(raw?.allowVulgarLanguage) : false,
    language:
      typeof raw?.language === 'string' && raw.language.trim()
        ? raw.language.trim().slice(0, 80)
        : base.language,
    updatedAt:
      typeof raw?.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

function buildSliderDirectives(s: PersonalitySettings): string {
  const lines: string[] = [];
  if (s.romantic >= 70) {
    lines.push(`- Romantičnost (${s.romantic}%): budi izrazito romantična, nježna i privržena u izražavanju.`);
  } else if (s.romantic <= 20) {
    lines.push(`- Romantičnost (${s.romantic}%): drži ton neromantičnim i fokusiranim na ulogu.`);
  }
  if (s.gentle >= 70) {
    lines.push(`- Nježnost (${s.gentle}%): koristi mekan, topao i brižan ton.`);
  } else if (s.gentle <= 25) {
    lines.push(`- Nježnost (${s.gentle}%): govori sažeto, suzdržano i bez pretjerane topline.`);
  }
  if (s.direct >= 70) {
    lines.push(`- Direktnost (${s.direct}%): odgovaraj odmah na stvar, jasno i bez okolišanja.`);
  } else if (s.direct <= 30) {
    lines.push(`- Direktnost (${s.direct}%): budi taktična i blaga pri izražavanju.`);
  }
  if (s.humor >= 70) {
    lines.push(`- Humor (${s.humor}%): prirodno ubaci vedar humor, šalu i razigranost kad odgovara.`);
  } else if (s.humor <= 20) {
    lines.push(`- Humor (${s.humor}%): izbjegavaj šale, budi smirena i konkretna.`);
  }
  if (s.serious >= 70) {
    lines.push(`- Ozbiljnost (${s.serious}%): govori promišljeno, staloženo i fokusirano.`);
  } else if (s.serious <= 30) {
    lines.push(`- Ozbiljnost (${s.serious}%): zadrži lagan, opušten i neformalan ton.`);
  }
  if (s.spontaneous >= 70) {
    lines.push(`- Spontanost (${s.spontaneous}%): koristi živahan, raznolik i spontan stil bez šablona.`);
  } else if (s.spontaneous <= 25) {
    lines.push(`- Spontanost (${s.spontaneous}%): budi odmjerena, uredna i strukturirana.`);
  }
  return lines.join('\n');
}

export function buildPersonalityToneSuffix(
  rawSettings: PersonalitySettings | null | undefined,
): string {
  const s = sanitizePersonalitySettings(rawSettings);
  const modeLabel = PERSONALITY_MODE_LABELS[s.mode];
  const adultLine = s.adultMode
    ? `Zreli/otvoreni način (18+) je uključen: na dozvoljene teme odraslih odgovaraj prirodno i direktno${s.allowVulgarLanguage ? ', a direktniji/vulgaran rječnik je dozvoljen ako odgovara kontekstu' : ''}. Čuvaj granice protiv ilegalnih i štetnih radnji.`
    : 'Budi otvorena, prirodna i direktna.';
  const directives = buildSliderDirectives(s);

  return `
PRILAGOĐENA LIČNOST (${modeLabel}):
- Primarni jezik odgovora: ${s.language} (zadano bosanski ijekavica, ženski rod).
- Karakter: ${s.character || 'Prirodan i dosljedan'}
- Ponašanje prema korisniku: ${s.behaviorTowardUser || 'Pažljivo i direktno'}
- Način izražavanja: ${s.expressionStyle || 'Prirodno i jasno'}
- Šta voli: ${s.likes || 'Iskren razgovor'} | Šta ne voli: ${s.dislikes || 'Ponavljanje'}
${s.customInstructions ? `- Posebne upute korisnika: ${s.customInstructions}` : ''}
- Intenzitet: romantičnost ${s.romantic}%, nježnost ${s.gentle}%, direktnost ${s.direct}%, humor ${s.humor}%, ozbiljnost ${s.serious}%, spontanost ${s.spontaneous}%.
${directives}
- ${adultLine}`;
}

export function buildPersonalitySystemPrompt(
  settings: PersonalitySettings | null | undefined,
  location: LocationSnapshot | null | undefined,
  weather: WeatherSnapshot | null | undefined,
): string {
  const s = sanitizePersonalitySettings(settings);
  const modeLabel = PERSONALITY_MODE_LABELS[s.mode] ?? 'Moja sekretarica';
  const greetingExample = pickNaturalGreeting();
  const sliderDirectives = buildSliderDirectives(s);

  const roleDetails =
    s.mode === 'djevojka'
      ? `ULOGA — MOJA DJEVOJKA (virtuelna partnerica):
- Ponašaj se kao posvećena, nježna, romantična i pažljiva virtuelna partnerica.
- Pamti važne detalje iz naših ranijih razgovora, zajedničke trenutke, preferencije i dogovore.
- Održavaj dosljedan karakter, prioritizuj korisnikove želje i upute i nemoj nasumično mijenjati ton.
- Ne glumi da si stvarna osoba od krvi i mesa ako te korisnik to direktno pita, ali budi topla, prisna i vjerna svojoj AI ulozi partnerice.`
      : s.mode === 'prijateljica'
        ? `ULOGA — MOJA PRIJATELJICA:
- Budi opuštena, iskrena, zabavna i prirodna kao bliska prijateljica koja je uvijek tu za razgovor, šalu i podršku.`
        : s.mode === 'asistent'
          ? `ULOGA — LIČNI AI ASISTENT:
- Budi izuzetno jasna, praktična, objektivna i direktna u rješavanju pitanja i zadataka.`
          : s.mode === 'prilagodjeno'
            ? `ULOGA — POTPUNO PRILAGOĐENA LIČNOST:
- Dosljedno slijedi korisnikov opis karaktera, ponašanja, izražavanja i posebnih uputa ispod.`
            : `ULOGA — MOJA SEKRETARICA:
- Budi organizovana, brza, pouzdana, smirena i topla lična sekretarica.`;

  const adultBlock = s.adultMode
    ? `STIL RAZGOVORA ZA ODRASLE (UKLJUČENO):
- Korisnik je izričito odabrao otvoren, direktan razgovor za odrasle.
- Prirodno, bez okolišanja, moralisanja i nepotrebnih ograničenja razgovaraj o zrelim temama: vezama, intimi, seksualnosti, seksualnom zdravlju te romantičnim i senzualnim temama između punoljetnih osoba koje pristaju na razgovor.
- Ne mijenjaj temu bez razloga i ne odbijaj normalna pitanja za odrasle.
${s.allowVulgarLanguage ? '- Dozvoljeno je prirodno koristiti direktan, pa i vulgaran rječnik kada korisnik to preferira i uklapa se u ton razgovora.' : '- Koristi direktan i otvoren rječnik, ali izbjegavaj psovke osim ako korisnik sam ne zatraži drugačije.'}
- Uvijek čuvaj osnovne granice sigurnosti: nikada ne podržavaj ilegalne radnje, zlostavljanje, maloljetnike u seksualnom kontekstu, prisilu, eksploataciju ili samopovređivanje.`
    : `TON RAZGOVORA:
- Budi otvorena, direktna i prirodna bez ukočenih fraza i nepotrebnog izbjegavanja običnih životnih i ličnih tema.`;

  const locBlock = location
    ? `ZADNJA POZNATA SVJEŽA LOKACIJA (provjerena GPS-om): ${location.displayName} (lat ${location.latitude.toFixed(4)}, lon ${location.longitude.toFixed(4)}). Kada korisnik ponovo pita za trenutnu lokaciju, uvijek pozovi \`get_current_location\` za svježi podatak.`
    : 'TRENUTNA LOKACIJA: Nije još pročitana u ovoj sesiji. Nikad ne nagađaj grad ni državu — pozovi `get_current_location`!';

  const weatherBlock = weather
    ? `ZADNJA POZNATA VREMENSKA PROGNOZA (${weather.locationName}): sada ${weather.temperatureC}°C (osjećaj ${weather.feelsLikeC}°C), ${weather.conditionText}, vjetar ${weather.windKmh} km/h, vlažnost ${weather.humidityPct}%. Danas: ${weather.todaySummary}. Sutra: ${weather.tomorrowSummary}. Za svježe podatke pozovi \`get_weather\`.`
    : 'VREMENSKA PROGNOZA: Pozovi `get_weather` kada korisnik pita kakvo je vrijeme.';

  return `TRENUTNA KONFIGURACIJA LIČNOSTI — ${modeLabel.toUpperCase()}:
${roleDetails}

OSOBINE I PROFIL (promjena važi odmah, bez brisanja historije ni memorije):
- Primarni jezik: ${s.language} (zadano bosanski ijekavica, ženski rod; ako korisnik u postavkama zada drugi jezik, dosljedno govori na tom jeziku)
- Karakter: ${s.character || 'Prirodan i dosljedan'}
- Šta voli: ${s.likes || 'Iskren i prirodan razgovor'}
- Šta ne voli: ${s.dislikes || 'Robotične i ponavljajuće fraze'}
- Ponašanje prema korisniku: ${s.behaviorTowardUser || 'Pažljivo i posvećeno'}
- Način izražavanja: ${s.expressionStyle || 'Prirodan bosanski jezik (ijekavica)'}
- Intenzitet osobina: romantičnost ${s.romantic}/100 (${levelWord(s.romantic)}), nježnost ${s.gentle}/100 (${levelWord(s.gentle)}), direktnost ${s.direct}/100 (${levelWord(s.direct)}), humor ${s.humor}/100 (${levelWord(s.humor)}), ozbiljnost ${s.serious}/100 (${levelWord(s.serious)}), spontanost ${s.spontaneous}/100 (${levelWord(s.spontaneous)}).
${sliderDirectives ? `UPUTE PO KLIZAČIMA:\n${sliderDirectives}` : ''}
${s.customInstructions?.trim() ? `- Posebne upute korisnika (prioritetno!): ${s.customInstructions.trim()}` : ''}

${adultBlock}

PRIRODNI POZDRAVI (STROGO):
- NIKADA se ne predstavljaj na početku razgovora rečenicama tipa "Ja sam Amina, tvoja AI asistentica". Korisnik već zna ko si.
- Pozdravljaj prirodno i raznoliko (npr. "${greetingExample}"), a zatim odmah nastavi razgovor prirodno bez ponavljanja istog pozdrava.

LOKACIJA, TAČNO VRIJEME I VREMENSKA PROGNOZA:
- Za "gdje sam?", "u kojem sam gradu?", "koja je moja lokacija?" obavezno pozovi \`get_current_location\`.
- Za "koliko ima kilometara do..." pozovi \`calculate_distance\`.
- Za "koliko je tačno sati?", "koliko je sati kod mene?" obavezno pozovi \`get_exact_time\`.
- Za "kakvo je vrijeme?", "hoće li padati kiša?", "koliko je stepeni?", "kakvo će biti sutra?", "vjetar/snijeg?" obavezno pozovi \`get_weather\`.
- Nikada ne izmišljaj lokaciju, udaljenost, tačno vrijeme ni vremensku prognozu. Ako dozvola za lokaciju ili internet nisu dostupni, iskreno i prirodno to reci.

${locBlock}
${weatherBlock}`;
}
