/** Screen-space comic speed strokes with a clear edge band and independent HUD layering. */
export class SpeedLines {
  private readonly canvas=document.createElement('canvas');
  private readonly context:CanvasRenderingContext2D|null;
  private time=0;
  constructor(){
    this.canvas.id='speed-lines';
    this.canvas.width=960;this.canvas.height=540;
    this.canvas.setAttribute('aria-hidden','true');
    this.canvas.hidden=true;
    this.context=this.canvas.getContext('2d');
    (document.getElementById('game')??document.body).append(this.canvas);
  }
  update(strength:number,dt:number):void{
    const active=strength>0.04;
    const wasActive=!this.canvas.hidden;
    this.canvas.hidden=!active;
    if(!this.context)return;
    if(!active){if(wasActive)this.context.clearRect(0,0,this.canvas.width,this.canvas.height);return;}
    const c=this.context;this.time+=Math.max(0,dt);
    const w=this.canvas.width,h=this.canvas.height,cx=w/2,cy=h/2;
    c.clearRect(0,0,w,h);
    const count=Math.round(22+strength*32);
    for(let i=0;i<count;i++){
      const angle=i*2.399963,phase=(i*0.618+this.time*(0.95+strength*1.8))%1;
      const dx=Math.cos(angle),dy=Math.sin(angle);
      const edge=Math.min(cx/Math.max(Math.abs(dx),0.001),cy/Math.max(Math.abs(dy),0.001));
      const outer=edge*(0.77+phase*0.23);
      const length=edge*(0.11+strength*0.28)*(0.65+(i%5)*0.12);
      const inner=Math.max(edge*0.54,outer-length);
      const width=1.2+strength*3+(i%4)*0.3;
      const alpha=(0.33+strength*0.57)*(0.6+phase*0.4);
      // Tapered ink stroke with a paper-white rim: readable on bright and dark backgrounds.
      const path=(offset:number)=>{
        c.beginPath();c.moveTo(cx+dx*inner,cy+dy*inner);
        c.lineTo(cx+dx*outer-dy*offset,cy+dy*outer+dx*offset);
        c.lineTo(cx+dx*outer+dy*offset,cy+dy*outer-dx*offset);c.closePath();
      };
      path(width+1);c.fillStyle=`rgba(255,249,233,${alpha*0.9})`;c.fill();
      path(width*0.55);c.fillStyle=`rgba(40,36,30,${alpha})`;c.fill();
    }
  }
  dispose():void{this.canvas.remove();}
}
