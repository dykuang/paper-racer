/** Tiny deterministic canvas overlay; no external assets and no pointer interception. */
export class SpeedLines {
  private readonly canvas=document.createElement('canvas');
  private readonly context:CanvasRenderingContext2D|null;
  private time=0;
  constructor(){
    this.canvas.width=480;this.canvas.height=270;
    this.canvas.setAttribute('aria-hidden','true');
    Object.assign(this.canvas.style,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'1',display:'none'});
    this.context=this.canvas.getContext('2d');document.body.append(this.canvas);
  }
  update(strength:number,dt:number):void{
    this.canvas.style.display=strength>0.04?'block':'none';
    if(!this.context||strength<=0.04)return;
    const c=this.context;this.time+=dt;
    c.clearRect(0,0,480,270);c.lineCap='round';
    for(let i=0;i<28;i++){
      const angle=i*2.39996,phase=(i*0.618+this.time*(0.7+strength))%1;
      const dx=Math.cos(angle),dy=Math.sin(angle);
      const edge=Math.min(240/Math.max(Math.abs(dx),0.001),135/Math.max(Math.abs(dy),0.001));
      const r=edge*(0.79+phase*0.25),length=5+strength*21;
      c.strokeStyle=i%3===0?`rgba(255,249,233,${strength*0.32})`:`rgba(66,62,55,${strength*0.18})`;
      c.lineWidth=0.6+(i%3)*0.25;c.beginPath();c.moveTo(240+dx*r,135+dy*r);c.lineTo(240+dx*(r+length),135+dy*(r+length));c.stroke();
    }
  }
  dispose():void{this.canvas.remove();}
}
