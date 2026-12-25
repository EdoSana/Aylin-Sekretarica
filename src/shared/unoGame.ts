import { normalizeBosnian } from './secretaryData.ts';

export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export type UnoCardColor = UnoColor | 'wild';
export type UnoValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  value: UnoValue;
}

export type UnoTurn = 'player' | 'amina';

export interface UnoGameState {
  started: boolean;
  deck: UnoCard[];
  discard: UnoCard[];
  playerHand: UnoCard[];
  aminaHand: UnoCard[];
  currentColor: UnoColor;
  turn: UnoTurn;
  playerCalledUno: boolean;
  aminaCalledUno: boolean;
  winner: UnoTurn | null;
  lastAction: string;
  awaitingWildColor: boolean;
  pendingWildCardId: string | null;
  playerDrewThisTurn: boolean;
  playerScore: number;
  aminaScore: number;
}

const COLORS: UnoColor[] = ['red', 'yellow', 'green', 'blue'];

export const UNO_COLOR_NAMES_BS: Record<UnoColor, string> = {
  red: 'Crvena',
  yellow: 'Žuta',
  green: 'Zelena',
  blue: 'Plava',
};

export const UNO_COLOR_NAMES_FEM_BS: Record<UnoColor, string> = {
  red: 'crvenu',
  yellow: 'žutu',
  green: 'zelenu',
  blue: 'plavu',
};

export function formatUnoValue(value: UnoValue): string {
  switch (value) {
    case 'skip':
      return 'Preskoči';
    case 'reverse':
      return 'Obrni';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'Boja';
    case 'wild4':
      return '+4';
    default:
      return value;
  }
}

export function formatUnoCardBs(card: UnoCard): string {
  if (card.value === 'wild') return 'Divlja (promijeni boju)';
  if (card.value === 'wild4') return 'Divlja +4';
  const colorName = UNO_COLOR_NAMES_BS[card.color as UnoColor] ?? '';
  return `${colorName} ${formatUnoValue(card.value)}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

let cardUidCounter = 1;
function makeCard(color: UnoCardColor, value: UnoValue): UnoCard {
  cardUidCounter += 1;
  return {
    id: `uno-${cardUidCounter}-${Math.random().toString(36).slice(2, 6)}`,
    color,
    value,
  };
}

export function buildUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  for (const color of COLORS) {
    deck.push(makeCard(color, '0'));
    for (let n = 1; n <= 9; n++) {
      const val = String(n) as UnoValue;
      deck.push(makeCard(color, val));
      deck.push(makeCard(color, val));
    }
    for (let i = 0; i < 2; i++) {
      deck.push(makeCard(color, 'skip'));
      deck.push(makeCard(color, 'reverse'));
      deck.push(makeCard(color, 'draw2'));
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push(makeCard('wild', 'wild'));
    deck.push(makeCard('wild', 'wild4'));
  }
  return shuffle(deck);
}

export function createIdleUnoState(): UnoGameState {
  return {
    started: false,
    deck: [],
    discard: [],
    playerHand: [],
    aminaHand: [],
    currentColor: 'red',
    turn: 'player',
    playerCalledUno: false,
    aminaCalledUno: false,
    winner: null,
    lastAction: 'Pokrenite novu partiju protiv Amine dodirom ili glasom.',
    awaitingWildColor: false,
    pendingWildCardId: null,
    playerDrewThisTurn: false,
    playerScore: 0,
    aminaScore: 0,
  };
}

export function startNewUnoGame(prev?: UnoGameState): UnoGameState {
  const deck = buildUnoDeck();
  const playerHand = deck.splice(0, 7);
  const aminaHand = deck.splice(0, 7);

  // Pick a clean non-wild starting card
  let firstIdx = deck.findIndex(
    (c) => c.color !== 'wild' && c.value !== 'draw2' && c.value !== 'skip' && c.value !== 'reverse',
  );
  if (firstIdx === -1) firstIdx = deck.findIndex((c) => c.color !== 'wild');
  if (firstIdx === -1) firstIdx = 0;
  const [firstCard] = deck.splice(firstIdx, 1);
  const currentColor: UnoColor = firstCard.color === 'wild' ? 'red' : firstCard.color;

  return {
    started: true,
    deck,
    discard: [firstCard],
    playerHand,
    aminaHand,
    currentColor,
    turn: 'player',
    playerCalledUno: false,
    aminaCalledUno: false,
    winner: null,
    lastAction: `Partija je počela! Na stolu je ${formatUnoCardBs(firstCard)}. Tvoj je red.`,
    awaitingWildColor: false,
    pendingWildCardId: null,
    playerDrewThisTurn: false,
    playerScore: prev?.playerScore ?? 0,
    aminaScore: prev?.aminaScore ?? 0,
  };
}

export function getTopCard(state: UnoGameState): UnoCard | null {
  return state.discard.length > 0 ? state.discard[state.discard.length - 1] : null;
}

export function canPlayCard(card: UnoCard, topCard: UnoCard | null, currentColor: UnoColor): boolean {
  if (!topCard) return true;
  if (card.color === 'wild') return true;
  if (card.color === currentColor) return true;
  if (card.value === topCard.value) return true;
  return false;
}

export function drawCardsFromState(
  state: UnoGameState,
  count: number,
): { drawn: UnoCard[]; deck: UnoCard[]; discard: UnoCard[] } {
  let deck = [...state.deck];
  let discard = [...state.discard];
  const drawn: UnoCard[] = [];

  for (let i = 0; i < count; i++) {
    if (deck.length === 0) {
      if (discard.length <= 1) break;
      const top = discard[discard.length - 1];
      const reshuffled = shuffle(discard.slice(0, -1));
      deck = reshuffled;
      discard = [top];
    }
    const next = deck.shift();
    if (next) drawn.push(next);
  }

  return { drawn, deck, discard };
}

export function pickDominantColor(hand: UnoCard[]): UnoColor {
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const c of hand) {
    if (c.color !== 'wild') counts[c.color] += 1;
  }
  let best: UnoColor = 'red';
  let max = -1;
  for (const col of COLORS) {
    if (counts[col] > max) {
      max = counts[col];
      best = col;
    }
  }
  return best;
}

export function applyPlayCard(
  state: UnoGameState,
  actor: UnoTurn,
  cardId: string,
  chosenColor?: UnoColor,
): { nextState: UnoGameState; ok: boolean; error?: string } {
  if (!state.started || state.winner) {
    return { nextState: state, ok: false, error: 'Partija nije aktivna.' };
  }
  if (state.turn !== actor) {
    return {
      nextState: state,
      ok: false,
      error: actor === 'player' ? 'Sada je Aminin red.' : 'Sada je igračev red.',
    };
  }

  const hand = actor === 'player' ? [...state.playerHand] : [...state.aminaHand];
  const opponentHand = actor === 'player' ? [...state.aminaHand] : [...state.playerHand];
  const cardIdx = hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { nextState: state, ok: false, error: 'Ta karta nije u ruci.' };
  }

  const card = hand[cardIdx];
  const topCard = getTopCard(state);
  if (!canPlayCard(card, topCard, state.currentColor)) {
    return {
      nextState: state,
      ok: false,
      error: `Ne možeš odigrati ${formatUnoCardBs(card)} na ${topCard ? formatUnoCardBs(topCard) : 'stol'} (aktivna boja: ${UNO_COLOR_NAMES_BS[state.currentColor]}).`,
    };
  }

  // If player plays a wild card without specifying color yet, pause for color picker
  if (actor === 'player' && card.color === 'wild' && !chosenColor) {
    return {
      nextState: {
        ...state,
        awaitingWildColor: true,
        pendingWildCardId: card.id,
        lastAction: `Izaberi boju za ${formatUnoCardBs(card)}.`,
      },
      ok: true,
    };
  }

  hand.splice(cardIdx, 1);
  let deck = [...state.deck];
  let discard = [...state.discard, card];
  let newColor: UnoColor =
    card.color === 'wild'
      ? chosenColor ?? pickDominantColor(hand)
      : card.color;

  const actorName = actor === 'player' ? 'Odigrao si' : 'Amina je odigrala';
  let actionText = `${actorName} ${formatUnoCardBs(card)}.`;
  if (card.color === 'wild') {
    actionText = `${actorName} ${card.value === 'wild4' ? 'Divlju +4' : 'Divlju kartu'} i bira boju: ${UNO_COLOR_NAMES_BS[newColor]}.`;
  }

  // UNO forget penalty check: if player drops to 1 card without saying UNO, let them call it quickly or show reminder
  let playerCalledUno = actor === 'player' ? state.playerCalledUno : state.playerCalledUno;
  let aminaCalledUno = actor === 'amina' ? true : state.aminaCalledUno;

  if (actor === 'player' && hand.length > 1) {
    playerCalledUno = false;
  }
  if (actor === 'amina' && hand.length > 1) {
    aminaCalledUno = false;
  }
  if (actor === 'amina' && hand.length === 1) {
    // Amina occasionally calls UNO dramatically
    actionText += ' Amina viče: UNO!';
  }

  // Check winner
  if (hand.length === 0) {
    const winState: UnoGameState = {
      ...state,
      deck,
      discard,
      playerHand: actor === 'player' ? hand : opponentHand,
      aminaHand: actor === 'amina' ? hand : opponentHand,
      currentColor: newColor,
      winner: actor,
      awaitingWildColor: false,
      pendingWildCardId: null,
      playerDrewThisTurn: false,
      playerCalledUno,
      aminaCalledUno,
      playerScore: actor === 'player' ? state.playerScore + 1 : state.playerScore,
      aminaScore: actor === 'amina' ? state.aminaScore + 1 : state.aminaScore,
      lastAction:
        actor === 'player'
          ? `Bravo! Pobijedio si sa kartom ${formatUnoCardBs(card)}!`
          : `Amina je pobijedila sa kartom ${formatUnoCardBs(card)}!`,
    };
    return { nextState: winState, ok: true };
  }

  // Card effects in 2-player UNO: Skip, Reverse, Draw 2, Wild +4 all keep turn on the actor!
  let nextTurn: UnoTurn = actor === 'player' ? 'amina' : 'player';
  let newOpponentHand = opponentHand;

  if (card.value === 'draw2') {
    const res = drawCardsFromState({ ...state, deck, discard }, 2);
    deck = res.deck;
    discard = res.discard;
    newOpponentHand = [...opponentHand, ...res.drawn];
    nextTurn = actor;
    actionText +=
      actor === 'player'
        ? ' Amina vuče 2 karte i preskače red.'
        : ' Vučeš 2 karte i preskačeš red.';
  } else if (card.value === 'wild4') {
    const res = drawCardsFromState({ ...state, deck, discard }, 4);
    deck = res.deck;
    discard = res.discard;
    newOpponentHand = [...opponentHand, ...res.drawn];
    nextTurn = actor;
    actionText +=
      actor === 'player'
        ? ' Amina vuče 4 karte i preskače red.'
        : ' Vučeš 4 karte i preskačeš red.';
  } else if (card.value === 'skip' || card.value === 'reverse') {
    nextTurn = actor;
    actionText += actor === 'player' ? ' Amina preskače red — igraš opet!' : ' Preskačeš red — Amina igra opet.';
  }

  if (actor === 'player' && hand.length === 1 && !playerCalledUno) {
    actionText += ' Imaš 1 kartu — reci ili pritisni UNO!';
  }

  const nextState: UnoGameState = {
    ...state,
    deck,
    discard,
    playerHand: actor === 'player' ? hand : newOpponentHand,
    aminaHand: actor === 'amina' ? hand : newOpponentHand,
    currentColor: newColor,
    turn: nextTurn,
    playerCalledUno,
    aminaCalledUno,
    awaitingWildColor: false,
    pendingWildCardId: null,
    playerDrewThisTurn: false,
    lastAction: actionText,
  };

  return { nextState, ok: true };
}

export function applyDrawCard(
  state: UnoGameState,
  actor: UnoTurn,
): { nextState: UnoGameState; drawnCard: UnoCard | null; playableDrawn: boolean } {
  if (!state.started || state.winner || state.turn !== actor) {
    return { nextState: state, drawnCard: null, playableDrawn: false };
  }

  const { drawn, deck, discard } = drawCardsFromState(state, 1);
  if (drawn.length === 0) {
    return { nextState: state, drawnCard: null, playableDrawn: false };
  }

  const drawnCard = drawn[0];
  const topCard = getTopCard({ ...state, deck, discard });
  const playableDrawn = canPlayCard(drawnCard, topCard, state.currentColor);

  if (actor === 'player') {
    const newHand = [...state.playerHand, drawnCard];
    const nextState: UnoGameState = {
      ...state,
      deck,
      discard,
      playerHand: newHand,
      playerCalledUno: false,
      playerDrewThisTurn: playableDrawn,
      turn: playableDrawn ? 'player' : 'amina',
      lastAction: playableDrawn
        ? `Vukao si ${formatUnoCardBs(drawnCard)} — možeš je odmah odigrati ili preskočiti red.`
        : `Vukao si ${formatUnoCardBs(drawnCard)}. Ne odgovara — Amina je na redu.`,
    };
    return { nextState, drawnCard, playableDrawn };
  }

  const newHand = [...state.aminaHand, drawnCard];
  return {
    nextState: {
      ...state,
      deck,
      discard,
      aminaHand: newHand,
      aminaCalledUno: false,
      turn: playableDrawn ? 'amina' : 'player',
      lastAction: playableDrawn
        ? 'Amina je vukla kartu i odmah će je odigrati.'
        : 'Amina je vukla kartu. Tvoj je red.',
    },
    drawnCard,
    playableDrawn,
  };
}

export function applyPassTurn(state: UnoGameState): UnoGameState {
  if (!state.started || state.winner || state.turn !== 'player') return state;
  return {
    ...state,
    turn: 'amina',
    playerDrewThisTurn: false,
    lastAction: 'Preskočio si red. Amina igra...',
  };
}

export function pickAminaMove(
  state: UnoGameState,
): { card: UnoCard; chosenColor?: UnoColor } | null {
  const top = getTopCard(state);
  const playable = state.aminaHand.filter((c) => canPlayCard(c, top, state.currentColor));
  if (playable.length === 0) return null;

  // Prefer action cards first, then colored numbers, save wild4 for last
  const rank = (c: UnoCard): number => {
    if (c.value === 'draw2') return 5;
    if (c.value === 'skip' || c.value === 'reverse') return 4;
    if (c.color !== 'wild') return 3;
    if (c.value === 'wild') return 2;
    return 1;
  };

  playable.sort((a, b) => rank(b) - rank(a));
  const card = playable[0];
  if (card.color === 'wild') {
    const remaining = state.aminaHand.filter((c) => c.id !== card.id);
    return { card, chosenColor: pickDominantColor(remaining) };
  }
  return { card };
}

export function parseBosnianColor(raw?: string): UnoColor | undefined {
  if (!raw) return undefined;
  const s = normalizeBosnian(raw);
  if (/(crven|red)/.test(s)) return 'red';
  if (/(zut|yellow)/.test(s)) return 'yellow';
  if (/(zelen|green)/.test(s)) return 'green';
  if (/(plav|blue)/.test(s)) return 'blue';
  return undefined;
}

export function parseBosnianValue(raw?: string): UnoValue | undefined {
  if (!raw) return undefined;
  const s = normalizeBosnian(raw);
  if (/(plus\s*(4|cetiri)|\+4|cetiri\s*karte|wild\s*4|divlj.*\+?\s*(4|cetiri))/.test(s)) return 'wild4';
  if (/(plus\s*(2|dva|dvije)|\+2|draw\s*2|(dva|dvije)\s*karte)/.test(s)) return 'draw2';
  if (/(preskoc|stop|skip|zabrani)/.test(s)) return 'skip';
  if (/(obrni|obrn|reverse|promijeni\s*smjer|suprotn)/.test(s)) return 'reverse';
  if (/(divlj|wild|promijeni\s*boju|dzoker|joker|boja)/.test(s)) return 'wild';

  const wordMap: Array<[RegExp, UnoValue]> = [
    [/\b(nul[aeiu]?|0|zero)\b/, '0'],
    [/\b(jedan|jedn[aeiu]?|jedinic[aeiu]?|1|one)\b/, '1'],
    [/\b(dva|dvije|dvojk[aeiu]?|2|two)\b/, '2'],
    [/\b(tri|trojk[aeiu]?|3|three)\b/, '3'],
    [/\b(cetiri|cetvork[aeiu]?|4|four)\b/, '4'],
    [/\b(pet|petic[aeiu]?|5|five)\b/, '5'],
    [/\b(sest|sestic[aeiu]?|6|six)\b/, '6'],
    [/\b(sedam|sedmic[aeiu]?|7|seven)\b/, '7'],
    [/\b(osam|osmic[aeiu]?|8|eight)\b/, '8'],
    [/\b(devet|devetk[aeiu]?|9|nine)\b/, '9'],
  ];
  for (const [re, val] of wordMap) {
    if (re.test(s)) return val;
  }
  return undefined;
}

export function findCardByVoice(
  hand: UnoCard[],
  topCard: UnoCard | null,
  currentColor: UnoColor,
  colorArg?: string,
  valueArg?: string,
  queryArg?: string,
): UnoCard | null {
  const combined = `${colorArg ?? ''} ${valueArg ?? ''} ${queryArg ?? ''}`.trim();
  const parsedColor = parseBosnianColor(colorArg) ?? parseBosnianColor(combined);
  const parsedValue = parseBosnianValue(valueArg) ?? parseBosnianValue(combined);

  // Exact color + value match first
  if (parsedColor && parsedValue && parsedValue !== 'wild' && parsedValue !== 'wild4') {
    const exact = hand.find((c) => c.color === parsedColor && c.value === parsedValue);
    if (exact) return exact;
  }

  // Wild match
  if (parsedValue === 'wild4') {
    const w4 = hand.find((c) => c.value === 'wild4');
    if (w4) return w4;
  }
  if (parsedValue === 'wild') {
    const w = hand.find((c) => c.value === 'wild');
    if (w) return w;
  }

  // Playable value match
  if (parsedValue) {
    const valPlayable = hand.find(
      (c) => c.value === parsedValue && canPlayCard(c, topCard, currentColor),
    );
    if (valPlayable) return valPlayable;
    const anyVal = hand.find((c) => c.value === parsedValue);
    if (anyVal) return anyVal;
  }

  // Playable color match
  if (parsedColor) {
    const colPlayable = hand.find(
      (c) => c.color === parsedColor && canPlayCard(c, topCard, currentColor),
    );
    if (colPlayable) return colPlayable;
  }

  return null;
}

export function summarizeUnoForPrompt(state: UnoGameState): string {
  if (!state.started) {
    return 'UNO igra trenutno nije započeta. Ako korisnik želi igrati UNO, pozovi uno_new_game.';
  }
  const top = getTopCard(state);
  const playerCards = state.playerHand.map(formatUnoCardBs).join(', ');
  const aminaCards = state.aminaHand.map(formatUnoCardBs).join(', ');
  return `UNO STANJE:
- Status: ${state.winner ? `Pobjednik je ${state.winner === 'player' ? 'korisnik' : 'Amina'}` : `Na redu je: ${state.turn === 'player' ? 'KORISNIK' : 'AMINA'}`}
- Rezultat (pobjede): Korisnik ${state.playerScore} - ${state.aminaScore} Amina
- Aktivna karta na stolu: ${top ? formatUnoCardBs(top) : 'nema'} (aktivna boja: ${UNO_COLOR_NAMES_BS[state.currentColor]})
- Karte u ruci korisnika (${state.playerHand.length}): ${playerCards || 'prazno'}
- Tvoje (Aminine) karte (${state.aminaHand.length}): ${aminaCards || 'prazno'}
- Zadnja akcija: ${state.lastAction}`;
}
