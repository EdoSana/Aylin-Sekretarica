import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Crown,
  History,
  Layers,
  RotateCcw,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ZANDARI_SUIT_SYMBOL,
  formatZandariCardBs,
  formatZandariCardShort,
  getCardsWithCaptures,
  getValidCaptureCombinations,
  isExactValidCapture,
  isMala,
  isRedSuit,
  isVelika,
} from '../shared/zandariEngine';
import type {
  ZandariCard,
  ZandariDifficulty,
  ZandariGameState,
  ZandariHistoryRecord,
  ZandariInitialJackRule,
  ZandariRules,
  ZandariStats,
  ZandariTargetScore,
} from '../shared/zandariEngine';

interface ZandariGamePanelProps {
  game: ZandariGameState;
  savedRules: ZandariRules;
  history: ZandariHistoryRecord[];
  stats: ZandariStats;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onClose: () => void;
  onStartMatch: (rules: ZandariRules) => void;
  onUpdateRules: (rules: ZandariRules) => void;
  onCutDeck: (fraction: number) => void;
  onSelectCard: (cardId: string | null) => void;
  onPlayMove: (cardId: string, selectedTableIds: string[], expectedSeq: number) => void;
  onNextHand: () => void;
  onResetToMenu: () => void;
  onClearHistory: () => void;
  onDismissVoiceConfirm: () => void;
  onInvalidMove?: (reason: string) => void;
}

type PanelSubView = 'play' | 'rules' | 'history';

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface FlyingCardAnim {
  key: string;
  card: ZandariCard;
  revealTableId?: string;
  sourceRect: RectBox;
  targetRect: RectBox;
  durationMs: number;
  delayMs: number;
  startYDeg: number;
  midYDeg: number;
  endYDeg: number;
  startRotDeg: number;
  midRotDeg: number;
  endRotDeg: number;
}

function toRectBox(r: DOMRect): RectBox {
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function clampRectToContainer(cardRect: RectBox, containerRect: RectBox | null): RectBox {
  if (!containerRect) return cardRect;
  const minLeft = containerRect.left + 4;
  const maxLeft = Math.max(minLeft, containerRect.left + containerRect.width - cardRect.width - 4);
  return {
    left: Math.min(maxLeft, Math.max(minLeft, cardRect.left)),
    top: cardRect.top,
    width: cardRect.width,
    height: cardRect.height,
  };
}

function stableAngleFromId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return (Math.abs(h) % 9) - 4;
}

const PlayingCardBack = memo(function PlayingCardBack({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-[inherit] border-2 sm:border-[3px] border-white/95 bg-gradient-to-br from-[#2d0c13] via-[#19070b] to-[#3a1019] shadow-[0_8px_18px_rgba(0,0,0,0.48)] ${
        compact ? 'p-0.5' : 'p-1'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-1 rounded-lg border border-[#f2c4ab]/28"
        style={{
          backgroundImage:
            'repeating-linear-gradient(45deg, rgba(242,196,171,0.12) 0px, rgba(242,196,171,0.12) 2px, transparent 2px, transparent 7px), repeating-linear-gradient(-45deg, rgba(242,196,171,0.12) 0px, rgba(242,196,171,0.12) 2px, transparent 2px, transparent 7px)',
        }}
      />
      {!compact && (
        <div className="relative flex h-[54%] w-[72%] items-center justify-center rounded-full border border-[#fbd38d]/80 bg-gradient-to-br from-[#8c1520] to-[#4e0e16] -rotate-12 shadow-inner">
          <span className="font-display text-sm sm:text-xl font-black tracking-tight text-[#fff5e6] drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
            Ž
          </span>
        </div>
      )}
    </div>
  );
});

const PlayingCardFace = memo(function PlayingCardFace({
  card,
  compact = false,
}: {
  card: ZandariCard;
  compact?: boolean;
}) {
  const red = isRedSuit(card.suit);
  const symbol = ZANDARI_SUIT_SYMBOL[card.suit];
  const mala = isMala(card);
  const velika = isVelika(card);
  const isJack = card.rank === 'J';
  const isQueen = card.rank === 'Q';
  const isKing = card.rank === 'K';

  const colorClass = red ? 'text-[#c71d2e]' : 'text-[#181b21]';

  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[inherit] border-2 sm:border-[3px] bg-gradient-to-br from-[#fffdf9] via-[#faf5eb] to-[#ede5d4] shadow-[0_8px_20px_rgba(0,0,0,0.46)] select-none ${
        mala || velika
          ? 'border-[#f5c74c] ring-1 ring-[#f5c74c]/60'
          : isJack
            ? 'border-[#e6c387]'
            : 'border-white/95'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.08] to-white/[0.24]"
      />

      {/* Top-left rank & suit */}
      <div
        className={`pointer-events-none absolute left-1 sm:left-1.5 top-0.5 flex flex-col items-center leading-none ${colorClass}`}
      >
        <span
          className={`font-display font-black tracking-tight ${
            compact ? 'text-[10px]' : 'text-[11px] min-[400px]:text-xs sm:text-base'
          }`}
        >
          {card.rank}
        </span>
        <span className={compact ? 'text-[9px]' : 'text-[10px] sm:text-xs'}>{symbol}</span>
      </div>

      {/* Special bonus marker */}
      {(mala || velika) && !compact && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-1 sm:right-1.5 top-0.5 text-[9px] font-black text-[#a06c08]"
        >
          {mala ? 'M' : 'V'}
        </span>
      )}

      {/* Center artwork scaled to UNO card proportions */}
      <div className={`relative z-10 flex flex-col items-center justify-center ${colorClass}`}>
        {isJack ? (
          <>
            <Shield
              className={
                compact
                  ? 'h-5 w-5'
                  : 'h-6 w-6 min-[400px]:h-7 min-[400px]:w-7 sm:h-10 sm:w-10 lg:h-12 lg:w-12'
              }
              strokeWidth={1.9}
            />
            <span
              className={`font-display font-black tracking-wide text-[#7c5315] leading-none mt-0.5 ${
                compact ? 'text-[8px]' : 'text-[9px] sm:text-xs'
              }`}
            >
              Ž {symbol}
            </span>
          </>
        ) : isQueen ? (
          <>
            <Crown
              className={
                compact
                  ? 'h-5 w-5'
                  : 'h-6 w-6 min-[400px]:h-7 min-[400px]:w-7 sm:h-10 sm:w-10 lg:h-12 lg:w-12'
              }
              strokeWidth={1.9}
            />
            <span className={`font-bold leading-none mt-0.5 ${compact ? 'text-[9px]' : 'text-xs sm:text-sm'}`}>
              {symbol}
            </span>
          </>
        ) : isKing ? (
          <>
            <Crown
              className={
                compact
                  ? 'h-5 w-5 fill-current/15'
                  : 'h-6 w-6 min-[400px]:h-7 min-[400px]:w-7 sm:h-10 sm:w-10 lg:h-12 lg:w-12 fill-current/15'
              }
              strokeWidth={2}
            />
            <span className={`font-black leading-none mt-0.5 ${compact ? 'text-[8px]' : 'text-[10px] sm:text-xs'}`}>
              K {symbol}
            </span>
          </>
        ) : (
          <span
            className={`leading-none ${
              compact
                ? 'text-xl'
                : 'text-2xl min-[400px]:text-3xl sm:text-4xl lg:text-5xl'
            }`}
          >
            {symbol}
          </span>
        )}
      </div>

      {/* Bottom-right inverted rank & suit */}
      <div
        className={`pointer-events-none absolute right-1 sm:right-1.5 bottom-0.5 flex flex-col items-center leading-none rotate-180 ${colorClass}`}
      >
        <span
          className={`font-display font-black tracking-tight ${
            compact ? 'text-[10px]' : 'text-[11px] min-[400px]:text-xs sm:text-base'
          }`}
        >
          {card.rank}
        </span>
        <span className={compact ? 'text-[9px]' : 'text-[10px] sm:text-xs'}>{symbol}</span>
      </div>
    </div>
  );
});

const DIFFICULTY_LABELS: Record<ZandariDifficulty, string> = {
  easy: 'Lako',
  medium: 'Srednje',
  hard: 'Teško',
};

const JACK_RULE_LABELS: Record<ZandariInitialJackRule, string> = {
  reward_only: 'Nagrada +1 bod sjekaču (tradicionalno)',
  replace: 'Zamijeni žandara novom kartom',
  reward_and_replace: 'Nagrada +1 bod i zamjena karte',
};

export const ZandariGamePanel = memo(function ZandariGamePanel({
  game,
  savedRules,
  history,
  stats,
  soundEnabled,
  onToggleSound,
  onClose,
  onStartMatch,
  onUpdateRules,
  onCutDeck,
  onSelectCard,
  onPlayMove,
  onNextHand,
  onResetToMenu,
  onClearHistory,
  onDismissVoiceConfirm,
  onInvalidMove,
}: ZandariGamePanelProps) {
  const [subView, setSubView] = useState<PanelSubView>('play');
  const [draftRules, setDraftRules] = useState<ZandariRules>({ ...savedRules, playerCount: 2 });
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([]);
  const [cutFraction, setCutFraction] = useState(0.5);
  const [showCapturedModal, setShowCapturedModal] = useState(false);
  const [showMovesHint, setShowMovesHint] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [dealGen, setDealGen] = useState(0);
  const [flyingAnims, setFlyingAnims] = useState<FlyingCardAnim[]>([]);
  const [pendingTableCardIds, setPendingTableCardIds] = useState<Set<string>>(() => new Set());

  const aminaHandRef = useRef<HTMLDivElement | null>(null);
  const capturedPileBtnRef = useRef<HTMLButtonElement | null>(null);
  const tableArenaRef = useRef<HTMLDivElement | null>(null);
  const playerHandRef = useRef<HTMLDivElement | null>(null);
  const handCardRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const tableCardRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const prevHandRectsRef = useRef<Map<string, RectBox>>(new Map());
  const prevTableRectsRef = useRef<Map<string, RectBox>>(new Map());

  // Initialize from current state so switching tabs back to Žandari does NOT replay old animations
  const lastAnimIdRef = useRef<string | null>(
    game.lastMoveAnim && Date.now() - game.lastMoveAnim.timestamp > 1200
      ? game.lastMoveAnim.id
      : null,
  );
  const prevDealKeyRef = useRef<string | null>(
    game.phase === 'PLAYING'
      ? `${game.matchId}-${game.handNumber}-${game.dealNumber}`
      : null,
  );
  const animTimersRef = useRef<number[]>([]);
  const animRafRef = useRef<number | null>(null);

  // Exact card dimensions identical to UNO + responsive compact fit on short landscape phones
  const tableCardSize =
    'h-[76px] w-[54px] min-[400px]:h-[86px] min-[400px]:w-[62px] sm:h-[126px] sm:w-[90px] lg:h-[154px] lg:w-[110px] [@media(max-height:520px)]:!h-[66px] [@media(max-height:520px)]:!w-[48px]';
  const handCardSize =
    'h-[76px] w-[54px] min-[400px]:h-[84px] min-[400px]:w-[60px] sm:h-[120px] sm:w-[86px] lg:h-[144px] lg:w-[102px] [@media(max-height:520px)]:!h-[64px] [@media(max-height:520px)]:!w-[46px]';

  const registerTimer = useCallback((fn: () => void, ms: number) => {
    const t = window.setTimeout(() => {
      animTimersRef.current = animTimersRef.current.filter((id) => id !== t);
      fn();
    }, ms);
    animTimersRef.current.push(t);
    return t;
  }, []);

  const clearAllAnimTimers = useCallback(() => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
    for (const id of animTimersRef.current) {
      window.clearTimeout(id);
    }
    animTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearAllAnimTimers();
  }, [clearAllAnimTimers]);

  useEffect(() => {
    setDraftRules({ ...savedRules, playerCount: 2 });
  }, [savedRules]);

  useEffect(() => {
    setSelectedTableIds([]);
  }, [game.selectedCardId, game.moveSequence]);

  useEffect(() => {
    if (!bannerMsg) return;
    const t = window.setTimeout(() => setBannerMsg(null), 2600);
    return () => window.clearTimeout(t);
  }, [bannerMsg]);

  // Reset pending animations on IDLE
  useEffect(() => {
    if (game.phase === 'IDLE') {
      clearAllAnimTimers();
      setFlyingAnims([]);
      setPendingTableCardIds(new Set());
      setDealGen(0);
      prevDealKeyRef.current = null;
      lastAnimIdRef.current = null;
      prevHandRectsRef.current.clear();
      prevTableRectsRef.current.clear();
    }
  }, [game.phase, clearAllAnimTimers]);

  // Deal animation ONLY when entering a fresh deal
  useEffect(() => {
    if (game.phase !== 'PLAYING') {
      if (game.phase !== 'HAND_OVER') {
        prevDealKeyRef.current = null;
      }
      return;
    }
    const key = `${game.matchId}-${game.handNumber}-${game.dealNumber}`;
    if (key !== prevDealKeyRef.current) {
      prevDealKeyRef.current = key;
      setDealGen((g) => g + 1);
    }
  }, [game.phase, game.matchId, game.handNumber, game.dealNumber]);

  const finishAnim = useCallback((animKey: string, revealTableId?: string) => {
    setFlyingAnims((curr) => curr.filter((a) => a.key !== animKey));
    if (revealTableId) {
      setPendingTableCardIds((prev) => {
        if (!prev.has(revealTableId)) return prev;
        const next = new Set(prev);
        next.delete(revealTableId);
        return next;
      });
    }
  }, []);

  const launchAnim = useCallback(
    (anim: FlyingCardAnim) => {
      if (anim.revealTableId) {
        setPendingTableCardIds((prev) => {
          const next = new Set(prev);
          next.add(anim.revealTableId!);
          return next;
        });
      }
      setFlyingAnims((curr) => [...curr, anim]);
      registerTimer(() => {
        finishAnim(anim.key, anim.revealTableId);
      }, anim.durationMs + anim.delayMs + 120);
    },
    [finishAnim, registerTimer],
  );

  // Smooth flying animation for plays by You or Amina:
  // - Placed card flies directly to its real table slot while hiding the landed table card until arrival
  // - Captured cards sweep smoothly from their real table slots to the capturer's pile
  useEffect(() => {
    const anim = game.lastMoveAnim;
    if (!anim || anim.id === lastAnimIdRef.current) {
      // Snapshot current rects cleanly for the next move
      const nextHand = new Map<string, RectBox>();
      for (const [id, el] of handCardRefs.current.entries()) {
        nextHand.set(id, toRectBox(el.getBoundingClientRect()));
      }
      prevHandRectsRef.current = nextHand;

      const nextTable = new Map<string, RectBox>();
      for (const [id, el] of tableCardRefs.current.entries()) {
        nextTable.set(id, toRectBox(el.getBoundingClientRect()));
      }
      prevTableRectsRef.current = nextTable;
      return;
    }

    lastAnimIdRef.current = anim.id;
    const isFresh = Date.now() - anim.timestamp < 1400;
    if (!isFresh) return;

    const arenaEl = tableArenaRef.current;
    if (!arenaEl) return;

    const handContainerRect = playerHandRef.current
      ? toRectBox(playerHandRef.current.getBoundingClientRect())
      : null;

    // Schedule in rAF so newly added table card DOM rect is ready before launching flight
    if (animRafRef.current !== null) cancelAnimationFrame(animRafRef.current);
    animRafRef.current = requestAnimationFrame(() => {
      animRafRef.current = null;
      const ar = arenaEl.getBoundingClientRect();
      const isAmina = anim.actorId === 'amina';

      const sampleCard =
        (handCardRefs.current.values().next().value as HTMLButtonElement | undefined) ??
        (tableCardRefs.current.values().next().value as HTMLButtonElement | undefined);
      const sampleRect = sampleCard ? sampleCard.getBoundingClientRect() : null;
      const cardW = sampleRect ? sampleRect.width : 62;
      const cardH = sampleRect ? sampleRect.height : 86;

      // Resolve source rect (clamped within visible hand scroll container)
      let sourceRect: RectBox | null = null;
      if (!isAmina) {
        const rawSource = prevHandRectsRef.current.get(anim.playedCard.id);
        if (rawSource) {
          sourceRect = clampRectToContainer(rawSource, handContainerRect);
        } else if (handContainerRect) {
          sourceRect = {
            left: handContainerRect.left + handContainerRect.width / 2 - cardW / 2,
            top: handContainerRect.top + 6,
            width: cardW,
            height: cardH,
          };
        }
      } else if (aminaHandRef.current) {
        const amr = aminaHandRef.current.getBoundingClientRect();
        sourceRect = {
          left: amr.left + amr.width * 0.25,
          top: amr.top,
          width: Math.max(36, cardW * 0.72),
          height: Math.max(50, cardH * 0.72),
        };
      }

      if (sourceRect) {
        const landedEl =
          anim.capturedCards.length === 0 ? tableCardRefs.current.get(anim.playedCard.id) : undefined;
        const targetRect: RectBox = landedEl
          ? toRectBox(landedEl.getBoundingClientRect())
          : {
              left: ar.left + ar.width * 0.44 - cardW / 2,
              top: ar.top + ar.height / 2 - cardH / 2,
              width: cardW,
              height: cardH,
            };

        const durationMs = isAmina ? 300 : 250;
        launchAnim({
          key: `zplay-${anim.id}`,
          card: anim.playedCard,
          revealTableId: landedEl ? anim.playedCard.id : undefined,
          sourceRect,
          targetRect,
          durationMs,
          delayMs: 0,
          startYDeg: isAmina ? 180 : 0,
          midYDeg: isAmina ? 72 : 12,
          endYDeg: 0,
          startRotDeg: isAmina ? -14 : -8,
          midRotDeg: isAmina ? 4 : 3,
          endRotDeg: landedEl ? 0 : stableAngleFromId(anim.playedCard.id),
        });
      }

      // Sweep captured table cards smoothly into capturer's pile
      if (anim.capturedCards.length > 0) {
        let pileTarget: RectBox | null = null;
        if (!isAmina && capturedPileBtnRef.current) {
          const cr = capturedPileBtnRef.current.getBoundingClientRect();
          pileTarget = {
            left: cr.left + cr.width * 0.1,
            top: cr.top + cr.height * 0.1,
            width: Math.max(32, cardW * 0.45),
            height: Math.max(44, cardH * 0.45),
          };
        } else if (isAmina && aminaHandRef.current) {
          const amr = aminaHandRef.current.getBoundingClientRect();
          pileTarget = {
            left: amr.left + amr.width * 0.25,
            top: amr.top,
            width: Math.max(32, cardW * 0.48),
            height: Math.max(44, cardH * 0.48),
          };
        }

        if (pileTarget) {
          anim.capturedCards.slice(0, 6).forEach((capCard, i) => {
            const prevRect = prevTableRectsRef.current.get(capCard.id) ?? {
              left: ar.left + ar.width * 0.42 - cardW / 2,
              top: ar.top + ar.height / 2 - cardH / 2,
              width: cardW,
              height: cardH,
            };
            launchAnim({
              key: `zcap-${anim.id}-${capCard.id}`,
              card: capCard,
              sourceRect: prevRect,
              targetRect: pileTarget!,
              durationMs: 260,
              delayMs: 110 + i * 28,
              startYDeg: 0,
              midYDeg: 35,
              endYDeg: 180,
              startRotDeg: 0,
              midRotDeg: isAmina ? -8 : 8,
              endRotDeg: isAmina ? -14 : 14,
            });
          });
        }
      }

      // Refresh rect snapshots for the next move
      const nextHand = new Map<string, RectBox>();
      for (const [id, el] of handCardRefs.current.entries()) {
        nextHand.set(id, toRectBox(el.getBoundingClientRect()));
      }
      prevHandRectsRef.current = nextHand;

      const nextTable = new Map<string, RectBox>();
      for (const [id, el] of tableCardRefs.current.entries()) {
        nextTable.set(id, toRectBox(el.getBoundingClientRect()));
      }
      prevTableRectsRef.current = nextTable;
    });
  }, [game.lastMoveAnim, launchAnim]);

  const humanPlayer = useMemo(
    () => game.players.find((p) => p.isHuman) ?? game.players[0],
    [game.players],
  );
  const aminaPlayer = useMemo(
    () => game.players.find((p) => p.isAmina) ?? game.players[1],
    [game.players],
  );
  const activePlayer = game.players[game.turnIndex];
  const isHumanTurn = game.phase === 'PLAYING' && activePlayer?.id === humanPlayer?.id;

  const captureMap = useMemo(() => {
    if (!isHumanTurn || !humanPlayer) return new Map<string, ZandariCard[][]>();
    return getCardsWithCaptures(humanPlayer.hand, game.table, game.rules);
  }, [isHumanTurn, humanPlayer, game.table, game.rules]);

  const selectedHandCard = useMemo(
    () => humanPlayer?.hand.find((c) => c.id === game.selectedCardId) ?? null,
    [humanPlayer, game.selectedCardId],
  );

  const selectedCombos = useMemo(() => {
    if (!selectedHandCard) return [];
    return getValidCaptureCombinations(selectedHandCard, game.table, game.rules);
  }, [selectedHandCard, game.table, game.rules]);

  const capturableTableIds = useMemo(() => {
    const s = new Set<string>();
    for (const combo of selectedCombos) {
      for (const tc of combo) s.add(tc.id);
    }
    return s;
  }, [selectedCombos]);

  const mustCaptureAny = captureMap.size > 0;

  const canConfirmSelectedCard = (() => {
    if (!isHumanTurn || !selectedHandCard) return false;
    if (selectedCombos.length > 0) {
      if (selectedHandCard.rank === 'J') return true;
      if (selectedCombos.length === 1 && selectedTableIds.length === 0) return true;
      return isExactValidCapture(selectedHandCard, selectedTableIds, game.table, game.rules);
    }
    return !mustCaptureAny;
  })();

  const handleUpdateDraft = (patch: Partial<ZandariRules>) => {
    const next: ZandariRules = { ...draftRules, ...patch, playerCount: 2 };
    setDraftRules(next);
    onUpdateRules(next);
  };

  const snapshotTableBeforePlay = () => {
    const nextTable = new Map<string, RectBox>();
    for (const [id, el] of tableCardRefs.current.entries()) {
      nextTable.set(id, toRectBox(el.getBoundingClientRect()));
    }
    prevTableRectsRef.current = nextTable;
  };

  const handleTapHandCard = (card: ZandariCard, cardEl?: HTMLButtonElement | null) => {
    if (cardEl) {
      prevHandRectsRef.current.set(card.id, toRectBox(cardEl.getBoundingClientRect()));
    }
    if (!isHumanTurn) {
      setBannerMsg('Sada je red na Aminu.');
      onInvalidMove?.('Pokušao je igrati dok je red na Aminu.');
      return;
    }
    const combos = captureMap.get(card.id) ?? [];
    if (combos.length === 0 && mustCaptureAny) {
      setBannerMsg('Obavezno je kupljenje — izaberi kartu koja kupi.');
      onInvalidMove?.('Pokušao je baciti kartu bez kupljenja, a kupljenje je obavezno.');
      return;
    }
    if (game.selectedCardId === card.id) {
      snapshotTableBeforePlay();
      if (combos.length === 0 && !mustCaptureAny) {
        onPlayMove(card.id, [], game.moveSequence);
        return;
      }
      if (card.rank === 'J' && combos.length > 0) {
        onPlayMove(card.id, game.table.map((c) => c.id), game.moveSequence);
        return;
      }
      if (combos.length === 1 && selectedTableIds.length === 0) {
        onPlayMove(card.id, combos[0].map((c) => c.id), game.moveSequence);
        return;
      }
      if (isExactValidCapture(card, selectedTableIds, game.table, game.rules)) {
        onPlayMove(card.id, selectedTableIds, game.moveSequence);
        return;
      }
      setBannerMsg('Izaberi kombinaciju karata sa stola.');
      return;
    }

    onSelectCard(card.id);
    if (card.rank === 'J' && combos.length > 0) {
      setSelectedTableIds(game.table.map((c) => c.id));
    } else if (combos.length === 1) {
      setSelectedTableIds(combos[0].map((c) => c.id));
    } else {
      setSelectedTableIds([]);
    }
  };

  const handleTapTableCard = (tableCard: ZandariCard) => {
    if (!isHumanTurn || !selectedHandCard || selectedHandCard.rank === 'J' || selectedCombos.length === 0) {
      return;
    }
    if (!capturableTableIds.has(tableCard.id)) {
      setBannerMsg('Ta karta nije dio važećeg kupljenja.');
      onInvalidMove?.('Odabrao je kartu sa stola koja ne čini valjano kupljenje.');
      return;
    }
    setSelectedTableIds((prev) =>
      prev.includes(tableCard.id) ? prev.filter((id) => id !== tableCard.id) : [...prev, tableCard.id],
    );
  };

  const handleConfirmMove = () => {
    if (!selectedHandCard || !isHumanTurn) return;
    const handEl = handCardRefs.current.get(selectedHandCard.id);
    if (handEl) {
      prevHandRectsRef.current.set(selectedHandCard.id, toRectBox(handEl.getBoundingClientRect()));
    }
    snapshotTableBeforePlay();

    if (selectedCombos.length > 0) {
      if (selectedHandCard.rank === 'J') {
        onPlayMove(selectedHandCard.id, game.table.map((c) => c.id), game.moveSequence);
        return;
      }
      if (selectedCombos.length === 1 && selectedTableIds.length === 0) {
        onPlayMove(selectedHandCard.id, selectedCombos[0].map((c) => c.id), game.moveSequence);
        return;
      }
      if (isExactValidCapture(selectedHandCard, selectedTableIds, game.table, game.rules)) {
        onPlayMove(selectedHandCard.id, selectedTableIds, game.moveSequence);
      } else {
        setBannerMsg('Odabrane karte nisu valjano kupljenje.');
        onInvalidMove?.('Odabrane karte ne čine valjano kupljenje za ovu kartu.');
      }
      return;
    }
    if (mustCaptureAny) {
      setBannerMsg('Obavezno je kupljenje kada postoji potez.');
      onInvalidMove?.('Pokušao je baciti kartu bez kupljenja, a kupljenje je obavezno.');
      return;
    }
    onPlayMove(selectedHandCard.id, [], game.moveSequence);
  };

  const userScore = game.scores.user ?? 0;
  const aminaScore = game.scores.amina ?? 0;
  const userCaptured = humanPlayer?.captured ?? [];
  const aminaCaptured = aminaPlayer?.captured ?? [];
  const userClubs = userCaptured.filter((c) => c.suit === 'clubs').length;
  const userHasMala = userCaptured.some(isMala);
  const userHasVelika = userCaptured.some(isVelika);

  const flyLayer =
    flyingAnims.length > 0 && typeof document !== 'undefined'
      ? createPortal(
          <div className="uno-perspective pointer-events-none fixed inset-0 z-[90]" aria-hidden="true">
            {flyingAnims.map((anim) => {
              const dx = Math.round(anim.sourceRect.left - anim.targetRect.left);
              const dy = Math.round(anim.sourceRect.top - anim.targetRect.top);
              const mx = Math.round(dx * 0.45);
              const my = Math.round(dy * 0.45 - 20);
              const sScale = anim.sourceRect.width / Math.max(1, anim.targetRect.width);
              return (
                <div
                  key={anim.key}
                  style={{
                    position: 'fixed',
                    left: anim.targetRect.left,
                    top: anim.targetRect.top,
                    width: anim.targetRect.width,
                    height: anim.targetRect.height,
                  }}
                >
                  <div
                    onAnimationEnd={() => finishAnim(anim.key, anim.revealTableId)}
                    className="uno-card-3d animate-uno-fly relative h-full w-full rounded-xl sm:rounded-2xl"
                    style={
                      {
                        '--fly-sx': `${dx}px`,
                        '--fly-sy': `${dy}px`,
                        '--fly-mx': `${mx}px`,
                        '--fly-my': `${my}px`,
                        '--fly-sscale': `${sScale.toFixed(3)}`,
                        '--fly-srot': `${anim.startRotDeg}deg`,
                        '--fly-mrot': `${anim.midRotDeg}deg`,
                        '--fly-erot': `${anim.endRotDeg}deg`,
                        '--fly-sy-rot': `${anim.startYDeg}deg`,
                        '--fly-my-rot': `${anim.midYDeg}deg`,
                        '--fly-ey-rot': `${anim.endYDeg}deg`,
                        '--fly-dur': `${anim.durationMs}ms`,
                        animationDelay: anim.delayMs ? `${anim.delayMs}ms` : undefined,
                      } as React.CSSProperties
                    }
                  >
                    <div className="uno-card-face absolute inset-0 rounded-[inherit]">
                      <PlayingCardFace card={anim.card} />
                    </div>
                    <div className="uno-card-back absolute inset-0 rounded-[inherit]">
                      <PlayingCardBack />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  const renderTopBar = () => (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.1] bg-black/20 px-2.5 py-1.5 sm:px-3.5 sm:py-2">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={subView === 'play' ? onClose : () => setSubView('play')}
          className="inline-flex h-7 sm:h-8 items-center gap-1 rounded-full bg-white/[0.1] border border-white/[0.18] px-2.5 text-[11px] font-medium text-[#fff6f0] hover:bg-white/[0.18] active:scale-95 cursor-pointer shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Nazad
        </button>

        {game.phase !== 'IDLE' && subView === 'play' && (
          <div ref={aminaHandRef} className="flex items-center gap-1.5 min-w-0 pl-0.5">
            <div className="hidden min-[380px]:flex -space-x-1.5 shrink-0">
              {Array.from({ length: Math.min(aminaPlayer?.hand.length ?? 0, 4) }).map((_, i) => (
                <div
                  key={i}
                  className="h-5 w-3.5 rounded-[3px] border border-white/75 bg-gradient-to-br from-[#5a1622] to-[#1b070c]"
                />
              ))}
            </div>
            <span className="text-[11px] text-[#f3dfd5] truncate">
              Amina: <strong className="font-mono-num">{aminaPlayer?.hand.length ?? 0}</strong>
              <span className="text-[#b6988c] ml-1.5 font-mono-num">
                ({userScore}:{aminaScore})
              </span>
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {game.phase !== 'IDLE' && subView === 'play' && (
          <button
            ref={capturedPileBtnRef}
            type="button"
            onClick={() => setShowCapturedModal(true)}
            className="inline-flex h-7 sm:h-8 items-center gap-1 rounded-full bg-white/[0.08] border border-white/[0.15] px-2 text-[10px] font-mono-num text-[#f3dfd5] hover:bg-white/[0.16] cursor-pointer"
            title="Kupljene karte"
          >
            <Layers className="h-3 w-3" />
            {userCaptured.length}
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubView(subView === 'rules' ? 'play' : 'rules')}
          className={`inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border cursor-pointer transition ${
            subView === 'rules'
              ? 'bg-[#e6c387]/25 border-[#e6c387]/55 text-[#fff4d6]'
              : 'bg-white/[0.08] border-white/[0.15] text-[#f3dfd5] hover:bg-white/[0.16]'
          }`}
          title="Pravila igre"
          aria-label="Pravila igre"
        >
          <BookOpen className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          className="inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-white/[0.08] border border-white/[0.15] text-[#f3dfd5] hover:bg-white/[0.16] cursor-pointer"
          title={soundEnabled ? 'Isključi zvuk' : 'Uključi zvuk'}
          aria-label={soundEnabled ? 'Isključi zvuk' : 'Uključi zvuk'}
        >
          {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => onStartMatch({ ...draftRules, playerCount: 2 })}
          className="inline-flex h-7 sm:h-8 items-center gap-1 rounded-full bg-white/[0.14] border border-white/25 px-2.5 sm:px-3 text-[11px] font-semibold text-[#fff6f0] hover:bg-white/[0.22] active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3 w-3" />
          Nova igra
        </button>
      </div>
    </div>
  );

  // Rules & House Rules view
  if (subView === 'rules') {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {renderTopBar()}
        <div className="thin-scroll flex-1 overflow-y-auto px-3.5 py-2.5 space-y-3 text-xs leading-relaxed text-[#f2e2d8]">
          <div className="space-y-1 border-b border-white/10 pb-2.5">
            <h3 className="font-display text-sm font-semibold text-[#fff6f0]">
              Pravila Žandara (Ti protiv Amine)
            </h3>
            <ul className="space-y-0.5 text-[#dcc4b8] list-disc pl-4 text-[11px]">
              <li>As = 1 {draftRules.aceCanBeEleven ? '(ili 11)' : ''}, karte 2–10 vrijede svoj broj.</li>
              <li>Dama kupi Damu, Kralj kupi Kralja, <strong>Žandar (J)</strong> kupi cijeli sto.</li>
              <li>Kupljenje je obavezno (ista karta ili zbir 2+ karata na stolu).</li>
              <li>Zadnji koji kupi uzima ostatak stola na kraju ruke.</li>
              <li>Bodovanje (maks. 5 po ruci): najviše karata (2), najviše trefova (1), Mala 2♣ (1), Velika 10♦ (1).</li>
            </ul>
          </div>

          <div className="space-y-2 border-b border-white/10 pb-2.5">
            <p className="text-[11px] font-semibold text-[#f3cf78]">Postavke i varijacije</p>
            <div className="flex flex-col gap-1">
              {(['reward_only', 'replace', 'reward_and_replace'] as ZandariInitialJackRule[]).map((rk) => (
                <button
                  key={rk}
                  type="button"
                  onClick={() => handleUpdateDraft({ initialJackRule: rk })}
                  className={`rounded-xl px-2.5 py-1.5 text-left text-[11px] border cursor-pointer transition ${
                    draftRules.initialJackRule === rk
                      ? 'bg-white/[0.16] border-[#f3cf78]/65 text-[#fff6e0]'
                      : 'bg-white/[0.04] border-white/10 text-[#d8c0b4]'
                  }`}
                >
                  {JACK_RULE_LABELS[rk]}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px]">As može biti 11</span>
              <button
                type="button"
                onClick={() => handleUpdateDraft({ aceCanBeEleven: !draftRules.aceCanBeEleven })}
                className={`h-7 rounded-full px-3 text-[11px] border cursor-pointer ${
                  draftRules.aceCanBeEleven
                    ? 'bg-white/[0.18] border-[#f3cf78]/65 text-[#fff6e0]'
                    : 'bg-white/[0.06] border-white/15 text-[#d8c0b4]'
                }`}
              >
                {draftRules.aceCanBeEleven ? '1 ili 11' : 'Samo 1'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px]">Cilj meča</span>
              <div className="flex gap-1">
                {([11, 21] as ZandariTargetScore[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleUpdateDraft({ targetScore: t })}
                    className={`h-7 rounded-full px-3 text-[11px] font-mono-num border cursor-pointer ${
                      draftRules.targetScore === t
                        ? 'bg-white/[0.18] border-[#f3cf78]/65 text-[#fff6e0]'
                        : 'bg-white/[0.06] border-white/15 text-[#d8c0b4]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#cdb4a8]">
            Glasovne komande: „Baci sedmicu“, „Odigraj žandara“, „Amina, odigraj ovu kartu“, „Pokaži moguće poteze“, „Koliko imam bodova?“, „Čiji je sada red?“.
          </p>
        </div>
      </div>
    );
  }

  // History & Stats view
  if (subView === 'history') {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {renderTopBar()}
        <div className="thin-scroll flex-1 overflow-y-auto px-3.5 py-2.5 space-y-3">
          <div className="grid grid-cols-3 gap-2 border-b border-white/10 pb-2 text-center">
            <div>
              <p className="font-mono-num text-base font-bold text-[#fff6f0]">{stats.matchesPlayed}</p>
              <p className="text-[10px] text-[#cbb0a5]">Partija</p>
            </div>
            <div>
              <p className="font-mono-num text-base font-bold text-[#a6efc0]">{stats.matchesWon}</p>
              <p className="text-[10px] text-[#cbb0a5]">Pobjeda</p>
            </div>
            <div>
              <p className="font-mono-num text-base font-bold text-[#f5d08a]">{stats.bestScore}</p>
              <p className="text-[10px] text-[#cbb0a5]">Najbolji rez.</p>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#f3dfd5]">Historija mečeva</span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="text-[10px] text-[#f0b4a8] hover:underline cursor-pointer"
              >
                Obriši
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-[#b89f94] text-center py-4">Još nema završenih partija.</p>
          ) : (
            <div className="divide-y divide-white/10">
              {history.map((rec) => (
                <div key={rec.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <p className="font-medium text-[#fff4ec]">
                      {rec.userWon ? 'Pobjeda' : `Pobjednik: ${rec.winnerName}`}
                    </p>
                    <p className="text-[10px] text-[#b89f94] font-mono-num">
                      {DIFFICULTY_LABELS[rec.difficulty]} · cilj {rec.targetScore}
                    </p>
                  </div>
                  <div className="text-right font-mono-num text-[#f5d08a]">
                    {rec.scores.map((s) => s.score).join(' : ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {flyLayer}

      {/* Fills the EXACT SAME bottom/right glass workspace window as UNO */}
      <div className="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
        {renderTopBar()}

        {game.phase === 'IDLE' ? (
          /* Welcome screen mirroring UNO's exact composition (2-player Human vs Amina ONLY) */
          <div className="flex flex-1 flex-col items-center justify-center px-4 py-2 text-center gap-2.5 overflow-y-auto thin-scroll">
            <div className="uno-perspective flex items-center -space-x-3">
              <div className="h-16 w-12 sm:h-24 sm:w-16 -rotate-12 rounded-xl border-2 border-white/95 shadow-xl overflow-hidden">
                <PlayingCardFace card={{ id: '2_clubs', suit: 'clubs', rank: '2' }} compact />
              </div>
              <div className="h-16 w-12 sm:h-24 sm:w-16 -translate-y-1.5 rounded-xl border-2 border-white/95 shadow-xl overflow-hidden z-10">
                <PlayingCardFace card={{ id: 'J_spades', suit: 'spades', rank: 'J' }} compact />
              </div>
              <div className="h-16 w-12 sm:h-24 sm:w-16 rotate-12 rounded-xl border-2 border-white/95 shadow-xl overflow-hidden">
                <PlayingCardFace card={{ id: '10_diamonds', suit: 'diamonds', rank: '10' }} compact />
              </div>
            </div>

            <div>
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#fff6f0]">
                Igraj Žandare sa Aminom
              </h3>
              <p className="mt-0.5 max-w-xs text-[11px] sm:text-xs text-[#cbb0a5]">
                Igraj dodirom ili reci &ldquo;Baci sedmicu&rdquo;, &ldquo;Odigraj žandara&rdquo;, &ldquo;Kupi karte&rdquo;.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onStartMatch({ ...draftRules, playerCount: 2 })}
              className="glass-pill-btn inline-flex h-10 items-center gap-2 rounded-full px-6 text-xs sm:text-sm font-semibold text-[#fff6f0] transition active:scale-[0.97] cursor-pointer"
            >
              Pokreni partiju
            </button>

            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
              {(['easy', 'medium', 'hard'] as ZandariDifficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleUpdateDraft({ difficulty: d })}
                  className={`h-7 rounded-full px-2.5 text-[10px] font-medium border cursor-pointer transition ${
                    draftRules.difficulty === d
                      ? 'bg-white/[0.18] border-[#f3cf78]/65 text-[#fff6e0]'
                      : 'bg-white/[0.06] border-white/12 text-[#cbb0a5]'
                  }`}
                >
                  {DIFFICULTY_LABELS[d]}
                </button>
              ))}
              <span className="text-white/20 text-[10px]">·</span>
              {([11, 21] as ZandariTargetScore[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleUpdateDraft({ targetScore: t })}
                  className={`h-7 rounded-full px-2.5 text-[10px] font-mono-num border cursor-pointer transition ${
                    draftRules.targetScore === t
                      ? 'bg-white/[0.18] border-[#f3cf78]/65 text-[#fff6e0]'
                      : 'bg-white/[0.06] border-white/12 text-[#cbb0a5]'
                  }`}
                >
                  {t}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSubView('history')}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-white/[0.06] border border-white/12 px-2.5 text-[10px] text-[#e8d2c6] cursor-pointer"
              >
                <History className="h-3 w-3" />
                Rezultati
              </button>
            </div>
          </div>
        ) : (
          /* Active Game Window — exact UNO spacing, margins & card proportions */
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-1 px-2.5 pt-1.5 pb-2 sm:px-3.5 sm:pt-2 sm:pb-3">
            {/* Center Arena */}
            <div
              ref={tableArenaRef}
              className="uno-perspective relative flex min-h-0 flex-1 items-center justify-between gap-2 sm:gap-4 rounded-2xl bg-black/25 border border-white/[0.08] px-2.5 py-1.5 overflow-hidden"
            >
              {game.phase === 'CUT' ? (
                <div className="flex w-full items-center justify-center gap-4 sm:gap-6">
                  <div className={`relative shrink-0 rounded-xl sm:rounded-2xl ${tableCardSize}`}>
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute -left-1 -top-1 rounded-xl sm:rounded-2xl border border-white/35 bg-[#20090e] ${tableCardSize}`}
                    />
                    <PlayingCardBack />
                  </div>
                  <div className="flex flex-col items-start gap-2 max-w-[200px]">
                    <p className="font-display text-xs sm:text-sm font-semibold text-[#fff6f0]">
                      {game.players[game.cutterIndex]?.isHuman
                        ? 'Presijeci špil za početak'
                        : 'Amina siječe špil...'}
                    </p>
                    {game.players[game.cutterIndex]?.isHuman && (
                      <>
                        <input
                          type="range"
                          min={20}
                          max={80}
                          value={Math.round(cutFraction * 100)}
                          onChange={(e) => setCutFraction(Number(e.target.value) / 100)}
                          className="w-full accent-[#f3cf78] cursor-pointer"
                          aria-label="Mjesto sječenja"
                        />
                        <button
                          type="button"
                          onClick={() => onCutDeck(cutFraction)}
                          className="glass-pill-btn inline-flex h-8 items-center rounded-full px-4 text-[11px] font-semibold text-[#fff6f0] cursor-pointer"
                        >
                          Presijeci i podijeli
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : game.phase === 'MATCH_OVER' ? (
                <div className="flex w-full items-center justify-center gap-3 py-1">
                  <Trophy className="h-7 w-7 sm:h-9 sm:w-9 text-[#f5c879] shrink-0" />
                  <div className="text-left">
                    <p className="font-display text-sm sm:text-base font-semibold text-[#fff6f0]">
                      {game.winnerKey === 'user' ? 'Pobijedio si!' : 'Amina je pobijedila!'}
                    </p>
                    <p className="text-[11px] text-[#cbb0a5] font-mono-num">
                      Rezultat {userScore} : {aminaScore}
                    </p>
                    <div className="mt-1 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onStartMatch({ ...game.rules, playerCount: 2 })}
                        className="glass-pill-btn inline-flex h-8 items-center rounded-full px-4 text-xs font-semibold text-[#fff6f0] cursor-pointer"
                      >
                        Igraj ponovo
                      </button>
                      <button
                        type="button"
                        onClick={onResetToMenu}
                        className="inline-flex h-8 items-center rounded-full bg-white/[0.1] border border-white/20 px-3 text-xs text-[#f3dfd5] cursor-pointer"
                      >
                        Meni
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Table cards at EXACT UNO card size (safely centered + horizontally scrollable without left-clip) */}
                  <div className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto py-1 px-0.5">
                    <div className="mx-auto flex w-max min-w-full items-center justify-center gap-1.5 sm:gap-2">
                      {game.table.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/20 px-4 py-5 text-[11px] text-[#cbb0a5]">
                          Sto je prazan
                        </div>
                      ) : (
                        game.table.map((tc) => {
                          const isHighlighted =
                            Boolean(selectedHandCard) &&
                            (selectedHandCard?.rank === 'J' || capturableTableIds.has(tc.id));
                          const isPicked = selectedTableIds.includes(tc.id);
                          const isHiddenInFlight = pendingTableCardIds.has(tc.id);
                          return (
                            <button
                              key={tc.id}
                              ref={(el) => {
                                if (el) tableCardRefs.current.set(tc.id, el);
                                else tableCardRefs.current.delete(tc.id);
                              }}
                              type="button"
                              onClick={() => handleTapTableCard(tc)}
                              className={`relative shrink-0 rounded-xl sm:rounded-2xl transition-[transform,opacity] duration-150 cursor-pointer ${tableCardSize} ${
                                isHiddenInFlight ? 'opacity-0 pointer-events-none' : 'opacity-100'
                              } ${
                                isPicked
                                  ? '-translate-y-1.5 ring-2 ring-[#f5c84c] shadow-[0_10px_20px_rgba(245,200,76,0.45)]'
                                  : isHighlighted
                                    ? 'ring-2 ring-[#6ee7b7]/85 hover:-translate-y-1'
                                    : 'hover:-translate-y-0.5'
                              }`}
                              aria-label={formatZandariCardBs(tc)}
                            >
                              <PlayingCardFace card={tc} />
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Side status & compact action column */}
                  <div className="flex shrink-0 flex-col items-start justify-center gap-1 min-w-[74px] max-w-[96px] border-l border-white/[0.08] pl-2">
                    <span className="font-mono-num text-[10px] text-[#cbb0a5] whitespace-nowrap">
                      Špil: {game.deck.length}
                    </span>
                    <span
                      className={`text-[11px] sm:text-xs whitespace-nowrap ${
                        isHumanTurn ? 'text-[#f4c6a9] font-semibold' : 'text-[#cbb0a5]'
                      }`}
                    >
                      {isHumanTurn ? 'Tvoj red' : 'Amina igra...'}
                    </span>

                    {selectedHandCard ? (
                      <div className="flex flex-col gap-1 mt-0.5 w-full">
                        <button
                          type="button"
                          disabled={!canConfirmSelectedCard}
                          onClick={handleConfirmMove}
                          className={`inline-flex h-7 items-center justify-center gap-1 rounded-full px-2.5 text-[10px] font-semibold cursor-pointer ${
                            canConfirmSelectedCard
                              ? 'bg-[#e6b64c] text-[#1d1404]'
                              : 'bg-white/10 text-white/40 cursor-not-allowed'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                          {selectedCombos.length > 0 ? 'Kupi' : 'Potvrdi'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCard(null);
                            setSelectedTableIds([]);
                          }}
                          className="inline-flex h-6 items-center justify-center gap-0.5 rounded-full bg-white/[0.1] px-2 text-[10px] text-[#f3dfd5] cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                          Otkaži
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowMovesHint((v) => !v)}
                        className="mt-0.5 h-6 rounded-full border border-white/20 bg-white/[0.08] px-2 text-[10px] text-[#f3dfd5] hover:bg-white/[0.16] cursor-pointer whitespace-nowrap"
                      >
                        {showMovesHint ? 'Sakrij' : 'Potezi'}
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* Hand Over Overlay inside arena */}
              {game.phase === 'HAND_OVER' && game.handSummary && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#180a0d]/95 backdrop-blur-md p-2.5 text-center">
                  <p className="font-display text-xs sm:text-sm font-semibold text-[#fff6f0]">
                    Kraj ruke {game.handSummary.handNumber} · Rezultat {userScore} : {aminaScore}
                  </p>
                  <p className="text-[10px] text-[#d6bab0] max-w-sm">
                    {game.handSummary.categories
                      .map((c) => `${c.label}: ${c.winnerLabel}${c.points > 0 ? ` (+${c.points})` : ''}`)
                      .join(' · ')}
                  </p>
                  <button
                    type="button"
                    onClick={onNextHand}
                    className="mt-1 glass-pill-btn inline-flex h-8 items-center rounded-full px-5 text-xs font-semibold text-[#fff6f0] cursor-pointer"
                  >
                    Sljedeća ruka
                  </button>
                </div>
              )}

              {/* Ambiguous Combination / Voice Confirmation Bar */}
              {((isHumanTurn && selectedHandCard && selectedCombos.length > 1 && selectedHandCard.rank !== 'J') ||
                (game.pendingVoiceConfirm && isHumanTurn)) && (
                <div className="absolute bottom-1 left-2 right-2 z-20 flex items-center gap-1.5 overflow-x-auto rounded-xl bg-[#180a0d]/90 border border-[#f3cf78]/45 px-2 py-1">
                  <span className="shrink-0 text-[10px] text-[#f3cf78]">Izaberi:</span>
                  {game.pendingVoiceConfirm ? (
                    <>
                      {game.pendingVoiceConfirm.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            snapshotTableBeforePlay();
                            onPlayMove(game.pendingVoiceConfirm!.cardId, opt.tableIds, game.moveSequence);
                          }}
                          className="shrink-0 rounded-full bg-[#e6b64c] px-2.5 py-0.5 text-[10px] font-semibold text-[#1d1404] cursor-pointer"
                        >
                          {opt.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={onDismissVoiceConfirm}
                        className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-[#f3dfd5] cursor-pointer"
                      >
                        Otkaži
                      </button>
                    </>
                  ) : (
                    selectedCombos.map((combo) => {
                      const ids = combo.map((c) => c.id);
                      const isActive =
                        ids.length === selectedTableIds.length &&
                        ids.every((id) => selectedTableIds.includes(id));
                      return (
                        <button
                          key={ids.join('|')}
                          type="button"
                          onClick={() => setSelectedTableIds(ids)}
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-mono-num border cursor-pointer ${
                            isActive
                              ? 'bg-[#e6b64c] border-[#f3cf78] text-[#1d1404] font-semibold'
                              : 'bg-white/10 border-white/20 text-[#fff4ec]'
                          }`}
                        >
                          {combo.map(formatZandariCardShort).join(' + ')}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Compact 1-line action message */}
            <p className="shrink-0 truncate px-1 text-[11px] text-[#d6bab0]" title={bannerMsg || game.lastAction}>
              {bannerMsg
                ? bannerMsg
                : showMovesHint && isHumanTurn
                  ? captureMap.size === 0
                    ? 'Nema validnih kupljenja — spusti bilo koju kartu na sto.'
                    : Array.from(captureMap.entries())
                        .map(([cId, combos]) => {
                          const c = humanPlayer?.hand.find((x) => x.id === cId);
                          return c
                            ? `${formatZandariCardShort(c)} → ${combos
                                .slice(0, 2)
                                .map((cb) => cb.map(formatZandariCardShort).join('+'))
                                .join(' ili ')}`
                            : '';
                        })
                        .filter(Boolean)
                        .join(' · ')
                  : game.lastAction}
            </p>

            {/* Player Hand — centered without left-clip when scrolling horizontally */}
            <div
              ref={playerHandRef}
              className="no-scrollbar uno-perspective flex shrink-0 overflow-x-auto px-1.5 pt-2.5 pb-1"
            >
              <div className="mx-auto flex w-max min-w-full items-end justify-center gap-1.5 sm:gap-2">
                {(humanPlayer?.hand ?? []).map((card, idx) => {
                  const isSelected = game.selectedCardId === card.id;
                  const canCapture = captureMap.has(card.id);
                  const blockedByMandatory = isHumanTurn && mustCaptureAny && !canCapture;
                  return (
                    <button
                      key={`${card.id}-${dealGen}`}
                      ref={(el) => {
                        if (el) handCardRefs.current.set(card.id, el);
                        else handCardRefs.current.delete(card.id);
                      }}
                      type="button"
                      onPointerDown={(e) => {
                        prevHandRectsRef.current.set(
                          card.id,
                          toRectBox(e.currentTarget.getBoundingClientRect()),
                        );
                      }}
                      onClick={(e) => handleTapHandCard(card, e.currentTarget)}
                      aria-label={formatZandariCardBs(card)}
                      style={{
                        animationDelay: dealGen > 0 ? `${Math.min(idx * 24, 180)}ms` : undefined,
                      }}
                      className={`uno-card-3d relative shrink-0 rounded-xl sm:rounded-2xl transition-transform duration-150 ${handCardSize} ${
                        dealGen > 0 ? 'animate-uno-deal' : ''
                      } ${
                        isSelected
                          ? 'cursor-pointer -translate-y-2.5 ring-2 ring-[#f5c84c] z-10'
                          : canCapture
                            ? 'cursor-pointer -translate-y-1.5 ring-2 ring-[#fff1e6]/90 hover:-translate-y-2.5 active:scale-95'
                            : blockedByMandatory
                              ? 'opacity-55 cursor-not-allowed'
                              : isHumanTurn
                                ? 'cursor-pointer hover:-translate-y-2 active:scale-95'
                                : 'opacity-70 cursor-not-allowed'
                      }`}
                    >
                      <div className="uno-card-face absolute inset-0 rounded-[inherit]">
                        <PlayingCardFace card={card} />
                      </div>
                      <div className="uno-card-back absolute inset-0 rounded-[inherit]">
                        <PlayingCardBack />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Captured Pile Modal */}
        {showCapturedModal && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-3">
            <div className="flex max-h-[90%] w-full max-w-sm flex-col rounded-2xl border border-white/20 bg-[#1a0b0e] overflow-hidden shadow-2xl">
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
                <h3 className="font-display text-xs sm:text-sm font-semibold text-[#fff6f0]">
                  Kupljene karte · Ti {userCaptured.length} / Amina {aminaCaptured.length}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCapturedModal(false)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-[#fff6f0] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="thin-scroll flex-1 overflow-y-auto p-3">
                <p className="text-[11px] text-[#cbb0a5] mb-2">
                  Trefovi (♣): {userClubs} · Mala 2♣: {userHasMala ? 'Da' : 'Ne'} · Velika 10♦:{' '}
                  {userHasVelika ? 'Da' : 'Ne'}
                </p>
                {userCaptured.length === 0 ? (
                  <p className="text-xs text-[#9c8277] text-center py-4">Još nisi pokupio karte.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {userCaptured.map((c) => (
                      <div key={c.id} className="h-14 w-10 rounded-md">
                        <PlayingCardFace card={c} compact />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
});
