import type { TrackDef } from '../world/TrackData';
import { CAMPUS_ROADS, CAMPUS_TRACK_ID } from '../world/CampusRoutes';
import { trackBiome } from '../world/BiomeScenery';

export function createTrackThumbnail(def: TrackDef, width = 260, height = 140): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.className = 'track-thumb';
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  context.scale(ratio, ratio);

  context.fillStyle = '#efe8d9';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = 'rgba(120, 112, 100, 0.14)';
  context.lineWidth = 1;
  for (let x = 12; x < width; x += 16) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 12; y < height; y += 16) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  const campus = def.id === CAMPUS_TRACK_ID;
  const points = campus ? [...CAMPUS_ROADS.flat(),...def.points] : def.points;
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const [x, z] of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const padding = 18;
  const scale = Math.min(
    (width - padding * 2) / Math.max(1, maxX - minX),
    (height - padding * 2) / Math.max(1, maxZ - minZ),
  );
  const offsetX = (width - (maxX - minX) * scale) / 2;
  const offsetY = (height - (maxZ - minZ) * scale) / 2;
  const project = ([x, z]: [number, number]): [number, number] => [
    offsetX + (x - minX) * scale,
    offsetY + (z - minZ) * scale,
  ];

  const biome = trackBiome(def.id);
  if (biome) {
    context.save();
    const tones = biome === 'island' ? ['#86bbc4','#e7cf9e','#cdd8bd'] : biome === 'forest' ? ['#dce3ca','#8da678','#58795c'] : ['#ead8b9','#cfaa7d','#ac7958'];
    context.fillStyle=tones[0]!; context.fillRect(0,0,width,height);
    if(biome==='island') {
      for(const [factor,tone] of [[1.27,tones[1]],[1.12,tones[2]]] as const) {
        context.fillStyle=tone!;context.beginPath();context.ellipse(width/2,height/2,(maxX-minX)*scale*.60*factor,(maxZ-minZ)*scale*.60*factor,0,0,Math.PI*2);context.fill();
      }
    }
    for(let i=0;i<28;i++){
      const x=9+(i*47)%(width-18),y=9+(i*31)%(height-18);
      context.fillStyle=tones[1+i%2]!;
      if(biome==='forest'){context.beginPath();context.moveTo(x,y-7);context.lineTo(x-4,y+3);context.lineTo(x+4,y+3);context.closePath();context.fill();}
      else if(biome==='canyon'){context.fillRect(x-6,y-2,12,4);context.fillRect(x-4,y-5,8,3);}
      else if(Math.hypot((x-width/2)/(width*.42),(y-height/2)/(height*.46))>1){context.fillStyle='#e4efe0';context.fillRect(x-4,y,8,1);}
    }
    context.restore();
  }
  const color = `#${def.theme.accent.toString(16).padStart(6, '0')}`;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  if (campus) {
    for (const road of CAMPUS_ROADS) {
      context.strokeStyle = '#b7b0a2';
      context.lineWidth = 3;
      drawPath(context, road, project, false);
      context.stroke();
    }
    if (!def.layoutId) return canvas; // no fixed starting line before the route is selected
  }
  context.strokeStyle = 'rgba(43, 43, 43, 0.18)';
  context.lineWidth = 9;
  drawPath(context, def.points, project, def.closed);
  context.stroke();
  context.strokeStyle = color;
  context.lineWidth = 5;
  drawPath(context, def.points, project, def.closed);
  context.stroke();

  const [startX, startY] = project(def.points[0]!);
  context.fillStyle = '#2b2b2b';
  context.beginPath();
  context.arc(startX, startY, 4.5, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#f8f3e8';
  context.beginPath();
  context.arc(startX, startY, 1.8, 0, Math.PI * 2);
  context.fill();

  if(!def.closed){const [x,y]=project(def.points.at(-1)!);context.fillStyle='#343735';context.fillRect(x-3,y-3,6,6);}
  return canvas;
}

function drawPath(
  context: CanvasRenderingContext2D,
  points: Array<[number, number]>,
  project: (point: [number, number]) => [number, number],
  closed: boolean,
): void {
  const projected = points.map(project);
  context.beginPath();
  if (projected.length === 0) return;
  context.moveTo(projected[0]![0], projected[0]![1]);
  for (let i = 1; i < projected.length; i += 1) {
    const previous = projected[i - 1]!;
    const current = projected[i]!;
    const midX = (previous[0] + current[0]) / 2;
    const midY = (previous[1] + current[1]) / 2;
    context.quadraticCurveTo(previous[0], previous[1], midX, midY);
  }
  if (closed) {
    const last = projected[projected.length - 1]!;
    const first = projected[0]!;
    context.quadraticCurveTo(last[0], last[1], (last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
    context.closePath();
  } else {
    const last = projected[projected.length - 1]!;
    context.lineTo(last[0], last[1]);
  }
}
