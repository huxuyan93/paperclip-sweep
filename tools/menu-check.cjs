const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const js=fs.readFileSync(__dirname+'/../Paperclip.js','utf8');
function runtime(compiled){
 let seq=[],steps=[],events=[],rounds=0,removed=0,stopped=false,item;
 const $=x=>x;
 const app={isRunning:compiled,setActivationPolicy(n){assert.equal(n,compiled?0:1)},activateIgnoringOtherApps(){},
   terminate(){stopped=true},nextEventMatchingMaskUntilDateInModeDequeue(){
    assert(events.length,'unexpected event loop');return {isNil:()=>false,tag:events.shift()};
   },sendEvent(ev){click(ev.tag)}};
 $.NSApplication={sharedApplication:app};
 $.NSStatusBar={systemStatusBar:{statusItemWithLength(){item={button:{}};return item},removeStatusItem(v){assert.equal(v,item);removed++}}};
 $.NSMenuItem={alloc:{get init(){return {}}},separatorItem:{}};
 $.NSMenu={alloc:{get init(){return {rows:[],addItem(row){this.rows.push(row)}}}}};
 $.NSAutoreleasePool={alloc:{get init(){return {}}}};
 $.NSDate={dateWithTimeIntervalSinceNow:t=>t};
 const ctx=vm.createContext({$,ObjC:{import(){},registerSubclass(obj){
  $[obj.name]={alloc:{init:{send(sender){obj.methods['paperclipCommand:'].implementation(sender)},
   performSelectorWithObjectAfterDelay(name){steps.push(()=>obj.methods[name].implementation(null))}}}}
 }},console:{log(){}}});
 vm.runInContext((compiled?'var PAPERCLIP_APP=true;\n':'')+js,ctx);
 function click(tag){
   let row=item.menu.rows.find(x=>x.tag===tag);assert.equal(row.enabled,true);
   assert.equal(row.action,'paperclipCommand:');row.target.send(row);
 }
 ctx.inform=(title,body)=>seq.push(title);
 ctx.startRound=(a,photos,practice,c)=>{
   assert(c.active());assert.equal(item.button.title,'📎 收集中');
   assert.equal(item.menu.rows[1].enabled,false);
   if(++rounds===1)throw Error('mock denied');
   if(rounds===2){click(1);assert(c.stopping())}
   if(rounds===3){click(3);assert(c.stopping())}
   return 'ok';
 };
 if(compiled){
   ctx.run([]);ctx.run([]);assert.equal(item.button.title,'📎 回形针');
   ctx.idle();assert.equal(rounds,1);
   click(2);steps.shift()();assert.equal(item.button.title,'📎 回形针');
   ctx.reopen();assert.equal(item.menu.rows[0].title,'开始收集');
   click(1);steps.shift()();ctx.idle();assert(stopped);
 }else{
   events=[2,1,1,1];assert.equal(ctx.run(['photos']),'已退出回形针。');assert.equal(events.length,0);
 }
 assert.equal(rounds,3);assert.equal(removed,1);assert.equal(seq.length,2);
 assert.match(seq[compiled?0:1],/未完成/);
}
runtime(false);runtime(true);
console.log('Pass: menu in CLI and applet stubs, help, failure/retry, end round, restart, quit and disposal.');

{
 const $=x=>x;let calls=0;
 $.NSApplication={sharedApplication:{isRunning:true,setActivationPolicy(n){assert.equal(n,1)}}};
 const c=vm.createContext({$,ObjC:{import(){}},console:{log(){}}});vm.runInContext(js,c)
 c.startRound=(app,photos,practice,control)=>{calls++;assert(photos&&!practice&&control===null);return 'direct'};
 assert.equal(c.run(['photos','once']),'direct');assert.equal(calls,1);
 console.log('Pass: direct CLI without NSStatusBar, app opens first round and Dock reopen.');
}
