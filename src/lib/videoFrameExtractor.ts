export interface ExtractedVideoData {
  frames: Array<{ mimeType: 'image/jpeg'; base64: string; timeSec: number }>;
  durationSec: number;
  width: number;
  height: number;
}

function waitForEvent(target: EventTarget, eventName: string, timeoutMs = 10_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      target.removeEventListener(eventName, onOk);
      target.removeEventListener('error', onErr);
      reject(new Error(`Isteklo vrijeme za učitavanje videa (${eventName}).`));
    }, timeoutMs);
    const onOk = () => {
      window.clearTimeout(timer);
      target.removeEventListener('error', onErr);
      resolve();
    };
    const onErr = () => {
      window.clearTimeout(timer);
      target.removeEventListener(eventName, onOk);
      reject(new Error('Preglednik ne može pročitati ovaj video format.'));
    };
    target.addEventListener(eventName, onOk, { once: true });
    target.addEventListener('error', onErr, { once: true });
  });
}

export async function extractVideoKeyframes(
  file: File,
  maxFrames = 6,
): Promise<ExtractedVideoData> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await waitForEvent(video, 'loadedmetadata', 12_000);
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;

    const targetWidth = Math.min(width, 960);
    const targetHeight = Math.max(1, Math.round((height / width) * targetWidth));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas kontekst nije dostupan.');

    const frameCount = Math.min(maxFrames, Math.max(1, duration < 3 ? 2 : maxFrames));
    const frames: ExtractedVideoData['frames'] = [];

    for (let i = 0; i < frameCount; i++) {
      const ratio = frameCount === 1 ? 0.2 : (i + 0.35) / frameCount;
      const t = Math.min(Math.max(0.05, duration * ratio), Math.max(0.05, duration - 0.1));
      try {
        video.currentTime = t;
        await waitForEvent(video, 'seeked', 8_000);
        ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          frames.push({
            mimeType: 'image/jpeg',
            base64,
            timeSec: Number(t.toFixed(1)),
          });
        }
      } catch {
        // skip single frame seek error
      }
    }

    return {
      frames,
      durationSec: Number(duration.toFixed(1)),
      width,
      height,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Greška pri čitanju datoteke.'));
    reader.readAsDataURL(file);
  });
}

export function compressImageToJpegBase64(
  file: File,
  maxDimension = 1600,
  quality = 0.86,
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas nije dostupan.');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] ?? '';
        resolve({ base64, mimeType: 'image/jpeg' });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      // Fallback to raw file if browser cannot draw format
      fileToBase64(file)
        .then((base64) => resolve({ base64, mimeType: file.type || 'image/jpeg' }))
        .catch(reject);
    };
    img.src = objectUrl;
  });
}
