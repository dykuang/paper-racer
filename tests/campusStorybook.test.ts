import {ART_KINDS,ATLAS_GRID} from '../src/world/campus/styles/PrintedArt';
import {describe,it,expect,vi} from 'vitest';
import * as THREE from 'three';
import {RevealController,hingeProgress,cellDistance,type RevealCell} from '../src/world/campus/styles/RevealController';
import {paperPanels,foldAngle} from '../src/world/campus/styles/PaperMechanisms';
import {storybookPlan,blockPlan,type PiecePlan} from '../src/world/campus/styles/StorybookPlan';
import {createCardGeometry,makeRevealCells,visibleProgress} from '../src/world/campus/styles/StorybookStyle';
import {CAMPUS_BLOCKS,CAMPUS_TREES,HAIQIN_LAWN,insidePatch} from '../src/world/campus/CampusEnvironmentData';
import {TEACH_CLEAR_HEIGHT,TEACH_PIERS,TEACH_LENGTH} from '../src/world/campus/CampusLandmarkData';
import {disposeScene} from '../src/world/disposeScene';
const cell=(id:string,x:number,z=0):RevealCell=>({id,minX:x,maxX:x+10,minZ:z,maxZ:z+10,age:0,state:'flat'});
const piece:PiecePlan={id:'unit',x:0,z:0,yaw:0,w:10,d:6,h:4,base:0,art:'wall',kind:'box'};
describe('M6 storybook exploration',()=>{
  it('triggers ahead along the same negative forward direction as vehicle physics',()=>{
    const near=cell('near',0),forward=cell('ahead',0,-100),far=cell('far',500),back=cell('back',0,100);
    const r=new RevealController([near,forward,far,back]);r.update(0,0,0,.016,10);
    expect([near.state,forward.state,far.state,back.state]).toEqual(['unfolding','unfolding','flat','flat']);
  });
  it('does not mutate exploration during overview or pause; reset is visual-only',()=>{
    const a=cell('a',0),b=cell('b',400);const r=new RevealController([a,b]);
    expect(visibleProgress(b,true,0)).toBe(1);expect(b.state).toBe('flat');
    r.update(0,0,0,0);expect(a.state).toBe('flat');
    expect(r.update(0,0,0,.2).groundChanged).toBe(true);
    const age=a.age;r.update(0,0,0,0);expect(a.age).toBe(age);
    r.update(400,0,0,2);expect(a.state).toBe('open');expect(b.state).toBe('open');
    r.update(0,0,0,.1);expect(a.state).toBe('open');r.reset();expect(a.state).toBe('flat');
  });
  it('is deterministic over fixed subdivisions and reduced motion opens immediately',()=>{
    const a=cell('a',0),b=cell('b',0);const r=new RevealController([a]),s=new RevealController([b]);
    for(let i=0;i<30;i++)r.update(0,0,0,.01);for(let i=0;i<10;i++)s.update(0,0,0,.03);
    expect(a.age).toBeCloseTo(b.age);expect(visibleProgress(a,false,2)).toBeCloseTo(visibleProgress(b,false,2));
    const c=cell('c',0);new RevealController([c],true).update(0,0,0,.01);expect(c.state).toBe('open');
  });
  it('latches without scaling and settles after a short overshoot',()=>{
    expect(foldAngle(0)).toBe(-Math.PI/2);expect(foldAngle(1)).toBe(0);expect(hingeProgress(.30)).toBeGreaterThan(1);expect(hingeProgress(2)).toBe(1);
    const f=paperPanels(piece,0),o=paperPanels(piece,1);
    expect(f.length).toBe(5);expect(o.length).toBe(5);
    for(let i=0;i<f.length;i++){const a=new THREE.Vector3().setFromMatrixScale(f[i]!.matrix),b=new THREE.Vector3().setFromMatrixScale(o[i]!.matrix);expect(a.distanceTo(b)).toBeLessThan(1e-7);}
    const base=new THREE.Vector3(0,0,0),top=new THREE.Vector3(0,1,0);
    expect(base.clone().applyMatrix4(f[0]!.matrix).distanceTo(base.clone().applyMatrix4(o[0]!.matrix))).toBeLessThan(1e-7);
    expect(top.clone().applyMatrix4(f[0]!.matrix).y).toBeCloseTo(.035);expect(top.clone().applyMatrix4(o[0]!.matrix).y).toBeCloseTo(4.035);
    expect(new THREE.Vector3(0,1,0).applyMatrix4(o[1]!.matrix).z).toBeCloseTo(-3);
  });
  it('cross halves use a common central slot and separate sides at full extension',()=>{
    const p={...piece,kind:'cross',shape:'tree',art:'tree',d:.14} as const;
    const cards=paperPanels(p,1);expect(cards.map(c=>c.shape)).toEqual(['tree','tree-left','tree-right']);
    const left=new THREE.Vector3(-.25,.5,0).applyMatrix4(cards[1]!.matrix);
    const right=new THREE.Vector3(.25,.5,0).applyMatrix4(cards[2]!.matrix);
    expect(left.z).toBeGreaterThan(0);expect(right.z).toBeLessThan(0);
  });
  it('keeps every tree and major footprint in shared coordinates; teaching remains elevated and segmented',()=>{
    const p=storybookPlan();expect(new Set(p.map(x=>x.id)).size).toBe(p.length);
    expect(p.filter(x=>x.id.startsWith('tree-')).length).toBe(CAMPUS_TREES.length);
    const teaching=p.filter(x=>x.id.startsWith('teaching-section-'));
    expect(teaching.reduce((n,x)=>n+x.w,0)).toBeCloseTo(TEACH_LENGTH);
    expect(teaching.every(x=>x.base===TEACH_CLEAR_HEIGHT&&x.w<=30)).toBe(true);
    expect(p.filter(x=>x.id.startsWith('teaching-pier-')).length).toBe(TEACH_PIERS.length);
    const haiqin=CAMPUS_BLOCKS.filter(b=>b.kind==='haiqin');expect(haiqin.every(b=>blockPlan(b).length>=4)).toBe(true);
    const tianqin=CAMPUS_BLOCKS.find(b=>b.kind==='tianqin')!;expect(blockPlan(tianqin).length).toBe(4);
    expect(p.filter(x=>x.id.startsWith('tree-')||x.id.startsWith('street-')).every(x=>!insidePatch(HAIQIN_LAWN,x.x,x.z))).toBe(true);
    const grid=makeRevealCells(p);expect(grid.cells.reduce((n,c)=>n+c.pieces.length,0)).toBe(p.length);
  });
  it('keeps polygon roof panels rigid and joined to their wall tops',()=>{
    const p:PiecePlan={...piece,kind:'polygon',points:[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]};
    const f=paperPanels(p,0),o=paperPanels(p,1);
    expect(f.length).toBe(8);expect(o.length).toBe(8);
    for(let i=0;i<f.length;i++)expect(new THREE.Vector3().setFromMatrixScale(f[i]!.matrix).distanceTo(new THREE.Vector3().setFromMatrixScale(o[i]!.matrix))).toBeLessThan(1e-7);
    for(const r of o.slice(4)){const apex=new THREE.Vector3(0,1,0).applyMatrix4(r.matrix);expect(apex.x).toBeCloseTo(0);expect(apex.z).toBeCloseTo(0);expect(apex.y).toBeCloseTo(4.035);}
  });
  it('uses extended piece bounds for large card triggers without changing the page tile',()=>{
    const p={...piece,x:0,z:0,w:250,d:10};const grid=makeRevealCells([p]),c=grid.at(0,0);
    expect(c.maxX-c.minX).toBeLessThanOrEqual(72);expect(cellDistance(c,120,0)).toBe(0);
    new RevealController(grid.cells).update(120,0,0,.01);expect(c.state).toBe('unfolding');
  });
  it('extrudes real stock and confines face UVs to one shared atlas cell',()=>{
    const g=createCardGeometry('tree-left','tree');g.computeBoundingBox();expect(g.boundingBox!.min.z).toBeCloseTo(-.5);expect(g.boundingBox!.max.z).toBeCloseTo(.5);
    const uv=g.getAttribute('uv'),col=ART_KINDS.indexOf('tree')%ATLAS_GRID;for(let i=0;i<uv.count;i++){expect(uv.getX(i)).toBeGreaterThanOrEqual(col/ATLAS_GRID);expect(uv.getX(i)).toBeLessThanOrEqual((col+1)/ATLAS_GRID);}
    expect(g.groups.some(x=>x.materialIndex===2&&x.count>0)).toBe(true);expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count);
    g.dispose();
  });
  it('shared geometry, material and atlas are disposed once by the existing scene owner',()=>{
    const g=createCardGeometry('rect','wall'),texture=new THREE.Texture(),mat=new THREE.MeshStandardMaterial({map:texture});
    const root=new THREE.Group();root.add(new THREE.InstancedMesh(g,mat,2),new THREE.InstancedMesh(g,mat,3));
    const spies=[vi.spyOn(g,'dispose'),vi.spyOn(texture,'dispose'),vi.spyOn(mat,'dispose')];disposeScene(root);
    for(const spy of spies)expect(spy).toHaveBeenCalledTimes(1);
  });
});
