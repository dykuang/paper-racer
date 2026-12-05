import * as THREE from 'three';
import { CAMPUS_BLOCKS } from './CampusEnvironmentData';
import { landmark } from './CampusLandmarkData';
import { TOUR_BOUNDS,overviewDistance } from './CampusTourData';

export const INTRO_DURATION=4.6;
const smooth=(t:number)=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function introPose(time:number,aspect:number,fov=35){
  const h=CAMPUS_BLOCKS.find(b=>b.kind==='haiqin'&&b.id.endsWith('-4'))!;
  const l=landmark('library'),a=landmark('administration');
  const scale=Math.max(1,1/aspect);
  const targets=[new THREE.Vector3(h.x,12,h.z-27),new THREE.Vector3((l.x+a.x)/2,15,(l.z+a.z)/2),new THREE.Vector3(TOUR_BOUNDS.x,0,TOUR_BOUNDS.z)];
  const dirs=[new THREE.Vector3(.8,.62,.9),new THREE.Vector3(.4,.72,1),new THREE.Vector3(.36,.82,.45)].map(v=>v.normalize());
  const distances=[155*scale,170*scale,overviewDistance(aspect,fov)];
  // Hold the close view while Haiqin unfolds; move to the book wings only
  // when their unfold starts, then pull out after the rest has become visible.
  const t=time<1.15?0:time<2.2?smooth((time-1.15)/1.05):time<2.95?1:1+smooth((time-2.95)/(INTRO_DURATION-2.95));
  const i=Math.min(1,Math.floor(t)),alpha=t-i;
  const target=targets[i]!.clone().lerp(targets[i+1]!,alpha);
  const dir=dirs[i]!.clone().lerp(dirs[i+1]!,alpha).normalize();
  const distance=distances[i]!+(distances[i+1]!-distances[i]!)*alpha;
  return {target,position:target.clone().addScaledVector(dir,distance),distance};
}
