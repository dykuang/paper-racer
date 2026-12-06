import type * as THREE from 'three';
import {createCampusWorld} from '../CampusWorld';
import {CampusReveal,CampusVisibility} from '../CampusVisuals';
import type {ShadowQuality} from '../../PaperLighting';
import type {CampusStyleId} from './CampusStyle';
import {StorybookStyle} from './StorybookStyle';
export interface CampusStyleRuntime{
  readonly world:THREE.Group;
  readonly local:boolean;
  replay():void;
  finish():void;
  introUpdate(dt:number):void;
  setOverview(value:boolean):void;
  update(x:number,z:number,yaw:number,speed:number,dt:number):void;
  render(camera:THREE.Vector3):void;
  isRevealed(x:number,z:number):boolean;
  inspect?():{flat:number;unfolding:number;open:number;overview:boolean;tiles:number;cards:number;shadows:number};
}
class ClassicStyle implements CampusStyleRuntime{
  readonly world=createCampusWorld();
  readonly local=false;
  private readonly reveal=new CampusReveal(this.world);
  private readonly visibility=new CampusVisibility(this.world);
  private overview=true;
  replay(){this.reveal.replay();}
  finish(){this.reveal.finish();}
  introUpdate(dt:number){this.reveal.update(dt);}
  setOverview(value:boolean){this.overview=value;}
  update(){}
  render(camera:THREE.Vector3){this.visibility.update(!this.overview,camera);}
  isRevealed(){return true;}
}
const factories:Record<CampusStyleId,(reduced:boolean,quality:ShadowQuality)=>CampusStyleRuntime>={
  classic:()=>new ClassicStyle(),
  storybook:(reduced,quality)=>new StorybookStyle(reduced,quality)
};
export function createCampusStyle(id:CampusStyleId,reduced:boolean,quality:ShadowQuality){return factories[id](reduced,quality);}
