import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HandIdentity, HandSource } from '../src/input/HandSource';

const mocks = vi.hoisted(() => {
  const close = vi.fn();
  const detector = { detectForVideo: vi.fn(() => ({ landmarks: [], handednesses: [] })), close };
  return { close, detector, createFromOptions: vi.fn(async (_files: unknown, _options: unknown) => detector), getUserMedia: vi.fn() };
});

vi.mock('@mediapipe/tasks-vision', () => ({
  HandLandmarker: { createFromOptions: mocks.createFromOptions },
}));

function handAt(x: number) {
  const points = Array.from({ length: 21 }, () => ({ x, y: 0.5 }));
  points[5] = { x: x - 0.04, y: 0.42 };
  points[9] = { x, y: 0.4 };
  points[13] = { x: x + 0.04, y: 0.42 };
  points[17] = { x: x + 0.08, y: 0.44 };
  for (const i of [8, 12, 16, 20]) points[i] = { x, y: 0.2 };
  points[4] = { x: x - 0.12, y: 0.5 };
  return points;
}

function camera() {
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] };
  const video = {
    readyState: 2, currentTime: 1, muted: false, playsInline: false, autoplay: false, srcObject: null,
    className: '', setAttribute: vi.fn(), play: vi.fn(async () => undefined), pause: vi.fn(), remove: vi.fn(),
  };
  return { track, stream, video };
}

let cam: ReturnType<typeof camera>;

beforeEach(() => {
  cam = camera();
  vi.clearAllMocks();
  vi.stubGlobal('window', { isSecureContext: true });
  vi.stubGlobal('document', { createElement: () => cam.video, body: { append: vi.fn() } });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: mocks.getUserMedia } });
  mocks.getUserMedia.mockResolvedValue(cam.stream);
  mocks.createFromOptions.mockResolvedValue(mocks.detector);
});

afterEach(() => vi.unstubAllGlobals());

describe('camera lifecycle and identity', () => {
  it('uses anatomical labels and player-view coordinates regardless of detection order', () => {
    const identity = new HandIdentity();
    const labels = (name: string) => [{ categoryName: name, score: 0.99 }];
    const result = identity.assign({
      landmarks: [handAt(0.75), handAt(0.25)],
      handednesses: [labels('Left'), labels('Right')],
    }, 100);
    expect(result.uncertain).toBe(false);
    expect(result.frame.left!.palm.x).toBeLessThan(result.frame.right!.palm.x);
    const reordered = identity.assign({
      landmarks: [handAt(0.25), handAt(0.75)],
      handednesses: [labels('Right'), labels('Left')],
    }, 140);
    expect(reordered.frame.left!.palm.x).toBeCloseTo(result.frame.left!.palm.x);
  });

  it('assigns a single hand by its anatomical label, not its screen position', () => {
    const identity = new HandIdentity();
    const left = identity.assign({
      landmarks: [handAt(0.25)],
      handednesses: [[{ categoryName: 'Left', score: 0.99 }]],
    }, 100);
    expect(left.frame.left).toBeDefined();
    expect(left.frame.right).toBeUndefined();
    identity.reset();
    const right = identity.assign({
      landmarks: [handAt(0.75)],
      handednesses: [[{ categoryName: 'Right', score: 0.99 }]],
    }, 100);
    expect(right.frame.right).toBeDefined();
    expect(right.frame.left).toBeUndefined();
  });

  it('rejects uncertain labels, overlapping hands and swapped identities after loss', () => {
    const identity = new HandIdentity();
    const label = (name: string, score = 0.99) => [{ categoryName: name, score }];
    identity.assign({ landmarks: [handAt(0.75), handAt(0.25)],
      handednesses: [label('Left'), label('Right')] }, 100);
    expect(identity.assign({ landmarks: [handAt(0.75)],
      handednesses: [label('Right')] }, 1500)).toEqual({ frame: {}, uncertain: true });
    expect(identity.assign({ landmarks: [handAt(0.5), handAt(0.52)],
      handednesses: [label('Right'), label('Left')] }, 1600).uncertain).toBe(true);
    expect(identity.assign({ landmarks: [handAt(0.75)],
      handednesses: [label('Left', 0.5)] }, 1700).uncertain).toBe(true);
  });

  it('releases the camera when disabled and requests two hands', async () => {
    const source = new HandSource();
    await source.enable();
    expect(source.available).toBe(true);
    expect(mocks.createFromOptions.mock.calls[0]![1]).toMatchObject({ numHands: 2 });
    source.disable();
    expect(cam.track.stop).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalledOnce();
    expect(cam.video.remove).toHaveBeenCalledOnce();
  });

  it('handles denied permission without activating the detector', async () => {
    mocks.getUserMedia.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const source = new HandSource();
    await source.enable();
    expect(source.available).toBe(false);
    expect(source.status).toContain('权限被拒绝');
    log.mockRestore();
  });

  it('does not repeatedly process a frozen camera frame', async () => {
    const source = new HandSource();
    await source.enable();
    source.detect(1000);
    source.detect(1100);
    expect(mocks.detector.detectForVideo).toHaveBeenCalledOnce();
    cam.video.currentTime = 2;
    source.detect(1200);
    expect(mocks.detector.detectForVideo).toHaveBeenCalledTimes(2);
    source.disable();
  });

  it('stops a stream that arrives after disabling', async () => {
    let provide!: (stream: typeof cam.stream) => void;
    mocks.getUserMedia.mockReturnValue(new Promise((resolve) => { provide = resolve; }));
    const source = new HandSource();
    const enabling = source.enable();
    await vi.waitFor(() => expect(mocks.getUserMedia).toHaveBeenCalledOnce());
    source.disable();
    provide(cam.stream);
    await enabling;
    expect(cam.track.stop).toHaveBeenCalledOnce();
    expect(cam.video.play).not.toHaveBeenCalled();
  });

  it('closes a detector that arrives after disabling', async () => {
    let provide!: (detector: typeof mocks.detector) => void;
    mocks.createFromOptions.mockReturnValue(new Promise((resolve) => { provide = resolve; }));
    const source = new HandSource();
    const enabling = source.enable();
    await vi.waitFor(() => expect(mocks.createFromOptions).toHaveBeenCalledOnce());
    source.disable();
    provide(mocks.detector);
    await enabling;
    expect(cam.track.stop).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalledOnce();
  });
});
