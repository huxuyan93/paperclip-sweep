// Isolated integration test. File moves run only inside a new temp directory.
// A private fixture folder stands in for Trash. No Mac desktop APIs are called.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(__dirname+'/../Paperclip.js','utf8'),ctx);
const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/paperclip-'),desk=dir+'/Desk',trash=dir+'/Bin',out=desk+'/已有';
const disk={
  stat(p){
    if(!fs.existsSync(p))return null;
    const t=fs.lstatSync(p);return {id:t.dev+'-'+t.ino,volume:t.dev,dir:t.isDirectory(),safe:t.isFile()||t.isDirectory()};
  },
  mkdir:p=>fs.mkdirSync(p),real:p=>fs.realpathSync(p),package:p=>p.endsWith('.app'),
  move(a,b){assert(b.startsWith(dir+'/')&&a.startsWith(dir+'/'));assert(!fs.existsSync(b));fs.renameSync(a,b)},
  trash(p){const to=trash+'/'+ctx.fileName(p)+' 2';disk.move(p,to);return to},
  removeEmpty(p){try{fs.rmdirSync(p);return true}catch(e){return false}}
};
try{
  [desk,trash,out,out+'/内层'].forEach(disk.mkdir);
  const a=desk+'/海边.jpg',b=desk+"/a ' b.txt";
  fs.writeFileSync(a,'one');fs.writeFileSync(b,'two');
  const pick=p=>({path:p,id:disk.stat(p).id});
  const selected=[pick(a),pick(b)],journal=[];
  function move(action,to){return ctx.commitBatch(disk,ctx.planBatch(disk,action,selected,to),journal)}
  function undo(){const kept=ctx.restoreBatch(disk,journal.at(-1));journal.pop();return kept}
  function verify(){assert.equal(fs.readFileSync(a,'utf8'),'one');assert.equal(fs.readFileSync(b,'utf8'),'two')}
  ctx.recheck([{...pick(a),x:2,y:3,url:'A'}],{items:[{...pick(a),x:2,y:3,url:'A'}]});
  assert.throws(()=>ctx.recheck([{...pick(a),x:2,y:3,url:'A'}],{items:[{...pick(a),x:3,y:3,url:'A'}]}));
  move('new','归档');assert(fs.existsSync(desk+'/归档/海边.jpg'));assert(!undo());assert(!fs.existsSync(desk+'/归档'));verify();
  move('new','保留目录');fs.writeFileSync(desk+'/保留目录/外来','x');assert(undo());assert(fs.existsSync(desk+'/保留目录/外来'));verify();
  move('existing',out);assert(fs.existsSync(out+"/a ' b.txt"));undo();verify();
  move('trash');assert(fs.existsSync(trash+'/海边.jpg 2'));undo();verify();
  for(const bad of ['',' / ','../a','.','..','已有','a:b'])assert.throws(()=>move('new',bad));
  for(const bad of [desk,out,out+'/内层'])assert.throws(()=>ctx.planBatch(disk,'existing',[pick(out)],bad));
  fs.writeFileSync(out+'/海边.jpg','occupied');assert.throws(()=>move('existing',out));verify();
  fs.unlinkSync(out+'/海边.jpg');
  move('existing',out);fs.writeFileSync(a,'different');assert.throws(undo);assert.equal(fs.readFileSync(a,'utf8'),'different');assert(!fs.existsSync(b));fs.unlinkSync(a);undo();verify();
  const nativeMove=disk.move;
  disk.move=(s,d)=>{if(s===b)throw Error('simulated');nativeMove(s,d)};
  assert.throws(()=>move('new','失败'));verify();assert(!fs.existsSync(desk+'/失败'));assert.equal(journal.length,0);
  disk.move=(s,d)=>{if(s!==a)throw Error('simulated');nativeMove(s,d)};
  assert.throws(()=>move('existing',out));assert.equal(journal.length,1);
  disk.move=nativeMove;undo();verify();
  const planned=ctx.planBatch(disk,'existing',selected,out);
  fs.renameSync(a,a+' 1');fs.writeFileSync(a,'new');
  assert.throws(()=>ctx.commitBatch(disk,planned,journal));assert(fs.existsSync(b));assert.equal(journal.length,0);
  fs.unlinkSync(a);fs.renameSync(a+' 1',a);verify();
  const branch=desk+'/素材',nested=branch+'/内层',inner=nested+'/内容.txt',partner=branch+'/说明.txt';
  disk.mkdir(branch);disk.mkdir(nested);fs.writeFileSync(inner,'inner');fs.writeFileSync(partner,'partner');
  const tree=(p,paths)=>({...pick(p),parents:paths.map(pick)});
  const nestedItem=tree(inner,[branch,nested]);
  const multi=[nestedItem,pick(a),tree(partner,[branch])];
  assert.equal(ctx.displayPath(nestedItem),'素材/内层/内容.txt');
  function checkRestored(){
    assert.equal(fs.readFileSync(inner,'utf8'),'inner');assert.equal(fs.readFileSync(partner,'utf8'),'partner');verify();
  }
  for(const [action,target] of [['new','跨目录'],['existing',out],['trash',null]]){
    const plan=ctx.planBatch(disk,action,multi,target);
    assert.equal(plan.base,desk);
    const txn=ctx.commitBatch(disk,plan,journal);
    for(const row of txn.done){assert(!fs.existsSync(row.from));assert.equal(disk.stat(row.to).id,row.id)}
    assert(!undo());checkRestored();
  }
  assert.throws(()=>ctx.planBatch(disk,'new',[pick(branch),nestedItem],'冲突'),/不能同时/);
  assert.throws(()=>ctx.planBatch(disk,'existing',multi,nested));
  assert.throws(()=>ctx.planBatch(disk,'new',[pick(inner)],'x/../x'));
  const conflict=branch+'/海边.jpg';fs.writeFileSync(conflict,'same');
  assert.throws(()=>ctx.planBatch(disk,'new',[tree(conflict,[branch]),pick(a)],'冲突'),/同名/);
  assert(!fs.existsSync(desk+'/冲突'));
  const staged=ctx.planBatch(disk,'new',multi,'测试');
  fs.renameSync(nested,nested+'old');disk.mkdir(nested);
  assert.throws(()=>ctx.commitBatch(disk,staged,journal));assert(!fs.existsSync(desk+'/测试'));
  fs.rmdirSync(nested);fs.renameSync(nested+'old',nested);
  disk.move=(s,d)=>{if(s===a)throw Error('second move failed');nativeMove(s,d)};
  assert.throws(()=>ctx.commitBatch(disk,ctx.planBatch(disk,'new',multi,'回退'),journal));
  disk.move=nativeMove;checkRestored();assert(!fs.existsSync(desk+'/回退'));
  ctx.commitBatch(disk,ctx.planBatch(disk,'new',multi,'测试'),journal);
  fs.renameSync(nested,nested+'old');disk.mkdir(nested);
  assert.throws(undo);assert(!fs.existsSync(inner));assert(!fs.existsSync(a));
  fs.rmdirSync(nested);fs.renameSync(nested+'old',nested);undo();checkRestored();
  disk.children=p=>fs.readdirSync(p).map(name=>({path:p+'/'+name,url:'file://'+p+'/'+name}));
  const root={...pick(branch),folder:true,x:90,y:150,url:'file:///branch'};
  const browser=ctx.folderBrowser(disk,{items:[root]},900,700,0,0);
  const one=browser.open(root),two=browser.open(one.items.find(x=>x.folder));
  assert.equal(two.items[0].path,inner);assert.equal(two.items[0].parents.length,2);
  ctx.recheck([two.items[0]],{items:[root]});
  assert.throws(()=>ctx.recheck([two.items[0]],{items:[{...root,x:150}]}));
  assert.equal(browser.navigate('back').folder.path,branch);
  assert.equal(browser.navigate('back').items[0],root);
  console.log('Pass: nested folder listing, mixed-source move to new/existing folder and mock Trash, full undo, duplicate names, parent identity and rollback.');
  assert.deepEqual([ctx.orbitHit(-42.5,-63),ctx.orbitHit(-76,0),ctx.orbitHit(-42.5,63),ctx.orbitHit(0,0)],[1,2,3,0]);
  console.log('Pass: temp file transactions, new/existing, simulated Trash rename, undo, collision, invalid names, moved icons, replaced paths, nonempty folder, descendant guard, rollback, partial undo retry, ring targets.');
} finally {fs.rmSync(dir,{recursive:true,force:true})}
