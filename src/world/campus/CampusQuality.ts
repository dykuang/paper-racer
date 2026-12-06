import type {ShadowQuality} from '../PaperLighting';
export const CAMPUS_DETAIL={low:{radius:155,detail:65,lensSize:0,lifeRadius:110,lifeHz:15},medium:{radius:230,detail:125,lensSize:900,lifeRadius:165,lifeHz:24},high:{radius:280,detail:185,lensSize:1600,lifeRadius:210,lifeHz:30}} as const;
export function cellDetail(distance:number,quality:ShadowQuality,previous:boolean,overview=false){
  if(overview&&distance>280)return false;
  const threshold=CAMPUS_DETAIL[quality].detail+(previous?12:0);
  return distance<threshold;
}
export class CampusQualityGovernor{
  private bad=0;private good=0;
  private level:ShadowQuality;
  constructor(readonly ceiling:ShadowQuality){this.level=ceiling;}
  get quality(){return this.level;}
  reset(){this.level=this.ceiling;this.bad=this.good=0;}
  sample(dt:number){
    if(dt<=0)return false;
    dt=Math.min(.25,dt);
    this.bad=dt>1/26?this.bad+dt:Math.max(0,this.bad-dt*2);
    this.good=dt<1/49?this.good+dt:0;
    if(this.bad>2.5&&this.level!=='low'){this.level=this.level==='high'?'medium':'low';this.bad=this.good=0;return true;}
    if(this.good>12&&this.level!==this.ceiling){this.level=this.level==='low'?'medium':'high';this.bad=this.good=0;return true;}
    return false;
  }
}
