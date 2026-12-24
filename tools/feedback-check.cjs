// Stub just the Objective-C boundary. File transactions are tested separately.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const $=v=>v,attr={},keys=[],fm={},views=[]
const ctx=vm.createContext({$,Ref:()=>[],ObjC:{unwrap:$},console})
vm.runInContext(fs.readFileSync(__dirname+'/../Paperclip.js','utf8'),ctx)
$.NSDictionary={alloc:{init:attr}}
$.NSArray={alloc:{init:keys}}
$.NSFileManager={defaultManager:fm}
$.NSURL={fileURLWithPath:path=>({path})}
$.NSSelectorFromString=$
const disk=ctx.macDisk()
let created=0,read=0
fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError=(path,mkparents,attrs,err)=>{
    assert.equal(path,'/Desk/new');assert.equal(mkparents,false);assert.equal(attrs,attr)
    assert(err);created++;return true
}
fm.contentsOfDirectoryAtURLIncludingPropertiesForKeysOptionsError=(url,list,flags,err)=>{
    assert.equal(list,keys);assert.equal(flags,4);read++
    return {count:1,isNil:()=>false,objectAtIndex:i=>({path:url.path+'/子目录',absoluteString:'file://'+url.path+'/子目录'})}
}
disk.mkdir('/Desk/new')
assert.equal(disk.children('/Desk/new')[0].path,'/Desk/new/子目录')
assert.equal(created,1);assert.equal(read,1)
let badSend=false
fm.attributesOfItemAtPathError=()=>({isNil:()=>false,respondsToSelector:()=>false,objectForKey(){badSend=true}})
ctx.systemStat=()=>{throw Error('missing')}
assert.equal(disk.stat('/Desk/new/absent'),null)
assert.equal(badSend,false)
console.log('Pass: concrete NSDictionary / NSArray arguments, NSNull placeholder and absent destination.')
const rect=(x,y,width,height)=>({x,y,width,height})
function view(frame){
    const v={frame,cell:{},children:[],addSubview(c){this.children.push(c)},setFrame(f){this.frame=f},
        setFrameOrigin(p){Object.assign(this.frame,p)},selectText(){this.selected=true},scrollPoint(){}}
    views.push(v);return v
}
for(const n of ['NSButton','NSTextField','NSScrollView','NSImageView','NSView','NSBox'])$[n]={alloc:{initWithFrame:view}}
const color={colorWithAlphaComponent:v=>v}
Object.assign($,{NSMakeRect:rect,NSMakePoint:(x,y)=>({x,y}),NSMakeSize:(width,height)=>({width,height}),
    NSFont:{systemFontOfSize:$,boldSystemFontOfSize:$},NSAppearance:{appearanceNamed:$},
    NSColor:{labelColor:color,secondaryLabelColor:color,whiteColor:'white',colorWithCalibratedRedGreenBlueAlpha:(...args)=>args},
    NSWorkspace:{sharedWorkspace:{iconForFileType:t=>({t,isNil:()=>false})}}})
const art=key=>({key});ctx.artCache=()=>art
let panel,sender,modalCode,button,approved
ctx.ObjC.registerSubclass=spec=>{$[spec.name]={alloc:{init:{}}};sender=spec.methods['chooseReviewAction:'].implementation}
$.NSWindow={alloc:{initWithContentRectStyleMaskBackingDefer(frame){
    return panel={frame,contentView:view(frame),orderOut(){this.out=true}}
}}}
$.NSApplication={sharedApplication:{runModalForWindow(w){
    assert.equal(w.backgroundColor,'white');assert(w.opaque);assert.equal(w.frame.height,406)
    const b=w.contentView.children.find(c=>c.title===button);assert(b);sender(b);return modalCode
},stopModalWithCode(n){modalCode=n}}}
$.NSOpenPanel={openPanel:{URLs:{objectAtIndex:()=>({path:'/Desk/归档'})},runModal:1}}
ctx.planBatch=(fs,act,items,dest)=>{approved=true;return {act,dest}}
for(const [act,ok] of [['new','新建并移入'],['existing','移入'],['trash','移到废纸篓']]){
    for(button of ['取消',ok]){
        approved=false
        const plan=ctx.askForBatch({real:$},act,[{path:'/Desk/photo.png'}])
        assert.equal(approved,button===ok);if(approved)assert.equal(plan.act,act)
        if(act==='new')assert(panel.initialFirstResponder.selected)
        if(act==='existing'&&approved)assert.equal(plan.dest,'/Desk/归档')
        assert(panel.out)
    }
}
console.log('Pass: three fixed white panels with native buttons, distinct cancel codes, destination and default name.')
const move={id:'one',base:'/Desk',path:'/Desk/归档',count:3,start:{x:400,y:320}}
const scene={items:[{id:'other',path:move.path,folder:true,x:65,y:90},{id:'one',folder:true,x:830,y:370}],radius:30}
const layout=()=>ctx.destinationLayout(move,scene,900,700,10,20)
const dest=layout()
assert(dest.visible);assert.equal(dest.end.x,820);assert.equal(dest.end.y,350)
for(const t of [0,.25,.5,.75,1]){
    const p=ctx.flightPoint(move.start,dest.end,t)
    assert(p.x>=400&&p.x<=820);if(t===1)assert.equal(p.opacity,0)
}
scene.items.pop()
assert(!layout().visible)
for(const reduced of [false,true]){
    const base=views.length
    $.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion=reduced
    const host=view({}),m=ctx.destinationTrail(host,move,scene,900,700,10,20,art)
    const local=views.slice(base)
    assert(local.some(l=>l.stringValue==='已将 3 项移入「归档」'));assert(local.some(l=>l.stringValue==='桌面 / 归档'))
    assert.equal(local.some(n=>n.image?.key==='deck'),!reduced)
    m.tick(Date.now()+5000);assert(host.children[0].hidden)
}
console.log('Pass: destination by identity, projected path, offscreen fallback, reduced motion and expiry.')
