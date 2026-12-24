// Generate exact front/back cursor plates at 4x for the JXA app.
// Developer-only: Node + @napi-rs/canvas. No build step on the Mac.
const fs = require('node:fs');
const {createCanvas}=require('@napi-rs/canvas');
const path=require('node:path');
const out=path.resolve(__dirname,'..');
function artwork() {
  const K=4, S=88;
  const assets={};
  function canvas(w=S,h=S){
    const el=createCanvas(K*w,K*h);
    const c=el.getContext('2d');c.scale(K,K);return c;
  }
  function save(key,c){assets[key]=c.canvas.toDataURL().split(',')[1]}
  // A bent wire built directly on the cursor grid. One arc wraps behind
  // the paper stack; the upper loop grips it from the front. Its bend is
  // centred on the (16,16) pointer hotspot.
  function plate(face) {
    const c=canvas();
    c.translate(16,16);
    c.rotate(-Math.PI/10);
    c.lineCap='round';c.lineJoin='round';
    function draw(dx,dy,width,color){
      c.save();c.translate(dx,dy);c.beginPath();
      if(face){
        c.moveTo(5,9);
        c.lineTo(5,35);
        c.bezierCurveTo(5,42.7,-5.5,42.7,-5.5,35);
        c.lineTo(-5.5,6.2);
        c.bezierCurveTo(-5.5,-2.2,7,-2.2,7,6.2);
        c.lineTo(7,10);
      }else{
        c.moveTo(7,10);
        c.lineTo(7,46);
        c.bezierCurveTo(7,56,-7.6,56,-7.6,46);
        c.lineTo(-7.6,11);
      }
      c.strokeStyle=color;c.lineWidth=width;c.stroke();c.restore();
    }
    draw(0,0,1.45,'#626e7c');
    draw(.06,0,1.17,'#b5c2ce');
    draw(.02,-.09,.88,'#e4eff6');
    draw(-.12,-.12,.49,'#ffffff');
    return c;
  }
  const outer=plate(false),inner=plate(true);
  for(let m=0;m<4;m++) {
    const sx=(m&1)?-1:1, sy=(m&2)?-1:1;
    const origin=(c)=>{c.translate(sx<0?72:16,sy<0?72:16);c.scale(sx,sy)};
    for(const [key,layer] of [['outer',outer],['inner',inner]]){
      const c=canvas();origin(c);
      c.drawImage(layer.canvas,-16,-16,S,S);
      save(key+m,c);
    }
    for(let n=0;n<3;n++){
      const c=canvas();origin(c);
      c.translate(25+[0,3,4][n],35+[0,1.5,-1.1][n]);c.rotate([0,.143,-.175][n]);
      c.beginPath();c.roundRect(-26,-20,52,40,3);
      const g=c.createLinearGradient(0,-20,0,20);
      g.addColorStop(0,'#fff');g.addColorStop(1,['#f4f4f4','#f8f8f8','#e7e7e7'][n]);
      c.fillStyle=g;c.fill();c.strokeStyle='#00000020';c.lineWidth=.45;c.stroke();
      if(n) {
        c.fillStyle=n===1?'#bbbbbd':'#dededc';
        c.beginPath();c.roundRect(-24,-18,48,36,1.5);c.fill();
      }
      save('paper'+n+'_'+m,c);
    }
  }
  function rounded(ctx,x,y,w,h,r,fill,edge,width) {
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke()}
  }
  // Each 40 pt tile integrates a short piece of the old white beam. Tiles
  // have transparent gutters. Source rectangles in AppKit use bottom-left Y.
  const tile=80, cols=12, rows=7, dim=cols*tile;
  const image=createCanvas(dim,rows*tile),ctx=image.getContext('2d');
  const pixels=ctx.createImageData(dim,rows*tile);
  const channels=pixels.data;
  for(let n=0;n<84;n++){
    const count=n<48?48:n<72?24:12,len=count/4;
    const angle=(n%count)*Math.PI/count,dx=Math.cos(angle),dy=Math.sin(angle);
    for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
      const X=(x+.5)/2-20,Y=(y+.5)/2-20;
      let alpha=0,white=0,blue=0;
      for(let j=0;j<len;j++){
        const u=j-(len-1)/2,d2=(X-u*dx)**2+(Y-u*dy)**2;
        const g=s=>Math.exp(-.5*d2/s/s);
        const core=.575*g(.88),haze=.083*g(2.27)+.012*g(4.35),outer=.009*g(4.75);
        const a=core+haze+outer;
        alpha=alpha*(1-a)+a;
        white=white*(1-a)+core*255+haze*249+outer*108;
        blue=blue*(1-a)+(core+haze)*255+outer*108;
      }
      const k=4*((Math.floor(n/cols)*tile+y)*dim+(n%cols)*tile+x);
      if(alpha>.0019){
        channels[k]=channels[k+1]=white/alpha;channels[k+2]=blue/alpha;channels[k+3]=alpha*255;
      }
    }
  }
  ctx.putImageData(pixels,0,0);save('beam',ctx);
  function button(w,h){
    const c=canvas(w,h);
    rounded(c,.65,.65,w-1.3,h-1.3,h/2-.65,'#202125dc','#ffffffd4',1.05);
    return c;
  }
  for(const w of [21,27,34])save('count'+w,button(w,21));
  const minus=canvas(21,21);
  rounded(minus,.75,.75,19.5,19.5,9.75,'#e53832','#fff',1.5);
  minus.fillStyle='#fff';minus.beginPath();minus.roundRect(5,9.25,11,2.5,1.25);minus.fill();
  save('subtract',minus);
  let tick=canvas(19,19);
  tick.strokeStyle='#fff';tick.lineJoin=tick.lineCap='round';tick.lineWidth=2.1;
  tick.beginPath();tick.moveTo(5.25,9.6);tick.lineTo(8.3,12.2);tick.lineTo(13.85,6.65);tick.stroke();save('tick',tick);
  const cursor=canvas(4,4);cursor.fillStyle="rgba(0,0,0,.01)";cursor.fillRect(0,0,1,1);save("clear",cursor);
  // Transparent optical layers. Leave the actual desktop to AppKit.
  // Only the edge receives a directional reflection. No icon shadow.
  function lens(key,angle,base) {
    const c=canvas(50,50),n=50*K,img=c.createImageData(n,n);
    const g=(z)=>Math.exp(-z*z);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=(x+.5)/K-25,v=(y+.5)/K-25,r=Math.hypot(u,v),d=25-r;
      if(d<=0)continue;
      const k=4*(y*n+x),a=Math.atan2(v,u)-angle;
      const lit=Math.max(0,Math.cos(a)),caustic=Math.max(0,-Math.cos(a+.14));
      let alpha;
      if(base){
        const face=.036*g((d-7)/8)*lit**2;
        const rim=g((d-.46)/.42)*(.072+.74*lit**8+.41*caustic**11);
        const reflection=.235*g((d-1.05)/.85)*lit**14;
        const glow=(.3*g((d-1.67)/1.25)+.08*g((d-3)/2.7))*caustic**7;
        const flare=.16*g((d-.67)/.49)*Math.max(0,Math.sin(a-.24))**15;
        alpha=face+rim+reflection+glow+flare;
      }else{
        alpha=lit**10*(.68*g((d-.65)/.56)+.23*g((d-1.4)/1.48))+.30*caustic**14*g((d-1.82)/1.16);
      }
      img.data[k]=d<1?255:232;img.data[k+1]=d<1?255:246;img.data[k+2]=255;
      img.data[k+3]=255*Math.min(1,alpha)*Math.min(1,d*4);
    }
    c.putImageData(img,0,0);save(key,c);
  }
  lens('lensSurface',-2.09,true);
  lens('lensLeft',-2.83,false);
  lens('lensRight',-.52,false);
  // Same 224 pt orbit and symbols as the desktop prototype.
  const {Path2D}=require('@napi-rs/canvas');
  const actions=[
    [69.5,49,'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM12 10v7M8.5 13.5h7'],
    [36,112,'M2.5 18.5V5.8A1.8 1.8 0 0 1 4.3 4H10l2.3 2.7h7.2a2 2 0 0 1 2 2V10M2.5 18.5l2.8-7.2A2 2 0 0 1 7.2 10h14.3l-3.1 9a1.5 1.5 0 0 1-1.4 1H4a1.5 1.5 0 0 1-1.5-1.5Z'],
    [69.5,175,'M3.5 6h17M9 6V4.4A1.4 1.4 0 0 1 10.4 3h3.2A1.4 1.4 0 0 1 15 4.4V6M5.5 6l.9 13a2 2 0 0 0 2 1.9h7.2a2 2 0 0 0 2-1.9l.9-13M10 10v7m4-7v7']
  ];
  {
    const positions=[[-39,-54],[-70,0],[-39,54]];
    const mask=canvas(50,50);
    mask.fillStyle='#fff';
    mask.beginPath();mask.arc(25,25,25,0,2*Math.PI);mask.fill();
    save('dropsMask',mask);
    const c=canvas(224,224);
    positions.forEach(([x,y],j)=>{
      c.save();c.translate(112+x,112+y);
      c.scale(.90,.90);c.translate(-12,-12);
      c.lineWidth=1.92;c.lineCap=c.lineJoin='round';
      c.strokeStyle='#fff';c.stroke(new Path2D(actions[j][2]));c.restore();
    });
    save('dropsInk',c);
  }
  const deck=canvas(80,80);
  for(const [r,dx,dy,col] of [[-.166,-4,-3,'#f2f3f4'],[.125,4,-1,'#fcf9f6'],[0,0,1,'#fff']]){
    deck.save();deck.translate(40+dx,40+dy);deck.rotate(r);
    deck.shadowColor='rgba(5,14,32,.22)';deck.shadowBlur=10;deck.shadowOffsetY=4;
    rounded(deck,-29,-22,58,44,3.6,col,'#00000014',.5);deck.restore();
  }
  save('deck',deck);
  const sf=canvas(), doc=canvas();
  rounded(sf,4,13,35,27,6,'#389edb');
  rounded(sf,4,19,80,55,7,'#389edb');
  rounded(sf,7,25,74,27,5,'#e2f8ff');
  const gradient=sf.createLinearGradient(0,28,0,75);
  gradient.addColorStop(0,'#8ce2ff');gradient.addColorStop(1,'#56bafb');
  rounded(sf,4,28,80,47,7,gradient,'#367aae',.7);
  rounded(doc,14,4,60,80,6,'#f5f6f8','#a2acb8',1.5);
  for(let i=0;i<4;i++)rounded(doc,24,24+11*i,i===3?26:40,4,2,'#9cacc0');
  save('safeFolder',sf);save('safeFile',doc);
  // The same two planes as the live cursor. Slip the rear wire behind
  // the folder flap while the front bend holds it against the papers.
  const mark=canvas(80,80);
  const grad=(from,to,...colors)=>{
    const g=mark.createLinearGradient(0,from,0,to);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  };
  const shell=new Path2D('M5 62V23Q5 16 12 16H26C32 16 32 22 38 22H68Q75 22 75 29V62Q75 69 68 69H12Q5 69 5 62Z');
  mark.fillStyle=grad(16,45,'#72cef9','#318fda','#2283ce');mark.fill(shell);
  mark.lineWidth=.62;mark.strokeStyle='#266fae8c';mark.stroke(shell);
  mark.save();mark.clip(shell);mark.lineWidth=1.8;mark.strokeStyle='#ffffff60';mark.stroke(shell);mark.restore();
  for(const [x,y,angle,base] of [[38,19,-.115,'#d7e3f2'],[41,21,.062,'#eaeff8'],[40,24,-.038,'#ffffff']]){
    mark.save();mark.translate(x,y);mark.rotate(angle);
    rounded(mark,-29,0,58,35,3.2,base,'#4974aa3d',.62);
    mark.restore();
  }
  function pin(part){
    mark.save();mark.translate(46,10);mark.scale(1.04,1.04);
    mark.drawImage(part.canvas,-16.35,-16,88,88);mark.drawImage(part.canvas,-15.65,-16,88,88);
    mark.drawImage(part.canvas,-16,-16,88,88);mark.restore();
  }
  pin(outer);
  const front=new Path2D('M4 39Q4 33 10 33H33C40 33 40 29 47 29H70Q76 29 76 35L74.5 63Q74 70 67 70H13Q6 70 5.5 63Z');
  mark.fillStyle=grad(29,70,'#9ce4ff','#76cfff','#58b6f8','#4ba7ed');mark.fill(front);
  mark.save();mark.clip(front);
  mark.strokeStyle=grad(29,70,'#ffffffb0','#ffffff14','#197acd8a');mark.lineWidth=2.6;mark.stroke(front);
  mark.restore();mark.strokeStyle='#287fbc80';mark.lineWidth=.55;mark.stroke(front);
  pin(inner);
  save('clippedFolder',mark);
  return assets;
}
async function build(){
const data=artwork();
const src=fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
fs.writeFileSync(path.join(out,'Paperclip.js'),src+'\n// Embedded Retina artwork. Rebuild with tools/build.cjs.\nvar PNG = '+JSON.stringify(data,null,1)+';\n');
}
build().catch(e=>{console.error(e);process.exitCode=1});
