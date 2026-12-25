import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Ban, RefreshCw, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import {
  UNO_COLOR_NAMES_BS,
  canPlayCard,
  formatUnoCardBs,
  getTopCard,
} from '../shared/unoGame';
import type { UnoCard, UnoColor, UnoGameState } from '../shared/unoGame';

interface UnoGamePanelProps {
  game: UnoGameState;
  onClose: () => void;
  onStartGame: () => void;
  onPlayCard: (cardId: string) => void;
  onChooseWildColor: (color: UnoColor) => void;
  onDrawCard: () => void;
  onPassTurn: () => void;
  onCallUno: () => void;
}

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface FlyingCardAnim {
  key: string;
  card: UnoCard | null;
  revealDiscardId?: string;
  revealHandCardIds?: string[];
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

const COLOR_STYLES: Record<
  UnoColor,
  { bg: string; ring: string; dot: string; text: string }
> = {
  red: {
    bg: 'bg-gradient-to-br from-[#e23b49] via-[#c72332] to-[#8b1320]',
    ring: 'ring-[#f87171]/75',
    dot: 'bg-[#ef4444]',
    text: 'text-[#b91c1c]',
  },
  yellow: {
    bg: 'bg-gradient-to-br from-[#f6c72b] via-[#e3ab12] to-[#b57c06]',
    ring: 'ring-[#facc15]/80',
    dot: 'bg-[#eab308]',
    text: 'text-[#a16207]',
  },
  green: {
    bg: 'bg-gradient-to-br from-[#27b55e] via-[#1b934a] to-[#0f6430]',
    ring: 'ring-[#4ade80]/75',
    dot: 'bg-[#22c55e]',
    text: 'text-[#15803d]',
  },
  blue: {
    bg: 'bg-gradient-to-br from-[#2a81ec] via-[#1c62c2] to-[#113f88]',
    ring: 'ring-[#60a5fa]/80',
    dot: 'bg-[#3b82f6]',
    text: 'text-[#1d4ed8]',
  },
};

function renderCardSymbol(value: UnoCard['value']) {
  const iconCls = 'h-5 w-5 min-[400px]:h-6 min-[400px]:w-6 sm:h-8 sm:w-8 lg:h-9 lg:w-9';
  switch (value) {
    case 'skip':
      return <Ban className={iconCls} strokeWidth={2.7} />;
    case 'reverse':
      return <RefreshCw className={iconCls} strokeWidth={2.7} />;
    case 'draw2':
      return (
        <span className="text-lg min-[400px]:text-xl sm:text-2xl lg:text-3xl font-black tracking-tight">
          +2
        </span>
      );
    case 'wild':
      return <Sparkles className={iconCls} strokeWidth={2.3} />;
    case 'wild4':
      return (
        <span className="text-lg min-[400px]:text-xl sm:text-2xl lg:text-3xl font-black tracking-tight">
          +4
        </span>
      );
    default:
      return (
        <span className="text-xl min-[400px]:text-2xl sm:text-3xl lg:text-4xl font-black leading-none tracking-tight">
          {value}
        </span>
      );
  }
}

function renderCornerLabel(value: UnoCard['value']): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
    default:
      return value;
  }
}

function stableAngleFromId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return (Math.abs(h) % 9) - 4;
}

const UnoCardBackFace = memo(function UnoCardBackFace() {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[inherit] border-2 sm:border-[3px] border-white/95 bg-gradient-to-br from-[#2d0c13] via-[#19070b] to-[#3a1019] shadow-[0_8px_18px_rgba(0,0,0,0.48)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-1 rounded-lg border border-[#f2c4ab]/25 bg-[radial-gradient(circle_at_30%_20%,rgba(235,96,74,0.22),transparent_65%)]"
      />
      <div className="relative flex h-[64%] w-[82%] items-center justify-center rounded-full bg-gradient-to-br from-[#d93644] to-[#8c1520] border border-[#fbd38d]/85 -rotate-12 shadow-inner">
        <span className="font-display text-sm min-[400px]:text-base sm:text-xl lg:text-2xl font-black tracking-tight text-[#fff5e6] drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
          UNO
        </span>
      </div>
    </div>
  );
});

const UnoCardFrontFace = memo(function UnoCardFrontFace({ card }: { card: UnoCard }) {
  const isWild = card.color === 'wild';
  const colorStyle = isWild ? null : COLOR_STYLES[card.color as UnoColor];

  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[inherit] border-2 sm:border-[3px] border-white/95 shadow-[0_8px_20px_rgba(0,0,0,0.46)] select-none ${
        isWild ? 'bg-gradient-to-br from-[#241319] via-[#140a0d] to-[#311a22]' : colorStyle!.bg
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.08] to-white/[0.24]"
      />

      {isWild ? (
        <div className="relative flex h-[68%] w-[82%] items-center justify-center overflow-hidden rounded-full border-2 border-white/85 -rotate-12 shadow-inner">
          <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
            <div className="bg-[#dc2626]" />
            <div className="bg-[#eab308]" />
            <div className="bg-[#2563eb]" />
            <div className="bg-[#16a34a]" />
          </div>
          <span className="relative z-10 rotate-12 text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            {renderCardSymbol(card.value)}
          </span>
        </div>
      ) : (
        <div className="flex h-[68%] w-[82%] items-center justify-center rounded-full bg-white/95 -rotate-12 shadow-[inset_0_2px_5px_rgba(0,0,0,0.2)]">
          <span className={`rotate-12 ${colorStyle!.text}`}>
            {renderCardSymbol(card.value)}
          </span>
        </div>
      )}

      <span className="pointer-events-none absolute left-1 sm:left-1.5 top-0.5 text-[10px] sm:text-xs font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
        {renderCornerLabel(card.value)}
      </span>
      <span className="pointer-events-none absolute right-1 sm:right-1.5 bottom-0.5 text-[10px] sm:text-xs font-black text-white rotate-180 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
        {renderCornerLabel(card.value)}
      </span>
    </div>
  );
});

function toRectBox(r: DOMRect): RectBox {
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function clampRectToContainer(r: RectBox, container: DOMRect | null): RectBox {
  if (!container) return r;
  const minLeft = container.left + 4;
  const maxLeft = Math.max(minLeft, container.right - r.width - 4);
  return {
    ...r,
    left: Math.max(minLeft, Math.min(maxLeft, r.left)),
  };
}

export const UnoGamePanel = memo(function UnoGamePanel({
  game,
  onClose,
  onStartGame,
  onPlayCard,
  onChooseWildColor,
  onDrawCard,
  onPassTurn,
  onCallUno,
}: UnoGamePanelProps) {
  const [flyingAnims, setFlyingAnims] = useState<FlyingCardAnim[]>([]);
  const [pendingDiscardRevealId, setPendingDiscardRevealId] = useState<string | null>(null);
  const [hiddenDrawnCardIds, setHiddenDrawnCardIds] = useState<Set<string>>(() => new Set());
  const [dealGen, setDealGen] = useState(0);

  const drawPileRef = useRef<HTMLButtonElement | null>(null);
  const discardPileRef = useRef<HTMLDivElement | null>(null);
  const aminaHandRef = useRef<HTMLDivElement | null>(null);
  const playerHandRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const capturedRectsRef = useRef<Map<string, RectBox>>(new Map());
  const prevGameRef = useRef<UnoGameState | null>(null);
  const animTimersRef = useRef<Map<string, number>>(new Map());
  const seqRef = useRef(0);

  const clearAllAnimTimers = useCallback(() => {
    for (const tid of animTimersRef.current.values()) {
      window.clearTimeout(tid);
    }
    animTimersRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      clearAllAnimTimers();
    };
  }, [clearAllAnimTimers]);

  const setCardRef = (id: string, el: HTMLButtonElement | null) => {
    if (el) cardRefs.current.set(id, el);
    else cardRefs.current.delete(id);
  };

  const completeAnim = useCallback((anim: FlyingCardAnim) => {
    const tid = animTimersRef.current.get(anim.key);
    if (tid !== undefined) {
      window.clearTimeout(tid);
      animTimersRef.current.delete(anim.key);
    }
    if (anim.revealDiscardId) {
      const revId = anim.revealDiscardId;
      setPendingDiscardRevealId((curr) => (curr === revId ? null : curr));
    }
    if (anim.revealHandCardIds && anim.revealHandCardIds.length > 0) {
      const ids = anim.revealHandCardIds;
      setHiddenDrawnCardIds((curr) => {
        if (curr.size === 0) return curr;
        const next = new Set(curr);
        for (const id of ids) next.delete(id);
        return next;
      });
    }
    setFlyingAnims((curr) => curr.filter((a) => a.key !== anim.key));
  }, []);

  const launchAnim = useCallback(
    (anim: FlyingCardAnim) => {
      setFlyingAnims((curr) => [...curr.slice(-6), anim]);
      const tid = window.setTimeout(() => {
        completeAnim(anim);
      }, anim.durationMs + anim.delayMs + 45);
      animTimersRef.current.set(anim.key, tid);
    },
    [completeAnim],
  );

  useEffect(() => {
    const prev = prevGameRef.current;
    prevGameRef.current = game;

    if (!game.started) {
      clearAllAnimTimers();
      setFlyingAnims([]);
      setPendingDiscardRevealId(null);
      setHiddenDrawnCardIds(new Set());
      return;
    }

    // Only play deal animation when transitioning into a fresh deal (never when remounting mid-game!)
    const isFreshDeal =
      prev !== null &&
      (!prev.started || prev.discard[0]?.id !== game.discard[0]?.id) &&
      game.discard.length === 1 &&
      game.playerHand.length === 7;

    if (isFreshDeal) {
      clearAllAnimTimers();
      setFlyingAnims([]);
      setPendingDiscardRevealId(null);
      setHiddenDrawnCardIds(new Set());
      setDealGen((g) => g + 1);
      return;
    }

    if (!prev || !prev.started) return;

    const discardEl = discardPileRef.current;
    const drawEl = drawPileRef.current;
    const aminaEl = aminaHandRef.current;
    const handEl = playerHandRef.current;
    const handContainerRect = handEl ? handEl.getBoundingClientRect() : null;

    // 1. Card played onto discard pile (by Player or Amina)
    if (game.discard.length > prev.discard.length) {
      const playedCard = game.discard[game.discard.length - 1];
      const wasInPlayerHand = prev.playerHand.some((c) => c.id === playedCard.id);
      const wasInAminaHand = prev.aminaHand.some((c) => c.id === playedCard.id);

      if (discardEl && (wasInPlayerHand || wasInAminaHand)) {
        const targetRect = toRectBox(discardEl.getBoundingClientRect());
        let sourceRect: RectBox | null = null;

        if (wasInPlayerHand) {
          const cached =
            capturedRectsRef.current.get(playedCard.id) ??
            (cardRefs.current.get(playedCard.id)
              ? toRectBox(cardRefs.current.get(playedCard.id)!.getBoundingClientRect())
              : null);
          sourceRect = cached
            ? clampRectToContainer(cached, handContainerRect)
            : handContainerRect
              ? {
                  left: handContainerRect.left + handContainerRect.width / 2 - targetRect.width / 2,
                  top: handContainerRect.top + 8,
                  width: targetRect.width,
                  height: targetRect.height,
                }
              : null;
          capturedRectsRef.current.delete(playedCard.id);
        } else if (aminaEl) {
          const ar = aminaEl.getBoundingClientRect();
          sourceRect = {
            left: ar.left + ar.width * 0.25,
            top: ar.top,
            width: targetRect.width * 0.72,
            height: targetRect.height * 0.72,
          };
        }

        if (sourceRect) {
          const durationMs = wasInAminaHand ? 275 : 230;
          const animKey = `play-${playedCard.id}-${++seqRef.current}`;
          setPendingDiscardRevealId(playedCard.id);
          launchAnim({
            key: animKey,
            card: playedCard,
            revealDiscardId: playedCard.id,
            sourceRect,
            targetRect,
            durationMs,
            delayMs: 0,
            startYDeg: wasInAminaHand ? 165 : 0,
            midYDeg: wasInAminaHand ? 45 : 10,
            endYDeg: 0,
            startRotDeg: wasInAminaHand ? -14 : -8,
            midRotDeg: wasInAminaHand ? 4 : 3,
            endRotDeg: stableAngleFromId(playedCard.id),
          });
        }
      }
      return;
    }

    // 2. Player drew card(s) — supports 1, +2, and +4 smoothly without double rendering!
    if (game.playerHand.length > prev.playerHand.length && drawEl && handEl) {
      const prevIds = new Set(prev.playerHand.map((p) => p.id));
      const addedList = game.playerHand.filter((c) => !prevIds.has(c.id));
      if (addedList.length > 0) {
        const sourceRect = toRectBox(drawEl.getBoundingClientRect());
        const hr = handEl.getBoundingClientRect();
        const cardW = sourceRect.width;
        const cardH = sourceRect.height;

        setHiddenDrawnCardIds((curr) => {
          const next = new Set(curr);
          for (const c of addedList) next.add(c.id);
          return next;
        });

        addedList.slice(0, 4).forEach((added, idx) => {
          const domRect = cardRefs.current.get(added.id)?.getBoundingClientRect();
          const targetRect: RectBox = domRect
            ? clampRectToContainer(toRectBox(domRect), hr)
            : {
                left: Math.min(hr.right - cardW - 10, hr.left + Math.max(10, hr.width * 0.52 + idx * 14)),
                top: hr.top + 8,
                width: cardW,
                height: cardH,
              };
          const animKey = `pdraw-${added.id}-${++seqRef.current}`;
          launchAnim({
            key: animKey,
            card: added,
            revealHandCardIds: idx === Math.min(addedList.length, 4) - 1 ? addedList.map((c) => c.id) : [added.id],
            sourceRect,
            targetRect,
            durationMs: 245,
            delayMs: idx * 55,
            startYDeg: 165,
            midYDeg: 45,
            endYDeg: 0,
            startRotDeg: -12,
            midRotDeg: 4,
            endRotDeg: 1,
          });
        });
      }
      return;
    }

    // 3. Amina drew card(s)
    if (game.aminaHand.length > prev.aminaHand.length && drawEl && aminaEl) {
      const count = Math.min(4, game.aminaHand.length - prev.aminaHand.length);
      const sourceRect = toRectBox(drawEl.getBoundingClientRect());
      const ar = aminaEl.getBoundingClientRect();
      const targetRect: RectBox = {
        left: ar.left + 8,
        top: ar.top,
        width: 34,
        height: 48,
      };
      for (let i = 0; i < count; i++) {
        const animKey = `adraw-${++seqRef.current}`;
        launchAnim({
          key: animKey,
          card: null,
          sourceRect,
          targetRect,
          durationMs: 215,
          delayMs: i * 50,
          startYDeg: 180,
          midYDeg: 150,
          endYDeg: 180,
          startRotDeg: -10,
          midRotDeg: 4,
          endRotDeg: 6,
        });
      }
    }
  }, [game, clearAllAnimTimers, launchAnim]);

  const topCard = getTopCard(game);
  const displayedTopCard =
    pendingDiscardRevealId && game.discard.length >= 2 && topCard?.id === pendingDiscardRevealId
      ? game.discard[game.discard.length - 2]
      : topCard;

  const canCallUnoNow =
    game.started && !game.winner && game.playerHand.length <= 2 && !game.playerCalledUno;

  // Responsive card dimensions: identical on standard phones/tablets, adapts cleanly on ultra-short landscape phones
  const tableCardSize =
    'h-[76px] w-[54px] min-[400px]:h-[86px] min-[400px]:w-[62px] sm:h-[126px] sm:w-[90px] lg:h-[154px] lg:w-[110px] [@media(max-height:520px)]:!h-[66px] [@media(max-height:520px)]:!w-[48px]';
  const handCardSize =
    'h-[76px] w-[54px] min-[400px]:h-[84px] min-[400px]:w-[60px] sm:h-[120px] sm:w-[86px] lg:h-[144px] lg:w-[102px] [@media(max-height:520px)]:!h-[66px] [@media(max-height:520px)]:!w-[48px]';

  // Portal flying layer directly onto document.body so backdrop-filter on glass-panel never offsets fixed coordinates!
  const flyLayer =
    flyingAnims.length > 0 && typeof document !== 'undefined'
      ? createPortal(
          <div className="uno-perspective pointer-events-none fixed inset-0 z-[90]" aria-hidden="true">
            {flyingAnims.map((anim) => {
              const dx = Math.round(anim.sourceRect.left - anim.targetRect.left);
              const dy = Math.round(anim.sourceRect.top - anim.targetRect.top);
              const mx = Math.round(dx * 0.45);
              const my = Math.round(dy * 0.45 - 18);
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
                    onAnimationEnd={() => completeAnim(anim)}
                    className="uno-card-3d animate-uno-fly relative h-full w-full rounded-xl sm:rounded-2xl"
                    style={
                      {
                        animationDelay: anim.delayMs > 0 ? `${anim.delayMs}ms` : undefined,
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
                      } as React.CSSProperties
                    }
                  >
                    {anim.card && (
                      <div className="uno-card-face absolute inset-0 rounded-[inherit]">
                        <UnoCardFrontFace card={anim.card} />
                      </div>
                    )}
                    <div
                      className={`${
                        anim.card ? 'uno-card-back' : 'uno-card-face'
                      } absolute inset-0 rounded-[inherit]`}
                    >
                      <UnoCardBackFace />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {flyLayer}

      {/* Fills the ENTIRE bottom/right SecretaryWorkspace glass window */}
      <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
        {/* Top UNO Bar inside the bottom window: Nazad + Amina count + Nova igra */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.1] bg-black/20 px-2.5 py-1.5 sm:px-3.5 sm:py-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-7 sm:h-8 items-center gap-1 rounded-full bg-white/[0.1] border border-white/[0.18] px-2.5 text-[11px] font-medium text-[#fff6f0] hover:bg-white/[0.18] active:scale-95 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Nazad
            </button>

            {game.started && (
              <div ref={aminaHandRef} className="flex items-center gap-1.5 min-w-0 pl-0.5">
                <div className="hidden min-[380px]:flex -space-x-1.5 shrink-0">
                  {Array.from({ length: Math.min(game.aminaHand.length, 4) }).map((_, i) => (
                    <div
                      key={i}
                      className="h-5 w-3.5 rounded-[3px] border border-white/75 bg-gradient-to-br from-[#5a1622] to-[#1b070c]"
                    />
                  ))}
                </div>
                <span className="text-[11px] text-[#f3dfd5] truncate">
                  Amina: <strong className="font-mono-num">{game.aminaHand.length}</strong>
                  <span className="text-[#b6988c] ml-1.5 font-mono-num">
                    ({game.playerScore}:{game.aminaScore})
                  </span>
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onStartGame}
            className="inline-flex h-7 sm:h-8 items-center gap-1 rounded-full bg-white/[0.14] border border-white/25 px-3 text-[11px] font-semibold text-[#fff6f0] hover:bg-white/[0.22] active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            Nova igra
          </button>
        </div>

        {!game.started ? (
          <div className="flex flex-1 flex-col items-center justify-center px-4 py-3 text-center gap-3">
            <div className="uno-perspective flex items-center -space-x-3">
              <div className="h-16 w-12 sm:h-24 sm:w-16 -rotate-12 rounded-xl border-2 border-white/95 bg-gradient-to-br from-[#e23b49] to-[#8b1320] shadow-xl flex items-center justify-center font-black text-white text-xl sm:text-3xl">
                U
              </div>
              <div className="h-16 w-12 sm:h-24 sm:w-16 -translate-y-1.5 rounded-xl border-2 border-white/95 bg-gradient-to-br from-[#f6c72b] to-[#b57c06] shadow-xl flex items-center justify-center font-black text-white text-xl sm:text-3xl z-10">
                N
              </div>
              <div className="h-16 w-12 sm:h-24 sm:w-16 rotate-12 rounded-xl border-2 border-white/95 bg-gradient-to-br from-[#2a81ec] to-[#113f88] shadow-xl flex items-center justify-center font-black text-white text-xl sm:text-3xl">
                O
              </div>
            </div>
            <div>
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#fff6f0]">
                Igraj UNO sa Aminom
              </h3>
              <p className="mt-0.5 max-w-xs text-[11px] sm:text-xs text-[#cbb0a5]">
                Igraj dodirom ili reci &ldquo;Crvena sedmica&rdquo;, &ldquo;Vuci kartu&rdquo;, &ldquo;UNO!&rdquo;.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartGame}
              className="glass-pill-btn inline-flex h-10 items-center gap-2 rounded-full px-6 text-xs sm:text-sm font-semibold text-[#fff6f0] transition active:scale-[0.97] cursor-pointer"
            >
              Pokreni partiju
            </button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-1 px-2.5 pt-1.5 pb-2 sm:px-3.5 sm:pt-2 sm:pb-3">
            {/* Center Arena: Draw Pile + Discard Pile + Color indicator */}
            <div className="uno-perspective relative flex min-h-0 flex-1 items-center justify-center gap-3 sm:gap-6 rounded-2xl bg-black/25 border border-white/[0.08] px-2.5 py-1.5">
              {game.winner ? (
                <div className="flex items-center gap-3 py-1">
                  <Trophy className="h-7 w-7 sm:h-9 sm:w-9 text-[#f5c879] shrink-0" />
                  <div className="text-left">
                    <p className="font-display text-sm sm:text-base font-semibold text-[#fff6f0]">
                      {game.winner === 'player' ? 'Pobijedio si!' : 'Amina je pobijedila!'}
                    </p>
                    <button
                      type="button"
                      onClick={onStartGame}
                      className="mt-1 glass-pill-btn inline-flex h-8 items-center rounded-full px-4 text-xs font-semibold text-[#fff6f0] cursor-pointer"
                    >
                      Igraj ponovo
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Draw Pile */}
                  <div className="relative shrink-0">
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute -left-1 -top-1 rounded-xl sm:rounded-2xl border border-white/35 bg-[#20090e] ${tableCardSize}`}
                    />
                    <button
                      ref={drawPileRef}
                      type="button"
                      onClick={onDrawCard}
                      disabled={game.turn !== 'player' || game.awaitingWildColor}
                      className={`relative rounded-xl sm:rounded-2xl transition-transform duration-150 hover:-translate-y-1 active:scale-95 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer ${tableCardSize}`}
                      aria-label="Vuci kartu iz špila"
                    >
                      <UnoCardBackFace />
                      <span className="pointer-events-none absolute bottom-1 right-1 rounded-full bg-black/65 px-1.5 py-0.5 font-mono-num text-[9px] font-semibold text-[#f8dccb]">
                        {game.deck.length}
                      </span>
                    </button>
                  </div>

                  {/* Active Discard Card */}
                  <div
                    ref={discardPileRef}
                    className={`uno-perspective relative shrink-0 rounded-xl sm:rounded-2xl p-1 ring-2 shadow-xl ${COLOR_STYLES[game.currentColor].ring}`}
                  >
                    {displayedTopCard && (
                      <div
                        key={`${displayedTopCard.id}-${dealGen}`}
                        className={`uno-card-3d relative rounded-xl sm:rounded-2xl ${tableCardSize} ${
                          dealGen > 0 && game.discard.length === 1 ? 'animate-uno-table-flip' : ''
                        }`}
                      >
                        <div className="uno-card-face absolute inset-0 rounded-[inherit]">
                          <UnoCardFrontFace card={displayedTopCard} />
                        </div>
                        <div className="uno-card-back absolute inset-0 rounded-[inherit]">
                          <UnoCardBackFace />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Active Color + Turn right alongside cards so cards keep 100% vertical height! */}
                  <div className="flex flex-col items-start justify-center gap-1 min-w-[68px] sm:min-w-[76px]">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-3 w-3 rounded-full border border-white/75 shrink-0 ${COLOR_STYLES[game.currentColor].dot}`}
                      />
                      <span className="text-xs sm:text-sm font-semibold text-[#fff4ec]">
                        {UNO_COLOR_NAMES_BS[game.currentColor]}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] sm:text-xs ${
                        game.turn === 'player'
                          ? 'text-[#f4c6a9] font-semibold'
                          : 'text-[#cbb0a5]'
                      }`}
                    >
                      {game.turn === 'player' ? 'Tvoj red' : 'Amina igra...'}
                    </span>

                    {game.playerDrewThisTurn && game.turn === 'player' && (
                      <button
                        type="button"
                        onClick={onPassTurn}
                        className="mt-0.5 h-7 rounded-full border border-white/25 bg-white/[0.12] px-2.5 text-[10px] font-semibold text-[#fff6f0] hover:bg-white/[0.2] cursor-pointer"
                      >
                        Dalje
                      </button>
                    )}

                    {canCallUnoNow && (
                      <button
                        type="button"
                        onClick={onCallUno}
                        className="mt-0.5 h-7 rounded-full border border-[#fbbf24]/85 bg-gradient-to-r from-[#d93644] to-[#eab308] px-3 text-[11px] font-black tracking-wide text-white shadow-lg animate-pulse cursor-pointer"
                      >
                        UNO!
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* Wild Color Picker Overlay */}
              {game.awaitingWildColor && !game.winner && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#180a0d]/94 backdrop-blur-md p-2.5">
                  <p className="text-xs font-semibold text-[#fff6f0]">Izaberi sljedeću boju</p>
                  <div className="grid grid-cols-4 gap-2 w-full max-w-sm">
                    {(['red', 'yellow', 'green', 'blue'] as UnoColor[]).map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => onChooseWildColor(col)}
                        className={`flex h-9 items-center justify-center rounded-xl border border-white/45 text-[11px] font-semibold text-white shadow transition hover:scale-105 cursor-pointer ${COLOR_STYLES[col].bg}`}
                      >
                        {UNO_COLOR_NAMES_BS[col]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Compact 1-line action message */}
            <p
              className="shrink-0 truncate px-1 text-[11px] text-[#d6bab0]"
              title={game.lastAction}
            >
              {game.lastAction}
            </p>

            {/* Player Hand — 100% visible & safely scrollable on any screen width */}
            <div
              ref={playerHandRef}
              className="thin-scroll uno-perspective shrink-0 overflow-x-auto px-1.5 pt-2.5 pb-1"
            >
              <div className="mx-auto flex w-max min-w-full items-end justify-center gap-1.5 sm:gap-2">
                {game.playerHand.map((card, idx) => {
                  const playable =
                    game.turn === 'player' &&
                    !game.winner &&
                    !game.awaitingWildColor &&
                    canPlayCard(card, topCard, game.currentColor);

                  return (
                    <button
                      key={`${card.id}-${dealGen}`}
                      ref={(el) => setCardRef(card.id, el)}
                      type="button"
                      onPointerDown={(e) => {
                        capturedRectsRef.current.set(
                          card.id,
                          toRectBox(e.currentTarget.getBoundingClientRect()),
                        );
                      }}
                      onClick={() => {
                        const el = cardRefs.current.get(card.id);
                        if (el) {
                          capturedRectsRef.current.set(
                            card.id,
                            toRectBox(el.getBoundingClientRect()),
                          );
                        }
                        onPlayCard(card.id);
                      }}
                      disabled={!playable}
                      aria-label={formatUnoCardBs(card)}
                      style={{
                        animationDelay: dealGen > 0 ? `${Math.min(idx * 24, 180)}ms` : undefined,
                      }}
                      className={`uno-card-3d relative shrink-0 rounded-xl sm:rounded-2xl transition-transform duration-150 ${handCardSize} ${
                        dealGen > 0 ? 'animate-uno-deal' : ''
                      } ${hiddenDrawnCardIds.has(card.id) ? 'opacity-0' : ''} ${
                        playable
                          ? 'cursor-pointer -translate-y-1.5 ring-2 ring-[#fff1e6]/90 hover:-translate-y-2.5 active:scale-95'
                          : 'opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <div className="uno-card-face absolute inset-0 rounded-[inherit]">
                        <UnoCardFrontFace card={card} />
                      </div>
                      <div className="uno-card-back absolute inset-0 rounded-[inherit]">
                        <UnoCardBackFace />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
});
