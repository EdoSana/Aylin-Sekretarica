/**
 * AudioWorkletProcessor that captures microphone audio (at any browser sampleRate,
 * e.g. 48kHz on Android or 44.1kHz on desktop), downsamples it to 16kHz mono,
 * converts Float32 samples to 16-bit little-endian PCM, and emits exact 20ms
 * packets (320 samples = 640 bytes).
 */
class Pcm16kProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = 16000;
    this.packetSamples = 320; // 20 ms @ 16 kHz
    this.ratio = sampleRate / this.targetRate;
    this.phase = 0;
    this.accum = new Int16Array(this.packetSamples);
    this.accumIndex = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channel = input[0];
    if (!channel || channel.length === 0) return true;

    // Linear interpolation resampler to 16 kHz
    let pos = this.phase;
    const len = channel.length;
    while (pos < len) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = channel[idx];
      const s1 = idx + 1 < len ? channel[idx + 1] : s0;
      const sample = s0 + (s1 - s0) * frac;

      // Clamp and convert Float32 [-1, 1] -> Int16
      const clamped = Math.max(-1, Math.min(1, sample));
      this.accum[this.accumIndex++] =
        clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);

      if (this.accumIndex >= this.packetSamples) {
        const packet = this.accum.slice(0);
        this.port.postMessage(packet.buffer, [packet.buffer]);
        this.accumIndex = 0;
      }

      pos += this.ratio;
    }

    this.phase = pos - len;
    return true;
  }
}

registerProcessor('pcm-16k-processor', Pcm16kProcessor);
