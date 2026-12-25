import { memo, useEffect, useRef, useState } from 'react';
import type { AssistantPhase, AudioLevels } from '../lib/liveVoiceClient';
import type { AvatarVideoState } from '../lib/avatarMediaStore';

const HOST_PORTRAIT_SRC = '/assets/aistudio/20261219_094726_cf108568.jpg';

interface ChefAvatarProps {
  phase: AssistantPhase;
  getAudioLevels: () => AudioLevels;
  muted?: boolean;
  videos?: AvatarVideoState;
}

const ZERO_LEVELS: AudioLevels = {
  outputRms: 0,
  outputLow: 0,
  outputMid: 0,
  outputHigh: 0,
  inputRms: 0,
  isOutputActive: false,
  isInputActive: false,
};

// Exact pixel-grid-calibrated facial landmarks for /assets/aistudio/20261219_094726_cf108568.jpg (1419x1920)
const FACE_MAP = {
  leftEye: { x: 0.471, y: 0.293, rx: 0.027, ry: 0.013 },
  rightEye: { x: 0.573, y: 0.287, rx: 0.026, ry: 0.013 },
  headAngle: -0.078,
  // Curved smile parting line from viewer-left corner to viewer-right corner
  lipSeam: [
    { x: 0.484, y: 0.365 },
    { x: 0.504, y: 0.369 },
    { x: 0.525, y: 0.369 },
    { x: 0.548, y: 0.366 },
    { x: 0.574, y: 0.357 },
  ],
  mouthLeftX: 0.484,
  mouthRightX: 0.574,
  mouthCenterX: 0.525,
  mouthCenterY: 0.369,
  maxOpen: 0.0095, // Subtle, natural conversational opening (never over-stretched)
  // Elastic vertical anchor bounds (top of philtrum stays pinned, bottom of chin/neck stays pinned)
  upperAnchorY: 0.348,
  lowerAnchorY: 0.440,
  focusX: 0.520,
  focusY: 0.320,
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Smooth Catmull-Rom / quadratic-friendly curve sampling along the real smile seam
function lipSeamYAt(nx: number): number {
  const pts = FACE_MAP.lipSeam;
  if (nx <= pts[0].x) return pts[0].y;
  if (nx >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (nx >= a.x && nx <= b.x) {
      const t = (nx - a.x) / (b.x - a.x);
      // Smoothstep blend slightly softens segment kinks
      const s = t * t * (3 - 2 * t);
      return a.y + (b.y - a.y) * (t * 0.65 + s * 0.35);
    }
  }
  return FACE_MAP.mouthCenterY;
}

function sampleAvgRgb(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  nx: number,
  ny: number,
  radius = 4,
): [number, number, number] {
  const cx = Math.floor(nx * imgW);
  const cy = Math.floor(ny * imgH);
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const px = Math.max(0, Math.min(imgW - 1, cx + dx));
      const py = Math.max(0, Math.min(imgH - 1, cy + dy));
      const idx = (py * imgW + px) * 4;
      r += data[idx];
      g += data[idx + 1];
      b += data[idx + 2];
      count++;
    }
  }
  return count > 0
    ? [Math.round(r / count), Math.round(g / count), Math.round(b / count)]
    : [216, 181, 158];
}

export const ChefAvatar = memo(function ChefAvatar({
  phase,
  getAudioLevels,
  muted = false,
  videos,
}: ChefAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const listenVideoRef = useRef<HTMLVideoElement | null>(null);
  const speakVideoRef = useRef<HTMLVideoElement | null>(null);

  const phaseRef = useRef<AssistantPhase>(phase);
  const mutedRef = useRef<boolean>(muted);
  const getLevelsRef = useRef(getAudioLevels);
  const [imgError, setImgError] = useState(false);

  const listeningVideoSrc = videos?.listening?.src ?? null;
  const speakingVideoSrc = videos?.speaking?.src ?? null;
  const isSpeakingPhase = phase === 'speaking';

  const activeVideoMode: 'none' | 'listening' | 'speaking' = isSpeakingPhase
    ? speakingVideoSrc
      ? 'speaking'
      : listeningVideoSrc
        ? 'listening'
        : 'none'
    : listeningVideoSrc
      ? 'listening'
      : 'none';

  const activeVideoModeRef = useRef(activeVideoMode);
  useEffect(() => {
    activeVideoModeRef.current = activeVideoMode;
  }, [activeVideoMode]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    getLevelsRef.current = getAudioLevels;
  }, [getAudioLevels]);

  // Smooth playback management for both custom looping videos (pause inactive slot to save decode power)
  useEffect(() => {
    const lv = listenVideoRef.current;
    const sv = speakVideoRef.current;

    if (lv) {
      if (listeningVideoSrc && activeVideoMode === 'listening') {
        void lv.play().catch(() => {});
      } else if (!lv.paused) {
        lv.pause();
      }
    }
    if (sv) {
      if (speakingVideoSrc && activeVideoMode === 'speaking') {
        sv.currentTime = sv.currentTime < (sv.duration || 10) - 0.1 ? sv.currentTime : 0;
        void sv.play().catch(() => {});
      } else if (!sv.paused) {
        sv.pause();
      }
    }
  }, [activeVideoMode, listeningVideoSrc, speakingVideoSrc]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let lastDrawAt = 0;
    let cachedDpr = 1;
    let cachedCssW = 100;
    let cachedCssH = 100;
    let cachedVig: CanvasGradient | null = null;
    let cachedBottomScrim: CanvasGradient | null = null;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    let imgReady = false;
    let leftLidRgb: [number, number, number] = [214, 178, 155];
    let rightLidRgb: [number, number, number] = [218, 182, 160];
    let leftLidDark: [number, number, number] = [166, 126, 104];
    let rightLidDark: [number, number, number] = [170, 130, 108];

    img.onload = () => {
      if (disposed) return;
      imgReady = true;
      setImgError(false);

      try {
        const probe = document.createElement('canvas');
        const pw = 256;
        const ph = Math.round((img.naturalHeight / img.naturalWidth) * pw);
        probe.width = pw;
        probe.height = ph;
        const pctx = probe.getContext('2d');
        if (pctx) {
          pctx.drawImage(img, 0, 0, pw, ph);
          const pixels = pctx.getImageData(0, 0, pw, ph).data;
          leftLidRgb = sampleAvgRgb(pixels, pw, ph, 0.471, 0.278, 3);
          rightLidRgb = sampleAvgRgb(pixels, pw, ph, 0.573, 0.272, 3);
          leftLidDark = [
            Math.max(48, Math.round(leftLidRgb[0] * 0.76)),
            Math.max(36, Math.round(leftLidRgb[1] * 0.72)),
            Math.max(30, Math.round(leftLidRgb[2] * 0.70)),
          ];
          rightLidDark = [
            Math.max(48, Math.round(rightLidRgb[0] * 0.76)),
            Math.max(36, Math.round(rightLidRgb[1] * 0.72)),
            Math.max(30, Math.round(rightLidRgb[2] * 0.70)),
          ];
        }
      } catch {
        // Use warm fallback tones
      }
    };

    img.onerror = () => {
      if (!disposed) setImgError(true);
    };

    img.src = HOST_PORTRAIT_SRC;

    let mouthOpen = 0;
    let mouthShape = 0;
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let tilt = 0;
    let glowEnergy = 0;
    let listenEnergy = 0;
    let thinkEnergy = 0;
    let blinkProgress = 0;
    let nextBlinkAt = performance.now() + 2600 + Math.random() * 2400;
    let blinkStart = 0;
    let isBlinking = false;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const maxDpr = window.innerWidth < 768 ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const rect = parent.getBoundingClientRect();
      const w = Math.max(100, Math.floor(rect.width));
      const h = Math.max(100, Math.floor(rect.height));
      cachedDpr = dpr;
      cachedCssW = w;
      cachedCssH = h;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Cache static atmospheric vignette & bottom scrim gradients until next resize
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.42,
        Math.min(w, h) * 0.3,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.74,
      );
      vig.addColorStop(0, 'rgba(20, 9, 11, 0)');
      vig.addColorStop(0.74, 'rgba(20, 9, 11, 0.18)');
      vig.addColorStop(1, 'rgba(18, 8, 10, 0.62)');
      cachedVig = vig;

      const bottomScrim = ctx.createLinearGradient(0, h * 0.72, 0, h);
      bottomScrim.addColorStop(0, 'rgba(18, 8, 10, 0)');
      bottomScrim.addColorStop(1, 'rgba(18, 8, 10, 0.60)');
      cachedBottomScrim = bottomScrim;
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const drawEyelid = (
      ex: number,
      ey: number,
      rx: number,
      ry: number,
      angle: number,
      rgb: [number, number, number],
      dark: [number, number, number],
      progress: number,
    ) => {
      if (progress <= 0.04) return;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(angle);

      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.12, ry * 1.22, 0, 0, Math.PI * 2);
      ctx.clip();

      const lidBottom = -ry * 1.15 + progress * (ry * 2.25);
      const lidGrad = ctx.createLinearGradient(0, -ry * 1.2, 0, lidBottom);
      lidGrad.addColorStop(
        0,
        `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.min(0.97, progress * 1.12).toFixed(3)})`,
      );
      lidGrad.addColorStop(
        0.78,
        `rgba(${dark[0]},${dark[1]},${dark[2]},${Math.min(0.95, progress * 1.08).toFixed(3)})`,
      );
      lidGrad.addColorStop(1, `rgba(28,16,14,${Math.min(0.90, progress * 0.98).toFixed(3)})`);

      ctx.fillStyle = lidGrad;
      ctx.beginPath();
      ctx.moveTo(-rx * 1.25, -ry * 1.5);
      ctx.lineTo(rx * 1.25, -ry * 1.5);
      ctx.lineTo(rx * 1.25, lidBottom - ry * 0.25);
      ctx.quadraticCurveTo(0, lidBottom + ry * 0.34, -rx * 1.25, lidBottom - ry * 0.25);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(22, 13, 11, ${(progress * 0.80).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.1, ry * 0.2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.9, lidBottom - ry * 0.14);
      ctx.quadraticCurveTo(0, lidBottom + ry * 0.28, rx * 0.9, lidBottom - ry * 0.14);
      ctx.stroke();

      ctx.restore();
    };

    // Soft elastic vertical-strip lip-sync:
    //  - Corners stay 100% sealed and stationary
    //  - Upper lip lifts by a subtle 14% while its philtrum anchor stays pinned
    //  - Lower lip drops by 86% while bottom chin/neck stays pinned (zero floating jaw seam!)
    //  - Soft radial oral shadow & subtle blurred teeth sheen (zero hard cartoon shapes!)
    const drawNaturalLipSync = (
      sourceImg: HTMLImageElement,
      baseX: number,
      baseY: number,
      drawW: number,
      drawH: number,
      openAmount: number,
      vowelShape: number,
    ) => {
      if (openAmount <= 0.025) return;

      const iw = sourceImg.naturalWidth;
      const ih = sourceImg.naturalHeight;
      const { mouthLeftX, mouthRightX, upperAnchorY, lowerAnchorY, maxOpen } = FACE_MAP;

      // Vowel modulation: rounder "o/u" narrows active center gently, "a/e" widens slightly
      const span = mouthRightX - mouthLeftX;
      const activeInset = 0.004 + (1 - vowelShape) * 0.004;
      const xStart = mouthLeftX + activeInset;
      const xEnd = mouthRightX - activeInset;
      const activeSpan = xEnd - xStart;

      const openMaxNorm = Math.min(1, openAmount) * maxOpen;
      const strips = 28;
      const sliceW = activeSpan / strips;

      // 1. Paint soft shaded mouth interior behind the separating lips
      ctx.save();
      ctx.beginPath();
      // Top curve (upper lip moves up slightly by 14%)
      for (let i = 0; i <= strips; i++) {
        const u = i / strips;
        const nx = xStart + u * activeSpan;
        const weight = Math.pow(Math.sin(u * Math.PI), 1.45);
        const upLift = openMaxNorm * 0.14 * weight;
        const px = baseX + nx * drawW;
        const py = baseY + (lipSeamYAt(nx) - upLift) * drawH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      // Bottom curve (lower lip drops smoothly by 86%)
      for (let i = strips; i >= 0; i--) {
        const u = i / strips;
        const nx = xStart + u * activeSpan;
        const weight = Math.pow(Math.sin(u * Math.PI), 1.45);
        const downDrop = openMaxNorm * 0.86 * weight;
        const px = baseX + nx * drawW;
        const py = baseY + (lipSeamYAt(nx) + downDrop) * drawH;
        ctx.lineTo(px, py);
      }
      ctx.closePath();

      // Deep natural shadowed interior (no flat sticker black)
      const midY = baseY + (FACE_MAP.mouthCenterY + openMaxNorm * 0.35) * drawH;
      const openPx = openMaxNorm * drawH;
      const innerGrad = ctx.createRadialGradient(
        baseX + FACE_MAP.mouthCenterX * drawW,
        midY,
        Math.max(1, openPx * 0.1),
        baseX + FACE_MAP.mouthCenterX * drawW,
        midY,
        Math.max(6, span * drawW * 0.56),
      );
      innerGrad.addColorStop(0, 'rgba(34, 11, 13, 0.94)');
      innerGrad.addColorStop(0.55, 'rgba(58, 22, 24, 0.88)');
      innerGrad.addColorStop(0.85, 'rgba(92, 42, 42, 0.72)');
      innerGrad.addColorStop(1, 'rgba(130, 74, 70, 0.45)');
      ctx.fillStyle = innerGrad;
      ctx.fill();

      // Clip interior for delicate soft upper-teeth sheen & subtle tongue warmth
      ctx.clip();

      if (openAmount > 0.18) {
        const teethOpacity = Math.min(0.46, (openAmount - 0.18) * 0.58);
        const cx = baseX + FACE_MAP.mouthCenterX * drawW;
        const ty = baseY + (FACE_MAP.mouthCenterY - openMaxNorm * 0.08) * drawH;
        const teethGrad = ctx.createLinearGradient(cx, ty, cx, ty + openPx * 0.48);
        teethGrad.addColorStop(0, `rgba(242, 228, 218, ${(teethOpacity * 0.92).toFixed(3)})`);
        teethGrad.addColorStop(0.6, `rgba(232, 214, 202, ${(teethOpacity * 0.65).toFixed(3)})`);
        teethGrad.addColorStop(1, 'rgba(200, 175, 165, 0)');
        ctx.fillStyle = teethGrad;
        ctx.beginPath();
        ctx.ellipse(
          cx,
          ty + openPx * 0.14,
          activeSpan * drawW * 0.30,
          Math.max(1.2, openPx * 0.30),
          FACE_MAP.headAngle,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // Soft warm bottom tongue/lower-mouth glow when speaking loudly
      if (openAmount > 0.35) {
        const cx = baseX + FACE_MAP.mouthCenterX * drawW;
        const by = baseY + (FACE_MAP.mouthCenterY + openMaxNorm * 0.78) * drawH;
        const tGrad = ctx.createRadialGradient(cx, by, 1, cx, by, activeSpan * drawW * 0.28);
        tGrad.addColorStop(0, `rgba(148, 66, 66, ${(Math.min(0.45, (openAmount - 0.35) * 0.6)).toFixed(3)})`);
        tGrad.addColorStop(1, 'rgba(90, 32, 34, 0)');
        ctx.fillStyle = tGrad;
        ctx.fillRect(
          baseX + xStart * drawW,
          baseY + (FACE_MAP.mouthCenterY) * drawH,
          activeSpan * drawW,
          openPx * 1.4,
        );
      }

      ctx.restore();

      // 2. Elastic strip warp of REAL upper & lower lip pixels (bottom chin & top philtrum stay locked!)
      for (let i = 0; i < strips; i++) {
        const u = (i + 0.5) / strips;
        const nx = xStart + i * sliceW;
        const weight = Math.pow(Math.sin(u * Math.PI), 1.45);
        const upLift = openMaxNorm * 0.14 * weight;
        const downDrop = openMaxNorm * 0.86 * weight;
        const seamY = lipSeamYAt(nx + sliceW * 0.5);

        const sx = nx * iw;
        const sw = sliceW * iw + 0.75; // Tiny overlap eliminates sub-pixel hairline seams
        const dx = baseX + nx * drawW;
        const dw = sliceW * drawW + 0.55;

        // Upper lip strip: anchored at upperAnchorY, gently lifts right at the lip seam
        const uSrcY = upperAnchorY * ih;
        const uSrcH = (seamY - upperAnchorY) * ih;
        const uDstY = baseY + upperAnchorY * drawH;
        const uDstH = Math.max(1, (seamY - upLift - upperAnchorY) * drawH);
        ctx.drawImage(sourceImg, sx, uSrcY, sw, uSrcH, dx, uDstY, dw, uDstH);

        // Lower lip & chin strip: drops right at the lip seam, anchored rock-solid at lowerAnchorY!
        const lSrcY = seamY * ih;
        const lSrcH = (lowerAnchorY - seamY) * ih;
        const lDstY = baseY + (seamY + downDrop) * drawH;
        const lDstH = Math.max(1, (lowerAnchorY - (seamY + downDrop)) * drawH);
        ctx.drawImage(sourceImg, sx, lSrcY, sw, lSrcH, dx, lDstY, dw, lDstH);
      }

      // 3. Tiny natural ambient-occlusion shadow right underneath the upper lip curve
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= strips; i++) {
        const u = i / strips;
        const nx = xStart + u * activeSpan;
        const weight = Math.pow(Math.sin(u * Math.PI), 1.45);
        const upLift = openMaxNorm * 0.14 * weight;
        const px = baseX + nx * drawW;
        const py = baseY + (lipSeamYAt(nx) - upLift) * drawH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = `rgba(38, 14, 15, ${(0.34 + openAmount * 0.25).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.9, openPx * 0.14);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    };

    const draw = (now: number) => {
      if (disposed || document.hidden) {
        rafId = 0;
        return;
      }

      const currentPhase = phaseRef.current;
      const isMuted = mutedRef.current;
      const isSpeaking = currentPhase === 'speaking';
      const isListening = currentPhase === 'listening';
      const isThinking =
        currentPhase === 'thinking' ||
        currentPhase === 'working' ||
        currentPhase === 'connecting' ||
        currentPhase === 'reconnecting';

      const activeAnim = isSpeaking || isListening || isThinking || isBlinking || mouthOpen > 0.015;
      if (!activeAnim && now - lastDrawAt < 44) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      lastDrawAt = now;

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = now * 0.001;

      const width = cachedCssW || canvas.width / cachedDpr;
      const height = cachedCssH || canvas.height / cachedDpr;

      const levels = getLevelsRef.current ? getLevelsRef.current() : ZERO_LEVELS;
      const usingVideo = activeVideoModeRef.current !== 'none';

      if (!isBlinking && now >= nextBlinkAt) {
        isBlinking = true;
        blinkStart = now;
      }
      if (isBlinking) {
        const elapsed = (now - blinkStart) / 150;
        if (elapsed >= 1) {
          isBlinking = false;
          blinkProgress = 0;
          nextBlinkAt = now + 2800 + Math.random() * 2900;
        } else {
          blinkProgress = Math.sin(elapsed * Math.PI);
        }
      }

      const breath = prefersReduced ? 0 : Math.sin(t * 1.65) * 0.006;
      const micBoost = isListening && !isMuted ? levels.inputRms : 0;

      // Smoother, softer syllable envelope so lips glide gracefully instead of jittering
      const rawOpen = isSpeaking
        ? Math.min(1, levels.outputLow * 0.85 + levels.outputMid * 0.55 + levels.outputRms * 0.35)
        : 0;
      const targetMouthOpen = rawOpen > 0.09 ? Math.pow(rawOpen, 1.15) : 0;
      const targetMouthShape = isSpeaking
        ? Math.min(1, levels.outputHigh * 0.6 + levels.outputMid * 0.4)
        : 0.5;

      const targetZoom = isListening
        ? 1.05 + micBoost * 0.036
        : isSpeaking
          ? 1.024 + levels.outputRms * 0.02
          : isThinking
            ? 1.028
            : 1.0 + breath;

      const targetPanX = isThinking
        ? Math.sin(t * 1.35) * 4.5
        : prefersReduced
          ? 0
          : Math.sin(t * 0.55) * 1.8;

      const targetPanY = isSpeaking
        ? -levels.outputLow * 2.8 + Math.sin(t * 4.2) * levels.outputRms * 1.4
        : isListening
          ? -2.8 - micBoost * 2.2
          : isThinking
            ? -2 + Math.sin(t * 2.1) * 1.5
            : prefersReduced
              ? 0
              : Math.sin(t * 1.65) * -1.6;

      const targetTilt = isThinking
        ? 0.012 + Math.sin(t * 1.5) * 0.007
        : isSpeaking
          ? Math.sin(t * 2.8) * (0.003 + levels.outputRms * 0.009)
          : isListening
            ? -0.005 + Math.sin(t * 1.1) * 0.003
            : 0;

      const targetGlow = isSpeaking
        ? 0.42 + levels.outputRms * 0.55
        : isThinking
          ? 0.25 + Math.sin(t * 3.4) * 0.1
          : 0.08;

      const targetListen = isListening && !isMuted ? 0.3 + micBoost * 0.7 : 0;
      const targetThink = isThinking ? 1 : 0;

      // Balanced spring rates: responsive attack, silky smooth close
      const mouthRate = targetMouthOpen > mouthOpen ? 18 : 12;
      mouthOpen = lerp(mouthOpen, targetMouthOpen, 1 - Math.exp(-mouthRate * dt));
      mouthShape = lerp(mouthShape, targetMouthShape, 1 - Math.exp(-10 * dt));
      zoom = lerp(zoom, targetZoom, 1 - Math.exp(-6.5 * dt));
      panX = lerp(panX, targetPanX, 1 - Math.exp(-6 * dt));
      panY = lerp(panY, targetPanY, 1 - Math.exp(-8 * dt));
      tilt = lerp(tilt, targetTilt, 1 - Math.exp(-7 * dt));
      glowEnergy = lerp(glowEnergy, targetGlow, 1 - Math.exp(-10 * dt));
      listenEnergy = lerp(listenEnergy, targetListen, 1 - Math.exp(-9 * dt));
      thinkEnergy = lerp(thinkEnergy, targetThink, 1 - Math.exp(-7 * dt));

      ctx.clearRect(0, 0, width, height);

      if (!usingVideo) {
        ctx.fillStyle = '#140a0c';
        ctx.fillRect(0, 0, width, height);

        if (imgReady && img.naturalWidth > 0) {
          const imgAspect = img.naturalWidth / img.naturalHeight;
          const boxAspect = width / height;

          let drawW: number;
          let drawH: number;
          if (boxAspect > imgAspect) {
            drawW = width * 1.06;
            drawH = drawW / imgAspect;
          } else {
            drawH = height * 1.06;
            drawW = drawH * imgAspect;
          }

          const anchorOffsetX = (0.5 - FACE_MAP.focusX) * drawW;
          const anchorOffsetY = (0.44 - FACE_MAP.focusY) * drawH;
          const minX = width - drawW;
          const maxX = 0;
          const minY = height - drawH;
          const maxY = 0;
          const baseX = Math.max(minX, Math.min(maxX, (width - drawW) * 0.5 + anchorOffsetX));
          const baseY = Math.max(minY, Math.min(maxY, (height - drawH) * 0.5 + anchorOffsetY));

          ctx.save();
          const pivotX = baseX + FACE_MAP.focusX * drawW;
          const pivotY = baseY + FACE_MAP.focusY * drawH;
          ctx.translate(pivotX + panX, pivotY + panY);
          ctx.rotate(tilt);
          ctx.scale(zoom, zoom);
          ctx.translate(-pivotX, -pivotY);

          // Draw base portrait
          ctx.drawImage(img, baseX, baseY, drawW, drawH);

          // Seamless natural blink
          if (blinkProgress > 0.04) {
            drawEyelid(
              baseX + FACE_MAP.leftEye.x * drawW,
              baseY + FACE_MAP.leftEye.y * drawH,
              FACE_MAP.leftEye.rx * drawW,
              FACE_MAP.leftEye.ry * drawH,
              FACE_MAP.headAngle,
              leftLidRgb,
              leftLidDark,
              blinkProgress,
            );
            drawEyelid(
              baseX + FACE_MAP.rightEye.x * drawW,
              baseY + FACE_MAP.rightEye.y * drawH,
              FACE_MAP.rightEye.rx * drawW,
              FACE_MAP.rightEye.ry * drawH,
              FACE_MAP.headAngle,
              rightLidRgb,
              rightLidDark,
              blinkProgress,
            );
          }

          // Smooth elastic-strip real-pixel lip-sync
          drawNaturalLipSync(img, baseX, baseY, drawW, drawH, mouthOpen, mouthShape);

          ctx.restore();
        }
      }

      // Warm dark-mahogany atmospheric vignette (cached per resize)
      if (cachedVig) {
        ctx.fillStyle = cachedVig;
        ctx.fillRect(0, 0, width, height);
      }

      if (cachedBottomScrim) {
        ctx.fillStyle = cachedBottomScrim;
        ctx.fillRect(0, height * 0.72, width, height * 0.28);
      }

      // Warm speaking rim aura + equalizer bars
      if (isSpeaking && glowEnergy > 0.15) {
        const edgeGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.45,
          Math.min(width, height) * 0.34,
          width * 0.5,
          height * 0.45,
          Math.max(width, height) * 0.65,
        );
        edgeGrad.addColorStop(0, 'rgba(205, 104, 78, 0)');
        edgeGrad.addColorStop(1, `rgba(205, 104, 78, ${(glowEnergy * 0.22).toFixed(3)})`);
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, width, height);

        const barCount = 19;
        const gap = 5.5;
        const totalW = (barCount - 1) * gap;
        const startX = width * 0.5 - totalW * 0.5;
        const baseBarY = height - 14;
        for (let i = 0; i < barCount; i++) {
          const distCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
          const env = 1 - distCenter * distCenter * 0.65;
          const wave = Math.sin(t * 12 + i * 0.75) * 0.5 + 0.5;
          const amp = (levels.outputLow * 0.55 + levels.outputMid * 0.45) * env;
          const bh = 2.5 + (amp * 0.8 + wave * levels.outputRms * 0.4) * 18;
          ctx.fillStyle = `rgba(235, 172, 132, ${(0.48 + levels.outputRms * 0.48).toFixed(3)})`;
          ctx.beginPath();
          ctx.roundRect(startX + i * gap - 1.5, baseBarY - bh, 3, bh, 2);
          ctx.fill();
        }
      }

      // Listening audio feedback bars
      if (listenEnergy > 0.06) {
        const barCount = 13;
        const gap = 6;
        const totalW = (barCount - 1) * gap;
        const startX = width * 0.5 - totalW * 0.5;
        const baseBarY = height - 14;
        for (let i = 0; i < barCount; i++) {
          const distCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
          const env = 1 - distCenter * distCenter * 0.7;
          const wave = Math.sin(t * 9 + i * 0.9) * 0.5 + 0.5;
          const bh = 2.5 + listenEnergy * env * (0.45 + wave * 0.55) * 12;
          ctx.fillStyle = `rgba(248, 236, 228, ${(0.34 + listenEnergy * 0.55).toFixed(3)})`;
          ctx.beginPath();
          ctx.roundRect(startX + i * gap - 1.5, baseBarY - bh * 0.5 - 3, 3, bh, 2);
          ctx.fill();
        }
      }

      // Minimal floating thinking/working dots (top-right)
      if (thinkEnergy > 0.08) {
        ctx.save();
        ctx.globalAlpha = thinkEnergy;
        for (let i = 0; i < 3; i++) {
          const bounce = Math.sin(t * 6.5 - i * 0.85) * 3;
          const dx = width - 44 + i * 11;
          const dy = 22 + bounce;
          ctx.fillStyle = i === 1 ? '#d97a58' : '#f5ece6';
          ctx.beginPath();
          ctx.arc(dx, dy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!disposed && rafId === 0) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(draw);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  if (imgError && activeVideoMode === 'none') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#2f1316] to-[#140a0c] text-sm text-[#d9c8be]">
        Amina
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#140a0c]">
      {listeningVideoSrc && (
        <video
          ref={listenVideoRef}
          src={listeningVideoSrc}
          muted
          loop
          autoPlay
          playsInline
          preload="auto"
          disablePictureInPicture
          className={`absolute inset-0 h-full w-full object-cover object-[50%_24%] transition-opacity duration-200 ${
            activeVideoMode === 'listening' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {speakingVideoSrc && (
        <video
          ref={speakVideoRef}
          src={speakingVideoSrc}
          muted
          loop
          autoPlay
          playsInline
          preload="auto"
          disablePictureInPicture
          className={`absolute inset-0 h-full w-full object-cover object-[50%_24%] transition-opacity duration-200 ${
            activeVideoMode === 'speaking' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      <canvas
        ref={canvasRef}
        className="relative z-10 h-full w-full block"
        aria-label="Amina, lična glasovna sekretarica"
        role="img"
      />
    </div>
  );
});
