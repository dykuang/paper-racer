import type {Season} from '../CampusConditions';
import {collectSeasonMaterials,applySeasonColors} from '../CampusAtmosphere';
import type * as THREE from 'three';
import {createCampusWorld} from '../CampusWorld';
import {CampusReveal,CampusVisibility} from '../CampusVisuals';
import type {ShadowQuality} from '../../PaperLighting';
import type {CampusStyleId} from './CampusStyle';
import {StorybookStyle} from './StorybookStyle';
export interface CampusStyleRuntime{
  readonly world:THREE.Group;
  readonly local:boolean;
  setQuality(quality:ShadowQuality):void;
  setSeason(season:Season):void;
  setPageTint(color:number):void;
  replay():void;
  finish():void;
  introUpdate(dt:number):void;
  setOverview(value:boolean):void;
  update(x:number,z:number,yaw:number,speed:number,dt:number):void;
  render(camera:THREE.Vector3,viewCamera?:THREE.Camera):void;
  isRevealed(x:number,z:number):boolean;
  inspect?():{flat:number;unfolding:number;open:number;overview:boolean;tiles:number;cards:number;shadows:number};
}
class ClassicStyle implements CampusStyleRuntime{
  readonly world=createCampusWorld();
  readonly local=false;
  private readonly reveal=new CampusReveal(this.world);
  private readonly visibility=new CampusVisibility(this.world);
  private overview=true;
  private readonly seasonMaterials=collectSeasonMaterials(this.world);
  constructor(season:Season){this.setSeason(season);}
  setQuality(_quality:ShadowQuality){}
  setSeason(season:Season){applySeasonColors(this.seasonMaterials,season);}
  setPageTint(_color:number){}
  replay(){this.reveal.replay();}
  finish(){this.reveal.finish();}
  introUpdate(dt:number){this.reveal.update(dt);}
  setOverview(value:boolean){this.overview=value;}
  update(){}
  render(camera:THREE.Vector3){this.visibility.update(!this.overview,camera);}
  isRevealed(){return true;}
}
const factories:Record<CampusStyleId,(reduced:boolean,quality:ShadowQuality,season:Season)=>CampusStyleRuntime>={
  classic:(_reduced,_quality,season)=>new ClassicStyle(season),
  storybook:(reduced,quality,season)=>new StorybookStyle(reduced,quality,season)
};
export function createCampusStyle(id:CampusStyleId,reduced:boolean,quality:ShadowQuality,season:Season='summer'){return factories[id](reduced,quality,season);}
