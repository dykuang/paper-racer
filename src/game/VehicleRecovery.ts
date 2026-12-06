import * as THREE from 'three';
import type { TrackProjection } from '../world/TrackBuilder';
import { CAR_CIRCLE_OFFSET, CAR_CIRCLE_RADIUS } from '../world/colliders';
export type RecoveryBlocker={x:number;z:number;y:number;radius:number};
/** Try the original cross-section first, then earlier cross-sections. Never
 * advance race progress to escape a blocker. */
export function chooseRecovery(at:(back:number)=>TrackProjection,halfWidth:number,blockers:readonly RecoveryBlocker[]):{projection:TrackProjection;position:THREE.Vector3;clear:boolean}{
  const offsets=[0];
  for(let i=1;i<=Math.floor(Math.max(0,halfWidth-CAR_CIRCLE_RADIUS-.15)/.65);i++)offsets.push(i*.65,-i*.65);
  let fallback:{projection:TrackProjection;position:THREE.Vector3;clear:boolean}|undefined;
  let score=-Infinity;
  for(const back of [0,2,4,6,9,12]){
    const projection=at(back),forward=projection.tangent.clone().setY(0).normalize();
    for(const offset of offsets){
      const position=projection.position.clone().addScaledVector(projection.right,offset);
      let gap=Infinity;
      for(const blocker of blockers){
        if(Math.abs(blocker.y-position.y)>1.6)continue;
        const dx=blocker.x-position.x,dz=blocker.z-position.z;
        const along=THREE.MathUtils.clamp(dx*forward.x+dz*forward.z,-CAR_CIRCLE_OFFSET,CAR_CIRCLE_OFFSET);
        gap=Math.min(gap,Math.hypot(dx-along*forward.x,dz-along*forward.z)-blocker.radius-CAR_CIRCLE_RADIUS);
      }
      const candidate={projection:{...projection,lateralOffset:offset},position,clear:gap>=.22};
      if(candidate.clear)return candidate;
      if(gap>score){score=gap;fallback=candidate;}
    }
  }
  return fallback!;
}
