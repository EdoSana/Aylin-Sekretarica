import type { LocationSnapshot, WeatherSnapshot } from '../shared/personalityData';
import { getBosnianDayName, formatLocalDateIso } from '../shared/memoryData';

export interface DistanceResult {
  destinationName: string;
  destinationLat: number;
  destinationLon: number;
  distanceKm: number;
}

export function getExactLocalClockInfo() {
  const now = new Date();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'lokalna zona';
  const dateIso = formatLocalDateIso(now);
  const time = now.toLocaleTimeString('bs-BA', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const dayOfWeek = getBosnianDayName(dateIso);
  return {
    dateIso,
    dayOfWeek,
    time,
    timeZone,
    isoTimestamp: now.toISOString(),
  };
}

function getCurrentPositionOnce(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Uređaj ili preglednik ne podržava uslugu lokacije.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              'Pristup lokaciji je odbijen. Dozvoli lokaciju u postavkama preglednika ili uređaja.',
            ),
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          reject(new Error('Trenutna lokacija trenutno nije dostupna. Provjeri je li GPS uključen.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Isteklo je vrijeme za dobijanje GPS lokacije. Pokušaj ponovo.'));
        } else {
          reject(new Error('Nije moguće odrediti trenutnu lokaciju.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12_000,
        maximumAge: 0, // Always request a fresh reading on demand
      },
    );
  });
}

export async function requestFreshLocation(): Promise<LocationSnapshot> {
  const pos = await getCurrentPositionOnce();
  const latitude = pos.coords.latitude;
  const longitude = pos.coords.longitude;
  const accuracyMeters = Number.isFinite(pos.coords.accuracy)
    ? Math.round(pos.coords.accuracy)
    : undefined;

  try {
    const res = await fetch('/api/location/reverse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: latitude, lon: longitude }),
    });
    if (res.ok) {
      const data = (await res.json()) as LocationSnapshot;
      return { ...data, accuracyMeters };
    }
  } catch {
    // Fallback to raw coordinates if offline / reverse lookup failed
  }

  return {
    latitude,
    longitude,
    accuracyMeters,
    displayName: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
    fetchedAtMs: Date.now(),
  };
}

export async function fetchWeatherForCoords(
  latitude: number,
  longitude: number,
  locationName?: string,
): Promise<WeatherSnapshot> {
  const res = await fetch('/api/weather', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat: latitude, lon: longitude, locationName }),
  });
  const data = (await res.json()) as WeatherSnapshot & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Vremenska prognoza trenutno nije dostupna.');
  }
  return data;
}

export async function fetchDistanceToPlace(
  latitude: number,
  longitude: number,
  destination: string,
): Promise<DistanceResult> {
  const res = await fetch('/api/location/distance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat: latitude, lon: longitude, destination }),
  });
  const data = (await res.json()) as DistanceResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Nije moguće izračunati udaljenost.');
  }
  return data;
}
