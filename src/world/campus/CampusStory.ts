import {campusGroundHeight} from './CampusGround';
import * as THREE from 'three';
import { createPaperMaterial } from '../PaperMaterial';
import { LANDMARKS } from './CampusLandmarkData';
import { ENVIRONMENT_POINTS, LAKES, insideOpenSpace, insidePatch } from './CampusEnvironmentData';
import { nearestTourPoint } from './CampusAutoRoute';
import { canTourDrive, onTourRoad } from './CampusDrive';

type Point={id:string;name:string;x:number;z:number;height:number;focus:number;yaw:number};
export const GUIDE_POINTS:readonly Point[]=[...LANDMARKS,...ENVIRONMENT_POINTS];
type StoryKind='garden'|'flags'|'water'|'birds';
type StoryInfo={text:string;kind:StoryKind};
const info:Record<string,StoryInfo>={
  library:{text:'书卷般的双翼与层叠窗格，是校园的标志性轮廓。',kind:'flags'},
  administration:{text:'与旧图书馆共同构成书卷造型，观察米白纸边与青绿色窗格。',kind:'flags'},
  teaching:{text:'沿着超长公共教学楼前行，寻找立面上的彩色装饰与架空通道。',kind:'flags'},
  rainbow:{text:'蓝色弧带和橙色支撑组成彩虹门，纸带像从书页中立起。',kind:'birds'},
  'northeast-gate':{text:'自动导览从东北校门出发，沿海琴1–5号楼东侧南行，再从西侧返回逸仙大道。',kind:'flags'},
  'north-gate':{text:'北门是校园导览的一处入口，继续沿支路探索。',kind:'flags'},
  roundabout:{text:'北门十字路口的转盘连通四个方向，沿环形道路前往各校园片区。',kind:'garden'},
  coast:{text:'蓝色层叠纸带表现临海景观，剪纸海鸟掠过水面。',kind:'birds'},
  'haiqin-lawn':{text:'逸仙大道南侧与海琴3号楼之间保留开敞草坪，海琴2号紧邻大道北缘。',kind:'garden'},
  ruohai:{text:'逸仙大道在湖的北岸轻轻拱起，向西行驶时左侧可俯瞰南北并排停泊的两艘龙舟和横跨湖中的东西向桥。湖水向南延伸至若海食堂与海琴6号西侧。',kind:'water'},
  yinhu:{text:'隐湖北岸靠近翰林路，西侧小公园连接翰林楼群。',kind:'water'},
  'library-south-lake':{text:'越过图书馆南侧的道路，可以看到独立的纸艺湖区。',kind:'water'},
  'rongyuan-west-hill':{text:'桐园与榕园之间的小山以层叠卡纸与绿色山林表现。',kind:'garden'},
  'teach-north':{text:'荔园食堂北侧的山林绕过公共教学楼北端，向操场附近延伸。',kind:'garden'},
  'lifood-荔园食堂-1':{text:'荔园食堂位于八片篮球场北侧，北面与东面依山。',kind:'garden'},
  'ruohai-bridge':{text:'东西向步行景观桥横跨海琴西侧的连续湖面。',kind:'water'},
  wushui:{text:'琴湖沿南北方向展开，西南侧是三翼天琴中心，北侧是桐园宿舍。',kind:'water'},
  'district-桐园宿舍':{text:'琴湖北侧的桐园由四栋错列的宿舍代表模型组成，湖边可见校园步行和骑行场景。',kind:'garden'},
};
export function guideText(p:Point):string{
  if(info[p.id])return info[p.id]!.text;
  if(p.id.startsWith('haiqin-')){
    const detail:Record<string,string>={'1':'南北两翼与连接部分形成不同的纸片层次。','2':'紧邻逸仙大道北缘，留意庭院和内侧连接。','3':'与北侧开敞大草坪相邻，观察庭院与楼翼。','4':'较深的内院及折线连接形成复杂的剪纸轮廓。','5':'位于导览南侧回转附近，观察楼体与两侧道路。','6':'多边形主体和两侧楼翼构成独特轮廓。'};
    return '海琴楼群 · '+(detail[p.id.split('-').pop()!]??'观察纸片屋面、窗格和庭院。');
  }
  if(p.name.includes('海琴'))return '红墙绿瓦、纸片屋顶和层叠窗格组成海琴建筑群。';
  if(p.name.includes('瀚林')||p.name.includes('翰林'))return '沿翰林路观察楼群的庭院、连廊与折纸屋面。';
  if(p.name.includes('孙中山'))return '观察孙中山雕像的衣襟、手势、立体轮廓与层叠石台。';
  if(p.name.includes('体育')||p.name.includes('操场'))return '沿校园运动区观察抬升的操场台地、场馆、跑道与坡屋面。';
  if(p.name.includes('天琴'))return '天琴中心位于琴湖西南侧，三翼建筑从中央连接体向北及东南、西南展开。';
  if(p.name.includes('桐园'))return '琴湖北侧的错列宿舍与山林相邻。';
  if(p.name.includes('音乐厅'))return '音乐厅以圆形建筑轮廓和层叠屋面呈现。';
  if(p.name.includes('山'))return '山林采用等高线般的多层卡纸浮雕。';
  return '观察这一校园地标的剪纸轮廓、屋面、立面与周围景观。';
}
export type Chapter={point:Point;anchor:[number,number];kind:StoryKind;radius:number};
export const STORY_CHAPTERS:Chapter[]=GUIDE_POINTS.filter(p=>
  p.id in info||p.id.startsWith('haiqin-')||p.id.startsWith('district-')||/孙中山|体育馆|院士楼|天琴中心|音乐厅|若海食堂/.test(p.name)
).map(point=>({point,anchor:nearestTourPoint(point.x,point.z).point,kind:info[point.id]?.kind??(point.name.includes('体育')?'flags':'garden'),radius:48}));
export const STAMP_KEY='paper-racer:campus-stamps:v1';
export function loadStamps(storage:Pick<Storage,'getItem'>):Set<string>{
  try{const data:unknown=JSON.parse(storage.getItem(STAMP_KEY)??'[]');
    return new Set(Array.isArray(data)?data.filter((id):id is string=>typeof id==='string'&&GUIDE_POINTS.some(p=>p.id===id)):[]);
  }catch{return new Set();}
}
export function saveStamps(storage:Pick<Storage,'setItem'>,ids:Set<string>){
  try{storage.setItem(STAMP_KEY,JSON.stringify([...ids]));}catch{/* optional local storage */}
}
// A rigid paper flap: rapid rise then damped 4.5 Hz quiver. No scale/morph.
export function storyFold(t:number){
  if(t<=0)return -Math.PI/2;
  if(t<.25)return -Math.PI/2*(1-(t/.25)**2);
  if(t>=1.1)return 0;
  const s=t-.25;
  return .19*Math.exp(-6*s)*Math.sin(s*Math.PI*9);
}
type Flap={pivot:THREE.Group;delay:number;rest:number};
type Bird={root:THREE.Group;left:THREE.Group;right:THREE.Group;phase:number;radius:number};
type Effect={chapter:Chapter;group:THREE.Group;flaps:Flap[];birds:Bird[];age:number;active:boolean};
function plate(shape:THREE.Shape,face:THREE.Material,edge:THREE.Material,thickness=.12){
  const geo=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:8});geo.translate(0,0,-thickness/2);
  return new THREE.Mesh(geo,[face,edge]);
}
function polygon(points:number[][]){const s=new THREE.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x!,y!):s.moveTo(x!,y!));s.closePath();return s;}
function verge(anchor:[number,number],i:number,used:THREE.Vector2[]){
  for(let r=9;r<=24;r+=3)for(let a=0;a<16;a++){
    const angle=(a+i*5)*Math.PI/8,x=anchor[0]+r*Math.cos(angle),z=anchor[1]+r*Math.sin(angle);
    if(!onTourRoad(x,z)&&canTourDrive(x,z)&&!insideOpenSpace(x,z,3)&&!used.some(p=>Math.hypot(x-p.x,z-p.y)<4))return new THREE.Vector2(x,z);
  }
  return null;
}
export class CampusStory{
  readonly group=new THREE.Group();
  private effects:Effect[]=[];
  private current?:Effect;
  private elapsed=0;
  constructor(private readonly reducedMotion:boolean){
    this.group.name='campus-storybook';
    const edge=createPaperMaterial('cutEdge',0xc6b89c);
    const green=createPaperMaterial('cardstock',0x60885a),pink=createPaperMaterial('cardstock',0xc46e61);
    const gold=createPaperMaterial('cardstock',0xe0b963),blue=createPaperMaterial('cardstock',0x77a8b4);
    const ivory=createPaperMaterial('cardstock',0xf4ead2);
    const flag=polygon([[-.09,0],[.09,0],[.09,2.7],[1.6,2.7],[1.15,3.15],[1.6,3.6],[-.09,3.6]]);
    const flower=polygon([[-.10,0],[.10,0],[.10,1.3],[.6,1.5],[.6,2.0],[.18,2.2],[0,2.6],[-.35,2.3],[-.6,2],[-.6,1.5],[-.1,1.3]]);
    const leaf=polygon([[0,0],[.08,.65],[.8,1.2],[1.1,1.05],[.74,.48],[.08,.35]]);
    const wing=polygon([[0,0],[.45,.18],[1.7,.75],[2.3,.45],[1.2,-.28],[0,-.1]]);
    const used:THREE.Vector2[]=[];
    STORY_CHAPTERS.forEach((chapter,index)=>{
      const group=new THREE.Group();group.name='story-'+chapter.point.id;group.visible=false;this.group.add(group);
      const flaps:Flap[]=[],birds:Bird[]=[];
      for(let i=0;i<4;i++){
        const p=verge(chapter.anchor,index*7+i,used);if(!p)continue;used.push(p);
        const base=new THREE.Group();base.position.set(p.x,.05+campusGroundHeight(p.x,p.y),p.y);base.rotation.y=index*.83+i*.9;group.add(base);
        const pivot=new THREE.Group();base.add(pivot);
        const shape=chapter.kind==='flags'?flag:chapter.kind==='water'?leaf:flower;
        const face=chapter.kind==='flags'?(i%2?gold:blue):chapter.kind==='water'?green:i%2?gold:pink;
        pivot.add(plate(shape,face,edge));flaps.push({pivot,delay:i*.13,rest:0});
        if(chapter.kind==='garden'){const stem=plate(leaf,green,edge);stem.rotation.y=Math.PI/2;pivot.add(stem);}
      }
      if(chapter.kind==='water'||chapter.kind==='birds'){
        for(let i=0;i<3;i++){
          const root=new THREE.Group(),left=new THREE.Group(),right=new THREE.Group();
          root.add(left,right);
          const body=new THREE.Mesh(new THREE.BoxGeometry(.32,.24,1.4),ivory);root.add(body);
          const l=plate(wing,ivory,edge,.08),r=plate(wing,ivory,edge,.08);
          l.rotation.x=-Math.PI/2;r.rotation.x=-Math.PI/2;r.scale.x=-1;
          left.add(l);right.add(r);group.add(root);
          birds.push({root,left,right,phase:i*2.094+index*.63,radius:18+i*5});
        }
      }
      this.effects.push({chapter,group,flaps,birds,age:0,active:false});
    });
    // Keep optional materials attached to the scene for the common disposer.
    const resources=new THREE.Mesh(new THREE.PlaneGeometry(.01,.01),[edge,green,pink,gold,blue,ivory]);
    resources.visible=false;this.group.add(resources);
  }
  reset(){this.current=undefined;this.elapsed=0;for(const e of this.effects){e.active=false;e.age=0;e.group.visible=false;}}
  update(dt:number,x:number,z:number,enabled:boolean,revealed?:(x:number,z:number)=>boolean):Chapter|undefined{
    if(!enabled){for(const e of this.effects)e.group.visible=false;return;}
    this.elapsed+=Math.max(0,dt);
    let nearest:Effect|undefined,best=Infinity;
    for(const e of this.effects){
      const d=Math.hypot(x-e.chapter.anchor[0],z-e.chapter.anchor[1]);
      const score=d+(e.chapter.point.id.startsWith('district-')?18:0)+Math.min(18,Math.hypot(x-e.chapter.point.x,z-e.chapter.point.z)*.08);
      if(d<e.chapter.radius&&score<best){best=score;nearest=e;}
      if(d<e.chapter.radius&&!e.active){e.active=true;e.age=0;}
      e.group.visible=e.active&&d<110&&!this.reducedMotion&&(!revealed||revealed(e.chapter.anchor[0],e.chapter.anchor[1]));
      if(!e.active)continue;
      e.age+=Math.max(0,dt);
      if(!e.group.visible)continue;
      for(const f of e.flaps){
        const base=f.pivot.parent?.position;
        f.pivot.visible=!revealed||!base||revealed(base.x,base.z);
        f.pivot.rotation.x=f.rest+storyFold(e.age-f.delay)+(e.age>1.3?.024*Math.sin(this.elapsed*1.6+f.delay*12):0);
      }
      const lake=LAKES.find(p=>p.id===e.chapter.point.id);
      for(const b of e.birds){
        const a=this.elapsed*.22+b.phase, cx=lake?.x??e.chapter.point.x,cz=lake?.z??e.chapter.point.z;
        b.root.position.set(cx+Math.cos(a)*b.radius,Math.max(13,e.chapter.point.height+5)+Math.sin(a*2)*.6,cz+Math.sin(a)*b.radius);
        b.root.visible=!revealed||revealed(b.root.position.x,b.root.position.z);
        b.root.rotation.y=-a;
        const flap=.24*Math.sin(this.elapsed*9+b.phase);
        b.left.rotation.z=flap;b.right.rotation.z=-flap;
      }
    }
    if(nearest&&nearest!==this.current){this.current=nearest;return nearest.chapter;}
    if(!nearest)this.current=undefined;
    return undefined;
  }
}

// Optional quiet ambient air, generated locally, never starts without a click.
export class CampusAmbience{
  private context?:AudioContext;
  private gain?:GainNode;
  private filter?:BiquadFilterNode;
  private zone='street';
  private source?:AudioBufferSourceNode;
  enabled=false;
  private audible=false;
  async toggle(){
    if(this.enabled){this.enabled=false;this.setActive(false);return;}
    try{
      if(!this.context){
        this.context=new AudioContext();
        const c=this.context,buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate),data=buffer.getChannelData(0);
        let seed=12345,low=0;
        for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;low=.96*low+.04*(seed/4294967296*2-1);data[i]=low;}
        const source=c.createBufferSource();source.buffer=buffer;source.loop=true;
        const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=this.zone==='water'?350:this.zone==='sports'?1250:650;this.filter=filter;
        const gain=c.createGain();gain.gain.value=0;source.connect(filter).connect(gain).connect(c.destination);
        this.gain=gain;this.source=source;source.start();
      }
      await this.context.resume();this.enabled=true;this.setActive(true);
    }catch{this.enabled=false;}
  }
  setZone(x:number,z:number){
    const lake=LAKES.some(p=>insidePatch(p,x,z,60)),field=GUIDE_POINTS.some(p=>/操场|体育馆|网球场|篮球场/.test(p.name)&&Math.hypot(x-p.x,z-p.z)<95);
    const zone=lake?'water':field?'sports':'street';
    if(zone===this.zone)return;this.zone=zone;
    if(this.context&&this.filter)this.filter.frequency.setTargetAtTime(zone==='water'?350:zone==='sports'?1250:650,this.context.currentTime,.8);
  }
  setActive(active:boolean){const audible=active&&this.enabled;if(audible===this.audible)return;this.audible=audible;if(this.context&&this.gain)this.gain.gain.setTargetAtTime(audible?.12:0,this.context.currentTime,.15);}
  dispose(){this.source?.stop();void this.context?.close();this.enabled=false;}
}
