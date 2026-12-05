import { getCar } from '../vehicle/carData';
import { RACE_TRACKS } from '../world/TrackData';
import { CAMPUS_ROUTES, CAMPUS_TRACK_ID } from '../world/CampusRoutes';
import type { HandCalibration } from '../input/steeringMath';
import { normalizeShadowQuality, type ShadowQuality } from '../world/PaperLighting';

export const INPUT_MODES = ['keyboard', 'hand', 'touch'] as const;
export type InputMode = (typeof INPUT_MODES)[number];
export const WEATHER_TYPES = ['clear', 'rain', 'fog'] as const;
export type Weather = (typeof WEATHER_TYPES)[number];
export const TIMES_OF_DAY = ['dawn', 'day', 'dusk', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export type Account = {
  name: string;
  inputMode: InputMode;
  carId: string;
  tutorialDone: boolean;
  skipTutorialPrompt: boolean;
  autoThrottle: boolean;
  weather: Weather;
  timeOfDay: TimeOfDay;
  headlights: boolean;
  manualTransmission: boolean;
  racesCompleted: number;
  createdAt: number;
  handCalibration: HandCalibration;
};

export type NicknameCheck = { ok: true; value: string } | { ok: false; error: string };

const ACCOUNTS_KEY = 'paper-racer:accounts:v2';
const CURRENT_KEY = 'paper-racer:current:v2';
const DRAFT_MODE_KEY = 'paper-racer:input-mode:v1';
const SHADOW_QUALITY_KEY = 'paper-racer:shadow-quality:v1';
const REDUCED_MOTION_KEY = 'paper-racer:reduced-motion:v1';
const BEST_PREFIX = 'paper-racer:best';
const STORAGE_PREFIX = 'paper-racer:';

export const GUEST_NAME = '访客';

export function normalizeNickname(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function nicknameLength(value: string): number {
  return [...value].length;
}

export function validateNickname(raw: string, existingNames: readonly string[]): NicknameCheck {
  const value = normalizeNickname(raw);
  const length = nicknameLength(value);
  if (length < 2) return { ok: false, error: '昵称至少需要 2 个字符' };
  if (length > 12) return { ok: false, error: '昵称最多 12 个字符' };
  if (existingNames.some((name) => name.toLowerCase() === value.toLowerCase())) {
    return { ok: false, error: '昵称已被使用，换一个吧' };
  }
  return { ok: true, value };
}

export function bestLapKey(accountName: string, trackId: string): string {
  const legacyKey = `${BEST_PREFIX}:${accountName}:${trackId}`;
  return RACE_TRACKS.some((track) => track.id === trackId) ? `${legacyKey}:layout4` : legacyKey;
}

function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function defaultAccount(name: string, inputMode: InputMode): Account {
  return {
    name,
    inputMode,
    carId: 'paper-dart',
    tutorialDone: false,
    skipTutorialPrompt: false,
    autoThrottle: false,
    weather: 'clear',
    timeOfDay: 'day',
    headlights: false,
    manualTransmission: false,
    racesCompleted: 0,
    createdAt: Date.now(),
    handCalibration: { x: 0.5, y: 0.5 },
  };
}

function normalizeHandCalibration(value: unknown): HandCalibration {
  if (!value || typeof value !== 'object') return { x: 0.5, y: 0.5 };
  const calibration = value as Partial<HandCalibration>;
  return Number.isFinite(calibration.x) && Number.isFinite(calibration.y) &&
    calibration.x! >= 0 && calibration.x! <= 1 &&
    calibration.y! >= 0 && calibration.y! <= 1
    ? { x: calibration.x!, y: calibration.y! }
    : { x: 0.5, y: 0.5 };
}

function normalizeAccount(raw: unknown): Account | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<Account>;
  if (typeof value.name !== 'string' || normalizeNickname(value.name).length === 0) return null;
  const name = normalizeNickname(value.name);
  return {
    ...defaultAccount(name, 'keyboard'),
    ...value,
    name,
    inputMode: INPUT_MODES.includes(value.inputMode as InputMode) ? (value.inputMode as InputMode) : 'keyboard',
    carId: getCar(value.carId).id,
    tutorialDone: Boolean(value.tutorialDone),
    skipTutorialPrompt: Boolean(value.skipTutorialPrompt),
    autoThrottle: Boolean(value.autoThrottle),
    weather: WEATHER_TYPES.includes(value.weather as Weather) ? value.weather! : 'clear',
    timeOfDay: TIMES_OF_DAY.includes(value.timeOfDay as TimeOfDay) ? value.timeOfDay! : 'day',
    headlights: Boolean(value.headlights),
    manualTransmission: Boolean(value.manualTransmission),
    racesCompleted: Number.isFinite(value.racesCompleted) ? Number(value.racesCompleted) : 0,
    createdAt: Number.isFinite(value.createdAt) ? Number(value.createdAt) : Date.now(),
    handCalibration: normalizeHandCalibration(value.handCalibration),
  };
}

export class SettingsStore {
  constructor(private readonly storage: Storage | null = safeStorage()) {}

  list(): Account[] {
    const raw = this.read(ACCOUNTS_KEY);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((entry) => normalizeAccount(entry))
        .filter((entry): entry is Account => entry !== null);
    } catch {
      return [];
    }
  }

  find(name: string): Account | undefined {
    return this.list().find((account) => account.name === name);
  }

  currentAccount(): Account | null {
    const name = this.read(CURRENT_KEY);
    return name ? this.find(name) ?? null : null;
  }

  setCurrent(name: string | null): void {
    if (name) this.write(CURRENT_KEY, name);
    else this.removeKey(CURRENT_KEY);
  }

  create(
    rawName: string,
    inputMode: InputMode = this.draftInputMode(),
  ): { ok: true; account: Account } | { ok: false; error: string } {
    const check = validateNickname(rawName, this.list().map((account) => account.name));
    if (!check.ok) return check;
    const account = defaultAccount(check.value, inputMode);
    this.save(account);
    return { ok: true, account };
  }

  createGuest(inputMode: InputMode = this.draftInputMode()): Account {
    return defaultAccount(GUEST_NAME, inputMode);
  }

  save(account: Account): Account {
    const accounts = this.list();
    const index = accounts.findIndex((entry) => entry.name === account.name);
    if (index >= 0) accounts[index] = account;
    else accounts.push(account);
    this.write(ACCOUNTS_KEY, JSON.stringify(accounts));
    return account;
  }

  update(name: string, patch: Partial<Account>): Account | undefined {
    const account = this.find(name);
    if (!account) return undefined;
    const next: Account = { ...account, ...patch, name: account.name };
    this.save(next);
    return next;
  }

  remove(name: string): void {
    this.write(ACCOUNTS_KEY, JSON.stringify(this.list().filter((account) => account.name !== name)));
    if (this.read(CURRENT_KEY) === name) this.removeKey(CURRENT_KEY);
  }

  readBestLap(accountName: string, trackId: string): number {
    const raw = this.read(bestLapKey(accountName, trackId));
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : Number.POSITIVE_INFINITY;
  }

  bestLapAcross(accountName: string, trackIds: readonly string[]): number {
    const recordIds = trackIds.flatMap((id) => id === CAMPUS_TRACK_ID ? CAMPUS_ROUTES.map((route) => route.id) : [id]);
    return recordIds.reduce(
      (best, trackId) => {
        const raw = this.read(`${BEST_PREFIX}:${accountName}:${trackId}`);
        const legacy = raw === null ? Number.NaN : Number(raw);
        const previousLayout = Number(this.read(`${BEST_PREFIX}:${accountName}:${trackId}:layout2`) ?? Number.NaN);
        const previousHills = Number(this.read(`${BEST_PREFIX}:${accountName}:${trackId}:layout3`) ?? Number.NaN);
        return Math.min(best, this.readBestLap(accountName, trackId),
          Number.isFinite(legacy) && legacy > 0 ? legacy : Number.POSITIVE_INFINITY,
          Number.isFinite(previousLayout) && previousLayout > 0 ? previousLayout : Number.POSITIVE_INFINITY,
          Number.isFinite(previousHills) && previousHills > 0 ? previousHills : Number.POSITIVE_INFINITY);
      },
      Number.POSITIVE_INFINITY,
    );
  }

  draftInputMode(): InputMode {
    const value = this.read(DRAFT_MODE_KEY);
    return INPUT_MODES.includes(value as InputMode) ? (value as InputMode) : 'keyboard';
  }

  setDraftInputMode(mode: InputMode): void {
    this.write(DRAFT_MODE_KEY, mode);
  }

  shadowQuality(): ShadowQuality {
    return normalizeShadowQuality(this.read(SHADOW_QUALITY_KEY));
  }

  setShadowQuality(quality: ShadowQuality): void {
    this.write(SHADOW_QUALITY_KEY, normalizeShadowQuality(quality));
  }

  reducedMotion(): boolean {
    const saved = this.read(REDUCED_MOTION_KEY);
    return saved === null ? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) : saved === 'true';
  }
  setReducedMotion(value: boolean): void { this.write(REDUCED_MOTION_KEY, String(value)); }

  clearAll(): void {
    if (!this.storage) return;
    const keys: string[] = [];
    for (let i = 0; i < this.storage.length; i += 1) {
      const key = this.storage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) this.storage.removeItem(key);
  }

  private read(key: string): string | null {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): void {
    try {
      this.storage?.setItem(key, value);
    } catch {
      // Ignore quota/privacy failures: the session still works without persistence.
    }
  }

  private removeKey(key: string): void {
    try {
      this.storage?.removeItem(key);
    } catch {
      // Ignore storage failures.
    }
  }
}
