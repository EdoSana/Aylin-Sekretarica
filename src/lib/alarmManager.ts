import { buildShiftIcsString } from '../shared/memoryData';
import type { AlarmRecord, WorkShiftEntry } from '../shared/memoryData';

let activeRingInterval: number | null = null;
let sharedAudioCtx: AudioContext | null = null;

function playChimeBurst() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [587.33, 783.99, 987.77]; // warm D5 - G5 - B5 chime
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.6);
    });
  } catch {
    // Audio playback may be blocked prior to gesture
  }
}

export function startAlarmSound() {
  stopAlarmSound();
  playChimeBurst();
  activeRingInterval = window.setInterval(playChimeBurst, 2600);
}

export function stopAlarmSound() {
  if (activeRingInterval !== null) {
    window.clearInterval(activeRingInterval);
    activeRingInterval = null;
  }
}

export function getNotificationPermissionStatus(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestAlarmNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function fireAlarmNotification(alarm: AlarmRecord): Promise<void> {
  const body = alarm.shiftStartTime
    ? `Smjena počinje u ${alarm.shiftStartTime} (${alarm.leadMinutes} min ranije).`
    : `Alarm zakazan za ${alarm.time}.`;

  try {
    if ('serviceWorker' in navigator && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(alarm.title || 'Vrijeme za posao', {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `amina-alarm-${alarm.id}`,
          requireInteraction: true,
        });
        return;
      }
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(alarm.title || 'Vrijeme za posao', {
        body,
        icon: '/pwa-192x192.png',
        tag: `amina-alarm-${alarm.id}`,
      });
    }
  } catch {
    // Fallback is the in-app ring banner + audio chime
  }
}

export function downloadShiftIcs(shift: WorkShiftEntry, leadMinutes: number): boolean {
  const ics = buildShiftIcsString(shift, leadMinutes);
  if (!ics) return false;
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `smjena-${shift.dateIso}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
