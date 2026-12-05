import { describe, expect, it } from 'vitest';
import { CAMPUS_EDGES, CAMPUS_ROADS, CAMPUS_ROUTES, selectCampusRoute, campusRouteEdges, CAMPUS_JUNCTIONS, campusRoadDistance } from '../src/world/CampusRoutes';
import { SYSU_ZHUHAI, PAPER_LOOP, getTrackDef, resolveRaceTrack } from '../src/world/TrackData';
import { buildTrack, createTrackMeshes } from '../src/world/TrackBuilder';
import { bestLapKey } from '../src/game/Settings';
import { generateObstacles } from '../src/world/Obstacles';
import { disposeScene } from '../src/world/disposeScene';

describe('SYSU Zhuhai network routes', () => {
  it('contains open, closed and repeated-junction routes using distinct real graph edges', () => {
    expect(CAMPUS_ROUTES.some(r=>!r.closed)).toBe(true);
    expect(CAMPUS_ROUTES.some(r=>r.closed && new Set(r.nodes).size<r.nodes.length)).toBe(true);
    expect(CAMPUS_ROUTES.some(r=>!r.closed && new Set(r.nodes).size<r.nodes.length)).toBe(true);
    expect(CAMPUS_ROADS.length).toBe(CAMPUS_EDGES.length);
    expect(CAMPUS_JUNCTIONS).toHaveLength(44);
    expect(CAMPUS_EDGES).toHaveLength(62);
    expect(CAMPUS_ROUTES).toHaveLength(76);
    expect(CAMPUS_ROADS.some(road=>road.length>10)).toBe(true);
    for(const road of CAMPUS_ROADS) for(const [x,z] of road) expect(campusRoadDistance(x,z,road)).toBeLessThan(1e-6);
    expect(new Set(CAMPUS_ROUTES.map(r=>r.id)).size).toBe(CAMPUS_ROUTES.length);
    for(const route of CAMPUS_ROUTES){
      const edges=campusRouteEdges(route);
      expect(new Set(edges.map(([a,b])=>[Math.min(a,b),Math.max(a,b)].join(':'))).size).toBe(edges.length);
      for(const [a,b] of edges) expect(CAMPUS_EDGES.some(([x,y])=>(a===x&&b===y)||(a===y&&b===x))).toBe(true);
      if(!route.closed)expect(route.nodes[0]).not.toBe(route.nodes.at(-1));
    }
  });
  it('reproduces route, versioned record, direction and obstacle layout for the seed',()=>{
    const seen=new Set<string>();
    for(let seed=0;seed<4096;seed++){
      const a=resolveRaceTrack(getTrackDef(SYSU_ZHUHAI.id),seed);
      expect(resolveRaceTrack(a,seed)).toEqual(a);
      expect(a.layoutId).toBe(selectCampusRoute(seed).id);
      expect(a.laps).toBe(a.closed?3:1);
      seen.add(a.layoutId!);
    }
    expect(seen.size).toBe(CAMPUS_ROUTES.length);
    const a=buildTrack(resolveRaceTrack(SYSU_ZHUHAI,123));
    expect(generateObstacles(a,123)).toEqual(generateObstacles(buildTrack(resolveRaceTrack(SYSU_ZHUHAI,123)),123));
    expect(resolveRaceTrack(PAPER_LOOP,123)).toBe(PAPER_LOOP);
    expect(new Set(CAMPUS_ROUTES.map(r=>bestLapKey('driver',r.id))).size).toBe(CAMPUS_ROUTES.length);
  });
  it('builds flat, finite at-grade routes with local projection continuity at crossings',()=>{
    for(const route of CAMPUS_ROUTES){
      const track=buildTrack({...SYSU_ZHUHAI,points:route.points,closed:route.closed,laps:route.closed?3:1});
      expect(track.length).toBeGreaterThan(500);
      const gap=track.samples[0]!.position.distanceTo(track.samples.at(-1)!.position);
      if(route.closed)expect(gap).toBeLessThan(0.5);else expect(gap).toBeGreaterThan(25);
      for(let i=0;i<1000;i+=5){
        const sample=track.samples[i]!;
        expect(sample.position.y).toBe(0);
        expect(Number.isFinite(sample.position.x+sample.position.z)).toBe(true);
        const p=track.project(sample.position,i);
        expect(Math.abs(p.index-i)).toBeLessThan(2);
      }
      if(!route.closed){
        const group=createTrackMeshes(track);
        expect(group.getObjectByName('start')).toBeTruthy();
        expect(group.getObjectByName('finish')).toBeTruthy();
        expect(group.getObjectByName('campus-road-network')).toBeTruthy();
        disposeScene(group);
      }
    }
  });
});
