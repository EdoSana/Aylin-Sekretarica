let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(freq: number, endFreq: number, durationMs: number, volume = 0.06, type: OscillatorType = 'triangle') {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationMs / 1000);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

export function playCardSlideSound(enabled = true) {
  if (!enabled) return;
  playTone(340, 180, 90, 0.045, 'triangle');
}

export function playCaptureSound(enabled = true, isJack = false) {
  if (!enabled) return;
  if (isJack) {
    playTone(220, 520, 140, 0.07, 'triangle');
    setTimeout(() => playTone(440, 660, 160, 0.06, 'sine'), 90);
    return;
  }
  playTone(360, 540, 100, 0.055, 'sine');
}

export function playDealSound(enabled = true) {
  if (!enabled) return;
  playTone(290, 210, 75, 0.035, 'triangle');
  setTimeout(() => playTone(320, 230, 75, 0.035, 'triangle'), 65);
}

export function playWinSound(enabled = true) {
  if (!enabled) return;
  playTone(440, 440, 110, 0.06, 'sine');
  setTimeout(() => playTone(554, 554, 120, 0.06, 'sine'), 100);
  setTimeout(() => playTone(659, 659, 220, 0.07, 'sine'), 210);
}
