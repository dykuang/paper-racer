import { describe, expect, it } from 'vitest';
import {
  bestLapKey,
  GUEST_NAME,
  normalizeNickname,
  SettingsStore,
  validateNickname,
} from '../src/game/Settings';

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

describe('nickname validation', () => {
  it('trims, enforces 2-12 characters and rejects duplicates', () => {
    expect(normalizeNickname('  纸 车 手  ')).toBe('纸 车 手');
    expect(validateNickname('a', [])).toEqual({ ok: false, error: '昵称至少需要 2 个字符' });
    expect(validateNickname('纸车', [])).toEqual({ ok: true, value: '纸车' });
    expect(validateNickname('一二三四五六七八九十一二三', [])).toEqual({
      ok: false,
      error: '昵称最多 12 个字符',
    });
    expect(validateNickname('Paper', ['paper'])).toEqual({
      ok: false,
      error: '昵称已被使用，换一个吧',
    });
  });
});

describe('account persistence', () => {
  it('persists accounts, current user and profile fields across store instances', () => {
    const storage = new MemoryStorage();
    const first = new SettingsStore(storage);
    const created = first.create('  小明  ', 'keyboard');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.account.name).toBe('小明');
    expect(first.create('小明').ok).toBe(false);

    first.setCurrent('小明');
    first.update('小明', {
      tutorialDone: true,
      carId: 'kraft-kart',
      skipTutorialPrompt: true,
      handCalibration: { x: 0.38, y: 0.62 },
    });

    const second = new SettingsStore(storage);
    const account = second.currentAccount();
    expect(account?.name).toBe('小明');
    expect(account?.tutorialDone).toBe(true);
    expect(account?.skipTutorialPrompt).toBe(true);
    expect(account?.carId).toBe('kraft-kart');
    expect(account?.handCalibration).toEqual({ x: 0.38, y: 0.62 });
    expect(second.list()).toHaveLength(1);
  });

  it('resets legacy or invalid hand calibration to screen center', () => {
    const storage = new MemoryStorage();
    storage.setItem('paper-racer:accounts:v2', JSON.stringify([
      { name: '旧标定', handCalibration: 0.2 },
      { name: '无效标定', handCalibration: { x: 2, y: -1 } },
    ]));
    const store = new SettingsStore(storage);
    expect(store.find('旧标定')?.handCalibration).toEqual({ x: 0.5, y: 0.5 });
    expect(store.find('无效标定')?.handCalibration).toEqual({ x: 0.5, y: 0.5 });
  });

  it('keeps guests out of the stored account list', () => {
    const store = new SettingsStore(new MemoryStorage());
    const guest = store.createGuest('keyboard');
    expect(guest.name).toBe(GUEST_NAME);
    expect(store.list()).toHaveLength(0);
  });

  it('reads the best lap across race tracks', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    storage.setItem(bestLapKey('小明', 'paper-loop'), '61.5');
    storage.setItem(bestLapKey('小明', 'fold-valley'), '54.2');
    expect(store.readBestLap('小明', 'paper-loop')).toBeCloseTo(61.5);
    expect(store.bestLapAcross('小明', ['paper-loop', 'fold-valley', 'kraft-canyon'])).toBeCloseTo(54.2);
    expect(store.readBestLap('小明', 'kraft-canyon')).toBe(Number.POSITIVE_INFINITY);
  });

  it('keeps old-layout records for unlocks without comparing them to new race times', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    storage.setItem('paper-racer:best:小明:paper-loop', '48');
    expect(store.readBestLap('小明', 'paper-loop')).toBe(Number.POSITIVE_INFINITY);
    expect(store.bestLapAcross('小明', ['paper-loop'])).toBe(48);
    storage.setItem(bestLapKey('小明', 'paper-loop'), '75');
    storage.setItem('paper-racer:best:小明:paper-loop:layout2', '45');
    storage.setItem('paper-racer:best:小明:paper-loop:layout3', '42');
    expect(store.readBestLap('小明', 'paper-loop')).toBe(75);
    expect(store.bestLapAcross('小明', ['paper-loop'])).toBe(42);
  });

  it('persists driving conditions and supplies safe defaults for old accounts', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    storage.setItem('paper-racer:accounts:v2', JSON.stringify([{ name: '车手', inputMode: 'keyboard' }]));
    expect(store.find('车手')).toMatchObject({
      weather: 'clear', timeOfDay: 'day', headlights: false, manualTransmission: false,
    });
    store.update('车手', { weather: 'rain', timeOfDay: 'night', headlights: true, manualTransmission: true });
    expect(new SettingsStore(storage).find('车手')).toMatchObject({
      weather: 'rain', timeOfDay: 'night', headlights: true, manualTransmission: true,
    });
  });

  it('persists global shadow quality including guest sessions and resets invalid values', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    expect(store.shadowQuality()).toBe('medium');
    store.setShadowQuality('high');
    expect(new SettingsStore(storage).shadowQuality()).toBe('high');
    storage.setItem('paper-racer:shadow-quality:v1', 'invalid');
    expect(store.shadowQuality()).toBe('medium');
    store.setShadowQuality('low');
    store.clearAll();
    expect(store.shadowQuality()).toBe('medium');
  });

  it('persists dawn and dusk without invalidating old day/night values', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    store.create('晨昏车手');
    for (const timeOfDay of ['dawn', 'dusk', 'day', 'night'] as const) {
      store.update('晨昏车手', { timeOfDay });
      expect(new SettingsStore(storage).find('晨昏车手')?.timeOfDay).toBe(timeOfDay);
    }
  });

  it('clears only paper-racer keys', () => {
    const storage = new MemoryStorage();
    const store = new SettingsStore(storage);
    store.create('保留测试');
    storage.setItem('unrelated-key', 'keep');
    store.clearAll();
    expect(store.list()).toHaveLength(0);
    expect(storage.getItem('unrelated-key')).toBe('keep');
  });
});
