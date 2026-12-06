import { TOUR_BOUNDS, TOUR_ROADS, tourRoadDistance, ROUNDABOUT, insideRoundabout, NORTH_GATE, NORTHEAST_GATE, HANLIN_AXIS, hanlinZAt, hanlinPerpendicularYaw } from './CampusTourData';
import { LANDMARKS, LANDMARK_FOOTPRINTS, TEACH_LENGTH, TEACH_DEPTH, TEACH_CLEAR_HEIGHT, TEACH_HEIGHT, insideLandmark } from './CampusLandmarkData';

export type Patch = { id: string; name: string; x: number; z: number; rx: number; rz: number; height: number; outline?: readonly [number,number][] };
export type CampusBlock = { id: string; district: string; kind: 'haiqin'|'dorm'|'hanlin'|'gym'|'statue'|'academician'|'tianqin'|'music'|'canteen'|'infill'|'jinyuan'|'jinfood'|'lifood'|'court'|'sports'|'gatepost'|'tennis'|'pool'|'hanlin-annex'|'tongyuan'|'football'|'rong-plaza'|'rong-arc'|'rong-fan'; x: number; z: number; width: number; depth: number; height: number; yaw: number };
export type Tree = { x: number; z: number; size: number; variant: number; yaw: number };
export const planPoint = (x: number,z: number) => ({ x:(x-650)*1.35,z:(z-445)*1.35 });
export const SHORE_X = TOUR_BOUNDS.maxX - 172;
export const shoreLine = (z:number) => SHORE_X + 7*Math.sin(z/125)+4*Math.sin(z/51);

// Static road samples used once during layout, never during the physics step.
const roadSamples = TOUR_ROADS.flatMap(road => road.slice(1).flatMap((b,i)=>{
  const a=road[i]!, n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3));
  return Array.from({length:n+1},(_,j)=>({x:a[0]+(b[0]-a[0])*j/n,z:a[1]+(b[1]-a[1])*j/n}));
}));
function nearRoad(x:number,z:number,rx:number,rz:number,margin=13) {
  return roadSamples.some(p=>((p.x-x)/(rx+margin))**2+((p.z-z)/(rz+margin))**2<=1);
}
const reserved = [
  ...LANDMARK_FOOTPRINTS.map(f=>({x:f.x,z:f.z,r:Math.hypot(f.width,f.depth)/2+6})),
  ...LANDMARKS.filter(l=>l.id==='teaching').flatMap(l=>Array.from({length:25},(_,i)=>({
    x:l.x, z:l.z+(i-12)*TEACH_LENGTH/25, r:TEACH_DEPTH/2+10 }))),
];
const patches: Patch[]=[];
const blocks: CampusBlock[]=[];
// Fixed, road-checked plan anchors. North is -Z; dimensions below are in
// plan pixels and converted consistently to game metres. Do not use random
// nearest-parcel displacement for these numbered buildings.
function fixed(district:string,kind:CampusBlock['kind'],n:number,px:number,pz:number,w:number,d:number,h:number,yaw:number){
  blocks.push({id:kind+'-'+district+'-'+n,district,kind,...planPoint(px,pz),width:w*1.35,depth:d*1.35,height:h,yaw});
}
// Closely paired north of No.2; scale the long lightwell footprint to fit
// the existing narrow parcel without obstructing either access road.
fixed('海琴楼群','haiqin',1,1100,482,42,20,31,-.24);
// Haiqin 2 is immediately north of Yixian, shifted west of the diagonal
// access road rather than forcing the original 1–4 perpendicular alignment.
fixed('海琴楼群','haiqin',2,1108,518,57,35,29,-.24);
fixed('海琴楼群','haiqin',3,1107.75,595,60,34,32,-.24);
fixed('海琴楼群','haiqin',4,1078.25,713,58,66,38,-.24);
fixed('海琴楼群','haiqin',5,1082,785,34,30,25,-.24);
fixed('海琴楼群','haiqin',6,997,809,64,34,28,-.24);
// All numbered blocks below are explicit topology corrections; they do not
// participate in nearest-free-parcel search. Sizes are schematic plan pixels.
// East to west, directly south of the named Hanlin road. Intervening lanes
// remain free; parcels are narrower at the existing cross streets.
fixed('瀚林楼群','hanlin',1,755,514,36,24,28,-.24);
// The pitch's long local Z axis is normal to the nearest Hanlin road
// segment. Shift four plan units south to keep the northern lawn continuous.
const pitchAnchor=planPoint(708,504);
fixed('翰林路足球场','football',2,708,504,30,56,.25,hanlinPerpendicularYaw(pitchAnchor.x,pitchAnchor.z));
fixed('瀚林楼群','hanlin',3,650,490,36,24,31,-.24);
fixed('瀚林楼群','hanlin',4,575,469,28,24,27,-.24);
fixed('瀚林楼群','hanlin',5,530,455,36,24,26,-.24);
fixed('若海食堂','canteen',1,999,764,35,29,19,-.24);
fixed('音乐厅','music',1,827,597,28,28,14,0);
fixed('孙中山雕像','statue',1,936,449,10,10,10,0);
fixed('教学楼北端运动场','sports',1,916,362,51,126,0.4,0);
fixed('体育馆','gym',1,1043,478,42,56,18,-.20);
// Marked northwest-to-southeast row: both towers east of the sports field,
// low dining hall between the towers, on the east side of north access.
fixed('槿园','jinyuan',1,1010,320,52,17,72,-.37);
fixed('槿园','jinyuan',2,1120,360,48,17,72,-.37);
fixed('槿园食堂','jinfood',1,1065,340,32,28,16.4,-.37);
fixed('网球场','tennis',1,1003,445,20,38,.25,0);
// The red-outlined Hanlin district includes a deeper cluster and west pool deck.
// These are unnumbered sub-wings, not asserted individual building identifiers.
fixed('瀚林楼群南片','hanlin-annex',1,570,510,31,24,26,-.24);
fixed('瀚林楼群南片','hanlin-annex',2,650,540,31,26,29,-.24);
fixed('瀚林楼群南片','hanlin-annex',3,735,575,37,29,28,-.24);
fixed('瀚林游泳池','pool',1,600,535,30,25,.25,-.24);
fixed('北门','gatepost',1,965,105,2,2,6.2,0);
fixed('北门','gatepost',2,985,105,2,2,6.2,0);
for(const side of [-1,1]){
  const x=NORTHEAST_GATE.x+Math.cos(NORTHEAST_GATE.yaw)*side*13.5,z=NORTHEAST_GATE.z-Math.sin(NORTHEAST_GATE.yaw)*side*13.5;
  blocks.push({id:'gatepost-northeast-'+side,district:'东北校门',kind:'gatepost',x,z,width:2.7,depth:2.7,height:6.2,yaw:NORTHEAST_GATE.yaw});
}
// Along the north side of Hanlin: courts, Liyuan, Rongyuan, east to west.
// Eight courts, two columns and four north-south rows. Local width is
// the playing long axis, parallel to the teaching building's local X.
const teachingYaw=LANDMARKS.find(l=>l.id==='teaching')!.yaw;
[325,345,365,385].flatMap(z=>[778,798].map(x=>[x,z])).forEach(([x,z],i)=>fixed('翰林路篮球场','court',i+1,x!,z!,17,10,.25,teachingYaw));
fixed('荔园食堂','lifood',1,788,277,30,22,14,-.24);
[[727,370],[700,357],[730,330],[700,320],[731,293]].forEach(([x,z],i)=>fixed('荔园','dorm',i+1,x!,z!,22,15,19+i%3*2,-.24));
// Five parallel bars and the circular plaza visible in the marked aerial.
[[595,305],[598,280],[601,255],[604,230],[607,205]].forEach(([x,z],i)=>fixed('榕园','dorm',i+1,x!,z!,34,14,22+i%3*2,-.24));
fixed('榕园广场','rong-plaza',1,628,324,30,30,.25,0);
fixed('榕园西侧弧形楼','rong-arc',1,587,337,44,12,14,-.24);
fixed('榕园东侧扇形楼','rong-fan',1,680,333,16,22,18,0);
// User-marked western aerial: three-wing Tianqin southwest of elongated Qin
// Lake, four staggered Tongyuan roof volumes to its north. Pixel anchors are
// adapted to the existing v3 roads, not geographic survey coordinates.
fixed('天琴中心','tianqin',1,375,416,48,42,23,0);
[[447,265],[440,285],[465,292],[457,311]].forEach(([x,z],i)=>
  fixed('桐园宿舍','tongyuan',i+1,x,z,20,10,22+i%2*3,-.25));
const QIN_PLAN:readonly [number,number][]=[
  [442,355],[452,351],[462,355],[468,366],[477,376],[478,389],
  [471,403],[465,416],[455,422],[447,419],[444,410],[448,395],[443,382],[437,369]
];
export const QIN_LAKE:Patch={id:'wushui',name:'琴湖（沕水湖）',...planPoint(457,386),
  rx:22*1.35,rz:36*1.35,height:0,
  outline:QIN_PLAN.map(([x,z])=>{const p=planPoint(x,z);return [p.x,p.z];})};
patches.push(QIN_LAKE);
// Yinhu is WEST of the north-south teaching slab; music hall is to its south.
const polygonPatch=(id:string,name:string,px:number,pz:number,vertices:readonly [number,number][],height=0):Patch=>{
  const center=planPoint(px,pz),outline=vertices.map(([x,z])=>{const p=planPoint(x,z);return [p.x,p.z] as [number,number];});
  return {id,name,...center,rx:Math.max(...outline.map(p=>Math.abs(p[0]-center.x))),rz:Math.max(...outline.map(p=>Math.abs(p[1]-center.z))),height,outline};
};
export const YIN_LAKE=polygonPatch('yinhu','隐湖',820,520,[[801,472],[817,475],[834,480],[844,490],[846,520],[842,546],[830,567],[815,566],[802,554],[795,536],[795,508],[798,486]]);
patches.push(YIN_LAKE);
const lawnXs=[520,596,649,716,755,775];
const lawnZ=(x:number)=>hanlinZAt(planPoint(x,0).x)/1.35+445;
export const HANLIN_LAWN=polygonPatch('hanlin-lawn','翰林路南侧大草坪',647,440,
  [...lawnXs.map(x=>[x,lawnZ(x)+20] as [number,number]),...lawnXs.slice().reverse().map(x=>[x,lawnZ(x)+44] as [number,number])]);
export const YIN_PARK=polygonPatch('yin-park','隐湖西侧小公园',785,520,[[777,503],[793,503],[793,537],[777,537]]);
export const BASKETBALL_ELEVATION=TEACH_CLEAR_HEIGHT+(TEACH_HEIGHT-TEACH_CLEAR_HEIGHT-.9)/4;
export const BASKETBALL_TERRACE=polygonPatch('basketball-terrace','八片篮球场高台',788,355,[[767,314],[809,314],[809,396],[767,396]],BASKETBALL_ELEVATION);
// Digitised silhouette from the user-marked aerial: narrow northern head,
// broad middle and curved southwestern tail. Adapted to the v3 plan roads.
// All vertices are shared by terrain, minimap and collision.
// Shift the lake east into the parcel directly west of the Haiqin access
// road. Northern shore follows the southern edge of Yixian Avenue.
// Continuous water extends southwest past Ruohai dining and Haiqin 6.
// Its north and east shores retain the avenue and Haiqin west-bank road.
const LAKE_PLAN:readonly [number,number][]=[
  [990,527],[1014,526],[1046,539],[1043,568],[1043,589],
  [1055,620],[1054,642],[1043,661],[1030,680],[1018,701],
  [1016,725],[975,742],[969,766],[950,787],[950,809],
  [946,814],[929,801],[930,780],[942,752],[943,725],
  [937,700],[941,673],[941,644],[940,618],[949,590],[974,568],[985,554]
];
export const MAIN_LAKE=polygonPatch('ruohai','海琴西侧大湖区',1002,655,LAKE_PLAN);
export const MAIN_LAKE_WATER_Y=-1.6;
patches.push(MAIN_LAKE);
// South of the old library and the intervening east-west road. No surveyed
// name is assumed. The former displaced Huichi placeholder is not retained.
export const LIBRARY_SOUTH_LAKE=polygonPatch('library-south-lake','图书馆南侧湖区',842,750,
  [[822,709],[836,715],[852,730],[870,751],[876,771],[865,790],[843,794],[822,784],[808,768],[805,743],[812,721]]);
patches.push(LIBRARY_SOUTH_LAKE);
// The valley between Tongyuan and Rongyuan contains a small wooded hill,
// not the earlier schematic Suiyue water patch.
export const RONGYUAN_WEST_HILL:Patch={id:'rongyuan-west-hill',name:'桐园与榕园间小山',...planPoint(530,265),rx:34*1.35,rz:43*1.35,height:28};
patches.push(RONGYUAN_WEST_HILL);
// Low, overlapping foothills wrap around the north end of the teaching
// building. Keep the crest outside the building and playable sports fields.
// Sizes are schematic game-plan dimensions; individual hills share a ridge.
export const NORTH_TEACH_RIDGE:Patch[]=[
  ['court-slope','篮球场东侧小山坡',831,355,13,40,16],
  ['li-north','荔园食堂北侧小山',788,230,32,29,27],
  ['li-east','荔园食堂东侧山坡',830,267,18,35,22],
  ['li-northeast','教学楼西北山坡',832,230,26,28,31],
  ['teach-north','教学楼北端山坡',862,209,31,25,36],
  ['teach-northeast','教学楼东北山坡',891,224,27,29,30],
  ['sport-north','操场北侧山坡',909,263,25,22,20],
].map(([id,name,x,z,rx,rz,height])=>({id:String(id),name:String(name),...planPoint(Number(x),Number(z)),rx:Number(rx)*1.35,rz:Number(rz)*1.35,height:Number(height)}));
patches.push(...NORTH_TEACH_RIDGE);
// Open south-side lawn, shared by terrain, minimap and scenery reservation.
// Not part of patches: this is flat, traversable grass, not a water collider.
const LAWN_PLAN:readonly [number,number][]=[
  [1075,548],[1100,553],[1130,560],[1150,565],
  [1148,578],[1120,573],[1095,568],[1075,563]
];
export const HAIQIN_LAWN:Patch={id:'haiqin-lawn',name:'海琴3号楼北侧大草坪',...planPoint(1112,563),
  rx:38*1.35,rz:16*1.35,height:0,
  outline:LAWN_PLAN.map(([x,z])=>{const p=planPoint(x,z);return [p.x,p.z];})};

// Preserve room for grassy slope toes, not just the flat playing surfaces.
// Crosswise space is constrained by buildings; longer north/south ramps
// soften the elevation while leaving the adjacent road network level.
export const SPORTS_APRON={x:11,z:19};
export const BASKETBALL_APRON={x:10,z:18};
const sport=blocks.find(b=>b.kind==='sports')!;
export function insideFieldSlope(x:number,z:number,margin=0){
  return (Math.abs(x-sport.x)<=sport.width/2+SPORTS_APRON.x+margin&&Math.abs(z-sport.z)<=sport.depth/2+SPORTS_APRON.z+margin)||
    (Math.abs(x-BASKETBALL_TERRACE.x)<=BASKETBALL_TERRACE.rx+BASKETBALL_APRON.x+margin&&Math.abs(z-BASKETBALL_TERRACE.z)<=BASKETBALL_TERRACE.rz+BASKETBALL_APRON.z+margin);
}
export const OPEN_SPACES=[HAIQIN_LAWN,HANLIN_LAWN,YIN_PARK];
export function insideOpenSpace(x:number,z:number,margin=0){return OPEN_SPACES.some(p=>insidePatch(p,x,z,margin));}
function blockClear(p:CampusBlock,x:number,z:number,r:number){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw),dx=x-p.x,dz=z-p.z;
  return Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-p.width/2),Math.max(0,Math.abs(dx*s+dz*c)-p.depth/2))>r+5;
}
export function lakeOutlook(x:number,z:number,margin=0){
  const p=planPoint(1020,530);return Math.abs(x-p.x)<49+margin&&Math.abs(z-p.z)<24+margin;
}
function fits(x:number,z:number,rx:number,rz:number) {
  return x-rx>TOUR_BOUNDS.minX+5 && x+rx<shoreLine(z)-22 &&
    z-rz>TOUR_BOUNDS.minZ+5 && z+rz<TOUR_BOUNDS.maxZ-5 &&
    !nearRoad(x,z,rx,rz) && !lakeOutlook(x,z,Math.max(rx,rz)) && !insideOpenSpace(x,z,Math.max(rx,rz)+5) && !insideFieldSlope(x,z,Math.max(rx,rz)+5) && Math.hypot(x-ROUNDABOUT.x,z-ROUNDABOUT.z)>Math.max(rx,rz)+23 &&
    !reserved.some(p=>Math.hypot(x-p.x,z-p.z)<Math.max(rx,rz)+p.r) &&
    !patches.some(p=>p.outline?insidePatch(p,x,z,Math.max(rx,rz)+7):Math.hypot(x-p.x,z-p.z)<Math.max(rx,rz)+Math.max(p.rx,p.rz)+7) &&
    blocks.every(p=>blockClear(p,x,z,Math.max(rx,rz)));
}
function offsets(radius:number, step:number) {
  const a:{x:number;z:number}[]=[];
  for(let x=-radius;x<=radius;x+=step) for(let z=-radius;z<=radius;z+=step) if(Math.hypot(x,z)<=radius) a.push({x,z});
  return a.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z));
}
function addPatch(id:string,name:string,px:number,pz:number,rx:number,rz:number,height:number,search:number) {
  const target=planPoint(px,pz);
  for(const scale of [1,.82,.66,.5]) for(const d of offsets(search,10)){
    const x=target.x+d.x,z=target.z+d.z;
    if(fits(x,z,rx*scale,rz*scale)){
      patches.push({id,name,x,z,rx:rx*scale,rz:rz*scale,height:height*scale});return;
    }
  }
  throw new Error('No clear atlas patch: '+id);
}
// Schematic locations prioritise major geographic relationships and unobstructed roads.
// The two speculative isolated lake placeholders are superseded by the corrected outline and hill.
addPatch('west-ridge','西部山林',190,240,145,105,85,130);
addPatch('southwest-ridge','西南山林',265,620,150,112,98,150);
addPatch('north-ridge','北部山林',525,180,105,88,72,130);
addPatch('northeast-ridge','东北山林',895,205,112,80,68,130);
addPatch('west-foothill','西部山麓',125,575,87,64,52,100);
export const LAKES = patches.filter(p=>p.height===0);
export const HILLS = patches.filter(p=>p.height>0);

function addBlock(district:string,kind:CampusBlock['kind'],index:number,px:number,pz:number,width:number,depth:number,height:number,yaw:number,optional=false) {
  const target=planPoint(px,pz);
  for(const scale of [1,.85,.68,.55]) for(const d of offsets(kind==='dorm'||kind==='haiqin'?100:155,8)){
    const x=target.x+d.x,z=target.z+d.z,r=Math.hypot(width,depth)*scale/2+2;
    if(fits(x,z,r,r)) {
      blocks.push({id:kind+'-'+district+'-'+index,district,kind,x,z,width:width*scale,depth:depth*scale,height,yaw});return;
    }
  }
  if(!optional)throw new Error('No clear atlas block: '+district+' '+index);
}
// Distinct complexes, not cadastral building footprints or individual dorm IDs.

for(const [district,anchors] of [
  ['梅园',[[1060,365],[1120,390],[1170,430]]]
] as const) anchors.forEach(([x,z],i)=>addBlock(district,'dorm',i+1,x,z,30,16,19+i%3*2,-.24));
// Public landmarks use road-safe approximations, not surveyed footprints.
// Keep the academicians' residence separate from the existing Haiqin-3 model.

const lake=LAKES.find(p=>p.id==='wushui')!;
const lakePlan={x:lake.x/1.35+650,z:lake.z/1.35+445};
addBlock('院士楼（院士公寓）','academician',1,lakePlan.x-65,lakePlan.z,34,25,10,-.10);
// Smaller secondary volumes fill the street edge around existing residential
// and academic parcels. These are intentionally unnumbered schematic annexes.
[[575,345],[615,280],[655,272],[705,322],[775,295],[820,315],[905,315],[968,312],
 [1010,335],[1085,355],[1110,380],[1205,388],[978,585],[1010,705],[1195,766],[680,620],
 [740,680],[805,800],[582,470],[627,565],[704,570],[1030,785]].forEach(([x,z],i)=>
  addBlock('附属建筑','infill',i+1,x,z,24+i%3*4,15+i%2*3,12+i%4*3,-.23,true));
export const CAMPUS_BLOCKS = blocks;
// Provisional elevation: the first raised teaching floor, not the roof.
export const SPORTS_ELEVATION=TEACH_CLEAR_HEIGHT;
export const SPORTS_FIELD=CAMPUS_BLOCKS.find(b=>b.kind==='sports')!;
export const fieldElevation=(b:CampusBlock)=>b.kind==='sports'?SPORTS_ELEVATION:b.kind==='court'?BASKETBALL_ELEVATION:0;
export const ENVIRONMENT_POINTS = [
  ...[...LAKES,...OPEN_SPACES].map(p=>({id:p.id,name:p.name,x:p.x,z:p.z,height:0,focus:Math.max(p.rx,p.rz)*4,yaw:0})),
  ...[...HILLS.slice(0,2),...HILLS.filter(p=>(p.id==='rongyuan-west-hill'||p.id==='teach-north')&&!HILLS.slice(0,2).includes(p))].map(p=>({id:p.id,name:p.name,x:p.x,z:p.z,height:p.height,focus:p.rx*4,yaw:0})),
  ...['海琴楼群','荔园','榕园','梅园','瀚林楼群','槿园','桐园宿舍','翰林路篮球场'].map(name=>{
    const group=blocks.filter(b=>b.district===name), b=group[0]!;
    return {id:'district-'+name,name,x:b.x,z:b.z,height:b.height+fieldElevation(b),focus:190,yaw:0};
  }),
  ...blocks.filter(b=>['statue','gym','academician','tianqin','music','canteen','jinfood','lifood','sports','tennis','pool','football','rong-plaza','rong-arc','rong-fan'].includes(b.kind)).map(b=>({
    id:b.id,name:b.district,x:b.x,z:b.z,height:b.height+fieldElevation(b),focus:Math.max(b.width,b.depth,b.height)*3.3,yaw:b.yaw
  })),
  ...blocks.filter(b=>b.kind==='haiqin').map((b,i)=>({
    id:b.id,name:'海琴'+(i+1)+'号楼',x:b.x,z:b.z,height:b.height,focus:Math.max(b.width,b.depth)*2.6,yaw:b.yaw
  })),
  ...blocks.filter(b=>b.kind==='hanlin').map(b=>({
    id:b.id,name:'翰林'+b.id.split('-').pop()+'号（代表模型）',x:b.x,z:b.z,height:b.height,focus:150,yaw:b.yaw
  })),
  ...blocks.filter(b=>b.kind==='tongyuan').map((b,i)=>({id:b.id,name:'桐园宿舍 '+(i+1)+'（代表模型）',x:b.x,z:b.z,height:b.height,focus:125,yaw:b.yaw})),
  ...blocks.filter(b=>b.kind==='jinyuan').map((b,i)=>({id:b.id,name:'槿园'+(i+1)+'号',x:b.x,z:b.z,height:b.height,focus:175,yaw:b.yaw})),
  {id:'ruohai-bridge',name:'海琴西湖东西向步行桥',...planPoint(996.5,650),height:1.18,focus:220,yaw:0},
  {id:'northeast-gate',name:'东北校门',x:NORTHEAST_GATE.x,z:NORTHEAST_GATE.z,height:6.2,focus:110,yaw:NORTHEAST_GATE.yaw},
  {id:'north-gate',name:'北门',x:NORTH_GATE.x,z:NORTH_GATE.z,height:6.2,focus:110,yaw:0},
  {id:'roundabout',name:'北门十字路口转盘',x:ROUNDABOUT.x,z:ROUNDABOUT.z,height:0,focus:100,yaw:0},
  {id:'coast',name:'滨海沙滩',x:SHORE_X+45,z:TOUR_BOUNDS.z,height:0,focus:300,yaw:0},
];
export function insidePatch(p:Patch,x:number,z:number,margin=0) {
  if(!p.outline)return ((x-p.x)/(p.rx+margin))**2+((z-p.z)/(p.rz+margin))**2<=1;
  let inside=false;
  const v=p.outline;
  for(let i=0;i<v.length;i++){
    const [ax,az]=v[i]!,[bx,bz]=v[(i+1)%v.length]!,dx=bx-ax,dz=bz-az;
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/Math.max(1e-9,dx*dx+dz*dz)));
    if((x-ax-t*dx)**2+(z-az-t*dz)**2<=margin*margin)return true;
  }
  return inside;
}
export function insideEnvironment(x:number,z:number,margin=0) {
  if(x>=shoreLine(z)-margin || insideRoundabout(x,z,margin)) return true;
  if(insideFieldSlope(x,z,margin)||patches.some(p=>insidePatch(p,x,z,margin))) return true;
  return blocks.some(b=>{
    const dx=x-b.x,dz=z-b.z,c=Math.cos(b.yaw),s=Math.sin(b.yaw);
    return Math.abs(dx*c-dz*s)<=b.width/2+1+margin && Math.abs(dx*s+dz*c)<=b.depth/2+1+margin;
  });
}
let seed=73921;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
// Dense, staggered rows along both sides of the named Hanlin axis.
// Sample by distance along the polyline (not by each segment's endpoints).
// Keep trunk and canopy away from intersections/building faces, retain gaps
// at entrances. Reuse the existing instanced meshes and collision index.
export type AvenueTree=Tree & {side:-1|1;along:number};
export const HANLIN_TREES:AvenueTree[]=(()=>{
  const result:AvenueTree[]=[];
  let travelled=0,next=6;
  for(let i=1;i<HANLIN_AXIS.length;i++){
    const [ax,az]=HANLIN_AXIS[i-1]!,[bx,bz]=HANLIN_AXIS[i]!;
    const length=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/length,uz=(bz-az)/length;
    while(next<travelled+length){
      const along=next-travelled,px=ax+ux*along,pz=az+uz*along;
      for(const side of [-1,1] as const){
        // Prefer 13.5 m from centreline; move slightly outward where necessary.
        for(const offset of [13.5,15,17]){
          const x=px-uz*offset*side,z=pz+ux*offset*side;
          if(tourRoadDistance(x,z)<13||insideLandmark(x,z,3)||insideEnvironment(x,z,3)||
             lakeOutlook(x,z,3)||insideOpenSpace(x,z,4)||result.some(t=>Math.hypot(x-t.x,z-t.z)<6.5))continue;
          result.push({x,z,side,along:next,size:9+1.5*Math.sin(next*.17+side),
            variant:Math.floor(next/9)%3,yaw:next*.31+side*.4});
          break;
        }
      }
      next+=8.5;
    }
    travelled+=length;
  }
  return result;
})();
// Sample each road by arc length. Used for targeted streetscape coverage rather
// than random point sprinkling; avoid favouring long segments or junctions.
export function roadsideStations(spacing:number){
  const result:{x:number;z:number;ux:number;uz:number;road:number}[]=[];
  TOUR_ROADS.forEach((road,index)=>{
    let length=0,next=spacing/2;
    for(let i=1;i<road.length;i++){
      const a=road[i-1]!,b=road[i]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(len<1e-6)continue;
      const ux=(b[0]-a[0])/len,uz=(b[1]-a[1])/len;
      while(next<length+len){
        result.push({x:a[0]+ux*(next-length),z:a[1]+uz*(next-length),ux,uz,road:index});next+=spacing;
      }
      length+=len;
    }
  });return result;
}
export const CAMPUS_TREES: Tree[] = (()=>{
  const result:Tree[]=[...HANLIN_TREES];
  // Grouped roadside groves, seeded and repeatable. Avoid all building and water footprints.
  for(let i=0;i<7000&&result.length<460+HANLIN_TREES.length;i++){
    const x=TOUR_BOUNDS.minX+random()*(SHORE_X-TOUR_BOUNDS.minX-15);
    const z=TOUR_BOUNDS.minZ+random()*TOUR_BOUNDS.depth;
    const distance=tourRoadDistance(x,z);
    if(distance<13||distance>72||insideLandmark(x,z,8)||insideEnvironment(x,z,8)||lakeOutlook(x,z,3)||insideOpenSpace(x,z,4)||
       reserved.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+5)||
       result.some(p=>Math.hypot(x-p.x,z-p.z)<8))continue;
    result.push({x,z,size:6+random()*7,variant:Math.floor(random()*3),yaw:random()*Math.PI});
  }
  // Fill gaps on peripheral, uphill and connecting roads, without touching
  // intentional lawns, courts, the coast or lake banks. Same instanced tree kit.
  let added=0;
  for(const p of roadsideStations(24)){
    for(const side of [-1,1]){
      if(added>=220)break;
      if(result.some(t=>side*((t.x-p.x)*-p.uz+(t.z-p.z)*p.ux)>0&&Math.hypot(t.x-p.x,t.z-p.z)<24))continue;
      for(const offset of [15,19,24,30]){
        const x=p.x-p.uz*offset*side,z=p.z+p.ux*offset*side;
        if(tourRoadDistance(x,z)<13||insideEnvironment(x,z,5)||insideLandmark(x,z,5)||
           lakeOutlook(x,z,3)||insideOpenSpace(x,z,5)||reserved.some(q=>Math.hypot(x-q.x,z-q.z)<q.r+3)||
           result.some(t=>Math.hypot(t.x-x,t.z-z)<10))continue;
        result.push({x,z,size:7+random()*5,variant:Math.floor(random()*3),yaw:random()*Math.PI});added++;break;
      }
    }
  }
  return result;
})();
export function hitsTree(x:number,z:number,margin=0) {
  return CAMPUS_TREES.some(t=>Math.hypot(x-t.x,z-t.z)<.45+margin);
}
