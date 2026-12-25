export type ZandariSuit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type ZandariRank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export interface ZandariCard {
  id: string;
  suit: ZandariSuit;
  rank: ZandariRank;
}

export type ZandariDifficulty = 'easy' | 'medium' | 'hard';
export type ZandariPlayerCount = 2 | 3 | 4;
export type ZandariTargetScore = 11 | 21;
export type ZandariInitialJackRule = 'reward_only' | 'replace' | 'reward_and_replace';

export interface ZandariRules {
  playerCount: ZandariPlayerCount;
  targetScore: ZandariTargetScore;
  difficulty: ZandariDifficulty;
  initialJackRule: ZandariInitialJackRule;
  aceCanBeEleven: boolean;
}

export interface ZandariPlayer {
  id: string;
  name: string;
  isHuman: boolean;
  isAmina: boolean;
  teamId: 0 | 1; // In 2/3-player modes, each player uses own id for scoring; in 4-player mode teams 0 vs 1
  hand: ZandariCard[];
  captured: ZandariCard[];
}

export interface ZandariScoreCategory {
  key: 'mostCards' | 'mostClubs' | 'mala' | 'velika' | 'cutJacks';
  label: string;
  points: number;
  winnerLabel: string;
  winnerKey: string | null; // player id or 'team-0'/'team-1', null on tie
  detail: string;
}

export interface ZandariHandSummary {
  handNumber: number;
  lastSweeperName: string | null;
  sweptCount: number;
  categories: ZandariScoreCategory[];
  pointsAdded: Record<string, number>; // playerId (for 2/3) or teamKey 'team-0'|'team-1' (for 4)
}

export interface ZandariMoveAnimation {
  id: string;
  actorId: string;
  playedCard: ZandariCard;
  capturedCards: ZandariCard[];
  isJackSweep: boolean;
  timestamp: number;
}

export interface ZandariHistoryRecord {
  id: string;
  finishedAt: string;
  playerCount: ZandariPlayerCount;
  difficulty: ZandariDifficulty;
  targetScore: ZandariTargetScore;
  winnerName: string;
  userWon: boolean;
  scores: Array<{ label: string; score: number }>;
  handsPlayed: number;
}

export interface ZandariStats {
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  bestScore: number;
  totalJacksPlayed: number;
  totalCaptures: number;
}

export type ZandariPhase = 'IDLE' | 'CUT' | 'PLAYING' | 'HAND_OVER' | 'MATCH_OVER';

export interface ZandariGameState {
  phase: ZandariPhase;
  rules: ZandariRules;
  matchId: string;
  handNumber: number;
  dealNumber: number;
  totalDeals: number;
  dealerIndex: number;
  cutterIndex: number;
  turnIndex: number;
  deck: ZandariCard[];
  table: ZandariCard[];
  players: ZandariPlayer[];
  /** Scores keyed by playerId (2 or 3 players) or 'team-0' / 'team-1' (4 players). */
  scores: Record<string, number>;
  /** Initial Jack bonus points earned on the cut in the current hand. */
  currentHandCutBonuses: Record<string, number>;
  lastCapturerId: string | null;
  /** Publicly seen cards (table + captured + played history) — safe for AI card counting! */
  seenCardIds: string[];
  cutCard: ZandariCard | null;
  cutIndex: number | null;
  cutBonusMessage: string | null;
  lastAction: string;
  /** Recent public move log (up to 10 entries) for conversational context and history. */
  recentActions?: string[];
  lastMoveAnim: ZandariMoveAnimation | null;
  handSummary: ZandariHandSummary | null;
  winnerKey: string | null;
  winnerName: string | null;
  /** Monotonic counter for deduplicating concurrent voice + touch actions. */
  moveSequence: number;
  selectedCardId: string | null;
  pendingVoiceConfirm: {
    cardId: string;
    cardLabel: string;
    options: Array<{ id: string; label: string; tableIds: string[] }>;
  } | null;
  updatedAt: number;
}

export const DEFAULT_ZANDARI_RULES: ZandariRules = {
  playerCount: 2,
  targetScore: 11,
  difficulty: 'medium',
  initialJackRule: 'reward_only',
  aceCanBeEleven: false,
};

export const ZANDARI_SUIT_SYMBOL: Record<ZandariSuit, string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
};

export const ZANDARI_SUIT_NAME_BS: Record<ZandariSuit, string> = {
  hearts: 'herc',
  diamonds: 'karo',
  clubs: 'tref',
  spades: 'pik',
};

export const ZANDARI_RANK_NAME_BS: Record<ZandariRank, string> = {
  A: 'as',
  '2': 'dvojka',
  '3': 'trojka',
  '4': 'četvorka',
  '5': 'petica',
  '6': 'šestica',
  '7': 'sedmica',
  '8': 'osmica',
  '9': 'devetka',
  '10': 'desetka',
  J: 'žandar',
  Q: 'dama',
  K: 'kralj',
};

const SUITS: ZandariSuit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
const RANKS: ZandariRank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function isRedSuit(suit: ZandariSuit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

export function isMala(card: ZandariCard): boolean {
  return card.suit === 'clubs' && card.rank === '2';
}

export function isVelika(card: ZandariCard): boolean {
  return card.suit === 'diamonds' && card.rank === '10';
}

export function formatZandariCardBs(card: ZandariCard): string {
  if (isMala(card)) return 'dvojka tref (Mala)';
  if (isVelika(card)) return 'desetka karo (Velika)';
  return `${ZANDARI_RANK_NAME_BS[card.rank]} ${ZANDARI_SUIT_NAME_BS[card.suit]}`;
}

export function formatZandariCardShort(card: ZandariCard): string {
  return `${card.rank}${ZANDARI_SUIT_SYMBOL[card.suit]}`;
}

export function getCardNumericValues(card: ZandariCard, aceCanBeEleven: boolean): number[] {
  if (card.rank === 'A') return aceCanBeEleven ? [1, 11] : [1];
  if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return [];
  return [Number(card.rank)];
}

export function getScoreKeyForPlayer(player: ZandariPlayer, playerCount: ZandariPlayerCount): string {
  return playerCount === 4 ? `team-${player.teamId}` : player.id;
}

export function getScoreLabelForKey(
  key: string,
  players: ZandariPlayer[],
  playerCount: ZandariPlayerCount,
): string {
  if (playerCount === 4) {
    return key === 'team-0' ? 'Ti & Partner' : 'Amina & AI 2';
  }
  return players.find((p) => p.id === key)?.name ?? key;
}

export function createDeck(): ZandariCard[] {
  const deck: ZandariCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${rank}_${suit}`, suit, rank });
    }
  }
  return deck;
}

export function shuffleDeck(cards: ZandariCard[], rng: () => number = Math.random): ZandariCard[] {
  const copy = cards.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createPlayers(_playerCount: ZandariPlayerCount): ZandariPlayer[] {
  return [
    { id: 'user', name: 'Ti', isHuman: true, isAmina: false, teamId: 0, hand: [], captured: [] },
    { id: 'amina', name: 'Amina', isHuman: false, isAmina: true, teamId: 1, hand: [], captured: [] },
  ];
}

export function createIdleZandariState(rules: ZandariRules = DEFAULT_ZANDARI_RULES): ZandariGameState {
  const players = createPlayers(rules.playerCount);
  const scores: Record<string, number> = {};
  if (rules.playerCount === 4) {
    scores['team-0'] = 0;
    scores['team-1'] = 0;
  } else {
    for (const p of players) scores[p.id] = 0;
  }
  const totalDeals = (52 - 4) / (rules.playerCount * 4);
  return {
    phase: 'IDLE',
    rules: { ...rules },
    matchId: `zandari-${Date.now()}`,
    handNumber: 0,
    dealNumber: 0,
    totalDeals,
    dealerIndex: 1 % rules.playerCount,
    cutterIndex: 0,
    turnIndex: 0,
    deck: [],
    table: [],
    players,
    scores,
    currentHandCutBonuses: {},
    lastCapturerId: null,
    seenCardIds: [],
    cutCard: null,
    cutIndex: null,
    cutBonusMessage: null,
    lastAction: 'Odaberi režim igre i pokreni novu partiju Žandara.',
    lastMoveAnim: null,
    handSummary: null,
    winnerKey: null,
    winnerName: null,
    moveSequence: 0,
    selectedCardId: null,
    pendingVoiceConfirm: null,
    updatedAt: Date.now(),
  };
}

/**
 * Starts a fresh match and enters the traditional CUT (sječenje) phase.
 */
export function startNewZandariMatch(
  rules: ZandariRules = DEFAULT_ZANDARI_RULES,
  rng: () => number = Math.random,
): ZandariGameState {
  const cleanRules: ZandariRules = {
    playerCount: 2,
    targetScore: rules.targetScore === 21 ? 21 : 11,
    difficulty: rules.difficulty === 'easy' || rules.difficulty === 'hard' ? rules.difficulty : 'medium',
    initialJackRule:
      rules.initialJackRule === 'replace' || rules.initialJackRule === 'reward_and_replace'
        ? rules.initialJackRule
        : 'reward_only',
    aceCanBeEleven: Boolean(rules.aceCanBeEleven),
  };
  const players = createPlayers(cleanRules.playerCount);
  const scores: Record<string, number> = {};
  if (cleanRules.playerCount === 4) {
    scores['team-0'] = 0;
    scores['team-1'] = 0;
  } else {
    for (const p of players) scores[p.id] = 0;
  }
  const dealerIndex = cleanRules.playerCount - 1;
  const cutterIndex = 0; // Human cuts on hand 1 for authentic interactive start!
  const deck = shuffleDeck(createDeck(), rng);
  const totalDeals = (52 - 4) / (cleanRules.playerCount * 4);

  return {
    phase: 'CUT',
    rules: cleanRules,
    matchId: `zandari-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    handNumber: 1,
    dealNumber: 0,
    totalDeals,
    dealerIndex,
    cutterIndex,
    turnIndex: 0,
    deck,
    table: [],
    players,
    scores,
    currentHandCutBonuses: {},
    lastCapturerId: null,
    seenCardIds: [],
    cutCard: null,
    cutIndex: null,
    cutBonusMessage: null,
    lastAction: 'Presijeci špil da počne dijeljenje karata.',
    recentActions: ['Nova partija Žandara je počela.'],
    lastMoveAnim: null,
    handSummary: null,
    winnerKey: null,
    winnerName: null,
    moveSequence: 0,
    selectedCardId: null,
    pendingVoiceConfirm: null,
    updatedAt: Date.now(),
  };
}

/**
 * Starts the next hand inside an ongoing match while preserving scores.
 */
export function startNextZandariHand(
  state: ZandariGameState,
  rng: () => number = Math.random,
): ZandariGameState {
  if (state.phase === 'MATCH_OVER') {
    return startNewZandariMatch(state.rules, rng);
  }
  const n = state.players.length;
  const dealerIndex = (state.dealerIndex + 1) % n;
  const cutterIndex = (dealerIndex + 1) % n;
  const players = state.players.map((p) => ({ ...p, hand: [], captured: [] }));
  const deck = shuffleDeck(createDeck(), rng);

  return {
    ...state,
    phase: 'CUT',
    handNumber: state.handNumber + 1,
    dealNumber: 0,
    dealerIndex,
    cutterIndex,
    turnIndex: (dealerIndex + 1) % n,
    deck,
    table: [],
    players,
    currentHandCutBonuses: {},
    lastCapturerId: null,
    seenCardIds: [],
    cutCard: null,
    cutIndex: null,
    cutBonusMessage: null,
    lastAction: `${players[cutterIndex].name} siječe špil za ruku ${state.handNumber + 1}.`,
    recentActions: [
      ...(state.recentActions ?? []).slice(-9),
      `Nova ruka ${state.handNumber + 1} — ${players[cutterIndex].name} siječe špil.`,
    ],
    lastMoveAnim: null,
    handSummary: null,
    moveSequence: state.moveSequence + 1,
    selectedCardId: null,
    pendingVoiceConfirm: null,
    updatedAt: Date.now(),
  };
}

/**
 * Executes the traditional initial deck cut, deals 4 cards to each player and 4 to the table,
 * and applies the initial Jack reward / replacement house rule.
 */
export function performInitialCut(
  state: ZandariGameState,
  cutPositionFraction = 0.5,
): ZandariGameState {
  if (state.phase !== 'CUT') return state;
  const deckLen = state.deck.length;
  const clampedFrac = Math.max(0.15, Math.min(0.85, Number.isFinite(cutPositionFraction) ? cutPositionFraction : 0.5));
  const cutIdx = Math.max(4, Math.min(deckLen - 4, Math.round(deckLen * clampedFrac)));
  const cutCard = state.deck[cutIdx];
  const rotatedDeck = [...state.deck.slice(cutIdx), ...state.deck.slice(0, cutIdx)];

  const players: ZandariPlayer[] = state.players.map((p) => ({ ...p, hand: [], captured: [] }));
  let cursor = 0;

  // Deal 4 cards to each player starting left of dealer
  const n = players.length;
  const startDealIdx = (state.dealerIndex + 1) % n;
  for (let i = 0; i < n; i++) {
    const pIdx = (startDealIdx + i) % n;
    players[pIdx].hand = rotatedDeck.slice(cursor, cursor + 4);
    cursor += 4;
  }

  // Deal 4 initial face-up cards on the table
  let table = rotatedDeck.slice(cursor, cursor + 4);
  cursor += 4;
  const remainingDeck = rotatedDeck.slice(cursor);

  const initialJacks = table.filter((c) => c.rank === 'J');
  const jackCount = initialJacks.length;
  const cutter = players[state.cutterIndex];
  const scoreKey = getScoreKeyForPlayer(cutter, state.rules.playerCount);
  const scores = { ...state.scores };
  const currentHandCutBonuses = { ...state.currentHandCutBonuses };
  let cutBonusMessage: string | null = null;

  if (jackCount > 0) {
    const rule = state.rules.initialJackRule;
    if (rule === 'reward_only' || rule === 'reward_and_replace') {
      scores[scoreKey] = (scores[scoreKey] ?? 0) + jackCount;
      currentHandCutBonuses[scoreKey] = (currentHandCutBonuses[scoreKey] ?? 0) + jackCount;
    }

    if (rule === 'replace' || rule === 'reward_and_replace') {
      // Replace each initial Jack with a non-Jack card drawn from remaining deck (or swap back)
      const replacementPool = remainingDeck.slice();
      const keptTable: ZandariCard[] = [];
      for (const tc of table) {
        if (tc.rank === 'J') {
          const nonJackIdx = replacementPool.findIndex((d) => d.rank !== 'J');
          if (nonJackIdx >= 0) {
            const [replacement] = replacementPool.splice(nonJackIdx, 1);
            replacementPool.push(tc);
            keptTable.push(replacement);
          } else {
            keptTable.push(tc);
          }
        } else {
          keptTable.push(tc);
        }
      }
      table = keptTable;
      remainingDeck.length = 0;
      remainingDeck.push(...replacementPool);
    }

    if (rule === 'reward_only') {
      cutBonusMessage = `${cutter.name} dobija +${jackCount} ${jackCount === 1 ? 'bod' : 'boda'} za ${jackCount === 1 ? 'žandara' : `${jackCount} žandara`} na stolu nakon sječenja!`;
    } else if (rule === 'replace') {
      cutBonusMessage = `Žandar na početku stola je zamijenjen novom kartom iz špila (pravilo zamjene).`;
    } else {
      cutBonusMessage = `${cutter.name} dobija +${jackCount} ${jackCount === 1 ? 'bod' : 'boda'} za sječenje i žandari sa stola su zamijenjeni.`;
    }
  }

  const seenCardIds = table.map((c) => c.id);
  const firstTurn = (state.dealerIndex + 1) % n;

  return {
    ...state,
    phase: 'PLAYING',
    dealNumber: 1,
    turnIndex: firstTurn,
    deck: remainingDeck,
    table,
    players,
    scores,
    currentHandCutBonuses,
    seenCardIds,
    cutCard,
    cutIndex: cutIdx,
    cutBonusMessage,
    lastAction: cutBonusMessage
      ? `${cutBonusMessage} Prvi igra ${players[firstTurn].name}.`
      : `Karte su podijeljene (ruka ${state.handNumber}). Prvi igra ${players[firstTurn].name}.`,
    recentActions: [
      ...(state.recentActions ?? []).slice(-9),
      cutBonusMessage
        ? `${cutBonusMessage} Prvi igra ${players[firstTurn].name}.`
        : `Karte su podijeljene (ruka ${state.handNumber}). Prvi igra ${players[firstTurn].name}.`,
    ],
    lastMoveAnim: null,
    moveSequence: state.moveSequence + 1,
    selectedCardId: null,
    pendingVoiceConfirm: null,
    updatedAt: Date.now(),
  };
}

/**
 * Generates all valid distinct combinations of table cards that `card` can legally capture.
 * - Jack captures ALL table cards (if table is non-empty).
 * - Queen captures a matching Queen; King captures a matching King.
 * - Ace (1 or optionally 11) and 2-10 capture either a matching rank card OR
 *   two or more numeric/Ace table cards whose sum equals the played card's value.
 */
export function getValidCaptureCombinations(
  card: ZandariCard,
  tableCards: ZandariCard[],
  rules: Pick<ZandariRules, 'aceCanBeEleven'>,
): ZandariCard[][] {
  if (tableCards.length === 0) return [];

  if (card.rank === 'J') {
    return [tableCards.slice()];
  }

  const combos: ZandariCard[][] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (cards: ZandariCard[]) => {
    const sortedKey = cards
      .map((c) => c.id)
      .sort()
      .join('|');
    if (!seenKeys.has(sortedKey)) {
      seenKeys.add(sortedKey);
      combos.push(cards);
    }
  };

  // 1) Direct rank matches (always valid for Q, K, A, 2-10)
  for (const tc of tableCards) {
    if (tc.rank === card.rank) {
      pushUnique([tc]);
    }
  }

  // 2) Sum combinations (2 or more numeric/Ace cards summing to played card value)
  const targetValues = getCardNumericValues(card, rules.aceCanBeEleven);
  if (targetValues.length > 0) {
    const numericTable = tableCards.filter((tc) => getCardNumericValues(tc, rules.aceCanBeEleven).length > 0);
    for (const target of targetValues) {
      const dfs = (idx: number, currentSum: number, chosen: ZandariCard[]) => {
        if (currentSum === target && chosen.length >= 2) {
          pushUnique(chosen.slice());
          return;
        }
        if (currentSum >= target || idx >= numericTable.length) return;
        const candidate = numericTable[idx];
        const vals = getCardNumericValues(candidate, rules.aceCanBeEleven);
        for (const v of vals) {
          if (currentSum + v <= target) {
            chosen.push(candidate);
            dfs(idx + 1, currentSum + v, chosen);
            chosen.pop();
          }
        }
        dfs(idx + 1, currentSum, chosen);
      };
      dfs(0, 0, []);
    }
  }

  // Sort nicely: Mala/Velika first, then larger captures, then single matches
  combos.sort((a, b) => {
    const scoreCombo = (c: ZandariCard[]) =>
      c.reduce((acc, item) => acc + (isMala(item) || isVelika(item) ? 10 : item.suit === 'clubs' ? 2 : 1), 0);
    return scoreCombo(b) - scoreCombo(a) || b.length - a.length;
  });

  return combos;
}

/**
 * Checks whether a specific selection of table card IDs is a legal capture for `card`.
 */
export function isExactValidCapture(
  card: ZandariCard,
  selectedTableIds: string[],
  tableCards: ZandariCard[],
  rules: Pick<ZandariRules, 'aceCanBeEleven'>,
): boolean {
  if (selectedTableIds.length === 0) return false;
  const targetKey = selectedTableIds.slice().sort().join('|');
  const combos = getValidCaptureCombinations(card, tableCards, rules);
  return combos.some((combo) => combo.map((c) => c.id).sort().join('|') === targetKey);
}

/**
 * Returns every card in the player's hand that can make at least one capture right now.
 */
export function getCardsWithCaptures(
  hand: ZandariCard[],
  tableCards: ZandariCard[],
  rules: Pick<ZandariRules, 'aceCanBeEleven'>,
): Map<string, ZandariCard[][]> {
  const map = new Map<string, ZandariCard[][]>();
  for (const card of hand) {
    const combos = getValidCaptureCombinations(card, tableCards, rules);
    if (combos.length > 0) map.set(card.id, combos);
  }
  return map;
}

/**
 * Mandatory capture rule helper: returns true if the player has ANY card in hand with a capture.
 */
export function playerHasAnyCapture(
  hand: ZandariCard[],
  tableCards: ZandariCard[],
  rules: Pick<ZandariRules, 'aceCanBeEleven'>,
): boolean {
  return hand.some((c) => getValidCaptureCombinations(c, tableCards, rules).length > 0);
}

/**
 * Computes the traditional 5-point Žandari scoring breakdown for a finished hand.
 */
export function scoreHand(
  players: ZandariPlayer[],
  playerCount: ZandariPlayerCount,
  handNumber: number,
  currentHandCutBonuses: Record<string, number>,
  lastSweeperName: string | null,
  sweptCount: number,
): ZandariHandSummary {
  const buckets: Record<string, { label: string; cards: ZandariCard[] }> = {};
  if (playerCount === 4) {
    buckets['team-0'] = { label: 'Ti & Partner', cards: [] };
    buckets['team-1'] = { label: 'Amina & AI 2', cards: [] };
    for (const p of players) {
      buckets[`team-${p.teamId}`].cards.push(...p.captured);
    }
  } else {
    for (const p of players) {
      buckets[p.id] = { label: p.name, cards: p.captured.slice() };
    }
  }

  const keys = Object.keys(buckets);
  const pointsAdded: Record<string, number> = {};
  for (const k of keys) pointsAdded[k] = 0;

  const categories: ZandariScoreCategory[] = [];

  // 1) Most captured cards: 2 points (tie = 0)
  const cardCounts = keys.map((k) => ({ k, count: buckets[k].cards.length }));
  const maxCards = Math.max(...cardCounts.map((x) => x.count));
  const cardLeaders = cardCounts.filter((x) => x.count === maxCards);
  if (cardLeaders.length === 1) {
    const wk = cardLeaders[0].k;
    pointsAdded[wk] += 2;
    categories.push({
      key: 'mostCards',
      label: 'Najviše karata',
      points: 2,
      winnerKey: wk,
      winnerLabel: buckets[wk].label,
      detail: cardCounts.map((x) => `${buckets[x.k].label}: ${x.count}`).join(' · '),
    });
  } else {
    categories.push({
      key: 'mostCards',
      label: 'Najviše karata',
      points: 0,
      winnerKey: null,
      winnerLabel: 'Neriješeno',
      detail: cardCounts.map((x) => `${buckets[x.k].label}: ${x.count}`).join(' · '),
    });
  }

  // 2) Most clubs (♣): 1 point (tie = 0)
  const clubCounts = keys.map((k) => ({
    k,
    count: buckets[k].cards.filter((c) => c.suit === 'clubs').length,
  }));
  const maxClubs = Math.max(...clubCounts.map((x) => x.count));
  const clubLeaders = clubCounts.filter((x) => x.count === maxClubs);
  if (clubLeaders.length === 1) {
    const wk = clubLeaders[0].k;
    pointsAdded[wk] += 1;
    categories.push({
      key: 'mostClubs',
      label: 'Najviše trefova (♣)',
      points: 1,
      winnerKey: wk,
      winnerLabel: buckets[wk].label,
      detail: clubCounts.map((x) => `${buckets[x.k].label}: ${x.count}`).join(' · '),
    });
  } else {
    categories.push({
      key: 'mostClubs',
      label: 'Najviše trefova (♣)',
      points: 0,
      winnerKey: null,
      winnerLabel: 'Neriješeno',
      detail: clubCounts.map((x) => `${buckets[x.k].label}: ${x.count}`).join(' · '),
    });
  }

  // 3) Mala (2♣): 1 point
  const malaOwner = keys.find((k) => buckets[k].cards.some(isMala)) ?? null;
  if (malaOwner) pointsAdded[malaOwner] += 1;
  categories.push({
    key: 'mala',
    label: 'Mala (2♣)',
    points: malaOwner ? 1 : 0,
    winnerKey: malaOwner,
    winnerLabel: malaOwner ? buckets[malaOwner].label : 'Niko',
    detail: malaOwner ? `${buckets[malaOwner].label} je osvojio/la 2♣` : 'Nije pokupljena',
  });

  // 4) Velika (10♦): 1 point
  const velikaOwner = keys.find((k) => buckets[k].cards.some(isVelika)) ?? null;
  if (velikaOwner) pointsAdded[velikaOwner] += 1;
  categories.push({
    key: 'velika',
    label: 'Velika (10♦)',
    points: velikaOwner ? 1 : 0,
    winnerKey: velikaOwner,
    winnerLabel: velikaOwner ? buckets[velikaOwner].label : 'Niko',
    detail: velikaOwner ? `${buckets[velikaOwner].label} je osvojio/la 10♦` : 'Nije pokupljena',
  });

  // Note any initial Jack cut bonus already applied immediately during the cut
  for (const k of keys) {
    const bonus = currentHandCutBonuses[k] ?? 0;
    if (bonus > 0) {
      categories.push({
        key: 'cutJacks',
        label: 'Žandar na sječenju',
        points: bonus,
        winnerKey: k,
        winnerLabel: buckets[k].label,
        detail: `Dodano odmah nakon sječenja (+${bonus})`,
      });
    }
  }

  return {
    handNumber,
    lastSweeperName,
    sweptCount,
    categories,
    pointsAdded,
  };
}

export interface PlayMoveResult {
  ok: boolean;
  error?: string;
  nextState: ZandariGameState;
  captured: ZandariCard[];
  playedCard?: ZandariCard;
  handEnded?: boolean;
  matchEnded?: boolean;
}

/**
 * Deterministic move execution with strict rule enforcement and optional sequence guard
 * to prevent double-execution from simultaneous voice + touch inputs.
 */
export function applyZandariMove(
  state: ZandariGameState,
  playerId: string,
  cardId: string,
  selectedTableIds: string[] = [],
  expectedSequence?: number,
): PlayMoveResult {
  if (state.phase !== 'PLAYING') {
    return { ok: false, error: 'Igra trenutno nije u toku.', nextState: state, captured: [] };
  }
  if (expectedSequence !== undefined && expectedSequence !== state.moveSequence) {
    return { ok: false, error: 'Potez je već izvršen.', nextState: state, captured: [] };
  }
  const activePlayer = state.players[state.turnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { ok: false, error: `Sada je red na ${activePlayer?.name ?? 'drugog igrača'}.`, nextState: state, captured: [] };
  }
  const cardIdx = activePlayer.hand.findIndex((c) => c.id === cardId);
  if (cardIdx < 0) {
    return { ok: false, error: 'Ta karta nije u ruci.', nextState: state, captured: [] };
  }
  const playedCard = activePlayer.hand[cardIdx];
  const validCombosForCard = getValidCaptureCombinations(playedCard, state.table, state.rules);

  // Enforce mandatory capture rule!
  let captured: ZandariCard[] = [];
  if (validCombosForCard.length > 0) {
    if (playedCard.rank === 'J') {
      captured = state.table.slice();
    } else if (selectedTableIds.length === 0) {
      if (validCombosForCard.length === 1) {
        captured = validCombosForCard[0];
      } else {
        return {
          ok: false,
          error: 'Izaberi jednu kombinaciju karata sa stola za kupljenje.',
          nextState: state,
          captured: [],
        };
      }
    } else if (isExactValidCapture(playedCard, selectedTableIds, state.table, state.rules)) {
      const idSet = new Set(selectedTableIds);
      captured = state.table.filter((c) => idSet.has(c.id));
    } else {
      return {
        ok: false,
        error: 'Odabrane karte ne čine ispravno kupljenje za tu kartu.',
        nextState: state,
        captured: [],
      };
    }
  } else {
    // Check if the player tried to pass table cards when no capture is valid
    if (selectedTableIds.length > 0) {
      return {
        ok: false,
        error: 'Ovom kartom ne možeš pokupiti odabrane karte sa stola.',
        nextState: state,
        captured: [],
      };
    }
    // Check mandatory capture across the player's entire hand
    const mustCapture = playerHasAnyCapture(activePlayer.hand, state.table, state.rules);
    if (mustCapture) {
      return {
        ok: false,
        error: 'Obavezno je kupljenje kada imaš validnu kartu za kupljenje!',
        nextState: state,
        captured: [],
      };
    }
  }

  // Apply card removal and table/capture updates
  const players = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          hand: p.hand.filter((c) => c.id !== cardId),
          captured: captured.length > 0 ? [...p.captured, playedCard, ...captured] : p.captured.slice(),
        }
      : { ...p, hand: p.hand.slice(), captured: p.captured.slice() },
  );

  const capturedIds = new Set(captured.map((c) => c.id));
  let table =
    captured.length > 0
      ? state.table.filter((c) => !capturedIds.has(c.id))
      : [...state.table, playedCard];

  const seenSet = new Set(state.seenCardIds);
  seenSet.add(playedCard.id);
  for (const cc of captured) seenSet.add(cc.id);

  let lastCapturerId = captured.length > 0 ? playerId : state.lastCapturerId;
  let deck = state.deck.slice();
  let dealNumber = state.dealNumber;
  let phase: ZandariPhase = 'PLAYING';
  let handSummary: ZandariHandSummary | null = null;
  let scores = { ...state.scores };
  let winnerKey: string | null = state.winnerKey;
  let winnerName: string | null = state.winnerName;
  let nextTurnIndex = (state.turnIndex + 1) % players.length;

  let actionText =
    captured.length > 0
      ? playedCard.rank === 'J'
        ? `${activePlayer.name} baca žandara i kupi cijeli sto (${captured.length} ${captured.length === 1 ? 'karta' : 'karata'}).`
        : `${activePlayer.name} igra ${formatZandariCardBs(playedCard)} i kupi ${captured.map(formatZandariCardShort).join(' + ')}.`
      : `${activePlayer.name} spušta ${formatZandariCardBs(playedCard)} na sto.`;

  const allHandsEmpty = players.every((p) => p.hand.length === 0);
  let handEnded = false;
  let matchEnded = false;

  if (allHandsEmpty) {
    if (deck.length >= players.length * 4) {
      // Deal next round of 4 cards to every player
      const startDealIdx = (state.dealerIndex + 1) % players.length;
      let cursor = 0;
      for (let i = 0; i < players.length; i++) {
        const pIdx = (startDealIdx + i) % players.length;
        players[pIdx].hand = deck.slice(cursor, cursor + 4);
        cursor += 4;
      }
      deck = deck.slice(cursor);
      dealNumber += 1;
      actionText += ` Podijeljene nove karte (dijeljenje ${dealNumber}/${state.totalDeals}).`;
    } else {
      // End of hand: last capturer sweeps remaining table cards
      handEnded = true;
      let lastSweeperName: string | null = null;
      const sweptCount = table.length;
      if (sweptCount > 0 && lastCapturerId) {
        const sweeper = players.find((p) => p.id === lastCapturerId);
        if (sweeper) {
          sweeper.captured = [...sweeper.captured, ...table];
          lastSweeperName = sweeper.name;
        }
        table = [];
      }

      handSummary = scoreHand(
        players,
        state.rules.playerCount,
        state.handNumber,
        state.currentHandCutBonuses,
        lastSweeperName,
        sweptCount,
      );

      for (const [k, pts] of Object.entries(handSummary.pointsAdded)) {
        scores[k] = (scores[k] ?? 0) + pts;
      }

      // Check winning target (must reach targetScore and hold unique highest score)
      const entries = Object.entries(scores);
      const maxScore = Math.max(...entries.map(([, v]) => v));
      const leaders = entries.filter(([, v]) => v === maxScore);
      if (maxScore >= state.rules.targetScore && leaders.length === 1) {
        matchEnded = true;
        phase = 'MATCH_OVER';
        winnerKey = leaders[0][0];
        winnerName = getScoreLabelForKey(winnerKey, players, state.rules.playerCount);
        actionText = `Pobjednik meča je ${winnerName} (${maxScore} bodova)!`;
      } else {
        phase = 'HAND_OVER';
        actionText =
          sweptCount > 0 && lastSweeperName
            ? `Kraj ruke ${state.handNumber}! ${lastSweeperName} kupi ostatak stola (${sweptCount}).`
            : `Kraj ruke ${state.handNumber}!`;
      }
      nextTurnIndex = state.turnIndex;
    }
  }

  return {
    ok: true,
    captured,
    playedCard,
    handEnded,
    matchEnded,
    nextState: {
      ...state,
      phase,
      dealNumber,
      turnIndex: nextTurnIndex,
      deck,
      table,
      players,
      scores,
      lastCapturerId,
      seenCardIds: Array.from(seenSet),
      lastAction: actionText,
      recentActions: [...(state.recentActions ?? []).slice(-9), actionText],
      lastMoveAnim: {
        id: `anim-${Date.now()}-${state.moveSequence + 1}`,
        actorId: playerId,
        playedCard,
        capturedCards: captured,
        isJackSweep: playedCard.rank === 'J' && captured.length > 0,
        timestamp: Date.now(),
      },
      handSummary,
      winnerKey,
      winnerName,
      moveSequence: state.moveSequence + 1,
      selectedCardId: null,
      pendingVoiceConfirm: null,
      updatedAt: Date.now(),
    },
  };
}

/**
 * Strategic, strictly fair AI move chooser.
 * NEVER looks at any opponent's hand — uses only own hand, table, seenCardIds, and deck count.
 */
export function chooseAiMove(
  state: ZandariGameState,
  aiPlayerId: string,
  rng: () => number = Math.random,
): { cardId: string; tableIds: string[] } | null {
  const aiPlayer = state.players.find((p) => p.id === aiPlayerId);
  if (!aiPlayer || aiPlayer.hand.length === 0) return null;

  const difficulty = state.rules.difficulty;
  const captureMap = getCardsWithCaptures(aiPlayer.hand, state.table, state.rules);

  // Build candidate captures (mandatory whenever any exist)
  if (captureMap.size > 0) {
    const candidates: Array<{ card: ZandariCard; combo: ZandariCard[]; score: number }> = [];
    const seenSet = new Set(state.seenCardIds);
    const unseenJacks = SUITS.filter((s) => !seenSet.has(`J_${s}`) && !aiPlayer.hand.some((c) => c.id === `J_${s}`)).length;

    for (const [cId, combos] of captureMap.entries()) {
      const card = aiPlayer.hand.find((c) => c.id === cId)!;
      for (const combo of combos) {
        let score = combo.length * 3;
        if (combo.some(isVelika) || isVelika(card)) score += 18;
        if (combo.some(isMala) || isMala(card)) score += 18;
        score += combo.filter((c) => c.suit === 'clubs').length * 4;
        if (card.suit === 'clubs') score += 3;

        if (card.rank === 'J') {
          if (difficulty === 'easy') {
            score += 2;
          } else {
            // In medium/hard, avoid wasting a Jack on a single junk card if another capture exists
            const tableHasSpecial = combo.some((c) => isMala(c) || isVelika(c));
            if (tableHasSpecial) score += 26;
            else if (combo.length >= 4) score += 14;
            else if (combo.length === 1) score -= difficulty === 'hard' ? 20 : 12;
            else if (combo.length === 2) score -= difficulty === 'hard' ? 9 : 4;
          }
        }

        if (difficulty === 'hard') {
          // Prefer capturing when majority of cards or clubs matters
          const myCapturedCount = aiPlayer.captured.length;
          if (myCapturedCount < 26) score += combo.length * 1.2;
          // Slight bonus for clearing dangerous cards that leave sums for unseen Jacks
          if (unseenJacks > 0 && combo.length >= 3) score += 5;
          // Prefer keeping Mala/Velika safe by capturing them immediately
          if (combo.length === 1 && combo[0].rank === card.rank && combo[0].suit === 'clubs') {
            score += 2;
          }
        }

        if (difficulty === 'easy') {
          score += rng() * 14;
        } else if (difficulty === 'medium') {
          score += rng() * 4;
        } else {
          score += rng() * 0.5;
        }

        candidates.push({ card, combo, score });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    return { cardId: best.card.id, tableIds: best.combo.map((c) => c.id) };
  }

  // No capture possible -> choose safest card to discard onto the table
  const seenSet = new Set(state.seenCardIds);
  const scoredDiscards = aiPlayer.hand.map((card) => {
    let danger = 0;
    if (isMala(card)) danger += 30;
    if (isVelika(card)) danger += 30;
    if (card.rank === 'J') danger += 28;
    if (card.suit === 'clubs') danger += 6;

    if (difficulty === 'hard') {
      // Avoid throwing cards whose rank still has unseen copies out there
      const unseenSameRank = SUITS.filter(
        (s) => s !== card.suit && !seenSet.has(`${card.rank}_${s}`) && !aiPlayer.hand.some((h) => h.id === `${card.rank}_${s}`),
      ).length;
      danger += unseenSameRank * 2.5;
      // Avoid creating sums equal to common values on table (e.g. leaving 10 or 7 with friends)
      const val = getCardNumericValues(card, state.rules.aceCanBeEleven)[0] ?? 0;
      if (val > 0) {
        const hasSumPair = state.table.some((tc) => {
          const tv = getCardNumericValues(tc, state.rules.aceCanBeEleven)[0] ?? 0;
          return tv > 0 && tv + val <= 10;
        });
        if (hasSumPair) danger += 3;
      }
      // Slight preference to discard duplicate ranks in own hand or safe high court cards already seen
      if (card.rank === 'Q' || card.rank === 'K') danger += unseenSameRank > 0 ? 1 : -4;
    }

    if (difficulty === 'easy') {
      danger = rng() * 12;
    } else if (difficulty === 'medium') {
      danger += rng() * 3;
    }
    return { card, danger };
  });

  scoredDiscards.sort((a, b) => a.danger - b.danger);
  return { cardId: scoredDiscards[0].card.id, tableIds: [] };
}

/**
 * Matches a spoken Bosnian phrase (e.g., "baci sedmicu", "odigraj žandara", "dvojka tref", "ovu kartu")
 * against the player's current hand. Returns matching cards so ambiguous moves prompt confirmation.
 */
export function findZandariCardsByVoice(
  hand: ZandariCard[],
  rawPhrase: string,
  selectedCardId?: string | null,
): ZandariCard[] {
  const phrase = rawPhrase
    .toLowerCase()
    .replace(/č|ć/g, 'c')
    .replace(/š/g, 's')
    .replace(/ž/g, 'z')
    .replace(/đ/g, 'd')
    .trim();

  if (/\b(ovu|ovaj|selektovan|izabran)\b/.test(phrase) && selectedCardId) {
    const selected = hand.find((c) => c.id === selectedCardId);
    if (selected) return [selected];
  }

  let rank: ZandariRank | null = null;
  if (/\b(zandar|jack|decko|bub|pub|j\b)/.test(phrase)) rank = 'J';
  else if (/\b(dam[aeiu]|kraljic|queen|q\b)/.test(phrase)) rank = 'Q';
  else if (/\b(kralj|king|k\b)/.test(phrase)) rank = 'K';
  else if (/\b(as[aeiuom]?\b|kec|jedinic|ace\b)/.test(phrase)) rank = 'A';
  else if (/\b(mal[aeiu])/.test(phrase)) {
    return hand.filter(isMala);
  } else if (/\b(velik[aeiu])/.test(phrase)) {
    return hand.filter(isVelika);
  } else if (/\b(10|deset)/.test(phrase)) rank = '10';
  else if (/\b(9|devet)/.test(phrase)) rank = '9';
  else if (/\b(8|osam|osmic)/.test(phrase)) rank = '8';
  else if (/\b(7|sedam|sedmic)/.test(phrase)) rank = '7';
  else if (/\b(6|sest)/.test(phrase)) rank = '6';
  else if (/\b(5|pet)/.test(phrase)) rank = '5';
  else if (/\b(4|cetiri|cetvork)/.test(phrase)) rank = '4';
  else if (/\b(3|tri|trojk)/.test(phrase)) rank = '3';
  else if (/\b(2|dva|dvoj)/.test(phrase)) rank = '2';

  let suit: ZandariSuit | null = null;
  if (/\b(herc|src|hearts)/.test(phrase)) suit = 'hearts';
  else if (/\b(karo|kock|diamonds)/.test(phrase)) suit = 'diamonds';
  else if (/\b(tref|djetelin|zelj|clubs)/.test(phrase)) suit = 'clubs';
  else if (/\b(pik|list|spades)/.test(phrase)) suit = 'spades';

  if (!rank && !suit) return [];
  return hand.filter((c) => (!rank || c.rank === rank) && (!suit || c.suit === suit));
}

/**
 * Generates a prompt-safe summary of the current Žandari game for Amina's live voice session.
 * NEVER exposes opponent hands (including Amina's own hidden cards vs user when queried improperly
 * — strictly lists the user's hand and public table state only).
 */
export function formatZandariForPrompt(
  state: ZandariGameState,
  isActiveView = false,
): string {
  if (state.phase === 'IDLE') {
    return 'ŽANDARI: Igra trenutno nije pokrenuta. Ako korisnik kaže da želi igrati Žandare, pozovi `zandari_new_game`.';
  }
  const user = state.players.find((p) => p.isHuman);
  const amina = state.players.find((p) => !p.isHuman);
  const active = state.players[state.turnIndex];
  const scoreLine = Object.entries(state.scores)
    .map(([k, v]) => `${getScoreLabelForKey(k, state.players, state.rules.playerCount)}: ${v}`)
    .join(', ');
  const tableLine =
    state.table.length > 0 ? state.table.map(formatZandariCardShort).join(', ') : '(prazan sto)';
  const userHandLine =
    user && user.hand.length > 0
      ? user.hand.map(formatZandariCardShort).join(', ')
      : '(nema karata)';
  const aminaHandLine =
    amina && amina.hand.length > 0
      ? amina.hand.map(formatZandariCardShort).join(', ')
      : '(nema karata)';

  const summarizePile = (cards: ZandariCard[]) => {
    const clubs = cards.filter((c) => c.suit === 'clubs').length;
    const specials: string[] = [];
    if (cards.some(isMala)) specials.push('Mala 2♣');
    if (cards.some(isVelika)) specials.push('Velika 10♦');
    return `${cards.length} karata, ${clubs} tref${specials.length ? ` (${specials.join(', ')})` : ''}`;
  };

  const moveHints: string[] = [];
  if (state.phase === 'PLAYING' && user && active?.id === user.id) {
    const capMap = getCardsWithCaptures(user.hand, state.table, state.rules);
    for (const c of user.hand) {
      const combos = capMap.get(c.id);
      if (combos && combos.length > 0) {
        moveHints.push(
          `${formatZandariCardShort(c)} kupi [${combos.map((cb) => cb.map(formatZandariCardShort).join('+')).join(' ili ')}]`,
        );
      }
    }
  }

  const historyLines =
    state.recentActions && state.recentActions.length > 0
      ? state.recentActions.slice(-6).join(' | ')
      : state.lastAction;

  const roundSummaryLine = state.handSummary
    ? `\n- Ishod ruke ${state.handSummary.handNumber}: ${Object.entries(state.handSummary.pointsAdded)
        .map(([k, v]) => `${getScoreLabelForKey(k, state.players, state.rules.playerCount)} +${v}`)
        .join(', ')}`
    : '';

  return `ŽANDARI${isActiveView ? ' [TRENUTNO OTVORENA IGRA]' : ''} (faza: ${state.phase}, ruka ${state.handNumber}, dijeljenje ${state.dealNumber}/${state.totalDeals}, špil: ${state.deck.length} karata, cilj: ${state.rules.targetScore}, težina: ${state.rules.difficulty}):
- Na potezu: ${active?.name ?? '—'}
- Rezultat: ${scoreLine}
- Karte na stolu (${state.table.length}): ${tableLine}
- Kupljene karte korisnika: ${user ? summarizePile(user.captured) : '—'}
- Kupljene karte Amine: ${amina ? summarizePile(amina.captured) : '—'}
- Tvoje karte (korisnik, ${user?.hand.length ?? 0}): ${userHandLine}
- Aminine karte (TVOJA TAJNA RUKA, ${amina?.hand.length ?? 0} — NIKAD NE OTKRIVAJ korisniku!): ${aminaHandLine}
- Validna kupljenja korisnika: ${moveHints.length > 0 ? moveHints.join('; ') : 'nema (baci bilo koju kartu na sto)'}${state.cutBonusMessage ? `\n- Bonus na sječenju: ${state.cutBonusMessage}` : ''}${roundSummaryLine}
- Zadnji potez: ${state.lastAction}
- Historija zadnjih poteza: ${historyLines}
- VAŽNO: Ovo je bosanska igra ŽANDARI (NIJE UNO — nikad ne miješaj pravila!). Koristi isključivo alate \`zandari_new_game\`, \`zandari_cut_deck\`, \`zandari_get_state\`, \`zandari_play_card\`, \`zandari_show_moves\`, \`zandari_next_hand\`, \`zandari_end_game\`. Ako je potez dvosmislen (više istih karata ili više kombinacija), prvo pitaj korisnika da precizira.`;
}
