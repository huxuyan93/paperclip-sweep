const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const $=s=>s
const color={colorWithAlphaComponent:a=>a}
const rect=(x,y,width,height)=>({x,y,width,height})
for(const name of ['NSTextField','NSScrollView','NSImageView','NSView','NSBox']){
 $[name]={alloc:{initWithFrame(frame){return {frame,name,cell:{},children:[],addSubview(child){this.children.push(child)},setFrame(f){this.frame=f},selectText(){this.selected=true},scrollPoint(p){this.pos=p}}}}}
}
Object.assign($,{NSMakeRect:rect,NSMakePoint:(x,y)=>({x,y}),NSMakeSize:(width,height)=>({width,height}),NSFont:{systemFontOfSize:$,boldSystemFontOfSize:$},NSColor:{labelColor:color,secondaryLabelColor:color},NSWorkspace:{sharedWorkspace:{iconForFileType:t=>({t,isNil:()=>false})}}})
const ctx=vm.createContext({$,ObjC:{unwrap:$}})
vm.runInContext(fs.readFileSync(__dirname+'/../Paperclip.js','utf8'),ctx)
let last,choice=1001,plans=0
ctx.artCache=()=>key=>({key})
ctx.alertBox=(title,desc)=>last={title,desc,window:{},buttons:[],addButtonWithTitle(title){const b={title};this.buttons.push(b);return b},get runModal(){return choice}}
ctx.planBatch=(fs,act,items,dest)=>{plans++;return dest}
for(const n of [1,4,5,6,10,102]){
 const files=Array.from({length:n},(_,i)=>({path:i===0?'/Desktop/子文件夹/长'.padEnd(94,'名')+'.pdf':'/Desktop/项目'+i,parents:i===0?[{path:'/Desktop/子文件夹'}]:[],folder:i===1}))
 const count=plans;choice=1001
 assert.equal(ctx.askForBatch({},'new',files),null);assert.equal(plans,count)
 assert.equal(last.icon.key,'clippedFolder');assert(last.window.initialFirstResponder.selected)
 const sv=last.accessoryView.children.find(c=>c.name==='NSScrollView'),list=sv.documentView
 assert.equal(sv.hasVerticalScroller,n>5)
 assert.equal(list.pos.y,Math.max(0,n-5)*29)
 const icons=list.children.filter(c=>c.name==='NSImageView')
 assert.equal(icons.length,n)
 assert.equal(icons[0].frame.y-list.pos.y,sv.frame.height-24)
 assert.equal(icons.at(-1).frame.y,5+Math.max(0,5-n)*29);assert.equal(sv.frame.height,145)
 const text=list.children.find(c=>c.name==='NSTextField')
 assert(text.toolTip.includes('子文件夹/')&&text.stringValue.endsWith('.pdf'))
 assert.equal(text.cell.lineBreakMode,5)
 choice=1000;assert.equal(ctx.askForBatch({},'new',files),'未命名文件夹')
 assert.equal(plans,count+1)
 assert.equal(ctx.askForBatch({},'trash',files),null);assert.equal(plans,count+1)
}
console.log('Pass: 1/4/5/6/10/102 rows, clip icon, default name selection, long names, nested paths, scroll bounds and cancel/confirm.')
