// Developer check only. Run with node check.cjs. Does not launch macOS APIs.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(__dirname+'/../Paperclip.js','utf8'),ctx);
const pt=(x,y)=>({x,y}), a=pt(100,100), b=pt(300,200), c=pt(100,300), d=pt(300,300);
const items = [a,b,c,d], path = [pt(30,100),pt(160,100),pt(300,150),pt(300,210),pt(100,265),pt(100,340)];
let hits=[];
for(let i=1;i<path.length;i++) hits.push(...ctx.sweep(items,path[i-1],path[i],25));
assert.deepEqual(hits, [a,b,c]);
assert.equal(ctx.sweep(items,path[5],path[4],25).length,0);
assert(ctx.touches(a,a,a,1));
assert(!ctx.touches(a,b,b,2));
assert(ctx.touches(pt(500,10),pt(0,0),pt(1000,0),10));
assert(!ctx.touches(pt(500,11),pt(0,0),pt(1000,0),10));
assert(!ctx.touches(pt(1100,0),pt(0,0),pt(1000,0),10));
let data=ctx.parseRows('64\t3\n100\t50\tfile:///A\n-1\t33\tfile:///B\n45\t60\tfile:///C%20D\n',800,600);
assert.equal(data.items.length,2);
assert.equal(data.radius,32);
assert.throws(()=>ctx.parseRows('64\t2\n70\t60\tfile:///A\n70\t60\tfile:///B',800,600));
assert.throws(()=>ctx.selectionScript([{url:'file:///a"b',x:1,y:2}]));
assert.throws(()=>ctx.selectionScript([]));
assert(ctx.selectionScript(data.items).includes('set wantedRows to {{"file:///A",100,50},{"file:///C%20D",45,60}}'));
const script=ctx.selectionScript(data.items);
assert(script.indexOf("select window of desktop") < script.indexOf("set selection to chosen"));
assert(ctx.selectionScript(data.items,true).includes("set selection to aliasItems"));
assert(script.includes("repeat with stepIndex from 1 to 6"));
const seen = [], logs=[];
ctx.console={log:x=>logs.push(x)};
function simulate(seq, expected) {
    seen.length=0;
    logs.length=0;
    ctx.apple=source=>{seen.push(source);assert(seq.length>0);return seq.shift();};
    assert.match(ctx.verify(data.items),expected);
    assert.equal(seq.length,0);
    assert(!logs.join('\n').includes('file:///'));
}
const empty='OK\tOK\tW\t1\t0,0,0,0,0,0,\n';
const success='OK\tOK\tD\t1\t0,0,2,\nfile:///C%20D\nfile:///A\n';
simulate([success],/逐项一致/);
simulate([empty,success],/逐项一致/);
assert(seen[1].includes('set selection to aliasItems'));
simulate([empty,empty],/未确认选中/);
simulate([success.replace('///A','///B')],/不一致/);
simulate(['OK\tOK\tD\t0\t1,1,1,\nfile:///A\n'],/不一致/);
simulate(['CHANGED'],/变化/);
simulate([empty,'INTERRUPTED'],/失去焦点/);
assert.throws(()=>simulate(['OK\tOK\tD\t1\t2,\nfile:///A\n'],/./),/不完整/);
const dozen = Array.from({length:12},(_,i)=>({url:'file:///X'+i,x:10+i,y:99}));
let turns=0;
ctx.apple=()=>++turns===1?empty:'OK\tOK\tD\t0\t0,12,\n'+dozen.map(p=>p.url).reverse().join('\n');
assert.match(ctx.verify(dozen),/路径命中 12 项 · 访达回读 12 项 · 逐项一致/);
assert.equal(turns,2);
console.log('Pass: geometry, duplicate and input checks, focus before selection, delayed readback, guarded retry, empty readback, mismatch, interruption, partial results, simulated 12 → 0 → 12.');
const files=[90,130,10,50].map((x,n)=>({x,y:50,url:'file:///'+n+'.png',hit:false}));
const model=ctx.collectModel(files,13),q=x=>({x,y:50});
const keys=()=>Array.from(model.selected(),p=>p.x);
function click(x){model.down(q(x));model.up(q(x+1));}
function drag(a,b){model.down(q(a));model.move(q(b));model.up(q(b));}
drag(0,60);assert.deepEqual(keys(),[10,50]);
drag(140,35);assert.deepEqual(keys(),[10,50,130,90]);
click(130);assert.deepEqual(keys(),[10,50,90]);
click(210);assert.deepEqual(keys(),[10,50,90]);
model.undo();assert.deepEqual(keys(),[10,50,130,90]);
model.undo();assert.deepEqual(keys(),[10,50]);
drag(50,110);assert.deepEqual(keys(),[10,50,90]);
click(50);click(10);click(90);assert.deepEqual(keys(),[]);
click(50);click(50);assert.deepEqual(keys(),[]);
assert.equal(ctx.orientation(895,40,900,700,0),1);
assert.equal(ctx.orientation(185,680,900,700,0),2);
assert.equal(ctx.orientation(897,690,900,700,0),3);
assert.equal(ctx.orientation(819,612,900,700,3),3);
assert.equal(ctx.orientation(400,240,900,700,3),0);
assert.equal(Object.keys(ctx.PNG).length,36);
for (const [key,b64] of Object.entries(ctx.PNG)) {
  const bytes=Buffer.from(b64,'base64');
  assert.equal(bytes.toString('ascii',1,4),'PNG');
  const size=key.startsWith('lens')||key==='dropsMask'?200:key==='deck'||key==='clippedFolder'?320:/Mask$|Ink$/.test(key)?896:key=='beam'?960:key==='subtract'?84:key=='tick'?76:key=='clear'?16:key.startsWith('count')?4*Number(key.slice(5)):352;
  assert.equal(bytes.readUInt32BE(16),size);
  assert.equal(bytes.readUInt32BE(20),key==="beam"?560:key.startsWith("count")?84:size);
}
console.log('Pass: click, cancel, repeated strokes, reverse sweeps, undo, bounds, all 36 assets.');
// Replay mouse events through the real controller using a small Cocoa stub.
// This checks view wiring, not the JXA bridge or Finder itself.
function nativeStub(){
  const square=(x,y,w,h)=>({origin:{x,y},size:{width:w,height:h}});
  const frame=square(0,0,900,700), win={frame,windowNumber:5,contentView:null,setFrameDisplay(){},makeKeyAndOrderFront(){},orderOut(){}};
  const stub=t=>t;
  const views=[];
  const make=(f)=>{let v={frame:f,bounds:f,cell:{},addSubview(){},setFrameOrigin(p){this.frame.origin=p},setFrame(f){this.frame=f}};
      views.push(v);return v;};
  win.contentView=make(frame);
  stub.NSMakeRect=square;stub.NSMakePoint=(x,y)=>({x,y});stub.NSMakeSize=(width,height)=>({width,height});
  for(let t of ['NSView','NSImageView','NSBox','NSTextField'])stub[t]={alloc:{initWithFrame:make}};
  stub.NSWindow={alloc:{initWithContentRectStyleMaskBackingDefer:()=>win}};
  stub.NSFont={boldSystemFontOfSize:x=>x,systemFontOfSize:x=>x};
  stub.NSColor={colorWithCalibratedRedGreenBlueAlpha:()=>1,whiteColor:2};
  let depth=0,hiddenCount=0,arrow=0;
  stub.NSCursor={alloc:{initWithImageHotSpot:()=>({set:true})},arrowCursor:{get set(){arrow++}},
      get hide(){assert.equal(depth,0);hiddenCount++;depth++;},get unhide(){assert.equal(depth,1);depth--;}};
  ctx.$=stub;
  // Exercise the same folder layout on both AppKit enum mappings. Include
  // a translated screen origin, a short final page, and an empty directory.
  for(const [center,right] of [[2,1],[1,2]]){
    stub.NSTextAlignmentCenter=center;
    stub.NSTextAlignmentRight=right;
    const savedArt=ctx.artCache;
    ctx.artCache=()=>()=>true;
    for(const [width,height,count] of [[712,548,3],[376,332,2],[488,440,0]]){
      const page={w:width,h:height,x:51,y:52,left:-1200,top:67,folder:{path:'/回形针练习'},
                  page:count===2?2:1,pages:count===2?2:1,total:count===2?8:count};
      page.items=['01 行程.txt',count===2?'这是一个很长的中文文件名称 📎.jpeg':'02 海岸.txt','素材']
        .slice(0,count).map((name,i)=>({path:'/'+name,id:i+1,folder:true,
          x:page.x+page.left+76+i*112,y:page.y+page.top+98}));
      const start=views.length;
      ctx.folderSurface(win.contentView,page,900,700);
      const rendered=views.splice(start);
      const mid=v=>v.frame.origin.x+v.frame.size.width/2;
      const check=(name,x)=>{
        const v=rendered.find(v=>v.stringValue===name);
        assert(v,name);assert.equal(v.alignment,center,name);assert.equal(mid(v),x,name);
        assert.equal(v.cell.usesSingleLineMode,true);assert.equal(v.cell.lineBreakMode,5);
      };
      check('‹  返回',54);check('回形针练习',width/2);
      check(page.pages===2?'2 / 2   ·   ← → 翻页':'双击或按 F 进入   ·   Esc 返回',width/2);
      if(!count)check('没有可见项目',width/2);
      if(page.pages===2)check('‹  上一页',54);
      const icons=rendered.filter(v=>v.image);
      assert.equal(icons.length,count);
      page.items.forEach((it,i)=>check(it.path.slice(1),mid(icons[i])));
      const total=rendered.find(v=>v.stringValue===page.total+' 项');
      assert.equal(total.alignment,right);
      assert.equal(total.frame.origin.x+total.frame.size.width,width-18);
    }
    ctx.artCache=savedArt;
  }
  console.log('Folder layout: both AppKit mappings, icons, titles, buttons, counts, long names, paging and empty states OK');
  const guard=ctx.cursorGuard({set:true});
  guard.take();guard.take();guard.refresh();assert.equal(depth,1);
  guard.release();guard.release();assert.equal(depth,0);

  stub.NSEvent={mouseLocation:{x:300,y:500}};
  stub.NSDate={dateWithTimeIntervalSinceNow:x=>x};
  stub.NSData={alloc:{initWithBase64EncodedStringOptions:s=>s}};
  stub.NSImage={alloc:{initWithData:s=>({isNil:()=>false,s})}};
  stub.NSURL={URLWithString:path=>({path})};
  stub.NSWorkspace={sharedWorkspace:{iconForFile:path=>({path})}};
  ctx.$=stub;
  const painted=[];
  stub.NSImage.alloc.initWithSize=sz=>({sz,get lockFocus(){return true;},get unlockFocus(){return true;}});
  stub.NSImage.alloc.initWithData=s=>({isNil:()=>false,s,drawInRectFromRectOperationFraction(rect,src,op,a){
    assert.equal(src.size.width,40);assert(src.origin.x>=0&&src.origin.x<=440&&src.origin.y>=0&&src.origin.y<=240);assert.equal(op,2);assert(a>0&&a<=1);
    painted.push({x:rect.origin.x+rect.size.width/2,y:rect.origin.y+rect.size.height/2,a});
  }});
  const trailRoot=make(frame);
  let attached;trailRoot.addSubview=v=>attached=v;
  const cuts=[];
  stub.NSRectFillUsingOperation=(rect,op)=>{assert.equal(op,0);cuts.push(rect);};
  const line=ctx.sweepTrail(trailRoot,40,25,900,700,[{x:66,y:47,hit:true}],15);
  const samples=[];
  const probe=ctx.collectModel([],15,(a,b)=>{samples.push([a,b]);line.segment(a,b)});
  line.begin();probe.down({x:50,y:45});probe.move({x:54,y:45});probe.up({x:50,y:45});
  assert(!line.draw(0)&&attached.hidden);assert.equal(samples.length,0);
  line.begin();probe.down({x:50,y:45});probe.move({x:66,y:47});
  assert(line.draw(100));assert(!attached.hidden);

  assert.equal(cuts.length,2);assert.equal(cuts[1].size.width,36);
  assert(!line.draw(110));assert.equal(attached.alphaValue,1);
  painted.length=0;
  probe.move({x:860,y:570});probe.up({x:880,y:585});line.finish(150);
  line.draw(150);assert.equal(samples.length,3);
  assert(painted.length>=20&&painted.length<=32);
  const peak=painted.findIndex(p=>p.a===Math.max(...painted.map(p=>p.a)));
  assert(peak>=5&&peak<10);
  const P=painted[peak];
  assert(Math.abs(P.x+attached.frame.origin.x-(840-19*.8))<2);
  assert(Math.abs(P.y+attached.frame.origin.y-(140+19*.6))<2);
  assert(P.a>.99&&painted[0].a<.04&&painted.at(-1).a<.01);
  for (let j=1;j<painted.length;j++)assert(j<=peak?painted[j].a>=painted[j-1].a:painted[j].a<=painted[j-1].a);
  for (let len of [1,5,12,40,80,288]){
    assert.equal(ctx.beamProfile(0,len),0);
    assert.equal(ctx.beamProfile(len,len),0);
    assert(ctx.beamProfile(len/4,len)>0);
  }
  assert.equal(samples[2][1].x,880);assert.equal(attached.alphaValue,1);
  line.draw(270);assert(Math.abs(attached.alphaValue-.5)<1e-8);line.draw(390);assert(attached.hidden);
  line.begin();probe.down({x:260,y:325});probe.up({x:440,y:330});line.finish(480);
  line.draw(481);assert(!attached.hidden);line.begin();assert(attached.hidden);
  assert(!line.draw(482));
  line.segment({x:10,y:70},{x:70,y:120});line.draw(500);
  assert(!attached.hidden);line.draw(680);assert(attached.alphaValue<.5);
  line.draw(810);assert(attached.hidden);
  line.segment({x:70,y:120},{x:97,y:123});line.draw(830);assert(!attached.hidden);
  const ink=ctx.inkHistory(288);
  for(let j=0;j<20000;j++)ink.append({x:j,y:0},{x:j+1,y:0});
  const trace=ink.trace();
  assert.equal(trace.length,73);
  assert.equal(trace[0].x,20000-288);
  assert.equal(trace[72].x,20000);
  console.log('Pass: click jitter, icon masking, 288pt cap, transparent endpoints, 19pt peak, idle fade, final segment, offset screen, 240ms release and restart.');
  const streamed=[];
  const live=ctx.visualDrag({begin(){},segment(a,b){streamed.push([a.x,b.x])},finish(t){assert.equal(t,95);}});
  live.down(q(1));live.sample(q(3));live.sample(q(7));live.sample(q(12));live.sample(q(12));live.sample(q(15));live.up(q(21),95);live.sample(q(100));
  assert.deepEqual(streamed,[[1,7],[7,12],[12,15],[15,21]]);
  for(const rate of [60,120]){
    const clock=ctx.frameClock(rate), ticks=[];
    for(let i=1000;i<2000;i++)if(clock.ready(i))ticks.push(i);
    assert(Math.abs(ticks.length-rate)<=1);
    assert(clock.ready(2500));assert(!clock.ready(2501));
  }
  console.log('Pass: live samples while drag events pause, jitter, release, wall clock scheduling.');
  let fakeTime=1000;ctx.Date={now:()=>fakeTime+=10};
  const commands=[[5,22],[1,6],[6,55],[2,55],[1,130],[2,130],[1,10],[2,10],[10,0]];
  const app={activateIgnoringOtherApps(){},sendEvent(){},isActive:true,updateWindows(){},
    nextEventMatchingMaskUntilDateInModeDequeue(){
      const [type,x]=commands.shift();
      return {type,locationInWindow:{x,y:650},keyCode:53,windowNumber:5,isNil:()=>false};
    }};
  const screen={visibleFrame:frame,frame};
  stub.NSColor.controlAccentColor='accent';
  const sampleChildren=[];
  const viewFactory=stub.NSView.alloc.initWithFrame;
  stub.NSView.alloc.initWithFrame=f=>{
    const v=viewFactory(f);v.addSubview=child=>sampleChildren.push(child);return v;
  };
  for(const side of [24,40,72,136]) {
    sampleChildren.length=0;
    const tile=ctx.selectionMarker(make(frame),100,100,side,k=>k,ctx.markerColors());
    const [outline,tint,edge,badge,tick]=sampleChildren;
    assert.equal(outline.borderWidth,1.2);assert.equal(tint.fillColor,'accent');
    assert.equal(tint.alphaValue,.17);
    assert(edge.borderWidth>=2);assert.equal(edge.borderColor,'accent');
    assert.equal(badge.fillColor,'accent');assert.equal(tick.image,'tick');
    assert.equal(tick.frame.origin.x+tick.frame.size.width,tile.frame.size.width);
    assert.equal(tick.frame.origin.y+tick.frame.size.height,tile.frame.size.height);
  }
  stub.NSView.alloc.initWithFrame=viewFactory;
  const result=ctx.overlay(app,screen,{items:files,radius:13},false);
  assert.deepEqual(Array.from(result,v=>v.x),[50,130]);
  assert(views.some(v=>v.stringValue==='2'));
  assert(files.every(p=>!p.marker || p.marker.hidden===!p.hit));
  assert.equal(files.filter(p=>p.marker&&!p.marker.hidden).length,2);
  console.log('Pass: system accent marker, four icon sizes, selected and deselected states.');
  // Simulate a stalled drag queue with the mouse still moving. A live pointer
  // sample must cause another beam paint, even before the next drag event.
  const route=[{type:1,x:10},...Array.from({length:18},(_,j)=>({type:0,x:20+j*8})),{type:6,x:156},{type:2,x:156},{type:10,x:156}];
  const empty=[];
  const idleDraws=[];
  app.nextEventMatchingMaskUntilDateInModeDequeue=()=>{
    const e=route.shift();
    stub.NSEvent.mouseLocation={x:e.x,y:650};
    idleDraws.push(painted.length);
    if(!e.type)return null;
    return {type:e.type,locationInWindow:{x:e.x,y:650},keyCode:53,windowNumber:5,isNil:()=>false};
  };
  ctx.overlay(app,screen,{items:empty,radius:30},false);
  for(let i=2;i<20;i++)assert(idleDraws[i]>idleDraws[i-1]);
  assert(logs.some(message=>message.includes('拖动刷新间隔')));
  console.log("Pass: 18 live move samples without a single queued drag event still repaint the beam.");
  const phaseFiles=[{x:50,y:50,hit:false,url:'file:///first.txt'}],actions=[];
  const fakeSession={initial:()=>'',canUndo:()=>false,execute:(intent,files)=>{assert.equal(depth,0);actions.push([intent,files.length]);return false}};
  const startCount=hiddenCount;
  const events=[[1,50,50],[2,50,50],[10,49],[5,230,200],[1,230,200],[2,230,200],[10,49],[10,53],[10,49],[1,261,146],[2,261,146],[10,49],[1,261,254],[2,261,254],[10,53]];
  stub.NSEvent.mouseLocation={x:300,y:500};
  app.nextEventMatchingMaskUntilDateInModeDequeue=()=>{
    const [type,x,y]=events.shift();
    if(type===5){assert.equal(depth,0);assert(arrow>0);assert.equal(hiddenCount,startCount+1);}
    if((type===1||type===2)&&x>100)assert.equal(depth,0,'the action must use the native arrow');
    return {type,locationInWindow:{x,y:700-y},keyCode:x,windowNumber:5,isNil:()=>false};
  };
  const chosen=ctx.overlay(app,screen,{items:phaseFiles,radius:28},false,fakeSession);
  assert.deepEqual(actions,[['existing',1],['new',1],['trash',1]]);
  assert.equal(depth,0);assert(arrow>=4);assert(hiddenCount>startCount);
  assert.equal(chosen.length,1);assert.equal(events.length,0);
  console.log('Pass: release stays in selection mode, Space opens orbit, Esc dismisses, all three actions, cancellation keeps selection.');
  assert.deepEqual(views.filter(v=>v.toolTip).map(v=>v.toolTip),['新建文件夹并移入','移入已有文件夹','移到废纸篓']);

  app.nextEventMatchingMaskUntilDateInModeDequeue=()=>{throw Error('forced interruption');};
  assert.throws(()=>ctx.overlay(app,screen,{items:[],radius:28},false),/forced interruption/);
  assert.equal(depth,0);
  let step=0;
  app.nextEventMatchingMaskUntilDateInModeDequeue=()=>{
    step++;assert.equal(depth,[0,1,0,1,0,1][step]);
    app.isActive=step!==1;
    stub.NSEvent.mouseLocation={x:step===3?-3:200,y:500};
    return step===5?{type:10,keyCode:53,isNil:()=>false}:null;
  };
  ctx.overlay(app,screen,{items:[],radius:28},false);
  assert.equal(depth,0);
  console.log('Pass: cursor hide balance, Space, hover, dialogs, focus, edge re-entry, exception and exit.');
  assert(!Object.keys(ctx.PNG).some(k=>/^arc/.test(k)));
  assert.deepEqual(structuredClone(ctx.orbitPoints()),[[-39,-54],[-70,0],[-39,54]]);
  let nativeCount=0,masked=0;const nativePlates=[],backdrops=[],order=[];stub.NSGlassEffectViewStyleClear=1;
  stub.NSGlassEffectView={alloc:{initWithFrame:f=>{nativeCount++;order.push('glass');const v={isNil:()=>false};nativePlates.push(v);return v}}};
  stub.NSAppearance={appearanceNamed:t=>t};
  stub.NSVisualEffectView={alloc:{initWithFrame:f=>{masked++;order.push('blur');const v={frame:f,isNil:()=>false};backdrops.push(v);return v}}};
  for(const native of [true,false]){
    if(!native)delete stub.NSGlassEffectView;
    const base=views.length;
    const ui=ctx.actionOrbit(make(frame),key=>({key}),900,700);
    ui.show(450,350,[{}],{img:'placeholder'});
    assert(views.slice(base).some(v=>v.appearance==='NSAppearanceNameDarkAqua'));
    const glints=views.slice(base).filter(v=>v.image?.key==='lensRight');
    assert.equal(glints.length,3);
    const prev=glints.map(g=>g.alphaValue);
    ui.hover(397,303);
    assert.notDeepEqual(prev,glints.map(g=>g.alphaValue));
    assert.equal(ui.hover(397,303),false);
    ui.hover(899,699);
    ui.visible(false);ui.visible(true);
    assert(!views.slice(base).some(v=>v.image?.key?.startsWith('aim')));
    assert(!Object.keys(ctx.PNG).some(k=>k.startsWith('aim')));
    for(const [i,p] of ctx.orbitPoints().entries()){
      ui.click(1,450+p[0],350+p[1]);
      assert.equal(ui.click(2,450+p[0],350+p[1]),['new','existing','trash'][i]);
    }
    ui.hide();assert(!ui.active());
  }
  assert.equal(nativeCount,0);assert.equal(masked,6);assert(!Object.keys(ctx.PNG).some(k=>/bar|Rim/.test(k)));
  assert.deepEqual(order,Array(6).fill('blur'));
  for(const v of backdrops){
    assert.equal(v.blendingMode,0);assert.equal(v.state,1);assert.equal(v.material,5);
    assert.equal(v.alphaValue,1);assert.equal(v.maskImage.key,'dropsMask');
    assert.deepEqual(v.maskImage.size,{width:50,height:50});
    assert.deepEqual(v.frame.size,v.maskImage.size);
  }
  const plate=()=>ctx.desktopLens(make(frame),square(0,0,50,50),key=>({key}),50);
  stub.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency=1;
  assert.match(plate(),/实色保护底.*减少透明度/);assert.equal(masked,6);
  stub.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency=0;
  stub.NSGlassEffectView={alloc:{initWithFrame(){throw Error('no native glass')}}};
  assert.match(plate(),/桌面模糊.*4%/);assert.equal(masked,7);
  const savedColor=stub.NSColor.colorWithCalibratedRedGreenBlueAlpha;
  stub.NSColor.colorWithCalibratedRedGreenBlueAlpha=(r,g,b,a)=>[r,g,b,a];
  const pieces=[],host={addSubview:v=>pieces.push(v)};
  ctx.desktopLens(host,square(0,0,50,50),key=>({key}),50);
  assert.equal(pieces.length,2);
  assert.equal(pieces[0].alphaValue,1);
  assert.deepEqual(pieces[1].fillColor,[1,1,1,.04]);
  assert.equal(pieces[1].cornerRadius,25);
  stub.NSColor.colorWithCalibratedRedGreenBlueAlpha=savedColor;
  delete stub.NSVisualEffectView;
  assert.match(plate(),/实色保护底.*模糊层/);
  console.log('Pass: one full-opacity blur per button, independent 4% light tint, no duplicate glass, safe readability fallback.');

  // Real overlay event loop with mock Cocoa widgets and a folder tree.
  const pickedPaths=[];
  const fakeDisk={
    package:()=>false,stat:p=>({safe:true,dir:p==='/Desk/F'||p==='/Desk/回形针练习',id:p,volume:1}),
    children:p=>Array.from({length:26},(_,i)=>{const path=p+'/file'+String(i).padStart(2,'0');return {path,url:'file://'+path}})
  };
  const folderData=()=>({radius:28,items:[{x:50,y:50,path:'/Desk/A',url:'file:///Desk/A',id:'/Desk/A',hit:false},{x:120,y:50,path:'/Desk/F',url:'file:///Desk/F',folder:true,id:'/Desk/F',hit:false}]});
  const folderSession={disk:fakeDisk,initial:()=>'',canUndo:()=>false,execute:(intent,files)=>{
    assert.equal(intent,'new');pickedPaths.push(Array.from(files,p=>p.path));return true}};
  const click=(x,y)=>[[1,x,y,1],[2,x,y,1]];
  const double=[...click(120,50),[1,120,50,2],[2,120,50,2]];
  function replay(route){
    stub.NSEvent.doubleClickInterval=.5;stub.NSEvent.mouseLocation={x:300,y:500};
    app.nextEventMatchingMaskUntilDateInModeDequeue=()=>{
      assert(route.length,'event underflow');
      const [type,x,y=0,clickCount=0,cmd=false,extra=0,repeat=false,chars="",stamp]=route.shift();
      if(type===-2){fakeTime+=800;return null;}
      if(type===-1){fakeTime+=180;stub.NSEvent.pressedMouseButtons=0;stub.NSEvent.mouseLocation={x:67,y:650};return null;}
      stub.NSEvent.mouseLocation=type===10&&(x===125||x===3)?{x:120,y:650}:{x:300,y:500};
      return {type,timestamp:stamp,locationInWindow:{x,y:700-y},keyCode:x,isARepeat:repeat,charactersIgnoringModifiers:chars,clickCount,modifierFlags:(cmd?1<<20:0)|extra,windowNumber:5,isNil:()=>false};
    };
    const data=folderData();
    if(folderSession.practice){
      data.items[1].path=data.items[1].id='/Desk/回形针练习';
    }
    const result=ctx.overlay(app,screen,data,false,folderSession);
    assert.equal(route.length,0);assert.equal(depth,0);return result;
  }
  const confirmNew=[[10,49],...click(261,146)];
  assert(replay([...click(50,50),...double,[1,170,174],[6,282,174],[2,282,174],[10,53],...double,...click(170,174),[10,124],...click(170,174),[10,53],...confirmNew]).reload);
  assert.deepEqual(pickedPaths[0],['/Desk/A','/Desk/F/file01','/Desk/F/file24']);
  replay([...click(120,50),...confirmNew]);assert.deepEqual(pickedPaths[1],['/Desk/F']);
  replay([...double,...click(170,174),...click(145,100),...click(120,50),...confirmNew]);
  assert.deepEqual(pickedPaths[2],['/Desk/F/file00']);
  replay([...click(50,50),...double,...click(170,174),[10,53],[10,6,0,0,true],...confirmNew]);
  assert.deepEqual(pickedPaths[3],['/Desk/A']);
  for(const route of [
    [[1,120,50,1,false,0,false,'',1],[2,120,50,1],[-2],[1,138,50,1,false,0,false,'',1.23],[2,138,50]],
    [...click(120,50),[-2],...click(120,50),...click(120,50)],
    [...click(120,50),[-2],[1,120,50,2],[2,120,50,2]],
    [...click(100,50),...click(139,50)],
    [...click(120,50),[1,120,50,2]],
    [[10,3]],
    [...click(120,50),...click(123,51)],
    [...click(120,90),...click(120,91)],
    [[1,120,50,1],[6,125,51,1],[2,126,50,1],...click(126,50)],
    [[10,125,0,0,true]],
    [...click(120,50),[10,125,0,0,true]]
  ]){
    replay([...route,...click(170,174),...confirmNew]);
    assert.deepEqual(pickedPaths.at(-1),['/Desk/F/file00']);
  }
  ctx.compatibility=true;
  const oldFileArt=ctx.fileArt;
  ctx.fileArt=()=>{throw Error('should not load previews in compatibility mode')};
  assert.deepEqual(readCompat([...click(50,50),...double,...click(170,174),...click(170,214),[10,53]]),['/Desk/A']);
  function readCompat(events){return Array.from(replay([...events,[10,53]]),p=>p.path);}
  ctx.fileArt=oldFileArt;ctx.compatibility=false;
  folderSession.practice=true;
  replay([...click(170,174),...confirmNew]);
  assert.deepEqual(pickedPaths.at(-1),['/Desk/回形针练习/file00']);
  assert.equal(folderSession.practice,false);
  const opt=(t,x,y)=>[t,x,y,1,false,1<<19],clear=[10,0,0,0,true,1<<17],undoKey=[10,6,0,0,true];
  const both=[[1,20,50],[6,158,50],[2,158,50]];
  const eraseA=[opt(1,15,50),opt(6,50,50),[12,58],[6,79,50],[2,79,50]];
  const read=events=>Array.from(replay([...events,[10,53]]),it=>it.path);
  // A painted badge lies outside the original circular sweep region.
  for(const pt of [[50,50],[50,93],[76,24],[86,16],[75,71]]){
    assert.deepEqual(read([...click(50,50),...click(...pt)]),[], 'tap to remove '+pt);
  }
  assert.deepEqual(read([...click(50,50),[1,50,50,1],[6,56,51,1],[2,56,51,1]]),[]);
  assert.deepEqual(read([...both,...click(146,24)]),['/Desk/A']);
  assert.deepEqual(read([...both,...click(120,86),undoKey]),['/Desk/A','/Desk/F']);
  assert.deepEqual(read([...click(50,50),...double,...click(170,174),...click(170,214),[10,53]]),['/Desk/A']);
  assert.deepEqual(read([...both,clear,undoKey,...click(76,24)]),['/Desk/F']);
  console.log('Pass: file corner, label, badge edge, folder badge, cross-folder removal, click drift and undo.');
  assert.deepEqual(read([...both,...eraseA]),['/Desk/F']);
  assert.deepEqual(read([...both,...eraseA,undoKey]),['/Desk/A','/Desk/F']);
  assert.deepEqual(read([...click(50,50),opt(1,120,50),opt(2,120,50)]),['/Desk/A']);
  assert.deepEqual(read([...both,opt(1,120,90),opt(2,120,90)]),['/Desk/A']);
  assert.deepEqual(read([...both,clear,...click(50,50)]),['/Desk/A']);
  assert.deepEqual(read([...both,[10,49],clear,undoKey]),['/Desk/A','/Desk/F']);
  assert.deepEqual(read([...click(120,50),clear]),[]);
  assert.deepEqual(read([[1,12,50],[6,105,50],clear,[6,160,50],[2,160,50]]),[]);
  assert.deepEqual(read([...click(50,50),...double,...click(170,174),clear,[10,53]]),[]);
  replay([...click(50,50),...double,...click(170,174),clear,undoKey,...confirmNew]);
  assert.deepEqual(pickedPaths.at(-1),['/Desk/A','/Desk/F/file00']);
  const mixed=[[1,0,50],[6,50,50],opt(12,58,0),opt(6,73,50),[12,58],[6,145,50],[2,145,50]];
  assert.deepEqual(read(mixed),['/Desk/F']);
  assert.deepEqual(read([...mixed,undoKey]),[]);
  console.log('Pass: native controller Option-drag, masked release, folder label, mixed stroke, pending tap, cross-folder clear & undo, clear mid-stroke and while menu is open.');
  const orig=fakeDisk.children;
  fakeDisk.children=()=>{throw Error('denied')};
  replay([...double,...click(50,50),...confirmNew]);
  assert.deepEqual(pickedPaths.at(-1),['/Desk/A']);
  assert(logs.some(t=>t.includes('denied')));
  fakeDisk.children=orig;
  const render=ctx.folderSurface;
  ctx.folderSurface=()=>{throw Error('render-fail')};
  assert.deepEqual(read([...click(50,50),...double]),['/Desk/A']);
  assert(logs.some(t=>t.includes('render-fail')));
  ctx.folderSurface=render;
  assert.deepEqual(read([...click(120,50),[-2],[10,3]]),['/Desk/F']);
  assert(logs.some(t=>t.includes('已选中整个文件夹')));
  console.log('Pass: failed sheet render returns to previous page, selected folder stays selected on F.');
  console.log('Pass: late double-click after commit, timestamps, F, two clickCount=1 events, label, jitter, Cmd+Down, practice entry and failed folder read.');
  console.log('Pass: single/double click, sweep, Esc/back, return and toggle, page traversal, parent conflict and cross-page undo.');
  const activateNew=click(261,146),one=click(50,50),space=[10,49],upSpace=[11,49];
  const repeated=[10,49,0,0,false,0,true], altSpace=[10,222,0,0,false,0,false,' '];
  const blankTwice=[...click(350,300),[1,350,300,2],[2,350,300,2]];
  for(const steps of [
    [...one,space,upSpace], [...one,space,repeated,upSpace], [...one,repeated,upSpace],
    [...one,upSpace],[...one,altSpace],[...one,[10,49,0,0,false,0,()=>false],upSpace],
    [...one,space,upSpace,space,upSpace,space,upSpace],
    [...one,...blankTwice], [...one,...click(350,300),...click(350,300)],
    [[1,2,50],[6,60,50],space,upSpace,[2,67,50]],
    [[1,2,50],[6,60,50],space,upSpace,[-1]],
    [[1,2,50],[6,60,50],space,[2,67,50],upSpace]
  ]){
    const target=steps.at(-1)[0]===-1?click(69,58):activateNew;assert(replay([...steps,...target]).reload);
    assert.deepEqual(pickedPaths.at(-1),['/Desk/A']);
  }
  assert.deepEqual(read([space,upSpace]),[]);
  assert.deepEqual(read([...one,space,repeated,upSpace,[10,53]]),['/Desk/A']);
  assert.deepEqual(read([[1,0,50],[6,55,50],space,[10,53],[2,55,50],upSpace]),['/Desk/A']);
  assert.deepEqual(read([...one,[10,49,0,0,true],[11,49]]),['/Desk/A']);
  console.log('Pass: press, key-up recovery, repeat, character fallback, press during drag, clear focus, empty-area double-click and close.');
  const gate=ctx.spaceGate();
  assert(!gate.sample(true,0,10));assert(gate.sample(true,0,40));
  assert(!gate.event(10,0,false,42));assert(!gate.sample(true,0,50));assert(!gate.event(11,0,false,60));
  assert(gate.event(10,0,false,90));assert(!gate.sample(true,0,100));assert(!gate.sample(true,0,135));
  assert(!gate.sample(false,0,145));assert(!gate.event(11,0,false,150));
  gate.reset();assert(!gate.sample(true,1<<20,1));assert(!gate.sample(true,0,50));assert(!gate.event(11,0,false,55));
  let reads=0;
  stub.CGEventSourceKeyState=(id,k)=>{assert.equal(k,49);reads++;return true};
  stub.NSEvent.modifierFlags=0;
  assert.equal(ctx.activeSpace({isActive:false},{isKeyWindow:true}),null);
  assert.equal(ctx.activeSpace({isActive:true},{isKeyWindow:false}),null);assert.equal(reads,0);
  win.isKeyWindow=true;
  const beforeBackup=pickedPaths.length;
  assert(replay([...one,[-2],[-2],[-2],...activateNew]).reload);
  assert.equal(pickedPaths.length,beforeBackup+1);
  assert(logs.some(t=>t.includes('空格补收 · 已展开')));
  delete win.isKeyWindow;delete stub.CGEventSourceKeyState;delete stub.NSEvent.modifierFlags;
  console.log('Pass: foreground Space recovery without key events, repeat suppression, late native delivery, no inactive reads.');
  const orbit0=ctx.actionOrbit;const alert0=ctx.alertBox;
  // Check the rendered state, not just unchanged files. A no-op must fail.
  ctx.compatibility=true;
  const actionBefore=pickedPaths.length;
  const openRead=(events,expected=['/Desk/A'])=>{
    const priorActions=pickedPaths.length;let opened=0,closed=0;
    ctx.actionOrbit=(...args)=>{
      const orbit=orbit0(...args),show=orbit.show,hide=orbit.hide;
      orbit.show=(...input)=>{
        show(...input);
        assert(orbit.active());opened++;
        assert(views.some(v=>v.image?.s===ctx.PNG.dropsInk));
      };
      orbit.hide=()=>{if(orbit.active())closed++;hide()};
      return orbit;
    };
    const outcome=read(events);ctx.actionOrbit=orbit0;
    assert.equal(opened,1,'Space must present exactly one menu in read-only mode');
    assert.equal(closed,1);assert.deepEqual(outcome,expected);
    assert.equal(priorActions,pickedPaths.length);
  };
  openRead([...one,space,upSpace,space,upSpace]);
  openRead([...one,space,repeated,upSpace,[10,53]]);
  openRead([...one,upSpace,[10,53]]);
  openRead([...one,...blankTwice,[10,53]]);
  openRead([[1,2,50],[6,60,50],space,upSpace,[2,67,50],[10,53]]);
  openRead([...click(120,50),space,upSpace,[10,53]],['/Desk/F']);
  for(const [intent,x,y] of [['new',261,146],['existing',230,200],['trash',261,254]]){
    const from=logs.length;
    openRead([...one,space,upSpace,...click(x,y)]);
    assert(logs.slice(from).some(l=>l.includes('preview-'+intent)));
  }
  ctx.compatibility=false;
  console.log('Pass: read-only menu opens, toggles, keeps selection, previews three actions without writes.');
  ctx.actionOrbit=(...args)=>Object.assign(orbit0(...args),{show(){throw Error('mock display failure')}});
  let nAlerts=0;
  ctx.alertBox=()=>({addButtonWithTitle(){},get runModal(){nAlerts++;return 1000;}});
  assert.deepEqual(read([...one,space,upSpace]),['/Desk/A']);assert.equal(nAlerts,1);
  ctx.compatibility=true;
  ctx.alertBox=()=>({addButtonWithTitle(){},get runModal(){return 1003;}});
  assert.deepEqual(read([...one,space,upSpace]),['/Desk/A']);
  assert.equal(actionBefore,pickedPaths.length);
  ctx.compatibility=false;
  ctx.actionOrbit=orbit0;ctx.alertBox=alert0;
  for(const readOnly of [true,false]){
    ctx.compatibility=readOnly;
    for(const close of [[10,49],[10,53],[3,15]]){
      const beforeArrow=arrow;
      const route=[...one,space,upSpace, [5,230,200],[5,-1,200],[5,261,146],close,[5,54,50],[10,53]];
      const expected=[1,1,1,0,0,0,0,0,1,1];
      stub.NSEvent.mouseLocation={x:50,y:650};
      app.nextEventMatchingMaskUntilDateInModeDequeue=()=>{
        fakeTime+=35;
        const [type,x,y=50]=route.shift();
        assert.equal(depth,expected.shift(),'cursor while processing '+type+' at '+x+' remaining '+route.length);
        if(type===5)stub.NSEvent.mouseLocation={x,y:700-y};
        return {type,locationInWindow:{x,y:700-y},keyCode:x,windowNumber:5,isNil:()=>false};
      };
      const picked=ctx.overlay(app,screen,folderData(),false,folderSession);
      assert.equal(picked.length,1);assert.equal(depth,0);assert.equal(route.length,0);
      assert(arrow>=beforeArrow+2,'native arrow on both open and pointer re-entry');
    }
  }
  ctx.compatibility=false;
  console.log('Pass: native menu arrow, leave/re-enter, Space/Esc/right-click restore selection cursor, both modes.');
  const oldStat=fakeDisk.stat,oldChildren=fakeDisk.children;
  const dirs=['/Desk/F','/Desk/F/album','/Desk/F/album/portraits'];
  fakeDisk.stat=p=>({safe:true,dir:dirs.includes(p),id:p,volume:1});
  fakeDisk.children=p=>[p+'/01.txt',dirs[dirs.indexOf(p)+1]].filter(Boolean).map(path=>({path,url:'file://'+path}));
  const enterNext=[...click(284,174),[1,284,174,2],[2,284,174,2]];
  const nested=[...one,...double,...click(172,174),...enterNext,...click(172,174),...enterNext,...click(172,174)];
  const expected=['/Desk/A',...dirs.map(d=>d+'/01.txt')];
  replay([...nested,...confirmNew]);assert.deepEqual(pickedPaths.at(-1),expected);
  replay([...nested,[10,53],[10,53],[10,53],clear,undoKey,...confirmNew]);assert.deepEqual(pickedPaths.at(-1),expected);
  replay([...nested,...blankTwice,...activateNew]);assert.deepEqual(pickedPaths.at(-1),expected);
  ctx.compatibility=true;
  const actionCount=pickedPaths.length;
  openRead([...nested,space,upSpace,...activateNew,[10,53],[10,53],[10,53]],expected);
  assert.deepEqual(read([...nested,[10,53],[10,53],[10,53],clear,undoKey,space,[10,51,0,0,true]]),expected);
  assert.equal(actionCount,pickedPaths.length);
  assert(logs.some(t=>t.includes('已进入第 3 层')));
  assert.deepEqual(pickedPaths.at(-1),expected);
  ctx.compatibility=false;
  fakeDisk.stat=oldStat;fakeDisk.children=oldChildren;
  console.log('Pass: creation failure/cancel recovery, three nested folders, back to desktop, clear/undo and open both ways, four source paths.');
  const loader=ctx.fileArt,lookups=[];
  const prevWS=stub.NSWorkspace.sharedWorkspace.iconForFileType;
  let types=0;
  stub.NSWorkspace.sharedWorkspace.iconForFileType=t=>{types++;return {isNil:()=>false,t}};
  ctx.fileArt=(p,photo)=>{lookups.push([p.url,photo]);return {photo,img:{size:{width:1200,height:800},drawInRectFromRectOperationFraction(){}}}};
  const previews=ctx.previewQueue(true);
  const photos=Array.from({length:102},(_,i)=>({url:'file:///'+i+'.jpg'}));
  photos.forEach(p=>previews.get(p));
  assert.equal(types,1);assert.equal(lookups.length,0);
  assert.equal(previews.settle().img.sz.width,96);assert.deepEqual(lookups,[['file:///101.jpg',true]]);
  assert.equal(previews.get(photos[101]).photo,true);assert.equal(previews.settle(),null);
  previews.get(photos[50]);previews.get(null);assert.equal(previews.settle(),null);
  assert.equal(lookups.length,1);
  ctx.fileArt=loader;stub.NSWorkspace.sharedWorkspace.iconForFileType=prevWS;
  console.log('Pass: 102 JPEG selections, 1 type lookup, 0 full photo reads during sweep, 1 after settling, cached reuse and cancel.');
  // Measure the thumbnail relative to the moving paper, including flipped states.
  const fileArt=ctx.fileArt;
  for (const photo of [false,true]) {
    ctx.fileArt=()=>({img:'sample',photo});
    const layers=[];
    const before=stub.NSView.alloc.initWithFrame;
    const host=make(frame);
    stub.NSView.alloc.initWithFrame=f=>{
        const v=before(f);v.addSubview=child=>layers.push(child);return v;
    };
    const cursor=ctx.pointer(host,k=>k,photo);
    stub.NSView.alloc.initWithFrame=before;
    for(const [x,y,m] of [[50,50,0],[890,50,1],[890,690,3],[50,690,2]]){
      cursor.place(x,y,900,700);
      cursor.setStack([],900);
      cursor.setStack([{}],1000);
      const card=layers.find(v=>v.image==='paper0_'+m);
      const thumb=layers.find(v=>v.image==='sample');
      const front=layers.find(v=>v.image==='inner'+m);
      const back=layers.find(v=>v.image==='outer'+m);
      assert(layers.indexOf(back)<layers.indexOf(card)&&layers.indexOf(card)<layers.indexOf(thumb)&&layers.indexOf(thumb)<layers.indexOf(front));
      for(const t of [1000,1070,1185]){
        cursor.animate(t);
        const {origin:o,size:s}=thumb.frame;
        assert(Math.abs(o.x+s.width/2-card.frame.origin.x-(m&1?47:41))<0.001);
        assert(Math.abs(o.y+s.height/2-card.frame.origin.y-(m&2?51:37))<0.001);
      }
      const a={},b={},c={};
      cursor.setStack([a,b,c],1200);cursor.animate(1210);
      cursor.erasing(true);cursor.setStack([a,b],1212);
      assert.equal(cursor.animate(1213),false);
      assert.equal(card.frame.origin.x,0);assert.equal(card.frame.origin.y,0);
      assert.equal(thumb.hidden,false);assert.equal(card.hidden,false);
      assert(layers.some(v=>v.image==='subtract'));
      assert(layers.find(v=>v.image==='paper2_'+m).hidden);
      cursor.setStack([a],1214);
      assert(!card.hidden&&layers.find(v=>v.image==='paper1_'+m).hidden);
      cursor.setStack([],1215);assert(thumb.hidden&&card.hidden);cursor.erasing(false);
    }
  }
  ctx.fileArt=fileArt;
  console.log('Pass: icon and photo centered through insertion in all four orientations, front wire above both.');
}
nativeStub();
console.log('Pass: mocked overlay event sequence and count badge.');

{
 const diskCtx=vm.createContext({ObjC:{unwrap:v=>v},Ref:()=>[]});
 vm.runInContext(fs.readFileSync(__dirname+'/../Paperclip.js','utf8'),diskCtx);
 const $=diskCtx.$=x=>x;
 const fileURLWithPath=path=>({path,absoluteString:'file://'+path,getResourceValueForKeyError:(out)=>{out[0]=path.endsWith('/hidden')?1:0;return true}});
 $.NSURL={fileURLWithPath,URLWithString:s=>fileURLWithPath(s.slice(7))};
 $.NSWorkspace={sharedWorkspace:{isFilePackageAtPath:()=>false}};
 const names=['visible','hidden','.dot'];
 $.NSFileManager={defaultManager:{
    attributesOfItemAtPathError:()=>({isNil:()=>false,objectForKey:k=>({
      NSFileType:'NSFileTypeDirectory',NSFileSystemNumber:12,NSFileSystemFileNumber:{stringValue:'9288888888888888888'}
    })[k]}),
    contentsOfDirectoryAtURLIncludingPropertiesForKeysOptionsError:()=>{throw Error('unsupported')},
    contentsOfDirectoryAtPathError:()=>({isNil:()=>false,count:names.length,objectAtIndex:j=>names[j]})
 }};
 diskCtx.readIcons=()=>'56\t1\n120\t50\tfile:///Desk/F/\n';
 const fs2=diskCtx.macDisk(),item=diskCtx.snapshot(fs2,900,700,false).items[0];
 assert.equal(item.id,'12-9288888888888888888');assert.equal(item.folder,true);assert.equal(item.path,'/Desk/F');
 assert.deepEqual(Array.from(diskCtx.diskChildren(fs2,item),p=>p.path),['/Desk/F/visible']);
 const meta=diskCtx.parseStatRows('12:9288888888888888888:040755\n12:2:100644\n12:3:120777\n',3);
 assert.equal(meta[0].id,item.id);assert(meta[0].dir&&meta[0].safe);
 assert(meta[1].safe&&!meta[1].dir);assert(!meta[2].safe&&!meta[2].dir);
 assert.throws(()=>diskCtx.parseStatRows('12:1:040755\n',2));
 diskCtx.readIcons=()=>'56\t1\n120\t50\tfile:///Desk/F/\t1\n';
 $.NSFileManager.defaultManager.attributesOfItemAtPathError=()=>{throw Error('bad attrs')};
 diskCtx.systemStat=paths=>paths.map(path=>path==='/Desk/F'?meta[0]:meta[1]);
 const recovered=diskCtx.snapshot(fs2,900,700,false).items[0];
 assert(recovered.finderFolder&&recovered.folder);
 diskCtx.compatibility=true;
 const verified=diskCtx.snapshot(fs2,900,700,false).items[0];
 assert(verified.folder);
 const branch=diskCtx.folderBrowser(fs2,{items:[verified]},900,700,0,0);
 assert.deepEqual(Array.from(branch.open(verified).items,i=>i.path),['/Desk/F/visible']);
 diskCtx.compatibility=false;
 assert.deepEqual(Array.from(diskCtx.diskChildren(fs2,recovered),p=>p.path),['/Desk/F/visible']);
 diskCtx.systemStat=paths=>paths.map(()=>meta[2]);
 assert.equal(diskCtx.snapshot(fs2,900,700,false).items[0].folder,false);
 console.log('Pass: Finder hint + system stat fallback, link rejection, mismatched metadata.');
 console.log('Pass: simulated metadata, large file ID, trailing slash, directory fallback and hidden entries.');
}

// Equal-length edits and a cross-page selection with overlapping screen coordinates.
{
 const a={x:10,y:0,hit:false},b={x:30,y:0,hit:false},c={x:10,y:0,hit:false};
 const ctrl=ctx.collectModel([a,b],5),q=x=>({x,y:0}),picked=()=>Array.from(ctrl.selected());
 ctrl.down(a);ctrl.up(a);
 ctrl.down(q(0),true);ctrl.move(q(17),true);ctrl.up(q(38),false);
 assert.deepEqual(picked(),[b]);assert(ctrl.undo());assert.deepEqual(picked(),[a]);
 ctrl.setPage({items:[c],radius:5});ctrl.down(q(0),true);ctrl.up(q(20),true);
 assert.equal(ctrl.selected()[0],a);assert(a.hit&&!c.hit);
 ctrl.down(c);ctrl.up(c);assert(ctrl.clear());assert(!a.hit&&!c.hit);assert(!ctrl.clear());
 assert(ctrl.undo());assert(a.hit&&c.hit);assert.equal(picked()[0],a);assert.equal(picked()[1],c);
 console.log('Pass: equal count undo, cross-directory coordinate isolation, double clear, order restoration.');
}
