import * as THREE from 'three';
import {createPaperMaterial} from '../../PaperMaterial';
import {box,type Palette} from './PaperBuildingKit';
import type {CampusBlock} from '../CampusEnvironmentData';
// Stylized commemorative portrait, not a measured replica. Original pose is
// retained; sculptural faceted bronze volume and relief detailing replace the
// old two intersecting flat silhouettes.
export function sunStatue(g:THREE.Group,p:Palette,b:CampusBlock){
  const w=b.width,d=b.depth;
  for(let i=0;i<4;i++)box(g,i%2?p.stone:p.edge,0,.3+i*.6,0,w*(1-i*.15),.6,d*(1-i*.13));
  box(g,p.stone,0,3.3,0,w*.40,1.8,d*.38);
  box(g,p.ivory,0,4.35,0,w*.48,.30,d*.46);
  const plaque=box(g,p.shadow,0,3.18,d*.194,w*.28,.78,.12);plaque.name='statue-inscription-plaque';
  const inscription=new THREE.Group();inscription.name='statue-plaque-relief';
  // Abstract gilded incised strokes, rather than fabricated historical text.
  for(let i=-2;i<=2;i++)for(let j=0;j<3;j++)box(inscription,p.stone,i*.47,3.43-j*.19,d*.194+.085,.27,.055,.04);
  g.add(inscription);
  const figure=new THREE.Group();figure.name='sun-statue-sculpture';figure.position.y=4.5;figure.scale.setScalar((b.height-4.5)/5.5);g.add(figure);
  const bronze=createPaperMaterial('cardstock',0x63726a,{roughness:.88,metalness:.12});
  const highlight=createPaperMaterial('cardstock',0x879084,{roughness:.88});
  const dark=createPaperMaterial('cardstock',0x3f4e49,{roughness:1});
  const mesh=(name:string,geo:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number,sx=1,sy=1,sz=1)=>{
    const m=new THREE.Mesh(geo,mat);m.name=name;m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=m.receiveShadow=true;figure.add(m);return m;
  };
  // Elliptical ring sculpture; low segment count retains folded facets.
  const volume=(name:string,rings:readonly [number,number,number,number,number][],mat:THREE.Material)=>{
    const vertices:number[]=[],index:number[]=[],n=12;
    for(const [y,rx,rz,x,z] of rings)for(let i=0;i<n;i++){const a=i*2*Math.PI/n;vertices.push(x+rx*Math.cos(a),y,z+rz*Math.sin(a));}
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const a=j*n+i,c=j*n+(i+1)%n,e=a+n,f=c+n;index.push(a,e,c,c,e,f);}
    for(let i=1;i<n-1;i++){index.push(0,i,i+1);const k=(rings.length-1)*n;index.push(k,k+i+1,k+i);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(index);geo.computeVertexNormals();
    return mesh(name,geo,mat,0,0,0);
  };
  const joint=(name:string,a:THREE.Vector3,c:THREE.Vector3,r1:number,r2:number,mat=bronze)=>{
    const d=c.clone().sub(a),m=mesh(name,new THREE.CylinderGeometry(r2,r1,d.length(),9),mat,(a.x+c.x)/2,(a.y+c.y)/2,(a.z+c.z)/2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return m;
  };
  const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
  // Two tailored trouser legs with shoes, a closed jacket, lapels and buttons.
  for(const side of [-1,1]){
    const x=side*.42;
    mesh('statue-shoe-'+side,new THREE.BoxGeometry(.64,.22,.93),dark,x,.13,.17);
    volume('statue-trouser-'+side,[[.23,.28,.29,x,0],[1.1,.30,.29,x+side*.03,0],[1.85,.35,.33,x,0],[2.26,.42,.39,x*.8,0]],bronze);
  }
  volume('statue-tailored-jacket',[[2.02,.77,.40,0,0],[2.35,.82,.45,0,0],[3.13,.69,.43,0,0],[3.8,.88,.47,0,0],[4.05,.63,.36,0,0],[4.18,.31,.26,0,0]],bronze);
  const relief=(name:string,pts:number[][],z:number,mat:THREE.Material)=>{
    const shape=new THREE.Shape(pts.map(([x,y])=>new THREE.Vector2(x!,y!)));
    return mesh(name,new THREE.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:false}),mat,0,0,z);
  };
  for(const s of [-1,1]){
    relief('statue-jacket-lapel-'+s,[[s*.13,4.14],[s*.53,3.87],[s*.30,3.51],[s*.10,3.62]],.43,highlight);
    relief('statue-jacket-pocket-'+s,[[s*.23,2.87],[s*.62,2.86],[s*.62,2.79],[s*.23,2.80]],.44,dark);
  }
  for(let i=0;i<5;i++)mesh('statue-jacket-button-'+i,new THREE.CylinderGeometry(.055,.055,.04,8),highlight,0,3.48-i*.25,.46).rotation.x=Math.PI/2;
  joint('statue-left-upper-arm',v(-.73,3.8,0),v(-1.03,3.03,.03),.30,.24);
  joint('statue-left-forearm',v(-1.03,3.03,.03),v(-.83,2.49,.35),.24,.19);
  mesh('statue-left-hand',new THREE.SphereGeometry(1,9,6),highlight,-.80,2.39,.39,.19,.29,.16);
  joint('statue-right-upper-arm',v(.72,3.8,0),v(1.34,3.48,.04),.31,.24);
  joint('statue-right-forearm',v(1.34,3.48,.04),v(2.05,3.60,.14),.24,.18);
  mesh('statue-right-hand',new THREE.SphereGeometry(1,9,6),highlight,2.22,3.63,.15,.28,.17,.18);
  for(let i=0;i<4;i++)joint('statue-finger-'+i,v(2.23,3.54+i*.06,.18),v(2.52-i*.035,3.55+i*.06,.19),.041,.028,highlight);
  // Head has a distinct jaw, cheeks, brow, nose, ears and moustache.
  joint('statue-neck',v(0,4.05,0),v(0,4.36,0),.25,.25);
  volume('statue-head',[[4.25,.20,.20,0,.015],[4.39,.32,.30,0,.025],[4.66,.39,.35,0,0],[4.98,.39,.34,0,-.035],[5.25,.30,.29,0,-.045],[5.39,.14,.15,0,-.04],[5.44,.03,.04,0,-.04]],bronze);
  mesh('statue-hair',new THREE.SphereGeometry(1,12,7),dark,0,5.14,-.08,.375,.28,.31);
  for(const s of [-1,1]){
    mesh('statue-ear-'+s,new THREE.SphereGeometry(1,8,5),highlight,s*.385,4.76,-.005,.09,.15,.10);
    mesh('statue-eye-'+s,new THREE.SphereGeometry(1,8,5),dark,s*.15,4.83,.317,.087,.039,.037);
    joint('statue-brow-'+s,v(s*.055,4.91,.325),v(s*.24,4.93,.315),.033,.045,highlight);
    joint('statue-moustache-'+s,v(0,4.56,.35),v(s*.155,4.53,.32),.045,.035,dark);
  }
  mesh('statue-nose',new THREE.ConeGeometry(.105,.24,6),highlight,0,4.72,.36).rotation.x=Math.PI/2;
  joint('statue-mouth',v(-.12,4.49,.30),v(.12,4.49,.30),.025,.025,dark);
  g.userData.planShape='faceted-bronze-portrait';
}
