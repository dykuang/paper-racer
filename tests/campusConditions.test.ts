import {createCarModel} from '../src/vehicle/CarModel';
import {getCar} from '../src/vehicle/carData';
import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {normalizeCampusConditions,conditionsFromUrl,writeCampusConditions,DEFAULT_CAMPUS_CONDITIONS,SEASON_PALETTES,SEASONS} from '../src/world/campus/CampusConditions';
import {campusLight,collectSeasonMaterials,applySeasonColors,CampusAtmosphere} from '../src/world/campus/CampusAtmosphere';
import {disposeScene} from '../src/world/disposeScene';
describe('campus environment settings',()=>{
  it('supports all 48 combinations, canonical deep links and invalid defaults',()=>{
    for(const weather of ['clear','rain','fog'] as const)for(const time of ['dawn','day','dusk','night'] as const)for(const season of SEASONS){
      const p=new URLSearchParams(),c={weather,time,season};writeCampusConditions(p,c);expect(conditionsFromUrl(p)).toEqual(c);
    }
    expect(normalizeCampusConditions({weather:'snow',season:'bad',time:'noon'})).toEqual(DEFAULT_CAMPUS_CONDITIONS);
    expect(conditionsFromUrl(new URLSearchParams())).toEqual(DEFAULT_CAMPUS_CONDITIONS);
    expect(new Set(Object.values(SEASON_PALETTES).map(p=>p.tree)).size).toBe(4);
  });
  it('makes fog shorter range, night darker and printed page responsive',()=>{
    const day=campusLight(DEFAULT_CAMPUS_CONDITIONS),night=campusLight({...DEFAULT_CAMPUS_CONDITIONS,time:'night'});
    expect(night.key).toBeLessThan(day.key);expect(night.pageTint).not.toBe(day.pageTint);
    expect(campusLight({...DEFAULT_CAMPUS_CONDITIONS,weather:'fog'}).far).toBeLessThan(day.far);
    expect(campusLight({...DEFAULT_CAMPUS_CONDITIONS,time:'dawn'}).sun).not.toBe(campusLight({...DEFAULT_CAMPUS_CONDITIONS,time:'dusk'}).sun);
  });
  it('season changes are reversible and do not recolor buildings',()=>{
    const root=new THREE.Group(),green=new THREE.MeshStandardMaterial({color:0x729b52}),red=new THREE.MeshStandardMaterial({color:0xb65543});
    root.add(new THREE.Mesh(new THREE.BoxGeometry(),green),new THREE.Mesh(new THREE.BoxGeometry(),red));
    const a=green.color.clone(),b=red.color.clone(),materials=collectSeasonMaterials(root);
    applySeasonColors(materials,'autumn');expect(green.color.equals(a)).toBe(false);expect(red.color.equals(b)).toBe(true);
    applySeasonColors(materials,'summer');expect(green.color.equals(a)).toBe(true);disposeScene(root);
  });
  it('creates bounded quality-scaled rain and road puddles, with weather toggles',()=>{
    const a=new CampusAtmosphere('low',true),rain=a.root.getObjectByName('campus-rain') as THREE.LineSegments;
    expect(rain.geometry.getAttribute('position').count).toBe(190);
    a.setConditions({...DEFAULT_CAMPUS_CONDITIONS,weather:'rain'});expect(a.root.getObjectByName('campus-road-puddles')!.visible).toBe(true);
    expect(rain.visible).toBe(false);
    const car=createCarModel(getCar('paper-dart'));a.setConditions({...DEFAULT_CAMPUS_CONDITIONS,weather:'rain',time:'night'});
    a.update(car,.1,true,()=>false);expect((a.root.getObjectByName('campus-road-puddles') as THREE.InstancedMesh).count).toBe(0);expect((a.root.getObjectByName('campus-lamp-glow') as THREE.InstancedMesh).count).toBe(0);
    a.update(car,.1,true,()=>true);expect((a.root.getObjectByName('campus-road-puddles') as THREE.InstancedMesh).count).toBeGreaterThan(0);expect((a.root.getObjectByName('campus-lamp-glow') as THREE.InstancedMesh).count).toBeGreaterThan(0);disposeScene(car.root);
    a.setConditions(DEFAULT_CAMPUS_CONDITIONS);expect(a.root.getObjectByName('campus-road-puddles')!.visible).toBe(false);disposeScene(a.root);
  });
});
