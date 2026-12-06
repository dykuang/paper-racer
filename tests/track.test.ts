import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PAPER_LOOP, RACE_TRACKS, SYSU_ZHUHAI, TUTORIAL_TRACK } from '../src/world/TrackData';
import { TUTORIAL_STATIONS } from '../src/world/TutorialData';
import { buildTrack, recoveryProjection } from '../src/world/TrackBuilder';

describe('track sampling and projection', () => {
  it('builds a closed loop with normalized horizontal normals', () => {
    const track = buildTrack(PAPER_LOOP);
    expect(track.samples).toHaveLength(1001);
    expect(track.length).toBeGreaterThan(100);
    for (const sample of track.samples) {
      expect(sample.right.length()).toBeCloseTo(1, 5);
      expect(sample.right.y).toBeCloseTo(0);
    }
  });

  it('projects positive lateral offsets to the right of travel', () => {
    const track = buildTrack(PAPER_LOOP);
    const sample = track.samples[0]!;
    const position = sample.position.clone().addScaledVector(sample.right, 3);
    expect(track.project(position).lateralOffset).toBeCloseTo(3, 1);
  });

  it('renders a continuous elevated course and projects across the start seam', () => {
    const track = buildTrack(PAPER_LOOP);
    expect(Math.max(...track.samples.map((sample) => sample.position.y))).toBeGreaterThan(5);
    expect(track.samples[0]!.position.y).toBeCloseTo(track.samples.at(-1)!.position.y);
    expect(track.project(track.samples[0]!.position, 0).alongT).toBe(0);
    expect(track.project(track.samples[0]!.position, 0).alongS).toBe(0);
    const afterStart = track.samples[2]!;
    expect(track.project(afterStart.position, 998).index).toBe(2);
    const beforeStart = track.samples[998]!;
    expect(track.project(beforeStart.position, 2).index).toBe(998);
  });

  it('adds substantial smooth hills only to race tracks', () => {
    for (const def of RACE_TRACKS.filter(d=>d.id!==SYSU_ZHUHAI.id)) {
      const track = buildTrack(def);
      expect(Math.max(...track.samples.map((sample) => sample.position.y))).toBeGreaterThan(14);
      expect(track.samples[0]!.tangent.y).toBeCloseTo(track.samples.at(-1)!.tangent.y, 5);
      expect(Math.max(...track.samples.map((sample) => Math.abs(sample.tangent.y)))).toBeLessThan(0.4);
    }
    expect(buildTrack(TUTORIAL_TRACK).samples.every((sample) => sample.position.y === 0)).toBe(true);
    expect(buildTrack(SYSU_ZHUHAI).samples.every((sample) => sample.position.y === 0)).toBe(true);
  });

  it('projects continuously between samples and across both ends of open and closed tracks', () => {
    for (const def of [PAPER_LOOP, TUTORIAL_TRACK]) {
      const track = buildTrack(def);
      for (const index of [0, 100, 999]) {
        const a = track.samples[index]!;
        const b = track.samples[index + 1]!;
        const point = a.position.clone().lerp(b.position, 0.4);
        const projection = track.project(point, index === 0 && def.closed ? 998 : index);
        expect(projection.position.distanceTo(point)).toBeLessThan(1e-6);
        expect(projection.alongS).toBeCloseTo(a.distance + (b.distance - a.distance) * 0.4, 5);
      }
      if (!def.closed) {
        expect(track.project(track.samples.at(-1)!.position, 999).alongS).toBeCloseTo(track.length, 5);
      }
    }
  });

  it('recovers at exact accepted progress without rounding forward or changing the road height',()=>{
    const track=buildTrack(PAPER_LOOP),t=.25137;
    const p=recoveryProjection(track,t);
    expect(p.alongT).toBeCloseTo(t,10);
    expect(p.lateralOffset).toBe(0);
    expect(track.project(p.position,p.index).alongT).toBeCloseTo(t,8);
    expect(recoveryProjection(track,0).position.distanceTo(track.samples[0]!.position)).toBeCloseTo(0);
    const stage=buildTrack(TUTORIAL_TRACK);expect(recoveryProjection(stage,1).position.distanceTo(stage.samples.at(-1)!.position)).toBeCloseTo(0);
  });
  it('does not connect the tutorial track endpoints', () => {
    const track = buildTrack(TUTORIAL_TRACK);
    expect(track.def.closed).toBe(false);
    expect(track.samples[0]!.position.distanceTo(track.samples.at(-1)!.position)).toBeGreaterThan(70);
  });

  it('builds default race track definitions as closed loops', () => {
    expect(RACE_TRACKS.map((track) => track.id)).toEqual(['paper-loop', 'fold-valley', 'kraft-canyon', 'sysu-zhuhai', 'fold-workshop']);
    for (const def of RACE_TRACKS) {
      const track = buildTrack(def);
      expect(track.def.closed).toBe(true);
      expect(track.samples).toHaveLength(1001);
      expect(track.length).toBeGreaterThan(400);
      expect(track.samples[0]!.position.distanceTo(track.samples.at(-1)!.position)).toBeLessThan(0.5);
    }
  });

  it('keeps distant sections of each more winding race course separated', () => {
    for (const def of RACE_TRACKS.filter(d=>d.id!==SYSU_ZHUHAI.id)) {
      expect(def.points.length).toBeGreaterThan(12);
      const track = buildTrack(def);
      for (let i = 0; i < 1000; i += 4) {
        for (let j = i + 4; j < 1000; j += 4) {
          const a = track.samples[i]!;
          const b = track.samples[j]!;
          const along = Math.min(b.distance - a.distance, track.length - (b.distance - a.distance));
          if (along < 50) continue;
          expect(Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z))
            .toBeGreaterThan(def.width + 3);
        }
      }
    }
  });

  it('keeps tutorial stations ordered and inside the open course', () => {
    const track = buildTrack(TUTORIAL_TRACK);
    expect(track.length).toBeGreaterThan(400);
    let previous = -1;
    for (const station of TUTORIAL_STATIONS) {
      expect(station.activateAt).toBeGreaterThan(previous);
      expect(station.activateAt).toBeLessThanOrEqual(track.length);
      previous = station.activateAt;
      if (station.targetS !== undefined) expect(station.targetS).toBeLessThanOrEqual(track.length);
    }
  });
});
