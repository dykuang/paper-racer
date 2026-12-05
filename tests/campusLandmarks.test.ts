import * as THREE from 'three';
import { describe,it,expect } from 'vitest';
import { LANDMARKS, LANDMARK_FOOTPRINTS, BOOK_HEIGHT, TEACH_PIERS, TEACH_LENGTH, GATE_FEET, insideLandmark, localPoint, landmark } from '../src/world/campus/CampusLandmarkData';
import { createCampusLandmarks } from '../src/world/campus/CampusLandmarks';
import { TOUR_ROADS, withinTourBounds, tourRoadDistance } from '../src/world/campus/CampusTourData';
import { disposeScene } from '../src/world/disposeScene';
import { paperCacheSize } from '../src/world/PaperMaterial';

describe('campus landmarks M2',()=>{
  it('has four distinct named model groups on the shared atlas',()=>{
    const before=paperCacheSize(), group=createCampusLandmarks();
    for(const l of LANDMARKS){
      expect(withinTourBounds(l.x,l.z)).toBe(true);
      const model=group.getObjectByName('landmark-'+l.id)!;
      expect(model).toBeDefined();
      const b=new THREE.Box3().setFromObject(model);
      expect(b.max.y).toBeGreaterThan(l.height-1);
      expect(model.children.length).toBeGreaterThan(3);
    }
    expect(BOOK_HEIGHT).toBeGreaterThan(40);
    expect(TEACH_LENGTH).toBeGreaterThan(400);
    disposeScene(group); expect(paperCacheSize()).toBe(before);
  });
  it('has substantial teaching structure but skips piers near roads',()=>{
    expect(TEACH_PIERS.length).toBeGreaterThan(30);
    for(const p of TEACH_PIERS){
      const w=localPoint(landmark('teaching'),p.x,p.z);
      expect(tourRoadDistance(w.x,w.z)).toBeGreaterThanOrEqual(12);
    }
    expect(GATE_FEET.length).toBe(4);
  });
  it('keeps road centrelines and vehicle clearance free of solid footprints',()=>{
    for(const road of TOUR_ROADS) for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2);
      for(let j=0;j<=n;j++){
        const t=j/n;
        expect(insideLandmark(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,1.7)).toBe(false);
      }
    }
    for(const f of LANDMARK_FOOTPRINTS) expect(insideLandmark(f.x,f.z)).toBe(true);
  });
  it('keeps the arch drive-through clear',()=>{
    const g=landmark('rainbow');
    expect(insideLandmark(g.x,g.z,1.7)).toBe(false);
  });
});
