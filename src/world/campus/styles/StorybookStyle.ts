import {createLakeFeatures,DRAGON_BOATS,LAKE_BRIDGE,setPaperDragonBoatProgress} from '../CampusLakeFeatures';
import {CAMPUS_DETAIL,cellDetail} from '../CampusQuality';
import type {Season} from '../CampusConditions';
import {createSportsTerrace,createBasketballTerrace,GRASS_OUTLINE,FLOWER_OUTLINE} from '../CampusLandscape';
import {MAIN_LAKE,MAIN_LAKE_WATER_Y,SPORTS_FIELD,BASKETBALL_TERRACE} from '../CampusEnvironmentData';
import * as THREE from 'three';
import {groundTileVertices,campusGroundHeight} from '../CampusGround';
import {TOUR_BOUNDS} from '../CampusTourData';
import type {ShadowQuality} from '../../PaperLighting';
import {ATLAS_GRID,ART_KINDS,cardAtlas,printedMap,type ArtKind} from './PrintedArt';
import {CELL_SIZE,cellDistance,hingeProgress,RevealController,type RevealCell} from './RevealController';
import {storybookPlan,type PiecePlan,type ShapeKind} from './StorybookPlan';
import {paperPanels,type Panel} from './PaperMechanisms';
type Cell=RevealCell&{pieces:PiecePlan[];panels:Panel[];lastAge:number;lastOpen:boolean;shown:boolean;detail?:boolean;maxHeight?:number};
const outlines:Record<Exclude<ShapeKind,'tree-left'|'tree-right'|'pine-left'|'pine-right'|'hedge-left'|'hedge-right'>,readonly (readonly [number,number])[]>={
  rect:[[-.5,0],[.5,0],[.5,1],[-.5,1]],
  tree:[[-.11,0],[.11,0],[.13,.23],[.35,.25],[.46,.38],[.43,.48],[.5,.59],[.39,.72],[.41,.80],[.24,.91],[.07,1],[-.13,.97],[-.31,.88],[-.46,.77],[-.42,.66],[-.5,.54],[-.41,.39],[-.27,.28],[-.12,.23]],
  pine:[[-.09,0],[.09,0],[.10,.19],[.49,.19],[.27,.42],[.41,.42],[.19,.65],[.29,.65],[0,1],[-.29,.65],[-.19,.65],[-.41,.42],[-.27,.42],[-.49,.19],[-.10,.19]],
  hill:[[-.5,0],[.5,0],[.44,.19],[.31,.48],[.20,.57],[.09,.84],[-.07,1],[-.20,.81],[-.31,.49],[-.39,.35]],
  arch:Array.from({length:25},(_,i)=>{const x=-.5+i/24;return [x,.045+.955*(1-4*x*x)] as const;}).concat(Array.from({length:25},(_,i)=>{const x=.5-i/24;return [x,Math.max(0,.955*(1-4*x*x)-.07)] as const;})),
  statue:[[-.25,0],[-.06,0],[-.04,.31],[.07,.31],[.10,0],[.29,0],[.26,.40],[.24,.54],[.39,.59],[.5,.62],[.50,.69],[.43,.72],[.23,.67],[.17,.75],[.12,.78],[.16,.85],[.15,.93],[.08,.99],[-.08,1],[-.17,.94],[-.19,.85],[-.14,.78],[-.28,.73],[-.36,.64],[-.35,.49],[-.27,.43],[-.28,.34]],
  lamp:[[-.08,0],[.08,0],[.08,.88],[.35,.88],[.35,.79],[.49,.79],[.49,.96],[.08,.96],[.08,1],[-.08,1]],
  hedge:[[-.5,0],[.5,0],[.48,.55],[.35,.86],[.19,.79],[.04,1],[-.15,.83],[-.32,.89],[-.48,.59]],
  grass:GRASS_OUTLINE,flower:FLOWER_OUTLINE,
  'statue-profile':[[-.18,0],[.18,0],[.17,.35],[.26,.58],[.16,.78],[.19,.86],[.10,.94],[-.06,1],[-.20,.90],[-.20,.78],[-.23,.60],[-.17,.33]],
  triangle:[[-.5,0],[.5,0],[0,1]]
};
export function createCardGeometry(shape:ShapeKind,art:ArtKind,detailed=true){
  let pts:readonly (readonly [number,number])[];
  if(shape.endsWith('-left')||shape.endsWith('-right')){
    const [base,side]=shape.split('-') as ['tree'|'pine'|'hedge','left'|'right'];
    const source=outlines[base],sign=side==='left'?-1:1;
    const clipped:[number,number][]=[];
    source.forEach((a,i)=>{
      const b=source[(i+1)%source.length]!,inside=a[0]*sign>=0,next=b[0]*sign>=0;
      if(inside)clipped.push([a[0],a[1]]);
      if(inside!==next)clipped.push([0,a[1]+(b[1]-a[1])*(-a[0])/(b[0]-a[0])]);
    });pts=clipped;
  }else pts=outlines[shape as keyof typeof outlines];
  const s=new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x,y)));
  const g=new THREE.ExtrudeGeometry(s,{depth:1,bevelEnabled:false,curveSegments:1});
  g.translate(0,0,-.5);
  const pos=g.getAttribute('position'),uv=g.getAttribute('uv'),i=ART_KINDS.indexOf(art);
  // Atlas padding prevents adjacent print cells bleeding at close range.
  const u=(x:number)=>(i%ATLAS_GRID+.018+.964*(x+.5))/ATLAS_GRID;
  const v=(y:number)=>(ATLAS_GRID-1-Math.floor(i/ATLAS_GRID)+.018+.964*y)/ATLAS_GRID;
  for(let j=0;j<uv.count;j++)uv.setXY(j,u(pos.getX(j)),v(pos.getY(j)));
  if(!detailed){uv.needsUpdate=true;return g;}
  // Printed rim runs inside the actual die-cut silhouette, not around the atlas
  // rectangle. The hinge foot and vertical slot are folds, not cut edges.
  const positions=Array.from(pos.array),normals=Array.from(g.getAttribute('normal').array),uvs=Array.from(uv.array);
  const colors=Array.from({length:pos.count*3},()=>1);
  const start=pos.count,area=pts.reduce((n,a,j)=>{const b=pts[(j+1)%pts.length]!;return n+a[0]*b[1]-a[1]*b[0];},0);
  const ink=new THREE.Color(0x594329),lip=new THREE.Color(0xf5e5bb),muted=new THREE.Color(0x987452);
  const vertex=(x:number,y:number,z:number,c:THREE.Color)=>{
    positions.push(x,y,z);normals.push(0,0,Math.sign(z));uvs.push(u(Math.max(-.5,Math.min(.5,x))),v(Math.max(0,Math.min(1,y))));colors.push(c.r,c.g,c.b);
  };
  pts.forEach((a,j)=>{
    const b=pts[(j+1)%pts.length]!,dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
    if(l<.002||(a[1]===0&&b[1]===0)||(shape.includes('-')&&a[0]===0&&b[0]===0))return;
    const nx=-dy/l*Math.sign(area),ny=dx/l*Math.sign(area),w=Math.min(.012,l*.17),inner=nx-ny>0?lip:muted;
    for(const z of [-.5,.5]){
      const ax=a[0]+nx*w,ay=a[1]+ny*w,bx=b[0]+nx*w,by=b[1]+ny*w;
      vertex(a[0],a[1],z,ink);vertex(b[0],b[1],z,ink);vertex(bx,by,z,inner);
      vertex(a[0],a[1],z,ink);vertex(bx,by,z,inner);vertex(ax,ay,z,inner);
    }
  });
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.addGroup(start,positions.length/3-start,2);return g;
}
export function makeRevealCells(plans:readonly PiecePlan[]){
  const b=TOUR_BOUNDS,nx=Math.ceil(b.width/CELL_SIZE),nz=Math.ceil(b.depth/CELL_SIZE);
  const cells:Cell[]=[];
  for(let z=0;z<nz;z++)for(let x=0;x<nx;x++)cells.push({id:x+':'+z,minX:b.minX+x*CELL_SIZE,maxX:Math.min(b.maxX,b.minX+(x+1)*CELL_SIZE),minZ:b.minZ+z*CELL_SIZE,maxZ:Math.min(b.maxZ,b.minZ+(z+1)*CELL_SIZE),age:0,state:'flat',pieces:[],panels:[],lastAge:-1,lastOpen:false,shown:false});
  const at=(x:number,z:number)=>cells[Math.max(0,Math.min(nz-1,Math.floor((z-b.minZ)/CELL_SIZE)))*nx+Math.max(0,Math.min(nx-1,Math.floor((x-b.minX)/CELL_SIZE)))]!;
  for(const p of plans){
    const c=at(p.x,p.z);c.pieces.push(p);c.maxHeight=Math.max(c.maxHeight??20,p.base+p.h);
    const cs=Math.abs(Math.cos(p.yaw)),sn=Math.abs(Math.sin(p.yaw)),rx=(cs*p.w+sn*p.d)/2,rz=(sn*p.w+cs*p.d)/2;
    const e=c.extent??{minX:c.minX,maxX:c.maxX,minZ:c.minZ,maxZ:c.maxZ};
    c.extent={minX:Math.min(e.minX,p.x-rx),maxX:Math.max(e.maxX,p.x+rx),minZ:Math.min(e.minZ,p.z-rz),maxZ:Math.max(e.maxZ,p.z+rz)};
  }
  return {cells,at};
}
export function visibleProgress(cell:RevealCell,overview:boolean,index:number,big=false){
  return overview||cell.state==='open'?1:cell.state==='flat'?0:hingeProgress(cell.age,(index%6)*.055,big?.44:.26);
}
const key=(p:Panel)=>p.shape+':'+p.art;
type Batch={mesh:THREE.InstancedMesh;count:number};
export class StorybookStyle{
  readonly world=new THREE.Group();
  readonly local=true;
  private readonly cells:Cell[];
  private readonly at:(x:number,z:number)=>Cell;
  private readonly controller:RevealController;
  private readonly batches=new Map<string,Batch>();
  private readonly shadow?:THREE.InstancedMesh;
  private readonly page:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial[]>;
  private coloredTiles=0;
  private season:Season='summer';
  private readonly face:THREE.MeshStandardMaterial;
  private readonly plans:readonly PiecePlan[];
  private readonly resolution:number;
  private readonly atlasResolution:number;
  private readonly terrace:THREE.Group;
  private readonly basketballTerrace:THREE.Group;
  private readonly pagePositions:Float32Array;
  private readonly pageTiles:readonly number[][];
  private readonly lakeWater:THREE.Mesh;
  private readonly lakeFeatures:THREE.Group;
  private readonly pageUV:Float32Array;
  private overview=true;
  private dirty=true;
  private groundDirty=true;
  private lastCamera=new THREE.Vector3(Infinity,Infinity,Infinity);
  private lastRotation=new THREE.Quaternion();
  private lastFov=0;
  private lastAspect=0;
  private readonly frustum=new THREE.Frustum();
  private readonly viewProjection=new THREE.Matrix4();
  private readonly cellBox=new THREE.Box3();
  private quality:ShadowQuality;
  private detailCells=0;
  private visibleCells=0;
  private uploads=0;
  constructor(reducedMotion:boolean,quality:ShadowQuality,season:Season='summer'){
    this.season=season;
    this.world.name='campus-storybook-world';
    this.quality=quality;
    const b=TOUR_BOUNDS,plans=storybookPlan(),grid=makeRevealCells(plans);
    this.cells=grid.cells;this.at=grid.at;this.controller=new RevealController(this.cells,reducedMotion);
    this.plans=plans;this.atlasResolution=quality==='low'?128:256;
    const atlas=cardAtlas(this.atlasResolution,season);
    const face=this.face=new THREE.MeshStandardMaterial({map:atlas,roughness:1,metalness:0,side:THREE.DoubleSide});
    const edge=new THREE.MeshStandardMaterial({color:0xe7cda0,roughness:1});
    const rim=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
    const capacities=new Map<string,{n:number;p:Panel}>();
    for(const p of plans)for(const panel of paperPanels(p,1)){
      const k=key(panel),entry=capacities.get(k);
      if(entry)entry.n++;else capacities.set(k,{n:1,p:panel});
    }
    for(const [k,{n,p}] of capacities){
      const mesh=new THREE.InstancedMesh(createCardGeometry(p.shape,p.art,quality!=='low'),[face,edge,rim],n);
      mesh.name='storybook-'+k;mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.batches.set(k,{mesh,count:0});this.world.add(mesh);
    }
    // The world page is a real horizontal mesh, not a screen overlay.
    const resolution=this.resolution=quality==='low'?2048:4096;
    for(const [extra,y,h,color] of [[36,-16.5,9,0xa68a69],[18,-8,8,0xe9dfc8],[0,-3.525,1,0xd6c6a1]] as const){
      const slab=new THREE.Mesh(new THREE.BoxGeometry(b.width+extra,h,b.depth+extra),new THREE.MeshStandardMaterial({color,roughness:1}));slab.position.set(b.x,y,b.z);this.world.add(slab);
    }
    // A single coplanar, non-overlapping tile mesh with two material groups.
    // The atlas UVs remain world-aligned; no overlaid planes can z-fight.
    this.pageTiles=this.cells.map(c=>groundTileVertices(c.minX,c.minZ,c.maxX,c.maxZ));
    const vertexCount=this.pageTiles.reduce((n,p)=>n+p.length/3,0);this.pagePositions=new Float32Array(vertexCount*3);this.pageUV=new Float32Array(vertexCount*2);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(this.pagePositions,3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv',new THREE.BufferAttribute(this.pageUV,2).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0,0);
    this.page=new THREE.Mesh(geo,[false,true].map(colored=>new THREE.MeshBasicMaterial({map:printedMap(resolution,colored,plans,season),side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})));
    this.page.name='storybook-printed-page';this.page.frustumCulled=false;this.world.add(this.page);
    const lakeGeo=new THREE.ShapeGeometry(new THREE.Shape(MAIN_LAKE.outline!.map(([x,z])=>new THREE.Vector2(x,-z))));lakeGeo.rotateX(-Math.PI/2);
    const lp=lakeGeo.getAttribute('position'),lu=lakeGeo.getAttribute('uv');for(let i=0;i<lp.count;i++)lu.setXY(i,(lp.getX(i)-b.minX)/b.width,1-(lp.getZ(i)-b.minZ)/b.depth);lu.needsUpdate=true;
    this.lakeWater=new THREE.Mesh(lakeGeo,this.page.material[1]);this.lakeWater.position.y=MAIN_LAKE_WATER_Y;this.lakeWater.name='storybook-recessed-lake-water';this.world.add(this.lakeWater);
    this.lakeFeatures=createLakeFeatures(true);this.world.add(this.lakeFeatures);
    this.terrace=createSportsTerrace(this.page.material[1]);this.basketballTerrace=createBasketballTerrace(this.page.material[1]);this.world.add(this.terrace,this.basketballTerrace);
    if(quality!=='low'){
      const shadowGeo=new THREE.PlaneGeometry(1,1);shadowGeo.rotateX(-Math.PI/2);
      const size=32,data=new Uint8Array(size*size*4);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const i=(y*size+x)*4,r=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1);
        data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(255*Math.max(0,1-r)**1.5);
      }
      const map=new THREE.DataTexture(data,size,size);map.needsUpdate=true;map.magFilter=map.minFilter=THREE.LinearFilter;
      const mat=new THREE.MeshBasicMaterial({map,color:0x66512e,transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3});
      this.shadow=new THREE.InstancedMesh(shadowGeo,mat,plans.length);this.shadow.name='storybook-contact-shadows';this.shadow.count=0;this.shadow.frustumCulled=false;this.world.add(this.shadow);
    }
  }
  setQuality(quality:ShadowQuality){if(quality!==this.quality){this.quality=quality;this.dirty=true;}}
  setSeason(season:Season){
    if(season===this.season)return;
    this.season=season;
    const old=this.face.map;this.face.map=cardAtlas(this.atlasResolution,season);old?.dispose();
    const material=this.page.material[1]!,previous=material.map;material.map=printedMap(this.resolution,true,this.plans,season);previous?.dispose();
  }
  setPageTint(color:number){for(const m of this.page.material)m.color.setHex(color);}
  inspect(){
    const counts={flat:0,unfolding:0,open:0};
    for(const c of this.cells)counts[c.state]++;
    return {...counts,overview:this.overview,tiles:this.coloredTiles,cards:[...this.batches.values()].reduce((n,b)=>n+b.mesh.count,0),shadows:this.shadow?.count??0,visibleCells:this.visibleCells,detailCells:this.detailCells,uploads:this.uploads};
  }
  replay(){this.controller.reset();this.dirty=this.groundDirty=true;}
  finish(){}
  introUpdate(_dt:number){}
  setOverview(value:boolean){if(this.overview!==value){this.overview=value;this.dirty=this.groundDirty=true;}}
  isRevealed(x:number,z:number){return this.overview||this.at(x,z).state==='open';}
  update(x:number,z:number,yaw:number,speed:number,dt:number){
    if(this.overview||dt<=0)return;
    const changes=this.controller.update(x,z,yaw,dt,speed);
    this.dirty ||= changes.changed;this.groundDirty ||= changes.groundChanged;
  }
  private updateGround(){
    const b=TOUR_BOUNDS,geo=this.page.geometry;let i=0;geo.clearGroups();
    for(const colored of [false,true]){
      const start=i;
      let tiles=0;
      for(let j=0;j<this.cells.length;j++){
        const c=this.cells[j]!;if((this.overview||c.state!=='flat')!==colored)continue;
        const p=this.pageTiles[j]!;this.pagePositions.set(p,i*3);tiles++;
        for(let k=0;k<p.length;k+=3){this.pageUV.set([(p[k]!-b.minX)/b.width,1-(p[k+2]!-b.minZ)/b.depth],i*2);i++;}
      }
      if(i>start)geo.addGroup(start,i-start,colored?1:0);
      if(colored)this.coloredTiles=tiles;
    }
    geo.attributes.position.needsUpdate=true;geo.attributes.uv.needsUpdate=true;geo.setDrawRange(0,i);this.groundDirty=false;
  }
  render(camera:THREE.Vector3,viewCamera?:THREE.Camera){
    if(this.groundDirty)this.updateGround();
    this.lakeWater.visible=this.overview||this.cells.some(c=>c.state!=='flat'&&c.minX<=MAIN_LAKE.x+MAIN_LAKE.rx&&c.maxX>=MAIN_LAKE.x-MAIN_LAKE.rx&&c.minZ<=MAIN_LAKE.z+MAIN_LAKE.rz&&c.maxZ>=MAIN_LAKE.z-MAIN_LAKE.rz);
    const bridge=this.lakeFeatures.children[0]!;
    bridge.visible=this.overview||[0,.25,.5,.75,1].some(t=>this.at(LAKE_BRIDGE.westX+(LAKE_BRIDGE.eastX-LAKE_BRIDGE.westX)*t,LAKE_BRIDGE.z).state!=='flat');
    DRAGON_BOATS.forEach((p,i)=>{const boat=this.lakeFeatures.children[i+1]!,cell=this.at(p.x,p.z);boat.visible=this.overview||cell.state!=='flat';setPaperDragonBoatProgress(boat,this.overview||cell.state==='open'?1:cell.state==='flat'?0:hingeProgress(cell.age,0,.48));});
    this.basketballTerrace.visible=this.overview||[-.8,0,.8].some(x=>[-.8,0,.8].some(z=>this.at(BASKETBALL_TERRACE.x+x*BASKETBALL_TERRACE.rx,BASKETBALL_TERRACE.z+z*BASKETBALL_TERRACE.rz).state!=='flat'));
    this.terrace.visible=this.overview||[-.43,0,.43].some(x=>[-.43,0,.43].some(z=>this.at(SPORTS_FIELD.x+x*SPORTS_FIELD.width,SPORTS_FIELD.z+z*SPORTS_FIELD.depth).state!=='flat'));
    const perspective=viewCamera as THREE.PerspectiveCamera|undefined;
    const moved=camera.distanceToSquared(this.lastCamera)>36||!!viewCamera&&(viewCamera.quaternion.angleTo(this.lastRotation)>.035||perspective?.fov!==this.lastFov||perspective?.aspect!==this.lastAspect);
    if(!this.dirty&&!moved)return;
    this.lastCamera.copy(camera);this.dirty=false;
    if(viewCamera){viewCamera.updateMatrixWorld();this.lastRotation.copy(viewCamera.quaternion);this.lastFov=perspective?.fov??0;this.lastAspect=perspective?.aspect??0;this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(viewCamera.projectionMatrix,viewCamera.matrixWorldInverse));}
    for(const b of this.batches.values())b.count=0;
    let shadowCount=0;this.detailCells=this.visibleCells=0;this.uploads++;
    const shadowDummy=new THREE.Object3D();
    for(const c of this.cells){
      const open=this.overview||c.state==='open';
      const distance=Math.hypot(cellDistance(c,camera.x,camera.z),Math.max(0,camera.y-20));
      const e=c.extent??c;
      // A generous 35m margin covers hinged card overshoot and the delayed
      // camera re-evaluation; overview is never frustum-pruned.
      this.cellBox.min.set(e.minX-35,-4,e.minZ-35);this.cellBox.max.set(e.maxX+35,(c.maxHeight??20)+35,e.maxZ+35);
      const shown=(this.overview||c.state!=='flat')&&(this.overview||cellDistance(c,camera.x,camera.z)<CAMPUS_DETAIL[this.quality].radius&&(!viewCamera||this.frustum.intersectsBox(this.cellBox)));
      const detail=cellDetail(distance,this.quality,c.detail??false,this.overview);
      if(!shown){c.shown=false;continue;}
      this.visibleCells++;if(detail)this.detailCells++;
      if(c.lastAge!==c.age||c.lastOpen!==open||!c.shown||c.detail!==detail){
        c.panels=c.pieces.flatMap((p,i)=>{
          const v=visibleProgress(c,this.overview,i,p.h>12);
          if(v<=0||(!detail&&p.id.startsWith('garden-')))return [];
          const panels=paperPanels(p,v);
          return !detail&&p.kind==='cross'?panels.slice(0,1):panels;
        });
        c.lastAge=c.age;c.lastOpen=open;c.shown=true;c.detail=detail;
      }
      for(const p of c.panels){const b=this.batches.get(key(p))!;b.mesh.setMatrixAt(b.count++,p.matrix);}
      if(this.shadow&&this.quality!=='low'&&open&&detail){
        for(const p of c.pieces){
          if(p.id.startsWith('garden-')||p.base>0)continue;
          shadowDummy.position.set(p.x+p.h*.09,.006+campusGroundHeight(p.x,p.z),p.z-p.h*.07);shadowDummy.rotation.y=p.yaw;shadowDummy.scale.set(Math.max(.6,p.w*.95),1,Math.max(1,p.d,p.h*.25));shadowDummy.updateMatrix();this.shadow.setMatrixAt(shadowCount++,shadowDummy.matrix);
        }
      }
    }
    for(const b of this.batches.values()){b.mesh.count=b.count;b.mesh.instanceMatrix.clearUpdateRanges();if(b.count){b.mesh.instanceMatrix.addUpdateRange(0,b.count*16);b.mesh.instanceMatrix.needsUpdate=true;}}
    if(this.shadow){this.shadow.count=shadowCount;this.shadow.instanceMatrix.clearUpdateRanges();if(shadowCount){this.shadow.instanceMatrix.addUpdateRange(0,shadowCount*16);this.shadow.instanceMatrix.needsUpdate=true;}}
  }
}
