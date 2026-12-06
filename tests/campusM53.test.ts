import {describe,it,expect} from 'vitest';
import {CAMPUS_BLOCKS,CAMPUS_TREES,HAIQIN_LAWN,insidePatch,insideEnvironment} from '../src/world/campus/CampusEnvironmentData';
import {TRAFFIC_AGENTS,TRAFFIC_LEGS,TRAFFIC_LENGTH,trafficPose} from '../src/world/campus/CampusTraffic';
import {LIFE_ACTORS,CampusLife} from '../src/world/campus/CampusLife';
import {STREET_PROPS} from '../src/world/campus/CampusStreetScenery';
import {TOUR_ROADS,tourRoadDistance} from '../src/world/campus/CampusTourData';
import {canTourDrive,onTourRoad} from '../src/world/campus/CampusDrive';
import {createCampusWorld} from '../src/world/campus/CampusWorld';
import {disposeScene} from '../src/world/disposeScene';
import * as THREE from 'three';

describe('M5.3 campus traffic and streetscape',()=>{
  it('places Haiqin 1 immediately north of 2 with a narrow non-overlapping gap',()=>{
    const [a,b]=CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin');
    expect(a!.z).toBeLessThan(b!.z);expect(Math.abs(a!.x-b!.x)).toBeLessThan(18);
    const dz=b!.z-a!.z,dx=b!.x-a!.x;
    const gap=Math.abs(dx*Math.sin(a!.yaw)+dz*Math.cos(a!.yaw))-(a!.depth+b!.depth)/2;
    expect(gap).toBeGreaterThan(3);expect(gap).toBeLessThan(14);
    expect(a!.width/a!.depth).toBeGreaterThan(2);
  });
  it('uses connected continuous road trajectories for all cars and bikes',()=>{
    expect(TRAFFIC_AGENTS.filter(a=>a.kind==='cycle').length).toBeGreaterThan(20);
    expect(TRAFFIC_AGENTS.filter(a=>a.kind==='car').length).toBeGreaterThan(10);
    expect(LIFE_ACTORS.filter(a=>a.kind==='cycle'||a.kind==='car').every(a=>a.traffic)).toBe(true);
    expect(new Set(TRAFFIC_LEGS.map(l=>l.road).filter(n=>n>=0)).size).toBe(TOUR_ROADS.length);
    for(let i=0;i<TRAFFIC_LEGS.length;i++)expect(TRAFFIC_LEGS[i]!.b).toEqual(TRAFFIC_LEGS[(i+1)%TRAFFIC_LEGS.length]!.a);
    // Exhaustively sample the full periodic path independently of actor speed.
    for(let d=0;d<TRAFFIC_LENGTH;d+=.75){
      const p=trafficPose({kind:'car',offset:d,speed:5,color:0},0);
      expect(onTourRoad(p.x,p.z)).toBe(true);expect(canTourDrive(p.x,p.z)).toBe(true);
    }
    for(const a of TRAFFIC_AGENTS){
      const p=trafficPose(a,30),q=trafficPose(a,30.05);
      expect(Math.hypot(p.x-q.x,p.z-q.z)).toBeLessThan(a.speed*.05*1.25+.01);
    }
  });
  it('adds roadside scenery while preserving roads and intentional grass',()=>{
    expect(STREET_PROPS.length).toBeGreaterThan(65);
    expect(new Set(STREET_PROPS.map(p=>p.kind)).size).toBe(3);
    for(const p of STREET_PROPS){
      expect(tourRoadDistance(p.x,p.z)).toBeGreaterThanOrEqual(9.5);
      expect(insideEnvironment(p.x,p.z,3)).toBe(false);
      expect(insidePatch(HAIQIN_LAWN,p.x,p.z,4)).toBe(false);
    }
    expect(CAMPUS_TREES.some(t=>insidePatch(HAIQIN_LAWN,t.x,t.z,3))).toBe(false);
    const world=createCampusWorld();
    const scenery=world.getObjectByName('campus-street-scenery')!;
    expect(scenery.children.length).toBeLessThanOrEqual(6);
    expect(scenery.children.every(o=>o instanceof THREE.InstancedMesh)).toBe(true);
    disposeScene(world);
  });
  it('renders traffic at its current position and not only at spawn',()=>{
    const life=new CampusLife(),car=TRAFFIC_AGENTS.find(a=>a.kind==='car')!;
    const p=trafficPose(car,120);
    life.advance(120);life.renderNear(new THREE.Vector3(p.x,5,p.z),true);
    expect(life.group.children.some(o=>o instanceof THREE.InstancedMesh&&o.name.startsWith('life-car-body')&&o.count>0)).toBe(true);
    disposeScene(life.group);
  });
});
