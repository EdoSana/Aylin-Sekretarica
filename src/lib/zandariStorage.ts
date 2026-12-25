import type {
  ZandariGameState,
  ZandariHistoryRecord,
  ZandariRules,
  ZandariStats,
} from '../shared/zandariEngine';
import { DEFAULT_ZANDARI_RULES } from '../shared/zandariEngine';

const SAVE_KEY = 'amina_zandari_save_v1';
const RULES_KEY = 'amina_zandari_rules_v1';
const HISTORY_KEY = 'amina_zandari_history_v1';
const STATS_KEY = 'amina_zandari_stats_v1';

const DEFAULT_STATS: ZandariStats = {
  matchesPlayed: 0,
  matchesWon: 0,
  matchesLost: 0,
  bestScore: 0,
  totalJacksPlayed: 0,
  totalCaptures: 0,
};

export function loadSavedZandariGame(): ZandariGameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ZandariGameState;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.players) || !parsed.phase) {
      return null;
    }
    if (parsed.phase === 'IDLE' || parsed.players.length !== 2) return null;
    return { ...parsed, rules: { ...parsed.rules, playerCount: 2 } };
  } catch {
    return null;
  }
}

export function saveZandariGame(state: ZandariGameState): void {
  try {
    if (state.phase === 'IDLE' || state.phase === 'MATCH_OVER') {
      localStorage.removeItem(SAVE_KEY);
      return;
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota failures
  }
}

export function clearSavedZandariGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function loadZandariRules(): ZandariRules {
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (!raw) return { ...DEFAULT_ZANDARI_RULES };
    const parsed = JSON.parse(raw) as Partial<ZandariRules>;
    return {
      playerCount: 2,
      targetScore: parsed.targetScore === 21 ? 21 : 11,
      difficulty:
        parsed.difficulty === 'easy' || parsed.difficulty === 'hard' ? parsed.difficulty : 'medium',
      initialJackRule:
        parsed.initialJackRule === 'replace' || parsed.initialJackRule === 'reward_and_replace'
          ? parsed.initialJackRule
          : 'reward_only',
      aceCanBeEleven: Boolean(parsed.aceCanBeEleven),
    };
  } catch {
    return { ...DEFAULT_ZANDARI_RULES };
  }
}

export function saveZandariRules(rules: ZandariRules): void {
  try {
    localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  } catch {
    // ignore
  }
}

export function loadZandariHistory(): ZandariHistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ZandariHistoryRecord[]).slice(0, 40) : [];
  } catch {
    return [];
  }
}

export function appendZandariHistory(record: ZandariHistoryRecord): ZandariHistoryRecord[] {
  const prev = loadZandariHistory();
  const next = [record, ...prev].slice(0, 40);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearZandariHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
    localStorage.removeItem(STATS_KEY);
  } catch {
    // ignore
  }
}

export function loadZandariStats(): ZandariStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<ZandariStats>;
    return {
      matchesPlayed: Number(parsed.matchesPlayed) || 0,
      matchesWon: Number(parsed.matchesWon) || 0,
      matchesLost: Number(parsed.matchesLost) || 0,
      bestScore: Number(parsed.bestScore) || 0,
      totalJacksPlayed: Number(parsed.totalJacksPlayed) || 0,
      totalCaptures: Number(parsed.totalCaptures) || 0,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function updateZandariStats(mutator: (prev: ZandariStats) => ZandariStats): ZandariStats {
  const next = mutator(loadZandariStats());
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
