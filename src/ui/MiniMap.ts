import type { BuiltTrack } from '../world/TrackBuilder';

const SIZE = 192;
const PADDING = 16;
const PIXEL_RATIO = 2;

type Point = { x: number; z: number };
type MapTransform = { scale: number; offsetX: number; offsetY: number };

export function mapTransform(points: readonly Point[]): MapTransform {
  const xs = points.map((point) => point.x);
  const zs = points.map((point) => point.z);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const scale = (SIZE - PADDING * 2) / Math.max(maxX - minX, maxZ - minZ, 1);
  return {
    scale,
    offsetX: SIZE / 2 - (minX + maxX) * scale / 2,
    offsetY: SIZE / 2 - (minZ + maxZ) * scale / 2,
  };
}

export function mapPoint(point: Point, transform: MapTransform): { x: number; y: number } {
  return {
    x: point.x * transform.scale + transform.offsetX,
    y: point.z * transform.scale + transform.offsetY,
  };
}

export class MiniMap {
  private readonly context: CanvasRenderingContext2D;
  private readonly background: HTMLCanvasElement;
  private transform?: MapTransform;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to create minimap canvas context');
    this.context = context;
    this.background = document.createElement('canvas');
    this.canvas.width = this.background.width = SIZE * PIXEL_RATIO;
    this.canvas.height = this.background.height = SIZE * PIXEL_RATIO;
  }

  setTrack(track: BuiltTrack): void {
    const context = this.background.getContext('2d');
    if (!context) throw new Error('Unable to create minimap background context');
    const points = track.samples.map((sample) => sample.position);
    const transform = mapTransform(points);
    this.transform = transform;
    context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
    context.clearRect(0, 0, SIZE, SIZE);
    context.beginPath();
    points.forEach((point, index) => {
      const position = mapPoint(point, transform);
      if (index === 0) context.moveTo(position.x, position.y);
      else context.lineTo(position.x, position.y);
    });
    if (track.def.closed) context.closePath();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#b7aa96';
    context.lineWidth = 10;
    context.stroke();
    context.strokeStyle = '#777c78';
    context.lineWidth = 6;
    context.stroke();
  }

  draw(player: Point & { yaw: number }, rivals: readonly Point[]): void {
    if (!this.transform) return;
    const context = this.context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.drawImage(this.background, 0, 0);
    context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
    for (const rival of rivals) {
      const point = mapPoint(rival, this.transform);
      context.beginPath();
      context.arc(point.x, point.y, 3.2, 0, Math.PI * 2);
      context.fillStyle = '#3f7c7a';
      context.fill();
      context.strokeStyle = '#fff9ef';
      context.lineWidth = 1.5;
      context.stroke();
    }

    const point = mapPoint(player, this.transform);
    context.save();
    context.translate(Math.max(8, Math.min(SIZE - 8, point.x)), Math.max(8, Math.min(SIZE - 8, point.y)));
    context.rotate(-player.yaw);
    context.beginPath();
    context.moveTo(0, -7);
    context.lineTo(5, 5);
    context.lineTo(0, 3);
    context.lineTo(-5, 5);
    context.closePath();
    context.fillStyle = '#d15a40';
    context.fill();
    context.strokeStyle = '#fff9ef';
    context.lineWidth = 1.5;
    context.stroke();
    context.restore();
  }
}
