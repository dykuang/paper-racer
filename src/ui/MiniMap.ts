import type { BranchMap } from '../world/ShortcutCourse';
import type { BuiltTrack } from '../world/TrackBuilder';
import { CAMPUS_ROADS, CAMPUS_TRACK_ID } from '../world/CampusRoutes';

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
    const campus = track.def.id === CAMPUS_TRACK_ID;
    const roads = campus ? CAMPUS_ROADS.map(road => road.map(([x,z]) => ({x,z}))) : [];
    const transform = mapTransform([...points, ...roads.flat()]);
    this.transform = transform;
    context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
    context.clearRect(0, 0, SIZE, SIZE);
    context.fillStyle='#f4efe4'; context.fillRect(0,0,SIZE,SIZE);
    context.strokeStyle='#c8bdab55'; context.lineWidth=0.6;
    for(let i=8;i<SIZE;i+=12){context.beginPath();context.moveTo(i,0);context.lineTo(i,SIZE);context.moveTo(0,i);context.lineTo(SIZE,i);context.stroke();}
    context.fillStyle='#625e55';context.font='bold 9px monospace';context.textAlign='right';context.fillText('N ↑',SIZE-5,12);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    if (campus) {
      context.strokeStyle = '#b8b1a3'; context.lineWidth = 3;
      for (const road of roads) {
        context.beginPath();
        road.forEach((p,i) => { const q = mapPoint(p, transform); if (i) context.lineTo(q.x,q.y); else context.moveTo(q.x,q.y); });
        context.stroke();
      }
    }
    context.beginPath();
    points.forEach((point, index) => {
      const position = mapPoint(point, transform);
      if (index === 0) context.moveTo(position.x, position.y);
      else context.lineTo(position.x, position.y);
    });
    if (track.def.closed) context.closePath();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = campus ? '#fff7e7' : '#b7aa96';
    context.lineWidth = campus ? 7 : 10;
    context.stroke();
    context.strokeStyle = campus ? '#a64b38' : '#356d69';
    context.lineWidth = campus ? 3.5 : 6;
    context.stroke();
    if (campus) {
      // Ordered direction markers at fixed progress, including both passes of a crossing.
      for (let k = 1; k <= 7; k++) {
        const sample = track.samples[Math.floor(k * (points.length - 1) / 8)]!;
        const p = mapPoint(sample.position, transform);
        context.save(); context.translate(p.x,p.y);
        context.rotate(Math.atan2(sample.tangent.x,-sample.tangent.z));
        context.fillStyle = '#fff7e7'; context.beginPath(); context.moveTo(0,-4); context.lineTo(3,2); context.lineTo(-3,2); context.closePath(); context.fill(); context.restore();
      }
      const mark = (point: Point, label: string, color: string) => {
        const p = mapPoint(point, transform);
        context.beginPath(); context.arc(p.x,p.y,7,0,Math.PI*2); context.fillStyle=color; context.fill();
        context.fillStyle='#fff'; context.font='bold 9px sans-serif'; context.textAlign='center'; context.textBaseline='middle'; context.fillText(label,p.x,p.y);
      };
      mark(points[0]!,track.def.closed?'S/F':'S','#3f7c7a');
      if (!track.def.closed) mark(points.at(-1)!,'F','#343735');
    }
  }

  draw(player: Point & { yaw: number }, rivals: readonly Point[],branches:readonly BranchMap[]=[]): void {
    if (!this.transform) return;
    const context = this.context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.drawImage(this.background, 0, 0);
    context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
    for(const branch of branches){
      if(branch.hidden&&!branch.open)continue;
      context.beginPath();context.setLineDash(branch.open?[]:[3,3]);context.strokeStyle=branch.open?'#c27e35':'#9b988a';context.lineWidth=2.8;
      branch.points.forEach((point,i)=>{const p=mapPoint(point,this.transform!);if(i)context.lineTo(p.x,p.y);else context.moveTo(p.x,p.y);});context.stroke();context.setLineDash([]);
    }
    for (const rival of rivals) {
      const point = mapPoint(rival, this.transform);
      context.beginPath();
      context.arc(point.x, point.y, 4.3, 0, Math.PI * 2);
      context.fillStyle = '#3f7c7a';
      context.fill();
      context.strokeStyle = '#fff9ef';
      context.lineWidth = 1.8;
      context.stroke();
    }

    const point = mapPoint(player, this.transform);
    context.save();
    context.translate(Math.max(12, Math.min(SIZE - 12, point.x)), Math.max(12, Math.min(SIZE - 12, point.y)));
    context.rotate(-player.yaw);
    context.beginPath();
    context.moveTo(0, -10);
    context.lineTo(7, 7);
    context.lineTo(0, 4);
    context.lineTo(-7, 7);
    context.closePath();
    context.fillStyle = '#d15a40';
    context.fill();
    context.strokeStyle = '#fff9ef';
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }
}
