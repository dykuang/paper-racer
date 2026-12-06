import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {directorPose,chapterForPose,shotKind} from '../src/world/campus/CampusDirector';
import {STORY_CHAPTERS} from '../src/world/campus/CampusStory';
import {CampusQualityGovernor,cellDetail,CAMPUS_DETAIL} from '../src/world/campus/CampusQuality';
import {createCardGeometry} from '../src/world/campus/styles/StorybookStyle';
describe('M6.3 camera and M6.4 quality',()=>{
  it('authors individual Haiqin chapters and keeps the miniature camera above the landmark',()=>{
    const chapters=STORY_CHAPTERS.filter(c=>/^haiqin-海琴楼群-[1-5]$/.test(c.point.id));expect(chapters.length).toBe(5);
    for(const c of chapters){
      const v={x:c.anchor[0],z:c.anchor[1],yaw:0,speed:12},p=directorPose(v,16/9,c),mobile=directorPose(v,390/844,c);
      expect(p.position.y).toBeGreaterThan(c.point.height+20);
      expect(p.target.distanceTo(new THREE.Vector3(v.x,1.5,v.z))).toBeLessThan(44);
      expect(mobile.position.distanceTo(mobile.target)).toBeGreaterThan(p.position.distanceTo(p.target));
      expect(chapterForPose(v.x,v.z)).toBeDefined();expect(shotKind(c.point.id,c.point.name)).toBe('architecture');
    }
  });
  it('uses hysteretic detail thresholds and removes rim triangles at low quality',()=>{
    expect(cellDetail(70,'low',false)).toBe(false);expect(cellDetail(70,'low',true)).toBe(true);
    expect(cellDetail(70,'high',false)).toBe(true);expect(cellDetail(500,'high',true,true)).toBe(false);
    const near=createCardGeometry('tree','tree'),far=createCardGeometry('tree','tree',false);
    expect(far.getAttribute('position').count).toBeLessThan(near.getAttribute('position').count);near.dispose();far.dispose();
    expect(CAMPUS_DETAIL.low.lensSize).toBe(0);
  });
  it('downgrades only after sustained slow frames and recovers slowly within the selected ceiling',()=>{
    const g=new CampusQualityGovernor('high');for(let i=0;i<45;i++)g.sample(.05);expect(g.quality).toBe('high');
    for(let i=0;i<10;i++)g.sample(.05);expect(g.quality).toBe('medium');
    for(let i=0;i<65;i++)g.sample(.05);expect(g.quality).toBe('low');
    for(let i=0;i<800;i++)g.sample(.016);expect(g.quality).toBe('medium');
    g.reset();expect(g.quality).toBe('high');const m=new CampusQualityGovernor('medium');for(let i=0;i<2000;i++)m.sample(.016);expect(m.quality).toBe('medium');
  });
});
