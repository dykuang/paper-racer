import { bestLapKey } from './Settings';

export type LapUpdate = {
  lap: number;
  nextCheckpoint: number;
  lapTime: number;
  bestLap: number;
  totalTime: number;
  splitTimes: number[];
  penaltyTime: number;
  offRouteTime: number;
  finished: boolean;
  record: boolean;
};

const CHECKPOINTS = 8;
export const VEHICLE_RESET_PENALTY = 5;
export const OFF_ROUTE_GRACE = 1;
export const OFF_ROUTE_PENALTY_RATE = 1;

export class RaceSession {
  readonly previousBest: number;
  private lap = 1;
  private nextCheckpoint = 1;
  private lastAlongT = 0;
  private lapTime = 0;
  private totalTime = 0;
  private penaltyTime = 0;
  private offRouteTime = 0;
  private splitTimes: number[] = [];
  private readonly bestKey: string;
  private bestLap: number;

  constructor(
    readonly laps: number,
    account = 'guest',
    trackId = 'paper-loop',
    readonly closed = true,
  ) {
    this.bestKey = bestLapKey(account, trackId);
    this.previousBest = this.loadBest();
    this.bestLap = this.previousBest;
  }

  /** Most recent accepted route progress; off-road projections never change it. */
  get recoveryAlongT(): number { return this.lastAlongT; }

  /** Charge one manual recovery, without granting a checkpoint, lap or record. */
  penalizeVehicleReset(recoveryAlongT=this.lastAlongT): boolean {
    if (this.finished) return false;
    this.penaltyTime += VEHICLE_RESET_PENALTY;
    this.totalTime += VEHICLE_RESET_PENALTY;
    this.lapTime += VEHICLE_RESET_PENALTY;
    this.offRouteTime = 0;
    // Rewind only, never grant a checkpoint or count a lap by teleporting.
    if(Number.isFinite(recoveryAlongT))this.lastAlongT=Math.max(0,Math.min(this.lastAlongT,recoveryAlongT));
    return true;
  }

  get finished(): boolean {
    return this.lap > this.laps;
  }

  update(alongT: number, dt: number, onRoute = true): LapUpdate {
    if (this.finished) return this.snapshot();
    const previousOffRoute = this.offRouteTime;
    this.offRouteTime = onRoute ? 0 : previousOffRoute + dt;
    const penalty = onRoute ? 0 : OFF_ROUTE_PENALTY_RATE * Math.max(0,
      Math.max(0, this.offRouteTime - OFF_ROUTE_GRACE) - Math.max(0, previousOffRoute - OFF_ROUTE_GRACE));
    this.penaltyTime += penalty;
    this.totalTime += dt + penalty;
    this.lapTime += dt + penalty;

    if (!onRoute) return this.snapshot();
    if (!this.closed) {
      // Single-stage point-to-point: no seam wrap and no finish without ordered gates.
      if (alongT >= this.lastAlongT && alongT <= this.lastAlongT + 0.5) {
        while (this.nextCheckpoint < CHECKPOINTS && this.lastAlongT < this.nextCheckpoint / CHECKPOINTS && alongT >= this.nextCheckpoint / CHECKPOINTS - 0.005) this.nextCheckpoint++;
        if (this.nextCheckpoint === CHECKPOINTS && alongT >= 1 - 1e-8) {
          this.splitTimes.push(this.lapTime);
          if (this.lapTime < this.bestLap) { this.bestLap = this.lapTime; this.saveBest(this.bestLap); }
          this.lap = this.laps + 1;
        }
      }
      this.lastAlongT = alongT;
      return this.snapshot();
    }
    if (alongT < this.lastAlongT - 0.5) {
      if (this.nextCheckpoint === CHECKPOINTS) {
        this.splitTimes.push(this.lapTime);
        if (this.lapTime < this.bestLap) {
          this.bestLap = this.lapTime;
          this.saveBest(this.bestLap);
        }
        this.lap += 1;
        this.lapTime = 0;
        this.nextCheckpoint = 1;
      }
    } else if (alongT <= this.lastAlongT + 0.5) {
      while (this.nextCheckpoint < CHECKPOINTS &&
             this.lastAlongT < this.nextCheckpoint / CHECKPOINTS &&
             alongT >= this.nextCheckpoint / CHECKPOINTS - 0.005) {
        this.nextCheckpoint += 1;
      }
    }

    this.lastAlongT = alongT;
    return this.snapshot();
  }

  snapshot(): LapUpdate {
    return {
      lap: this.lap,
      nextCheckpoint: this.nextCheckpoint,
      lapTime: this.lapTime,
      bestLap: this.bestLap,
      totalTime: this.totalTime,
      penaltyTime: this.penaltyTime,
      offRouteTime: this.offRouteTime,
      splitTimes: [...this.splitTimes],
      finished: this.finished,
      record: Number.isFinite(this.previousBest) && this.bestLap < this.previousBest,
    };
  }

  reset(): void {
    this.lap = 1;
    this.nextCheckpoint = 1;
    this.lastAlongT = 0;
    this.lapTime = 0;
    this.totalTime = 0;
    this.penaltyTime = 0;
    this.offRouteTime = 0;
    this.splitTimes = [];
  }

  private loadBest(): number {
    try {
      const saved = typeof window === 'undefined' ? null : window.localStorage.getItem(this.bestKey);
      const value = saved === null ? Number.NaN : Number(saved);
      return Number.isFinite(value) && value > 0 ? value : Number.POSITIVE_INFINITY;
    } catch {
      return Number.POSITIVE_INFINITY;
    }
  }

  private saveBest(value: number): void {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(this.bestKey, String(value));
    } catch {
      // Storage may be disabled; lap timing remains available for this run.
    }
  }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const totalMilliseconds = Math.max(0, Math.round(seconds * 1000));
  const minutes = Math.floor(totalMilliseconds / 60000);
  const wholeSeconds = Math.floor(totalMilliseconds / 1000) % 60;
  const milliseconds = totalMilliseconds % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(wholeSeconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}
