import { GestureController, type DashboardAction, type HandFrame, type TrackedHand } from './GestureController';
import type { HandPoint } from './steeringMath';
import type { ControlState } from '../vehicle/Vehicle';

import visionWasmLoader from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import visionWasmBinary from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

const HAND_LANDMARKER_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

type Category = { categoryName: string; score: number };
type Detection = { landmarks?: HandPoint[][]; handednesses?: Category[][] };
type HandLandmarkerLike = {
  detectForVideo(video: HTMLVideoElement, timestamp: number): Detection;
  close(): void;
};

type Side = 'left' | 'right';
type Previous = { point: HandPoint; time: number };

export class HandIdentity {
  private previous: Partial<Record<Side, Previous>> = {};

  assign(result: Detection, now: number): { frame: HandFrame; uncertain: boolean } {
    const candidates: Partial<Record<Side, TrackedHand>> = {};
    let uncertain = false;
    const landmarks = result.landmarks ?? [];
    for (let i = 0; i < landmarks.length; i++) {
      const label = result.handednesses?.[i]?.[0];
      const hand = decodeHand(landmarks[i]!);
      if (!label || label.score < 0.85 || !hand ||
        (label.categoryName !== 'Left' && label.categoryName !== 'Right')) {
        uncertain = true;
        continue;
      }
      // Hand identity and player-view coordinate mirroring are independent.
      const side: Side = label.categoryName === 'Left' ? 'left' : 'right';
      if (candidates[side]) {
        uncertain = true;
        continue;
      }
      candidates[side] = hand;
    }
    if (candidates.left && candidates.right &&
      distance(candidates.left.palm, candidates.right.palm) < 0.12) uncertain = true;
    for (const side of ['left', 'right'] as const) {
      const hand = candidates[side];
      if (!hand) continue;
      const own = this.previous[side];
      const other = this.previous[side === 'left' ? 'right' : 'left'];
      if (own && now - own.time < 1000 && distance(hand.palm, own.point) > 0.25) uncertain = true;
      if (other &&
        distance(hand.palm, other.point) + 0.04 < (own ? distance(hand.palm, own.point) : 0.12)) {
        uncertain = true;
      }
    }
    if (uncertain) return { frame: {}, uncertain: true };
    for (const side of ['left', 'right'] as const) {
      if (candidates[side]) this.previous[side] = { point: candidates[side]!.palm, time: now };
    }
    return { frame: candidates, uncertain: false };
  }

  reset(): void { this.previous = {}; }
}

function distance(a: HandPoint, b: HandPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function decodeHand(points: HandPoint[]): TrackedHand | undefined {
  if (points.length < 21 || points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
    return undefined;
  }
  const wrist = points[0]!;
  const size = distance(wrist, points[9]!);
  if (size < 0.015) return undefined;
  const folded = [8, 12, 16, 20].filter((i) => distance(points[i]!, wrist) < size * 1.35).length;
  const palm = [0, 5, 9, 13, 17].reduce(
    (sum, i) => ({ x: sum.x + (1 - points[i]!.x) / 5, y: sum.y + points[i]!.y / 5 }),
    { x: 0, y: 0 },
  );
  const pinch = distance(points[4]!, points[8]!) < size * 0.5;
  return {
    palm,
    fist: folded >= 3 && !pinch,
    open: folded <= 1,
    pinch,
  };
}

export class HandSource {
  readonly controller = new GestureController();
  private readonly identity = new HandIdentity();
  private detector?: HandLandmarkerLike;
  private stream?: MediaStream;
  private video?: HTMLVideoElement;
  private loading?: Promise<void>;
  private lastDetection = -Infinity;
  private lastVideoTime = -1;
  private lifecycle = 0;
  private message = '未开启';
  private enabled = false;
  private points: HandPoint[] = [];

  get available(): boolean { return Boolean(this.detector); }
  get status(): string {
    return this.detector && this.message !== '身份不确定，已释放控制' ? this.trackingStatus : this.message;
  }
  get handPoints(): ReadonlyArray<HandPoint> {
    return this.controller.leftVisible || this.controller.rightVisible ? this.points : [];
  }
  get bothLost(): boolean { return this.controller.bothLost; }
  get armedAction(): DashboardAction | undefined { return this.controller.armedAction; }
  get setupStage(): 'neutral' | 'travel' | 'ready' { return this.controller.setupStage; }
  get trackingStatus(): string {
    return `左${this.controller.leftVisible ? '✓' : '—'} 右${this.controller.rightVisible ? '✓' : '—'}`;
  }

  async enable(): Promise<void> {
    if (this.enabled) return this.loading ?? Promise.resolve();
    this.enabled = true;
    this.message = '正在连接摄像头…';
    const lifecycle = ++this.lifecycle;
    this.loading = this.initialize(lifecycle).finally(() => {
      if (this.lifecycle === lifecycle) this.loading = undefined;
    });
    return this.loading;
  }

  disable(): void {
    this.lifecycle += 1;
    this.enabled = false;
    this.loading = undefined;
    this.releaseResources();
    this.message = '未开启';
  }

  detect(now = performance.now()): void {
    if (!this.enabled || !this.detector || !this.video || this.video.readyState < 2) return;
    if (now - this.lastDetection < 1000 / 30) return;
    if (this.video.currentTime === this.lastVideoTime) return;
    this.lastDetection = now;
    this.lastVideoTime = this.video.currentTime;
    try {
      const result = this.identity.assign(this.detector.detectForVideo(this.video, Math.max(1, Math.round(now))), now);
      this.controller.ingest(result.frame, now);
      if (result.uncertain) this.controller.invalidate(true, true);
      this.points = [result.frame.left?.palm, result.frame.right?.palm].filter((p): p is HandPoint => Boolean(p));
      this.message = result.uncertain ? '身份不确定，已释放控制' : this.trackingStatus;
    } catch (error) {
      console.error('手部追踪失败', error);
      this.enabled = false;
      this.releaseResources();
      this.message = '手部追踪失败，请切换键盘或重新启用';
    }
  }

  update(now = performance.now()): ControlState { return this.controller.update(now); }
  consumeAction(): DashboardAction | undefined { return this.controller.consumeAction(); }
  calibrate(): boolean { return this.controller.calibrate(); }
  resetCalibration(): void { this.controller.reset(); this.identity.reset(); }
  dispose(): void { this.disable(); }

  private releaseResources(): void {
    this.detector?.close();
    this.detector = undefined;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video.remove();
    }
    this.video = undefined;
    this.lastDetection = -Infinity;
    this.lastVideoTime = -1;
    this.points = [];
    this.controller.reset();
    this.identity.reset();
  }

  private async initialize(lifecycle: number): Promise<void> {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.message = '请通过 HTTPS 或 localhost 使用支持摄像头的浏览器';
      this.enabled = false;
      return;
    }
    let loadingModel = false;
    try {
      const { HandLandmarker } = await import('@mediapipe/tasks-vision');
      if (!this.isCurrent(lifecycle)) return;
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      if (!this.isCurrent(lifecycle)) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      const video = document.createElement('video');
      this.video = video;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.srcObject = stream;
      video.setAttribute('aria-hidden', 'true');
      video.className = 'camera-source';
      document.body.append(video);
      await video.play();
      if (!this.isCurrent(lifecycle)) return;
      this.message = '正在加载手势识别模型…';
      loadingModel = true;
      const detector = await HandLandmarker.createFromOptions({
        wasmLoaderPath: visionWasmLoader, wasmBinaryPath: visionWasmBinary,
      }, {
        baseOptions: { modelAssetPath: HAND_LANDMARKER_MODEL },
        runningMode: 'VIDEO', numHands: 2,
      }) as HandLandmarkerLike;
      if (!this.isCurrent(lifecycle)) {
        detector.close();
        return;
      }
      this.detector = detector;
      this.message = '请标定双手';
    } catch (error) {
      if (!this.isCurrent(lifecycle)) return;
      const errorName = error instanceof DOMException ? error.name : '';
      this.message = errorName === 'NotAllowedError' || errorName === 'SecurityError'
        ? '摄像头权限被拒绝，请在浏览器中允许'
        : errorName === 'NotFoundError' ? '未找到可用摄像头'
          : errorName === 'NotReadableError' ? '摄像头正被其他应用占用'
            : loadingModel ? '手势模型加载失败，请检查网络'
              : '摄像头启动失败，请检查设备与权限';
      console.error('无法初始化摄像头手势控制', error);
      this.enabled = false;
      this.releaseResources();
    }
  }

  private isCurrent(lifecycle: number): boolean {
    return this.enabled && this.lifecycle === lifecycle;
  }
}
