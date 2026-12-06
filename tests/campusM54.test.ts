import {describe,it,expect} from 'vitest';
import {buildTourGraph,planLandmarkRoute,CampusAutoDriver} from '../src/world/campus/CampusAutoRoute';
import {tourSpawn} from '../src/world/campus/CampusTourData';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {createVehicleState} from '../src/vehicle/Vehicle';
import {GUIDE_POINTS} from '../src/world/campus/CampusStory';
import {CampusExhibit,DISCOVERIES,discoveryFor,canExplore,loadDiscoveries,saveDiscoveries} from '../src/world/campus/CampusExplore';
import * as THREE from 'three';
describe('M5.4 destinations and discoveries',()=>{
  it('finds the shortest partial-edge path and rejects disconnected goals',()=>{
    const g=buildTourGraph([[[0,0],[10,0],[10,10]],[[0,0],[0,10],[10,10]],[[30,30],[40,30]]]);
    expect(planLandmarkRoute(2,0,8,0,g)?.length).toBeCloseTo(6);
    expect(planLandmarkRoute(2,0,10,4,g)?.length).toBeCloseTo(12);
    expect(planLandmarkRoute(2,0,35,30,g)).toBeNull();
  });
  it('reaches every destination on the real road graph without crossing terrain',()=>{
    const s=tourSpawn();
    for(const p of GUIDE_POINTS){
      const plan=planLandmarkRoute(s.x,s.z,p.x,p.z);
      expect(plan).not.toBeNull();
      for(let i=0;i<plan!.legs.length;i++){
        const l=plan!.legs[i]!;
        if(i)expect(l.a).toEqual(plan!.legs[i-1]!.b);
        for(let j=0;j<=Math.ceil(l.length);j++){
          const t=j/Math.max(1,Math.ceil(l.length)),x=l.a[0]+(l.b[0]-l.a[0])*t,z=l.a[1]+(l.b[1]-l.a[1])*t;
          expect(onTourRoad(x,z)).toBe(true);expect(canTourDrive(x,z)).toBe(true);
        }
      }
    }
    const p=GUIDE_POINTS.find(p=>p.id==='library')!,plan=planLandmarkRoute(s.x,s.z,p.x,p.z)!;
    const driver=new CampusAutoDriver(createVehicleState(s.x,s.z,s.yaw),plan);
    for(let i=0;i<50000&&!driver.completed&&!driver.blocked;i++)driver.tick(.05);
    expect(driver.completed).toBe(true);expect(driver.blocked).toBe(false);
    expect(canExplore(p,driver.state.x,driver.state.z)).toBe(true);
  },20000);
  it('uses unique persistent discoveries and rigid distinct exhibit models',()=>{
    expect(new Set(DISCOVERIES.map(d=>d.id)).size).toBe(DISCOVERIES.length);
    expect(new Set(DISCOVERIES.map(d=>d.kind)).size).toBe(7);
    let value='';const storage={getItem:()=>value,setItem:(_k:string,v:string)=>{value=v;}};
    const d=discoveryFor(GUIDE_POINTS[0]!)!;saveDiscoveries(storage,new Set([d.id,'invalid']));
    expect([...loadDiscoveries(storage)]).toEqual([d.id]);
    expect(canExplore(GUIDE_POINTS[0]!,99999,99999)).toBe(false);
    const e=new CampusExhibit();
    for(const kind of new Set(DISCOVERIES.map(d=>d.kind))){
      e.open(kind,new THREE.Vector3());expect(e.group.visible).toBe(true);
      const hinge=e.group.children.find(c=>c instanceof THREE.Group)!;
      expect(hinge.children[0]!.rotation.x).toBeLessThan(-1);
      e.update(4);expect(Math.abs(hinge.children[0]!.rotation.x)).toBeLessThan(.1);
    }
    e.hide();expect(e.group.visible).toBe(false);e.dispose();
    const quiet=new CampusExhibit(true);quiet.open('book',new THREE.Vector3());
    expect(quiet.group.children.find(c=>c instanceof THREE.Group)!.children[0]!.rotation.x).toBe(0);quiet.dispose();
  });
});
