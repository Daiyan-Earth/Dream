import { EnvironmentState, Season, SEASONS, Weather } from '../types';

/** Default day length: 32 real minutes = 1920 seconds per 24 game hours. */
export const SECONDS_PER_GAME_DAY = 32 * 60;
export const DAYS_PER_SEASON = 3;

export function createDefaultEnvironment(): EnvironmentState {
  return {
    season: 'autumn',
    day: 0,
    hour: 16.0,
    weather: 'clear',
    clockFrozen: false,
    auroraPreview: false,
    auroraIntensity: 0,
    windStrength: 0.9,
    windDirX: 0.82,
    windDirZ: 0.57,
    lanternLevel: 0.08,
    daylight: 0.88,
    elapsed: 0,
  };
}

export function advanceClock(
  env: EnvironmentState,
  dt: number,
  speedMultiplier = 1,
): { seasonChanged: boolean } {
  env.elapsed += dt;
  let seasonChanged = false;
  if (!env.clockFrozen) {
    const hoursDelta = (dt / SECONDS_PER_GAME_DAY) * 24 * speedMultiplier;
    env.hour += hoursDelta;
    while (env.hour >= 24) {
      env.hour -= 24;
      env.day += 1;
      if (env.day >= DAYS_PER_SEASON) {
        env.day = 0;
        const nextIdx = (SEASONS.indexOf(env.season) + 1) % SEASONS.length;
        env.season = SEASONS[nextIdx];
        seasonChanged = true;
      }
    }
    while (env.hour < 0) {
      env.hour += 24;
      env.day -= 1;
      if (env.day < 0) {
        env.day = DAYS_PER_SEASON - 1;
        const prevIdx = (SEASONS.indexOf(env.season) - 1 + SEASONS.length) % SEASONS.length;
        env.season = SEASONS[prevIdx];
        seasonChanged = true;
      }
    }
  }

  // Gentle organic wind variation
  const gust = 0.72 + 0.36 * Math.sin(env.elapsed * 0.21) + 0.16 * Math.sin(env.elapsed * 0.57);
  env.windStrength = (env.season === 'autumn' || env.season === 'winter' ? 1.15 : 0.85) * gust;
  return { seasonChanged };
}

export function formatClockTime(hour: number): string {
  const norm = ((hour % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function defaultWeatherForSeason(season: Season): Weather {
  if (season === 'winter') return 'snow';
  if (season === 'spring') return 'clear';
  if (season === 'summer') return 'clear';
  return 'clear';
}

export function capitalize(s: string): string {
  return s.length > 0 ? s[0].toUpperCase() + s.slice(1) : s;
}
