import * as THREE from 'three';

// Independent, optional overview-only lens. No renderer-global shader changes.
// Focus depth plus a tilted screen band emulates a macro photograph at 9 taps.
export class CampusLens {
  private target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true,depthTexture:new THREE.DepthTexture(1,1)});
  private scene=new THREE.Scene();
  private camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  private material=new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{image:{value:this.target.texture},depthMap:{value:this.target.depthTexture},pixel:{value:new THREE.Vector2()},near:{value:.2},far:{value:20000},focus:{value:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D image,depthMap;uniform vec2 pixel;uniform float near,far,focus;varying vec2 vUv;
      float linearDepth(float d){return near*far/(far-d*(far-near));}
      void main(){
        float z=linearDepth(texture2D(depthMap,vUv).x);
        float band=abs(vUv.y-.50+.10*(vUv.x-.5));
        float blur=clamp(smoothstep(.17,.46,band)*.68+smoothstep(.20,.90,abs(z-focus)/max(focus,1.))*.42,0.,1.);
        vec2 p=pixel*(1.+blur*5.);
        vec4 sharp=texture2D(image,vUv),c=sharp*4.;
        c+=texture2D(image,vUv+vec2(p.x,0.))+texture2D(image,vUv-vec2(p.x,0.));
        c+=texture2D(image,vUv+vec2(0.,p.y))+texture2D(image,vUv-vec2(0.,p.y));
        c+=(texture2D(image,vUv+p)+texture2D(image,vUv-p)+texture2D(image,vUv+vec2(p.x,-p.y))+texture2D(image,vUv+vec2(-p.x,p.y)))*.5;
        gl_FragColor=vec4(mix(sharp.rgb,c.rgb/10.,blur)*mix(.96,1.,1.-smoothstep(.3,.72,length(vUv-.5))),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  private quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material);
  private size=new THREE.Vector2();
  constructor(){this.quad.frustumCulled=false;this.scene.add(this.quad);}
  render(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.PerspectiveCamera,focus:THREE.Vector3){
    renderer.getDrawingBufferSize(this.size);
    const scale=Math.min(1,1600/Math.max(this.size.x,this.size.y));
    const w=Math.max(1,Math.floor(this.size.x*scale)),h=Math.max(1,Math.floor(this.size.y*scale));
    this.target.setSize(w,h);
    this.material.uniforms.pixel.value.set(1/w,1/h);
    this.material.uniforms.near.value=camera.near;this.material.uniforms.far.value=camera.far;
    this.material.uniforms.focus.value=camera.position.distanceTo(focus);
    const previous=renderer.getRenderTarget();
    try{renderer.setRenderTarget(this.target);renderer.render(scene,camera);
      renderer.setRenderTarget(previous);renderer.render(this.scene,this.camera);
    }finally{renderer.setRenderTarget(previous);}
  }
  dispose(){this.target.dispose();this.quad.geometry.dispose();this.material.dispose();}
}
