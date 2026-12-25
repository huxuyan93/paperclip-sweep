// Paperclip v0.4.9 R2 • macOS JXA • selection and confirmed desktop organization.
// No background listeners or network. Optional photos mode reads small local images.
// Finder returns desktop positions in screen coordinates. AppKit uses bottom-left.
// Log stage codes only, never file names or key streams. The launcher
// keeps the last stage even if a native exception stops the process.
var compatibility=false;
function stageLog(phase){console.log('PC049 '+phase);}
function touches(p, a, b, r) {
    var dx = b.x - a.x, dy = b.y - a.y, d2 = dx*dx + dy*dy;
    var t = d2 ? ((p.x-a.x)*dx + (p.y-a.y)*dy)/d2 : 0;
    t = Math.max(0, Math.min(1, t));
    var x = p.x-a.x-dx*t, y = p.y-a.y-dy*t;
    return x*x + y*y <= r*r;
}
function sweep(items, a, b, radius) {
    var added = [];
    items.forEach(function(p) {
        if (!p.hit && touches(p, a, b, radius)) {
            p.hit = true;
            added.push(p);
        }
    });
    return added;
}
function sameFiles(expected, actual) {
    if (actual.length !== expected.length) return false;
    var a = actual.slice().sort(), b = expected.slice().sort();
    return a.every(function(v, i) { return v === b[i]; });
}
function allowedURL(s) {
    return /^file:\/\/[^"\\\x00-\x20\x7f]+$/.test(s);
}
function parseRows(raw, width, height, allowEmpty) {
    var lines = raw.split(/\r\n?|\n/), header = lines.shift().split('\t');
    var size = Number(header[0]), total = Number(header[1]);
    var items = [], seen = Object.create(null), urls = Object.create(null);
    lines.forEach(function(line) {
        if (!line) return;
        var parts = line.split('\t'), x = Number(parts[0]), y = Number(parts[1]);
        var url = parts[2], key = x + ',' + y;
        if ((parts.length !== 3 && !(parts.length===4 && /^[01]$/.test(parts[3]))) || !allowedURL(url) || !Number.isInteger(x) ||
            !Number.isInteger(y) || x <= 0 || y <= 0 || x >= width || y >= height) return;
        if (seen[key] || urls[url]) throw Error('图标重叠或重复。请关闭桌面叠放，分开图标后重试。');
        seen[key] = urls[url] = true;
        items.push({x:x, y:y, url:url, hit:false, finderFolder:parts[3]==='1'});
    });
    if (!items.length && !allowEmpty) throw Error('没有读到可用的桌面图标位置。请确认桌面有文件、已显示图标并关闭叠放。');
    return {items:items, total:total, radius:size >= 16 && size <= 128 ? size/2 : 30};
}
function apple(src) {
    var err = Ref(), script = $.NSAppleScript.alloc.initWithSource($(src));
    var out = script.executeAndReturnError(err);
    if (!out || out.isNil()) {
        var detail = err[0] ? ObjC.deepUnwrap(err[0]) : {};
        var code = detail.NSAppleScriptErrorNumber;
        if (Number(code) === -1743) throw Error('访达自动化未授权。可在「系统设置 → 隐私与安全性 → 自动化」查看终端对访达的权限。');
        throw Error('访达脚本错误 ' + (code || '') + '  ' + '请记录此错误编号和失败阶段。');
    }
    return ObjC.unwrap(out.stringValue);
}
function readIcons() {
    return apple(`
with timeout of 15 seconds
    tell application "Finder"
        set iconWidth to 60
        try
            set iconWidth to icon size of icon view options of window of desktop
        end try
        set deskItems to get every item of desktop
        set reportText to (iconWidth as text) & tab & ((count of deskItems) as text) & linefeed
        repeat with entryRef in deskItems
            try
                set oneItem to contents of entryRef
                set isShown to true
                try
                    set isShown to visible of oneItem
                end try
                if (class of oneItem is not disk) and isShown then
                    set {px, py} to desktop position of oneItem
                    set itemURL to URL of oneItem
                    set folderFlag to "0"
                    try
                        if (class of oneItem) is folder then set folderFlag to "1"
                    end try
                    set reportText to reportText & (px as text) & tab & (py as text) & tab & itemURL & tab & folderFlag & linefeed
                end if
            end try
        end repeat
        return reportText
    end tell
end timeout`);
}
// Only pass checked file URLs and integer positions as literals. Resolve again
// before selecting, so changes during the gesture cancel the entire operation.
function selectionScript(picked, aliasMode) {
    if (!picked.length) throw Error('未命中图标。');
    var tuples = picked.map(function(p) {
        if (!allowedURL(p.url) || !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y))
            throw Error('图标信息无效，已取消。');
        return '{"' + p.url + '",' + p.x + ',' + p.y + '}';
    });
    return `
set wantedRows to {${tuples.join(',')}}
with timeout of 15 seconds
    tell application "Finder"
        set chosen to {}
        set deskItems to get every item of desktop
        repeat with entryRef in deskItems
            try
                set oneItem to contents of entryRef
                set itemURL to URL of oneItem
                set {px, py} to desktop position of oneItem
                considering case
                    repeat with targetRow in wantedRows
                        if (contents of targetRow) is equal to {itemURL, px, py} then
                            set end of chosen to oneItem
                            exit repeat
                        end if
                    end repeat
                end considering
            end try
        end repeat
        if (count of chosen) is not (count of wantedRows) then return "CHANGED"
        ${aliasMode ? `set aliasItems to {}
        repeat with aRef in chosen
            set end of aliasItems to ((contents of aRef) as alias)
        end repeat
        if not frontmost then return "INTERRUPTED"` : `set frontmost to true
        delay 0.15`}
        set focusCode to "OK"
        try
            select window of desktop
        on error number errNum
            set focusCode to errNum as text
        end try
        delay 0.15
        if not frontmost then return "INTERRUPTED"
        set locationCode to "?"
        try
            if (insertion location as alias) is equal to (desktop as alias) then
                set locationCode to "D"
            else
                set locationCode to "W"
            end if
        end try
        set winCount to "?"
        try
            set winCount to (count of Finder windows) as text
        end try
        set selection to ${aliasMode ? 'aliasItems' : 'chosen'}
        set samples to ""
        repeat with stepIndex from 1 to 6
            delay 0.18
            if not frontmost then return "INTERRUPTED"
            set confirmed to get selection
            set numSelected to count of confirmed
            set samples to samples & (numSelected as text) & ","
            if numSelected is (count of wantedRows) and stepIndex >= 2 then exit repeat
        end repeat
        set resultText to "OK" & tab & focusCode & tab & locationCode & tab & winCount & tab & samples & linefeed
        repeat with entryRef in confirmed
            set itemURL to URL of (contents of entryRef)
            set resultText to resultText & itemURL & linefeed
        end repeat
        return resultText
    end tell
end timeout`;
}
function checkAttempt(picked, aliasMode) {
    var raw = apple(selectionScript(picked,aliasMode));
    if (raw === 'CHANGED') return {stop:'桌面项目或位置已变化，停止本次提交。'};
    if (raw === 'INTERRUPTED') return {stop:'访达失去焦点，已停止核对。请松手后等终端出结果再点击其他窗口。'};
    var lines = raw.split(/\r\n?|\n/), head = lines.shift().split('\t');
    if (head[0] !== 'OK' || head.length !== 5 || !/^([0-9]+,)+$/.test(head[4]))
        throw Error('无法解析访达返回的状态。');
    var actual = lines.filter(function(v) {return v.length;});
    var samples = head[4].slice(0,-1).split(',').map(Number);
    if (samples[samples.length-1] !== actual.length) throw Error('访达返回的项目列表不完整。');
    var ok = sameFiles(picked.map(function(p) {return p.url;}), actual);
    var loc = {D:'桌面目录',W:'其他目录'}[head[2]] || '未知';
    var desc = (aliasMode ? 'B 文件引用' : 'A 桌面项目') +
        ' · 切换桌面 ' + head[1] + ' · 访达位置 ' + loc + ' · 窗口数 ' + head[3] +
        ' · 回读 ' + samples.join('→');
    return {desc:desc, ok:ok, count:actual.length,
        retry:!ok && samples.every(function(n) { return n === 0; })};
}
function verify(picked) {
    console.log('路径命中 ' + picked.length + ' 项。正在核对访达，请暂时不要点击。');
    var result = checkAttempt(picked, false);
    if (result.stop) return result.stop;
    console.log(result.desc);
    if (result.retry) {
        result = checkAttempt(picked, true);
        if (result.stop) return result.stop;
        console.log(result.desc);
    }
    var prefix = '路径命中 ' + picked.length + ' 项 · 访达回读 ' + result.count + ' 项 · ';
    if (result.ok) return prefix + '逐项一致 ✓  请目测桌面上是否也高亮了相同的文件。';
    if (result.count === 0) return prefix + '未确认选中。请记录是否有桌面高亮，并保留 A、B 两行结果。';
    return prefix + '选区不一致。请记录桌面实际高亮了几项。';
}

function rgba(r,g,b,a) {
    return $.NSColor.colorWithCalibratedRedGreenBlueAlpha(r,g,b,a);
}
function box(root, frame, rounding, stroke, fill, width) {
    var v = $.NSBox.alloc.initWithFrame(frame);
    v.boxType = 4; // NSBoxCustom
    v.titlePosition = 0;
    v.borderType = 1;
    v.borderWidth = width;
    v.cornerRadius = rounding;
    v.borderColor = stroke;
    v.fillColor = fill;
    root.addSubview(v);
    return v;
}
// Pointer gestures are staged locally. A click toggles on release, and
// each segment uses the current Option state. One stroke is one undo step.
function collectModel(items, radius, onSegment) {
    var blocked='',picked=[], history=[], start=null, prev=null, before=null, dragged=false;
    function under(q) {
        var p=null,best=radius*radius;
        for(var i=0;i<items.length;i++){
            var m=items[i],dx=m.x-q.x,dy=m.y-q.y,d=dx*dx+dy*dy;
            if(d<=best){p=m;best=d;}
        }
        return p;
    }
    var removeTap=false;
    function remember(list){
        if(list.length===picked.length&&list.every(function(p,i){return p===picked[i];}))return;
        history.push(list);
        if(history.length>60)history.shift();
    }
    function clear(){
        if(start){remember(before);before=start=prev=null;}
        blocked='';
        if(!picked.length)return false;
        var old=picked;picked=[];
        old.forEach(function(p){p.hit=false;});
        remember(old);return true;
    }
    function down(q,erase) { start=prev=q; dragged=false;before=picked.slice();removeTap=!!erase; }
    function move(q,erase) {
        if (!start) return false;
        if (!dragged && touches(q,start,start,4)) return false;
        var continuing=dragged;
        dragged=true;
        var a=prev,b=q,dx=b.x-a.x,dy=b.y-a.y;
        if(onSegment && (a.x!==b.x || a.y!==b.y))onSegment(a,b);
        prev=q;
        if(erase){
            var removed=false;
            for(var j=0;j<items.length;j++){
                var it=items[j];
                if(it.hit&&touches(it,a,b,radius)){
                    it.hit=false;removed=true;
                }
            }
            if(removed)picked=picked.filter(function(p){return p.hit;});
            return removed;
        }
        var add=sweep(items,a,b,radius);
        if(!add.length)return false;
        // One mouse event may jump across several files. Respect the stroke order.
        add.sort(function(u,v){return (u.x-v.x)*dx+(u.y-v.y)*dy;});
        add=add.filter(function(p){
            // Releasing Option over an erased item must not immediately re-add it.
            if(continuing&&touches(p,a,a,radius)){p.hit=false;return false;}
            if((p.parents&&!p.id)||conflictsWithSelection(p,picked)){
                p.hit=false;blocked=p.id?'已选其中的项目，已跳过外层文件夹':'已跳过不可用的项目';return false;
            }
            return true;
        });
        picked=picked.concat(add);
        return add.length>0;
    }
    function up(q,erase,tapItem) {
        if (!start) return false;
        var changed=move(q,erase);
        if (!dragged) {
            var p=tapItem||under(start);
            if(p&&!p.hit&&(erase||removeTap))p=null;
            if(p&&!p.hit&&((p.parents&&!p.id)||conflictsWithSelection(p,picked))){
                blocked=p.id?'已选其中的项目，双击可继续进入':'此项目不可用';p=null;
            }
            if (p) {
                if(p.hit) picked.splice(picked.indexOf(p),1);
                else picked.push(p);
                p.hit=!p.hit;
                changed=true;
            }
        }
        remember(before);
        before=start=prev=null;
        return changed;
    }
    function undo() {
        if(start||!history.length)return false;
        picked.forEach(function(p){p.hit=false;});picked=history.pop();
        items.forEach(function(p){p.hit=false;});
        picked.forEach(function(p){p.hit=true;});
        return true;
    }
    return {down:down,move:move,up:up,undo:undo,under:under,clear:clear,
        eraseHere:function(){return !!(start&&dragged&&move(prev,true));},
        cancelTap:function(){if(!dragged)before=start=prev=null;},
        setPage:function(page){items=page.items;radius=page.radius;},
        notice:function(){var s=blocked;blocked='';return s;},
        selected:function(){return picked.slice();},active:function(){return !!start;}};
}
// Reflect the wire and the plates, never reflect file contents or text.
// Hysteresis keeps the cursor from flipping repeatedly near an edge.
function orientation(x,y,w,h,old) {
    var a=w-x<63 || ((old&1) && w-x<94);
    var b=h-y<65 || ((old&2) && h-y<96);
    return (a?1:0)+(b?2:0);
}
function area(x,y,w,h){return $.NSMakeRect(x,y,w,h);}
function at(x,y){return $.NSMakePoint(x,y);}
function container(parent,frame) {
    var view=$.NSView.alloc.initWithFrame(frame);
    parent.addSubview(view);
    return view;
}
function label(parent,frame,size,weight) {
    var t=$.NSTextField.alloc.initWithFrame(frame);
    t.editable=false;t.selectable=false;t.bordered=false;t.drawsBackground=false;
    // AppKit swaps the numeric values for center and right on x86_64 (including Rosetta).
    t.alignment=$.NSTextAlignmentCenter;t.textColor=$.NSColor.whiteColor;
    t.font=weight?$.NSFont.boldSystemFontOfSize(size):$.NSFont.systemFontOfSize(size);
    parent.addSubview(t);return t;
}
function picture(parent,frame,icon) {
    var view=$.NSImageView.alloc.initWithFrame(frame);
    view.imageScaling=icon?3:1;
    parent.addSubview(view);return view;
}
function artCache(){
    var cache=Object.create(null);
    return function(key){
        if (!cache[key]) {
            if(!PNG[key])throw Error('图层缺失 '+key);
            var bytes=$.NSData.alloc.initWithBase64EncodedStringOptions($(PNG[key]),0);
            var img=$.NSImage.alloc.initWithData(bytes);
            if(!img || img.isNil())throw Error('无法读取图层 '+key);
            cache[key]=img;
        }
        return cache[key];
    };
}
// JXA can bridge JavaScript null to an NSNull object, not an Objective-C nil.
// Never send dictionary selectors to a placeholder or a failed lookup.
function fileAttributes(fm,path){
    var meta=fm.attributesOfItemAtPathError(path,Ref());
    if(!meta||meta.isNil())return null;
    if(typeof meta.respondsToSelector==='function' &&
        !meta.respondsToSelector($.NSSelectorFromString($('objectForKey:'))))return null;
    return meta;
}
function fileArt(p,photos) {
    if(!photos&&p.path&&p.path.charAt(0)==='/')
        return {img:$.NSWorkspace.sharedWorkspace.iconForFile($(p.path)),photo:false};
    var url=$.NSURL.URLWithString($(p.url));
    // Optional, conservative local photo preview. Skip symlinks and large files.
    if (photos && /\.(jpe?g|png)$/i.test(p.url)) {
        try {
            var meta=fileAttributes($.NSFileManager.defaultManager,url.path);
            if(!meta)throw Error("没有缩略图元数据");
            var bytes=Number(ObjC.unwrap(meta.objectForKey($('NSFileSize'))));
            if (bytes>0 && bytes<=4*1024*1024 && ObjC.unwrap(meta.objectForKey($('NSFileType')))==='NSFileTypeRegular') {
                var img=$.NSImage.alloc.initWithContentsOfURL(url);
                if(img && !img.isNil() && img.size.width>0 && img.size.width<=5200 && img.size.height<=5200 && img.isValid)
                    return {img:img,photo:true};
            }
        } catch(ignored) {}
    }
    return {img:$.NSWorkspace.sharedWorkspace.iconForFile(url.path),photo:false};
}
// The hot path never opens the original photo. Resolve at most one settled
// thumbnail; keep a small session cache, not a list of decoded originals.
function previewQueue(photos){
    var icons=Object.create(null),recent=[],pending=null;
    function get(p){
        pending=null;
        if(!p)return null;
        for(var i=0;i<recent.length;i++)if(recent[i].item===p)return recent[i].art;
        var isImage=photos&&/\.(jpe?g|png)$/i.test(p.url||'');
        if(isImage)pending=p;
        if(!p.url)return fileArt(p,false);
        var match=/\.([A-Za-z0-9]{1,10})$/.exec(p.url);
        var type=p.folder?'public.folder':match?match[1].toLowerCase():'';
        if(type&&icons[type])return icons[type];
        if(type){
            try{
                var img=$.NSWorkspace.sharedWorkspace.iconForFileType($(type));
                if(img&&!img.isNil())return icons[type]={img:img,photo:false};
            }catch(oldSystem){}
        }
        if(!p.quickIcon)p.quickIcon=fileArt(p,false);
        return p.quickIcon;
    }
    function settle(){
        if(!pending)return null;
        var item=pending;pending=null;
        try{
            var source=fileArt(item,true);
            if(!source.photo)return null;
            var size=source.img.size,scale=96/Math.max(size.width,size.height);
            var w=Math.max(1,Math.round(size.width*scale)),h=Math.max(1,Math.round(size.height*scale));
            var small=$.NSImage.alloc.initWithSize($.NSMakeSize(w,h));
            small.lockFocus;
            try{source.img.drawInRectFromRectOperationFraction(area(0,0,w,h),area(0,0,size.width,size.height),2,1);}
            finally{small.unlockFocus;}
            var result={img:small,photo:true};
            recent.push({item:item,art:result});if(recent.length>12)recent.shift();
            return result;
        }catch(noThumbnail){return null;}
    }
    return {get:get,settle:settle,waiting:function(){return !!pending;}};
}
function pointer(root,art,photos) {
    var previews=compatibility?{get:function(it){return it?{img:art(it.folder?'safeFolder':'safeFile'),photo:false}:null;},waiting:function(){return false;}}:previewQueue(photos);
    var group=container(root,area(0,0,88,88));
    group.wantsLayer=true;
    group.hidden=true;
    var outer=picture(group,area(0,0,88,88)),plates=[];
    for(var n=2;n>=0;n--) plates[n]=picture(group,area(0,0,88,88));
    var file=picture(group,area(0,0,36,36),true);
    var inner=picture(group,area(0,0,88,88));
    var badge=container(group,area(0,0,24,21));
    var bubble=picture(badge,area(0,0,24,21));
    var digits=label(badge,area(0,2,24,17),12,true);
    var minus=container(group,area(0,0,21,21));
    picture(minus,area(0,0,21,21)).image=art('subtract');
    minus.hidden=true;
    var m=-1,top=null,count=0,opened=0,geo=null,base=null,sx=1,sy=1;
    function layout() {
        sx=m&1?-1:1;sy=m&2?-1:1;
        var ox=sx<0?72:16,oy=sy<0?72:16;
        outer.image=art('outer'+m);inner.image=art('inner'+m);
        minus.setFrameOrigin(at(ox+sx*26-10,88-oy-sy*3-10));
        for(var j=0;j<3;j++){
            plates[j].hidden=count<=j;
            if (count>j)plates[j].image=art('paper'+j+'_'+m);
        }
        file.hidden=badge.hidden=!count;
        if(!count)return;
        var bw=count>99?34:(count>9?27:21);
        badge.setFrame(area(ox+sx*50-bw/2,88-oy-sy*53-10.5,bw,21));
        bubble.setFrame(area(0,0,bw,21));
        bubble.image=art('count'+bw);
        digits.setFrame(area(0,2,bw,17));
        digits.stringValue=$(count>999?'999+':String(count));
        // Align all artwork to the same 52 × 40 paper. The front wire overlays the artwork.
        var w=geo.photo?47:36,h=geo.photo?35:36;
        base={x:ox+sx*25-w/2,y:88-oy-sy*35-h/2};
        file.setFrame(area(base.x,base.y,w,h));
        file.image=geo.img;
    }
    function setStack(items,now) {
        var latest=items[items.length-1]||null;
        if(latest===top&&items.length===count)return;
        // A new top during subtraction is already in the stack. Never slide it in.
        if(items.length<=count||latest!==top){
            plates[0].setFrameOrigin(at(0,0));opened=0;
        }
        if(latest!==top){
            geo=previews.get(latest);
            opened=latest&&items.length>count?now:0;
            top=latest;
        }
        count=items.length;
        if(m>=0)layout();
    }
    function settle(){
        if(!previews.waiting())return false;
        var ready=previews.settle();
        if(!ready)return false;
        geo=ready;if(m>=0)layout();return true;
    }
    function place(x,y,w,h) {
        var next=orientation(x,y,w,h,Math.max(m,0));
        if(m!==next){m=next;layout();}
        group.setFrameOrigin(at(Math.round(x-(m&1?68:20)),Math.round(h-y-(m&2?16:72))));
        if(!showing){group.hidden=false;showing=true;}
    }
    function animate(t){
        if(!count || !opened || !base)return false;
        var u=Math.min(1,(t-opened)/185);
        var dx=sx*(11*Math.pow(1-u,3)-.85*Math.sin(Math.PI*u));
        var dy=-sy*3*Math.pow(1-u,3);
        plates[0].setFrameOrigin(at(dx,dy));file.setFrameOrigin(at(base.x+dx,base.y+dy));
        if(u>=1) opened=0;
        return true;
    }
    var showing=false,minusVisible=false;
    return {place:place,setStack:setStack,animate:animate,settle:settle,
        erasing:function(on){if(on!==minusVisible){minus.hidden=!on;minusVisible=on;}},
        preview:function(){return geo;},hide:function(){if(showing){group.hidden=true;showing=false;}}};
}
// Selection sees every unfiltered point. The display has its own short,
// distance-limited history, so slow movements and high-rate mice look alike.
function inkHistory(limit){
    var samples=[];
    function start(){samples=[];}
    function append(a,b) {
        var dx=b.x-a.x,dy=b.y-a.y,d=Math.sqrt(dx*dx+dy*dy);
        if(!d)return;
        if(!samples.length)samples.push({x:a.x,y:a.y,s:0});
        var end=samples[samples.length-1].s+d;
        samples.push({x:b.x,y:b.y,s:end});
        while(samples.length>2 && samples[1].s<=end-limit)samples.shift();
        if(samples.length>640)samples.splice(0,samples.length-640);
    }
    function trace(){
        if(samples.length<2)return [];
        var end=samples[samples.length-1].s, first=Math.max(samples[0].s,end-limit);
        var n=Math.max(1,Math.ceil((end-first)/4)),k=1,pts=[];
        for(var i=0;i<=n;i++){
            var s=i===n?end:first+(end-first)*i/n;
            while(k<samples.length-1 && samples[k].s<s)k++;
            var a=samples[k-1],b=samples[k],u=(s-a.s)/(b.s-a.s);
            pts.push({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
        }
        // Round subpixel wobble, preserve both endpoints and hard turns.
        return pts.map(function(p,i){
            if(!i||i===n)return p;
            var a=pts[i-1],b=pts[i+1],x=(a.x+b.x-2*p.x)*.25,y=(a.y+b.y-2*p.y)*.25;
            return x*x+y*y<=1?{x:p.x+x,y:p.y+y}:p;
        });
    }
    return {start:start,append:append,trace:trace};
}
// Brightness is anchored to distance from the live pointer.
// The 19 pt ramp at the bend keeps the hotspot distinct from the afterimage.
function beamProfile(d,length) {
    function soft(x){ x=Math.min(1,Math.max(0,x));return x*x*(3-2*x); }
    var peak=Math.min(19,length*.28);
    if(d<=0||d>=length)return 0;
    var weight=d<peak?soft(d/peak):soft((length-d)/(length-peak));
    return weight*weight*soft(length/32);
}
// Geometry for the glow is independent of file hit testing. Emit 12 pt
// spans on straight runs, with shorter pieces at curves and the fade-in.
function beamPieces(pts,near,r,emit) {
    var n=pts.length-1,arc=[0],length=0,j,k=1;
    if(n<1)return;
    for(j=n-1;j>=0;j--){
        length+=Math.hypot(pts[j+1].x-pts[j].x,pts[j+1].y-pts[j].y);
        arc.push(length);
    }
    function point(d){
        while(k<n && arc[k]<d)k++;
        var a=pts[n-k+1],b=pts[n-k],u=(d-arc[k-1])/Math.max(.00001,arc[k]-arc[k-1]);
        return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};
    }
    var points=[];
    for(j=0;j<=length;j+=3)points.push(point(j));
    for(j=0;j<points.length-1;){
        var stride=j<7?1:Math.min(4,points.length-1-j);
        if(stride===3)stride=2;
        var a=points[j],b;
        while(stride>1){
            b=points[j+stride];
            var mid=points[j+stride/2];
            if(Math.abs(2*mid.x-a.x-b.x)+Math.abs(2*mid.y-a.y-b.y)<.85)break;
            stride/=2;
        }
        b=points[j+stride];
        var d=(j+stride*.5)*3,x=(a.x+b.x)*.5,y=(a.y+b.y)*.5;
        var opacity=beamProfile(d,length);
        j+=stride;
        if(opacity<.004)continue;
        for(var m=0;m<near.length;m++){
            var gap=Math.max(Math.abs(x-near[m].x),Math.abs(y-near[m].y))-r;
            opacity*=Math.min(1,Math.max(0,(gap+4)/15));
        }
        if(opacity<.004)continue;
        var dirs=stride*12;
        var idx=(Math.round(Math.atan2(b.y-a.y,b.x-a.x)*dirs/Math.PI)+dirs)%dirs;
        emit(x,y,(stride===4?0:stride===2?48:72)+idx,opacity);
    }
}
function sweepTrail(root,left,top,w,h,icons,radius) {
    var side=320,history=inkHistory(288),release=null,lastPaint=null,faded=false;
    var layer=picture(root,area(0,0,side,side)),dirty=false,active=false;
    layer.wantsLayer=true;
    var atlas=artCache()('beam'),src=[],swap=0,buffers=[];
    atlas.size=$.NSMakeSize(480,280);
    for(var i=0;i<84;i++)src.push(area(i%12*40,240-Math.floor(i/12)*40,40,40));
    for(i=0;i<2;i++)buffers.push($.NSImage.alloc.initWithSize($.NSMakeSize(side,side)));
    layer.hidden=true;
    function reset(){
        history.start();dirty=active=false;release=lastPaint=null;layer.hidden=true;
    }
    function segment(a,b){
        if(a.x===b.x&&a.y===b.y)return;
        history.append(a,b);dirty=active=true;
    }
    function paint(){
        var pts=history.trace(),n=pts.length-1;
        if(n<1)return;
        var x0=pts[n].x,y0=pts[n].y;
        for(var j=0;j<n;j++){x0=Math.min(x0,pts[j].x);y0=Math.min(y0,pts[j].y);}
        x0=Math.floor(x0)-16;y0=Math.floor(y0)-16;
        var near=[],r=radius+3,canvas=buffers[swap];
        swap=1-swap;
        for(var z=0;z<icons.length;z++){
            var p=icons[z];
            if(p.hit && p.x>x0-r && p.y>y0-r && p.x<x0+side+r && p.y<y0+side+r)near.push(p);
        }
        canvas.lockFocus;
        try{
            $.NSRectFillUsingOperation(area(0,0,side,side),0);
            beamPieces(pts,near,r,function(x,y,index,a){
                atlas.drawInRectFromRectOperationFraction(area(x-x0-20,side-y+y0-20,40,40),src[index],2,a);
            });
            for(var i=0;i<near.length;i++){
                var icon=near[i];
                $.NSRectFillUsingOperation(area(icon.x-x0-r,side-icon.y+y0-r,2*r,2*r),0);
            }
        } finally {canvas.unlockFocus;}
        layer.setFrameOrigin(at(x0-left,h+top-y0-side));
        layer.image=canvas;
        if(lastPaint===null||faded){layer.hidden=false;layer.alphaValue=1;faded=false;}
    }
    function finish(now){if(active)release=now;}
    function draw(now){
        if(!active)return false;
        if(dirty){paint();dirty=false;lastPaint=now;return true;}
        var start=release===null?lastPaint+55:Math.min(release,lastPaint+55);
        var t=Math.max(0,Math.min(1,(now-start)/240));
        if(!t)return false;
        if(t===1)reset();
        else {layer.alphaValue=1-t*t*(3-2*t);faded=true;}
        return true;
    }
    return {segment:segment,begin:reset,finish:finish,draw:draw,
        setPage:function(page){reset();icons=page.items;radius=page.radius;}};
}
// Mark the icon itself. Finder owns the underlying single- or multi-line name.
function markerColors() {
    var accent;
    try {accent=$.NSColor.controlAccentColor;} catch(e){}
    if(!accent)accent=rgba(.08,.41,.91,1);
    return {edge:accent,white:rgba(1,1,1,.98),clear:rgba(1,1,1,0)};
}
function selectionMarker(parent,x,y,side,art,colors) {
    // White keyline for dark images, accent ring for bright ones.
    var size=Math.min(22,Math.max(15,Math.round(side*.35)));
    var inset=Math.round(size*.23),pad=size-inset;
    var corner=Math.min(13,Math.round(side*.17)),line=Math.min(3,Math.max(2,side*.042));
    var view=container(parent,area(x,y,side+inset,side+inset));
    box(view,area(0,0,side,side),corner,colors.white,colors.clear,1.2);
    var tint=box(view,area(1,1,side-2,side-2),corner-1,colors.clear,colors.edge,0);
    tint.alphaValue=.17;
    box(view,area(1,1,side-2,side-2),corner-1,colors.edge,colors.clear,line);
    var badge=area(side-pad,side-pad,size,size);
    box(view,badge,size/2,colors.white,colors.edge,1.6);
    picture(view,badge).image=art('tick');
    return view;
}
// The visual trail and pointer use one live sample per frame, even when
// AppKit coalesces drag events. The selection model still consumes each event.
function visualDrag(trail){
    var prev=null,moved=false;
    function down(q){trail.begin();prev=q;moved=false;}
    function sample(q){
        if(!prev||(!moved&&touches(q,prev,prev,4)))return;
        if(prev.x===q.x&&prev.y===q.y)return;
        trail.segment(prev,q);moved=true;prev=q;
    }
    function up(q,t){
        if(!prev)return;
        sample(q);trail.finish(t);prev=null;
    }
    return {down:down,sample:sample,up:up};
}
function frameClock(hz){
    var period=1000/Math.max(60,Math.min(120,Number(hz)||60)),due=0;
    return {
        wait:function(t){return Math.max(0,Math.min(period,due-t))/1000;},
        ready:function(t){
            if(t<due)return false;
            if(!due || t>=due+period)due=t+period;
            else due+=period;
            return true;
        }
    };
}
// File operations are confined to a confirmed Finder selection. Keep the
// transaction engine independent of AppKit so it can be exercised on fixtures.
function fileName(p){return p.slice(p.lastIndexOf('/')+1);}
function parentOf(p){return p.slice(0,p.lastIndexOf('/'))||'/';}
function joinChild(dir,name){return (dir==='/'?'':dir)+'/'+name;}
function validFolder(s){
    s=s.trim();
    if(!s||s.charAt(0)==='.'||/[\x00-\x1f\x7f\/:]/.test(s)||s.length>240)
        throw Error('请用不含斜杠、冒号、换行的文件夹名称，开头不能是点。');
    return s;
}
function sameEntry(fs,path,id){
    var current=fs.stat(path);
    if(!current||!id||current.id!==id)throw Error('无法核对「'+fileName(path)+'」的位置或访问权限。');
    return current;
}
function vacant(fs,path){
    if(fs.stat(path))throw Error('已存在「'+fileName(path)+'」，不会覆盖。');
}
// A session owns one collection. Each location has its own visible hit targets.
function isBelow(path,dir){return path.indexOf(dir+'/')===0;}
function conflictsWithSelection(p,picked){
    if(!p.path)return false;
    return picked.some(function(t){
        return t.path && (isBelow(p.path,t.path)||isBelow(t.path,p.path));
    });
}
function checkParents(fs,parents){
    var records=null;
    if(compatibility&&parents&&parents.length>1&&fs.scan){
        records=parents.map(function(a){return {path:a.path};});
        fs.scan(records);
    }
    (parents||[]).forEach(function(a,index){
        var entry=records?records[index].scanResult:sameEntry(fs,a.path,a.id);
        if(!entry||!a.id||entry.id!==a.id)throw Error('无法核对来源文件夹。');
        if(!entry.dir||!entry.safe||fs.package(a.path))throw Error('来源文件夹已变化，请重新选择。');
    });
}
function displayPath(item){
    var name=item.parents&&item.parents.length?item.path.slice(parentOf(item.parents[0].path).length+1):fileName(item.path);
    return name.replace(/[\r\n\t]/g,' ');
}
function diskChildren(fs,folder){
    var parents=(folder.parents||[]).concat([{path:folder.path,id:folder.id,x:folder.x,y:folder.y,url:folder.url}]);
    checkParents(fs,parents);
    var list=fs.children(folder.path);
    return list.filter(function(it){
        return parentOf(it.path)===folder.path && fileName(it.path).charAt(0)!=='.';
    }).sort(function(a,b){return fileName(a.path).localeCompare(fileName(b.path));})
    .map(function(it){return {path:it.path,url:it.url,parents:parents,hit:false};});
}
function folderBrowser(fs,desktop,w,h,left,top){
    var stack=[],cols=Math.max(1,Math.min(6,Math.floor((w-100)/112)));
    var rows=Math.max(1,Math.min(4,Math.floor((h-220)/108))),capacity=cols*rows;
    var width=cols*112+40,height=rows*108+116;
    var x=Math.round((w-width)/2),y=Math.round((h-height)/2);
    function current(){return stack[stack.length-1];}
    function page(){
        var slot=current();
        if(!slot)return desktop;
        checkParents(fs,(slot.folder.parents||[]).concat([slot.folder]));
        var total=slot.entries.length,pages=Math.max(1,Math.ceil(total/capacity)),start=slot.index*capacity;
        var items=slot.entries.slice(start,start+capacity);
        if(fs.scan)fs.scan(items.filter(function(it){return it.id===undefined;}));
        items.forEach(function(item,i){
            // Establish identity on first display. Never refresh an old selection's identity.
            if(item.id===undefined){
                try{
                    var meta=fs.scan?item.scanResult:fs.stat(item.path);delete item.scanResult;
                    item.id=meta&&meta.safe?meta.id:null;
                    item.folder=!!(item.id&&meta.dir&&!fs.package(item.path));
                    if(!item.id)item.issue='链接或不可读项目';
                    else if(meta.dir&&!item.folder)item.issue='应用包不能作为普通文件夹进入';
                }catch(e){item.id=null;item.folder=false;item.issue='无法确认子项目类型';}
            }
            item.x=left+x+76+112*(i%cols);
            item.y=top+y+98+108*Math.floor(i/cols);
        });
        return {items:items,radius:28,folder:slot.folder,page:slot.index+1,pages:pages,
            total:total,x:x,y:y,w:width,h:height,left:left,top:top};
    }
    function open(item){
        if(!item.folder||item.hit)throw Error('请先单击取消选中文件夹，再双击进入。');
        if(!item.entries)item.entries=diskChildren(fs,item);
        stack.push({folder:item,entries:item.entries,index:0});
        try{return page();}catch(e){stack.pop();throw e;}
    }
    function navigate(way){
        var slot=current();if(!slot)return desktop;
        if(way==='back'){
            stack.pop();
            try{return page();}catch(e){stack.length=0;return desktop;}
        }
        var old=slot.index;
        slot.index=Math.max(0,Math.min(Math.ceil(slot.entries.length/capacity)-1,old+(way==='next'?1:-1)));
        try{return page();}catch(e){slot.index=old;throw e;}
    }
    function button(q){
        if(!current())return '';
        var dx=q.x-left-x,dy=q.y-top-y;
        if(dx<0||dx>width||dy<0||dy>height)return 'back';
        if(dx<102&&dy<54)return 'back';
        if(dy>height-46){
            var n=current().index;
            if(dx<100&&n>0)return 'prev';
            if(dx>width-100&&(n+1)*capacity<current().entries.length)return 'next';
        }
        return '';
    }
    function checkpoint(){
        var prior=stack.map(function(slot){return {folder:slot.folder,entries:slot.entries,index:slot.index};});
        return function(){stack=prior;};
    }
    return {open:open,navigate:navigate,button:button,page:page,checkpoint:checkpoint};
}
function folderSurface(host,page,w,h){
    // Attach only after the whole view is ready. A failed render must
    // leave the previous directory and selection usable.
    var dirArt=artCache();
    function fallbackIcon(it){return dirArt(it.folder?'safeFolder':'safeFile');}
    var sheet=$.NSView.alloc.initWithFrame(area(0,0,w,h));
    box(sheet,area(0,0,w,h),0,rgba(0,0,0,0),rgba(.03,.05,.09,.13),0);
    var panel=container(sheet,area(page.x,h-page.y-page.h,page.w,page.h)),W=page.w,H=page.h;
    box(panel,area(0,0,W,H),23,rgba(0,0,0,.11),rgba(1,1,1,1),1);
    function textAt(s,x,y,width,size,weight){
        var v=label(panel,area(x,H-y-21,width,21),size,weight);
        v.textColor=weight?rgba(.10,.11,.13,1):rgba(.26,.28,.31,1);
        v.cell.usesSingleLineMode=true;
        v.cell.lineBreakMode=5; // Truncate in the middle using actual glyph widths.
        v.stringValue=$(s);return v;
    }
    function nav(s,x,y){
        box(panel,area(x,H-y-28,76,28),14,rgba(1,1,1,0),rgba(.935,.942,.95,1),0);
        textAt(s,x,y+4,76,13,true);
    }
    nav('‹  返回',16,13);
    var title=textAt(fileName(page.folder.path),98,17,W-196,15,true);
    if(!compatibility)title.toolTip=$(displayPath(page.folder));
    textAt(page.total+' 项',W-90,18,72,12,false).alignment=$.NSTextAlignmentRight;
    box(panel,area(18,H-53,W-36,1),0,rgba(0,0,0,0),rgba(0,0,0,.08),0);
    if(!page.total)textAt('没有可见项目',20,H/2-8,W-40,14,false);
    page.items.forEach(function(it){
        var px=it.x-page.x-page.left,py=it.y-page.y-page.top;
        var icon=picture(panel,area(px-27,H-py-27,54,54),true);
        if(compatibility||!it.id||it.folder)icon.image=fallbackIcon(it);
        else {try{icon.image=fileArt(it,false).img;}catch(badIcon){icon.image=fallbackIcon(it);}}
        var name=fileName(it.path).replace(/[\r\n\t]/g,' ');
        var t=textAt(name,px-54,py+34,108,12,false);
        if(!compatibility)t.toolTip=$(name);
        if(!it.id){icon.alphaValue=.42;t.alphaValue=.5;}
    });
    if(page.page>1)nav('‹  上一页',16,H-39);
    if(page.page<page.pages)nav('下一页  ›',W-92,H-39);
    textAt(page.pages>1?page.page+' / '+page.pages+'   ·   ← → 翻页':'双击或按 F 进入   ·   Esc 返回',90,H-35,W-180,12,false);
    host.addSubview(sheet);return sheet;
}

function planBatch(fs,action,items,target){
    if(!items.length||['new','existing','trash'].indexOf(action)<0)throw Error('请选择桌面项目。');
    var first=items[0],base=parentOf(first.parents&&first.parents.length?first.parents[0].path:first.path),home=fs.stat(base);
    if(!home||!home.dir)throw Error('未能核对原目录。');
    var dir=null,guard=null;
    if(action==='new'){
        dir=joinChild(base,validFolder(target));vacant(fs,dir);
    }else if(action==='existing'){
        dir=fs.real(target);guard=fs.stat(dir);
        if(!guard||!guard.dir||guard.volume!==home.volume||guard.id===home.id||fs.package(dir))
            throw Error('请选择同一磁盘上的普通文件夹，不能选择桌面本身或应用包。');
    }
    var names=Object.create(null);
    var selectedPaths=Object.create(null);
    items.forEach(function(it){selectedPaths[it.path]=true;});
    var rows=items.map(function(i){
        var parents=i.parents||[],expected=base;
        parents.forEach(function(a){
            if(parentOf(a.path)!==expected||selectedPaths[a.path])
                throw Error('不能同时整理文件夹和其中的项目。');
            expected=a.path;
        });
        checkParents(fs,parents);
        var p=i.path,info=sameEntry(fs,p,i.id),name=fileName(p);
        var key=(name.normalize?name.normalize('NFC'):name).toLowerCase();
        if(names[key])throw Error('选区中有同名项目「'+name+'」，请分批整理。');
        if(parentOf(p)!==expected||info.volume!==home.volume||!info.safe||!name)
            throw Error('此批次包含特殊项目、重复项目或跨磁盘项目，已停止。');
        names[key]=true;
        if(guard&&guard.id===fs.stat(expected).id)throw Error('已有项目在目标文件夹内，请重新选择目标。');
        if(guard&&info.dir){
            var ancestor=dir;
            while(ancestor!=='/'){
                var parent=fs.stat(ancestor);
                if(!parent||parent.id===i.id)throw Error('不能把文件夹放入自身或其子目录。');
                ancestor=parentOf(ancestor);
            }
        }
        var dest=dir?joinChild(dir,name):null;
        if(guard)vacant(fs,dest);
        return {from:p,to:dest,id:info.id,parents:parents};
    });
    return {action:action,base:base,baseID:home.id,dir:dir,dirID:guard?guard.id:null,rows:rows};
}
function restoreBatch(fs,tx){
    // Preflight every outstanding item before undoing any. No guessing if a
    // name was reused. Remove our directory only with an atomic empty rmdir.
    sameEntry(fs,tx.base,tx.baseID);
    if(tx.dir&&tx.dirID)sameEntry(fs,tx.dir,tx.dirID);
    tx.done.forEach(function(row){
        checkParents(fs,row.parents);sameEntry(fs,row.to,row.id);vacant(fs,row.from);
    });
    while(tx.done.length){
        var row=tx.done[tx.done.length-1];
        sameEntry(fs,tx.base,tx.baseID);checkParents(fs,row.parents);sameEntry(fs,row.to,row.id);vacant(fs,row.from);
        fs.move(row.to,row.from);tx.done.pop();
    }
    var leftover=false;
    if(tx.created && tx.dirID){
        sameEntry(fs,tx.dir,tx.dirID);
        leftover=!fs.removeEmpty(tx.dir);
    }
    return leftover;
}
function commitBatch(fs,plan,journal){
    var tx={base:plan.base,baseID:plan.baseID,action:plan.action,dir:plan.dir,dirID:plan.dirID,done:[],created:false};
    sameEntry(fs,tx.base,tx.baseID);
    if(tx.action==='existing')sameEntry(fs,tx.dir,tx.dirID);
    plan.rows.forEach(function(row){checkParents(fs,row.parents);sameEntry(fs,row.from,row.id);if(row.to)vacant(fs,row.to);});
    if(tx.action==='new'){
        vacant(fs,tx.dir);fs.mkdir(tx.dir);tx.created=true;
        var made=fs.stat(tx.dir);
        if(!made||!made.dir)throw Error('无法核对新目录，未继续移动。');
        tx.dirID=made.id;
    }
    try{
        plan.rows.forEach(function(row){
            sameEntry(fs,tx.base,tx.baseID);checkParents(fs,row.parents);sameEntry(fs,row.from,row.id);
            if(tx.action==='trash'){
                row.to=fs.trash(row.from);
                if(!row.to)throw Error('废纸篓未返回目标位置。请在访达中核对「'+fileName(row.from)+'」。');
            }else{
                sameEntry(fs,tx.dir,tx.dirID);vacant(fs,row.to);
                fs.move(row.from,row.to);
            }
            tx.done.push(row);
            if(tx.action!=='trash')sameEntry(fs,row.to,row.id);
        });
    }catch(e){
        try{restoreBatch(fs,tx);}
        catch(back){
            if(tx.done.length)journal.push(tx);
            throw Error(e.message+'\n还有 '+tx.done.length+' 项未能回退。请核对目标位置，再按 ⌘Z 重试。\n'+back.message);
        }
        throw Error(e.message+'\n已记录的移动已回退。');
    }
    journal.push(tx);return tx;
}
// stat uses lstat by default. Preserve the exact device and inode as strings.
// Never treat Finder's directory hint as permission to follow a link.
function parseStatRows(raw,n){
    var lines=raw.replace(/\r?\n$/,'').split(/\r?\n/);
    if(lines.length!==n)throw Error('系统返回的项目数量不一致');
    return lines.map(function(line){
        var m=/^(\d+):(\d+):([0-7]{5,7})$/.exec(line);
        if(!m)throw Error('无法确认文件类型');
        var type=parseInt(m[3],8)&61440;
        return {volume:m[1],id:m[1]+'-'+m[2],dir:type===16384,safe:type===16384||type===32768};
    });
}
function systemStat(paths){
    if(!paths.length)return [];
    if(paths.length>128||paths.some(function(p){return typeof p!=='string'||p.charAt(0)!=='/'||p.indexOf('\x00')>=0;}))
        throw Error('路径检查失败');
    var task=$.NSTask.alloc.init,pipe=$.NSPipe.pipe;
    task.launchPath=$('/usr/bin/stat');
    task.arguments=$(['-f','%Ud:%Ui:%Op'].concat(paths));
    task.standardOutput=pipe;task.standardError=$.NSFileHandle.fileHandleWithNullDevice;
    task.launch;
    var bytes=pipe.fileHandleForReading.readDataToEndOfFile;
    task.waitUntilExit;
    if(Number(task.terminationStatus)!==0)throw Error('无法读取项目，请检查桌面或目录访问权限');
    return parseStatRows(String(ObjC.unwrap($.NSString.alloc.initWithDataEncoding(bytes,4))),paths.length);
}
function macDisk(){
    var fm=$.NSFileManager.defaultManager;
    function path(url){
        var value=ObjC.unwrap(url.path);
        if(!value||String(value).charAt(0)!=='/')throw Error('无法解析访达路径');
        return String(value).replace(/\/+$/,'')||'/';
    }
    function nativeStat(p){
        var attrs=fileAttributes(fm,$(p));
        if(!attrs)return null;
        function number(key){
            var obj=attrs.objectForKey($(key)),v;
            try{v=String(ObjC.unwrap(obj.stringValue));}catch(ignore){}
            if(/^\d+$/.test(v))return v;
            var n=typeof obj==='number'?obj:ObjC.unwrap(obj);
            if(typeof n==='number'&&Number.isSafeInteger(n))return String(n);
            throw Error('无法核对文件编号');
        }
        var kind=String(ObjC.unwrap(attrs.objectForKey($('NSFileType'))));
        if(kind!=='NSFileTypeRegular'&&kind!=='NSFileTypeDirectory'&&kind!=='NSFileTypeSymbolicLink')
            throw Error('未知类型');
        var volume=number('NSFileSystemNumber'),node=number('NSFileSystemFileNumber');
        if(!/^\d+$/.test(volume)||!/^\d+$/.test(node))throw Error('读不到项目标识。');
        return {id:volume+'-'+node,volume:volume,dir:kind==='NSFileTypeDirectory',
            safe:kind==='NSFileTypeRegular'||kind==='NSFileTypeDirectory'};
    }
    function fail(err,what){
        var more='';
        try{more=String(ObjC.unwrap(err[0].localizedDescription));}catch(ignore){}
        throw Error(what+'。'+more);
    }
    function stat(p){
        if(compatibility){
            try{return systemStat([p])[0];}catch(noStat){return nativeStat(p);}
        }
        var native;
        try{native=nativeStat(p);}
        catch(e){return systemStat([p])[0];}
        if(native)return native;
        try{return systemStat([p])[0];}catch(missing){return null;}
    }
    // Restrict batching to the initial snapshot; move checks always re-read.
    function scan(entries){
        var need=[];
        entries.forEach(function(item){
            if(!item.path)return;
            try{
                var info=compatibility?null:nativeStat(item.path);
                if(info&&(!item.finderFolder||info.dir||!info.safe)){item.scanResult=info;return;}
            }catch(ignore){}
            need.push(item);
        });
        function batch(group){
            if(!group.length)return;
            try{
                var meta=systemStat(group.map(function(t){return t.path;}));
                group.forEach(function(it,i){it.scanResult=meta[i];});
            }catch(failure){
                if(compatibility){
                    var unknown=[];
                    group.forEach(function(it){
                        try{it.scanResult=nativeStat(it.path);}catch(bad){it.scanResult=null;}
                        if(!it.scanResult)unknown.push(it);
                    });
                    if(!unknown.length||group.length===1)return;
                    group=unknown;
                }
                if(group.length===1){group[0].scanResult=null;return;}
                var half=Math.floor(group.length/2);batch(group.slice(0,half));batch(group.slice(half));
            }
        }
        for(var i=0;i<need.length;i+=64)batch(need.slice(i,i+64));
    }
    return {stat:stat,scan:scan,
        children:function(folder){
            var err=Ref(),root=$.NSURL.fileURLWithPath($(folder));
            var entries,rows=[],j,url;
            // Always supply a concrete NSArray. An NSNull key list can throw
            // inside Foundation before a JavaScript catch is reached.
            if(!compatibility)try{
                entries=fm.contentsOfDirectoryAtURLIncludingPropertiesForKeysOptionsError(root,$.NSArray.alloc.init,4,err);
                if(!entries||entries.isNil())fail(err,'无法打开文件夹');
                for(j=0;j<Number(entries.count);j++){
                    url=entries.objectAtIndex(j);
                    rows.push({path:path(url),url:String(ObjC.unwrap(url.absoluteString))});
                }
                return rows;
            }catch(primary){}
            {
                err=Ref();rows=[];
                var names=fm.contentsOfDirectoryAtPathError($(folder),err);
                if(!names||names.isNil())fail(err,'无法读取文件夹，请检查回形针的目录访问权限');
                for(j=0;j<Number(names.count);j++){
                    var name=String(ObjC.unwrap(names.objectAtIndex(j)));
                    if(name.charAt(0)==='.'||name.indexOf('/')>=0)continue;
                    url=$.NSURL.fileURLWithPath($(joinChild(folder,name)));
                    var hidden=Ref();
                    if(!url.getResourceValueForKeyError(hidden,$.NSURLIsHiddenKey,Ref()))continue;
                    if(Number(ObjC.unwrap(hidden[0]))!==0)continue;
                    rows.push({path:path(url),url:String(ObjC.unwrap(url.absoluteString))});
                }
            }
            return rows;
        },
        path:function(p){
            try{return path($.NSURL.URLWithString($(p.url)));}
            catch(err){
                if(!/^file:\/\/(localhost)?\//.test(p.url))throw err;
                var local=decodeURIComponent(p.url.replace(/^file:\/\/(localhost)?/,'')).replace(/\/+$/,'');
                if(local.charAt(0)!=='/'||local.indexOf('\0')>=0||/\/\.\.?(\/|$)/.test(local))throw err;
                return local;
            }
        },
        real:function(p){return path($.NSURL.fileURLWithPath($(p)).URLByResolvingSymlinksInPath);},
        package:function(p){
            if(compatibility){
                try{
                    var check=Ref(),nu=$.NSURL.fileURLWithPath($(p));
                    if(nu.getResourceValueForKeyError(check,$.NSURLIsPackageKey,Ref())){
                        var bit=Number(ObjC.unwrap(check[0]));
                        if(bit===0||bit===1)return bit===1;
                    }
                }catch(unavailable){}
            }
            try{
                var flag=Number($.NSWorkspace.sharedWorkspace.isFilePackageAtPath($(p)));
                if(flag===0||flag===1)return flag===1;
            }catch(noWorkspace){}
            var value=Ref(),u=$.NSURL.fileURLWithPath($(p));
            if(u.getResourceValueForKeyError(value,$.NSURLIsPackageKey,Ref())){
                var pkg=Number(ObjC.unwrap(value[0]));
                if(pkg===0||pkg===1)return pkg===1;
            }
            throw Error('无法识别应用包');
        },
        mkdir:function(p){
            var err=Ref();
            if(!fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(p),false,$.NSDictionary.alloc.init,err))fail(err,'无法创建文件夹');
        },
        move:function(a,b){
            var err=Ref();
            if(!fm.moveItemAtPathToPathError($(a),$(b),err))fail(err,'无法移动「'+fileName(a)+'」');
        },
        trash:function(p){
            var err=Ref(),out=Ref();
            if(!fm.trashItemAtURLResultingItemURLError($.NSURL.fileURLWithPath($(p)),out,err))fail(err,'无法移到废纸篓');
            return out[0]&&!out[0].isNil()?path(out[0]):null;
        },
        removeEmpty:function(p){
            try{
                var task=$.NSTask.alloc.init;
                task.launchPath=$('/bin/rmdir');task.arguments=$([p]);
                task.standardError=$.NSFileHandle.fileHandleWithNullDevice;
                task.launch;task.waitUntilExit;
                return Number(task.terminationStatus)===0;
            }catch(e){return false;}
        }
    };
}
function alertBox(title,detail){
    var a=$.NSAlert.alloc.init;
    a.messageText=$(title);a.informativeText=$(detail);
    try{
        a.window.appearance=$.NSAppearance.appearanceNamed($('NSAppearanceNameAqua'));
        a.window.backgroundColor=$.NSColor.whiteColor;
    }catch(noAppearance){}
    return a;
}
function inform(title,detail){
    var a=alertBox(title,detail);a.addButtonWithTitle($('好'));a.runModal;
}
// A shared, five-row native list for all three confirmations.
// Use one layout for small and large batches; names never wrap into another row.
function reviewNames(a,items,field){
    var width=314,row=29,visible=5*row;
    var top=visible+10,total=top+(field?68:0);
    var panel=$.NSView.alloc.initWithFrame(area(0,0,width,total));
    var art=artCache(),icons=Object.create(null);
    function line(parent,rect,text,size,bold,alignment,secondary){
        var t=label(parent,rect,size,bold);
        t.alignment=alignment;
        t.textColor=secondary?$.NSColor.secondaryLabelColor:$.NSColor.labelColor;
        t.cell.usesSingleLineMode=true;
        t.cell.lineBreakMode=5; // NSLineBreakByTruncatingMiddle
        t.stringValue=$(text);
        return t;
    }
    function iconFor(it){
        var ext=/\.([a-zA-Z0-9]{1,12})$/.exec(fileName(it.path));
        var key=it.folder?'public.folder':ext?ext[1].toLowerCase():'public.data';
        if(icons[key])return icons[key];
        try{
            var im=$.NSWorkspace.sharedWorkspace.iconForFileType($(key));
            if(im&&!im.isNil())return icons[key]=im;
        }catch(ignored){}
        return icons[key]=art(it.folder?'safeFolder':'safeFile');
    }
    if(field){
        var badge=art('clippedFolder');
        badge.size=$.NSMakeSize(64,64);
        a.icon=badge;
        field.setFrame(area(0,top+39,width,29));
        field.bezelStyle=1; // NSTextFieldRoundedBezel
        field.font=$.NSFont.systemFontOfSize(13);
        field.placeholderString=$('文件夹名称');
        panel.addSubview(field);
        var dirs=items.filter(function(i){return !!i.folder;}).length;
        line(panel,area(0,top+9,132,17),'将移入 '+items.length+' 项',12,true,0,false);
        var detail=(items.length-dirs)+' 个文件 · '+dirs+' 个文件夹';
        if(dirs&&dirs<items.length)line(panel,area(132,top+9,width-132,17),detail,11,false,$.NSTextAlignmentRight,true);
    }
    box(panel,area(0,0,width,top),10,$.NSColor.labelColor.colorWithAlphaComponent(.07),
        $.NSColor.labelColor.colorWithAlphaComponent(.035),.5);
    var scroll=$.NSScrollView.alloc.initWithFrame(area(3,5,width-6,visible));
    scroll.borderType=0;scroll.drawsBackground=false;scroll.hasHorizontalScroller=false;
    scroll.hasVerticalScroller=items.length>5;scroll.autohidesScrollers=false;
    var height=Math.max(visible,row*items.length);
    var list=$.NSView.alloc.initWithFrame(area(0,0,width-24,height));
    items.forEach(function(it,index){
        var y=height-(index+1)*row;
        picture(list,area(7,y+5,19,19),true).image=iconFor(it);
        var path=displayPath(it),title=fileName(path);
        var folder=it.parents&&it.parents.length?fileName(parentOf(path)):'';
        var text=line(list,area(32,y+5,width-59-(folder?77:0),18),title,12,false,0,false);
        text.toolTip=$(path);
        if(folder)line(list,area(width-100,y+6,74,16),folder,11,false,$.NSTextAlignmentRight,true).toolTip=$(path);
    });
    scroll.documentView=list;panel.addSubview(scroll);
    a.accessoryView=panel;
    // NSView starts at the lower left. Scroll to the first collected item.
    list.scrollPoint(at(0,Math.max(0,height-visible)));
    return panel;
}
// A fixed-size, opaque confirmation surface. NSOpenPanel remains the system
// location picker. Only an explicit, matching button can approve a file operation.
var reviewReceiver=null;
function reviewDelegate(){
    if(!reviewReceiver){
        ObjC.registerSubclass({name:'PaperclipReviewReceiver049',superclass:'NSObject',methods:{
            'chooseReviewAction:':{types:['void',['id']],implementation:function(sender){
                var code=Number(sender.tag);
                $.NSApplication.sharedApplication.stopModalWithCode(code===1000||code===1001?code:-1001);
            }}
        }});
        reviewReceiver=$.PaperclipReviewReceiver049.alloc.init;
    }
    return reviewReceiver;
}
function whitePanel(title,subtitle,items,field,accept,destructive){
    var receiver=reviewDelegate(),app=$.NSApplication.sharedApplication;
    var W=394,H=406,win=$.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(area(0,0,W,H),1|(1<<15),2,false);
    win.releasedWhenClosed=false;
    try{
        win.appearance=$.NSAppearance.appearanceNamed($('NSAppearanceNameAqua'));
        win.title=$(title);win.titlebarAppearsTransparent=true;win.titleVisibility=1;
        win.backgroundColor=$.NSColor.whiteColor;win.opaque=true;win.hasShadow=true;
        win.movableByWindowBackground=true;
        var root=win.contentView,section={};
        var panel=reviewNames(section,items,field);
        var glyph=picture(root,area(24,H-85,56,56),true);
        glyph.image=field?section.icon:artCache()(destructive?'safeFile':'safeFolder');
        var head=label(root,area(92,H-61,W-116,24),16,true);
        head.alignment=0;head.textColor=rgba(.10,.11,.13,1);
        head.cell.usesSingleLineMode=true;head.cell.lineBreakMode=5;
        head.stringValue=$(title);head.toolTip=$(title);
        var sub=label(root,area(92,H-81,W-116,18),12,false);
        sub.alignment=0;sub.textColor=rgba(.37,.39,.43,1);
        sub.cell.usesSingleLineMode=true;sub.cell.lineBreakMode=5;
        sub.stringValue=$(!field&&!destructive?'确认后将移动 '+items.length+' 个项目':subtitle);sub.toolTip=$(subtitle);
        panel.setFrameOrigin(at(40,77));root.addSubview(panel);
        if(!field){
            var n=label(root,area(40,246,314,20),13,true);
            n.alignment=0;n.textColor=rgba(.13,.14,.16,1);
            n.stringValue=$((destructive?'将移到废纸篓的项目':'将移入的项目')+'  ·  '+items.length);
            var detail=label(root,area(40,277,314,32),12,false);
            detail.alignment=0;detail.textColor=rgba(.27,.29,.33,1);
            detail.stringValue=$(destructive?'请确认以下项目，可在本轮内撤销。':subtitle);
            detail.cell.lineBreakMode=5;detail.cell.usesSingleLineMode=true;
            detail.toolTip=$(destructive?'移到废纸篓':subtitle);
        }
        box(root,area(0,60,W,1),0,rgba(0,0,0,0),rgba(0,0,0,.07),0);
        function button(t,x,width,tag,key){
            var b=$.NSButton.alloc.initWithFrame(area(x,13,width,34));
            b.title=$(t);b.bezelStyle=1;b.tag=tag;b.target=receiver;b.action='chooseReviewAction:';
            if(key)b.keyEquivalent=$(key);
            root.addSubview(b);return b;
        }
        var cancel=button('取消',W-242,90,destructive?1000:1001,'\u001b');
        var primary=button(accept,W-150,124,destructive?1001:1000,destructive?'':'\r');
        if(destructive){
            try{primary.hasDestructiveAction=true;}catch(older){}
            win.initialFirstResponder=cancel;
        }else win.defaultButtonCell=primary.cell;
        if(field){win.initialFirstResponder=field;field.selectText(win);}
        win.center;
        return Number(app.runModalForWindow(win));
    }finally{win.orderOut(win);win.close;}
}
function reviewDialog(title,subtitle,items,field,accept,destructive){
    if(typeof ObjC.registerSubclass==='function'){
        try{return whitePanel(title,subtitle,items,field,accept,destructive);}
        catch(noPanel){stageLog('review-native-fallback');}
    }
    // If the custom window cannot be created, keep a native confirmation.
    var a=alertBox(title,subtitle);
    reviewNames(a,items,field);
    if(destructive)a.alertStyle=0;
    var first=a.addButtonWithTitle($(destructive?'取消':accept));
    var second=a.addButtonWithTitle($(destructive?accept:'取消'));
    (destructive?first:second).keyEquivalent=$('\u001b');
    if(field){a.window.initialFirstResponder=field;field.selectText(a.window);}
    return Number(a.runModal);
}
function askForBatch(fs,action,items){
    var n=items.length,folder=null;
    if(action==='new'){
        var field=$.NSTextField.alloc.initWithFrame(area(0,0,314,29));
        field.stringValue=$('未命名文件夹');
        if(reviewDialog('在桌面新建文件夹','输入名称并确认移入项目',items,field,'新建并移入',false)!==1000)return null;
        folder=String(ObjC.unwrap(field.stringValue));
    }else if(action==='existing'){
        var picker=$.NSOpenPanel.openPanel;
        picker.canChooseFiles=false;picker.canChooseDirectories=true;
        picker.allowsMultipleSelection=false;picker.canCreateDirectories=false;
        var start=items[0].parents&&items[0].parents.length?items[0].parents[0]:items[0];
        picker.directoryURL=$.NSURL.fileURLWithPath($(parentOf(start.path)));
        picker.prompt=$('选择文件夹');picker.message=$('为 '+n+' 个项目选择位置');
        if(Number(picker.runModal)!==1)return null;
        folder=fs.real(String(ObjC.unwrap(picker.URLs.objectAtIndex(0).path)));
        if(reviewDialog('移入「'+fileName(folder)+'」',folder,items,null,'移入',false)!==1000)return null;
    }else if(action==='trash'){
        if(reviewDialog('移到废纸篓','文件夹内的内容也会一起移入',items,null,'移到废纸篓',true)!==1001)return null;
    }else throw Error('未知的整理操作。');
    return planBatch(fs,action,items,folder);
}
function snapshot(fs,width,height,allowEmpty){
    var raw=readIcons();
    var data=parseRows(raw,width,height,allowEmpty);
    data.items.forEach(function(item){
        try{item.path=fs.path(item);}catch(e){item.issue='访达路径解析失败';}
    });
    if(fs.scan)fs.scan(data.items);
    data.items.forEach(function(item){
        try{
            if(!item.path)throw Error('访达路径解析失败');
            var info=fs.scan?item.scanResult:fs.stat(item.path);delete item.scanResult;
            item.id=info?info.id:null;
            item.folder=!!(info&&info.dir&&info.safe&&!fs.package(item.path));
            if(!info)item.issue='项目不可读，请检查桌面访问权限';
            else if(!info.safe)item.issue='不支持链接或特殊文件';
            else if(info.dir&&!item.folder)item.issue='应用包不能作为普通文件夹进入';
         }catch(e){item.id=null;item.folder=false;item.issue='无法确认项目类型或访问权限';}
    });
    return data;
}
function recheck(items,data){
    var index=Object.create(null);
    data.items.forEach(function(i){index[i.url]=i;});
    items.forEach(function(i){
        var root=i.parents&&i.parents.length?i.parents[0]:i;
        if(root!==i){
            var anchor=index[root.url];
            if(!anchor||!root.id||anchor.id!==root.id||root.path!==anchor.path||root.x!==anchor.x||root.y!==anchor.y)
                throw Error('来源文件夹或位置已变化，请重新选择。');
            return;
        }
        var f=index[i.url];
        if(!i.id||!f||f.id!==i.id||f.x!==i.x||f.y!==i.y||f.path!==i.path)
            throw Error('桌面项目或位置变化，已停止。请退出并重新启动后再选择。');
    });
}
function orbitCenter(x,y,w,h){
    return {x:Math.max(108,Math.min(w-70,x)),y:Math.max(112,Math.min(h-112,y))};
}
function orbitPoints(){
    return [[-39,-54],[-70,0],[-39,54]];
}
function orbitHit(dx,dy){
    var pts=orbitPoints();
    for(var i=0;i<3;i++)if(Math.hypot(dx-pts[i][0],dy-pts[i][1])<=25)return i+1;
    return 0;
}
// The desktop is sampled once, at full opacity. A separate translucent
// highlight sits ABOVE that result; it never reveals an unblurred label.
var lensTintOpacity=0.04;
function desktopLens(panel,rect,art,size){
    function solid(reason){
        box(panel,rect,size/2,rgba(1,1,1,0),rgba(.22,.25,.30,1),0);
        return '实色保护底 · '+reason;
    }
    try{
        if(compatibility)return solid('只读预览');
        if(Number($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency)===1)
            return solid('系统已减少透明度');
    }catch(oldSystem){}
    var blur;
    try{
        blur=$.NSVisualEffectView.alloc.initWithFrame(rect);
        if(!blur || (blur.isNil && blur.isNil()))throw Error('初始化失败');
        blur.blendingMode=0; // NSVisualEffectBlendingModeBehindWindow
        blur.material=5;     // NSVisualEffectMaterialMenu
        blur.state=1;        // NSVisualEffectStateActive
        blur.alphaValue=1;
        var mask=art('dropsMask');
        mask.size=$.NSMakeSize(size,size);
        blur.maskImage=mask;
        panel.addSubview(blur);
    }catch(noBlur){
        return solid('未能创建桌面模糊层');
    }
    box(panel,rect,size/2,rgba(1,1,1,0),rgba(1,1,1,lensTintOpacity),0);
    return '桌面模糊 · 菜单材质 · 独立浅色层 '+Math.round(lensTintOpacity*100)+'%';
}
function glassPlate(panel,rect,art,size){
    var kind=desktopLens(panel,rect,art,size);
    var surface=picture(panel,rect),l=picture(panel,rect),r=picture(panel,rect);
    surface.image=art('lensSurface');
    l.image=art('lensLeft');r.image=art('lensRight');
    var lastL=-1,lastR=-1,prev=-1;
    // Blend cached glints in local coordinates. No desktop capture or pixel
    // processing during mouse movement. Only update changed opacity steps.
    return {kind:kind,light:function(dx,dy){
        var near=Math.max(0,1-Math.hypot(dx,dy)/92);
        var tilt=Math.max(0,Math.min(1,.5+(dx+.32*dy)/74));
        var a=Math.round(near*(1-tilt)*32),b=Math.round(near*tilt*32);
        var base=Math.round(near*8);
        if(a===lastL && b===lastR && base===prev)return false;
        if(a!==lastL)l.alphaValue=a/32;
        if(b!==lastR)r.alphaValue=b/32;
        if(base!==prev)surface.alphaValue=.87+base/64;
        lastL=a;lastR=b;prev=base;
        return true;
    }};
}
// Balance each hide, including lost focus, dialogs, errors and early returns.
// Only collection owns a hidden system cursor. The menu uses the native arrow.
function cursorGuard(blank){
    var owned=false,hidden=false;
    function take(){
        if(owned)return;
        try{$.NSCursor.hide;hidden=true;}catch(noHide){blank.set;}
        owned=true;
    }
    function release(){
        if(!owned)return;
        if(hidden){$.NSCursor.unhide;hidden=false;}
        else $.NSCursor.arrowCursor.set;
        owned=false;
    }
    return {take:take,release:release,refresh:function(){if(owned&&!hidden)blank.set;}};
}
function actionOrbit(root,art,w,h){
    var points=orbitPoints(),targets=[],spot,thumb,count,hot=-1,panel,bubble,origin=null,pressed=-1;
    var lenses=[],tipLayer,prevX=-1,prevY=-1;
    function hover(x,y){
        if(prevX===x&&prevY===y)return false;
        prevX=x;prevY=y;
        var dx=x-origin.x,dy=y-origin.y;
        for(var j=0;j<points.length;j++)lenses[j].light(dx-points[j][0],dy-points[j][1]);
        var n=orbitHit(x-origin.x,y-origin.y);
        if(n===hot)return true;
        hot=n;spot.hidden=!hot;
        if(n){
            var p=points[n-1];
            spot.setFrameOrigin(at(87+p[0],87-p[1]));
            spot.fillColor=n===3?rgba(.96,.12,.16,.58):rgba(1,1,1,.105);
        }
        return true;
    }
    function show(x,y,items,geo){
        if(!panel){
            panel=container(root,area(0,0,224,224));
            // Use a dark host for the white glyphs. Let the effect views
            // inherit its appearance without touching Finder or dialogs.
            try{
                var dark=!compatibility&&$.NSAppearance.appearanceNamed($('NSAppearanceNameDarkAqua'));
                if(dark)panel.appearance=dark;
            }catch(noAppearance){}
            points.forEach(function(p){lenses.push(glassPlate(panel,area(87+p[0],87-p[1],50,50),art,50));});
            var modes=lenses.map(function(lens){return lens.kind;});
            console.log('圆钮材质 · '+(modes[0]===modes[1]&&modes[1]===modes[2]?modes[0]:modes.join(' / ')));
            spot=box(panel,area(0,0,50,50),25,rgba(1,1,1,0),rgba(1,1,1,.15),0);
            picture(panel,area(0,0,224,224)).image=art('dropsInk');
            picture(panel,area(72,72,80,80)).image=art('deck');
            thumb=picture(panel,area(86,92,52,38),true);
            bubble=box(panel,area(124,79,21,21),10.5,rgba(1,1,1,.91),rgba(.12,.12,.13,.94),1);
            count=label(panel,area(124,82,21,15),11,true);
            // Native tooltip targets stay above the menu artwork.
            tipLayer=container(root,area(0,0,224,224));
            // Separate AppKit tooltip owners. No floating tooltip view or custom delay.
            points.forEach(function(p,i){
                var owner=container(tipLayer,area(87+p[0],87-p[1],50,50));
                owner.toolTip=$((compatibility?'只读预览 · ':'')+['新建文件夹并移入','移入已有文件夹','移到废纸篓'][i]);
                targets.push(owner);
            });
        }
        origin=orbitCenter(x,y,w,h);
        panel.setFrameOrigin(at(origin.x-112,h-origin.y-112));
        tipLayer.setFrameOrigin(at(origin.x-112,h-origin.y-112));
        var badgeW=items.length<10?21:items.length<100?27:36;
        bubble.setFrame(area(124,79,badgeW,21));count.setFrame(area(124,82,badgeW,15));
        if(geo&&geo.img)thumb.image=geo.img;count.stringValue=$(items.length>999?'999+':String(items.length));
        visible(true);prevX=prevY=-1;pressed=hot=-1;hover(x,y);
    }
    function visible(yes){if(panel)panel.hidden=!yes;if(tipLayer)tipLayer.hidden=!yes;}
    function hide(){visible(false);origin=null;pressed=hot=-1;}
    function click(kind,x,y){
        hover(x,y);
        if(kind===1)pressed=hot;
        if(kind!==2)return null;
        var action=pressed===hot?['close','new','existing','trash'][hot]:'close';
        pressed=-1;return action;
    }
    return {show:show,hide:hide,visible:visible,hover:hover,click:click,active:function(){return !!origin;}};
}
// The AppKit event queue remains primary. If a foreground press has no
// queued event, check only Space while this collection window is key.
// No event tap, global monitor, text capture or background polling.
function spaceGate(){
    var held=false,fromProbe=false,downAt=-1,blocked=false,lastProbeUp=-10000,downSeen=false;
    var mods=(1<<20)|(1<<19)|(1<<18)|(1<<17);
    function reset(){downSeen=held=fromProbe=blocked=false;downAt=-1;lastProbeUp=-10000;}
    function event(kind,flags,repeat,now){
        if(kind===11){
            var handled=held||fromProbe||blocked||now-lastProbeUp<90;
            reset();
            return !handled&&!(flags&mods);
        }
        if(flags&mods){held=blocked=true;return false;}
        if(fromProbe||held&&repeat)return false;
        held=true;downAt=-1;
        return true;
    }
    function sample(pressed,flags,now){
        if(!pressed){
            if(fromProbe||held&&downSeen){lastProbeUp=now;held=false;}
            downSeen=false;
            fromProbe=false;downAt=-1;blocked=false;
            return false;
        }
        downSeen=true;if(flags&mods)blocked=true;
        if(held||blocked||fromProbe)return false;
        if(downAt<0){downAt=now;return false;}
        if(now-downAt<23)return false;
        fromProbe=true;
        return true;
    }
    return {event:event,sample:sample,reset:reset};
}
function activeSpace(app,win){
    if(!(app.isActive===true||app.isActive===1)||!(win.isKeyWindow===true||win.isKeyWindow===1))return null;
    var flags;
    try{flags=Number($.NSEvent.modifierFlags);}catch(missingFlags){}
    if(!isFinite(flags))flags=Number($.CGEventSourceFlagsState(0));
    if(!isFinite(flags))return null;
    var pressed=$.CGEventSourceKeyState(0,49);
    return {down:pressed===true||pressed===1,flags:flags};
}
function isRepeatKey(ev){
    try{var r=ev.isARepeat;return r===true||r===1;}catch(unknown){return false;}
}
function isSpaceEvent(ev){
    if(Number(ev.keyCode)===49)return true;
    try{
        var str=ev.charactersIgnoringModifiers;
        return (typeof str==='string'?str:ObjC.unwrap(str))===' ';
    }catch(unavailable){return false;}
}
// A move is acknowledged only after every item passed post-move verification.
// Screen-local coordinates below use a top-left origin, like the picker.
function destinationLayout(move,data,w,h,left,top){
    var target=null,W=Math.min(w-28,372),X=(w-W)/2,Y=20;
    data.items.some(function(item){
        if(!item.folder||item.id!==move.id||!move.id)return false;
        var x=item.x-left,y=item.y-top;
        if(x<0||y<0||x>w||y>h)return false;
        target={x:x,y:y};return true;
    });
    if(target&&target.y<126&&target.x>X-50&&target.x<X+W+50)Y=h-144;
    return {x:X,y:Y,w:W,visible:!!target,end:target||{x:X+34,y:Y+32}};
}
function flightPoint(from,to,t){
    t=Math.max(0,Math.min(1,t));
    var s=t*t*(3-2*t),bend=Math.min(82,Math.hypot(to.x-from.x,to.y-from.y)*.18);
    var dy=Math.min(from.y,to.y)<95?bend:-bend;
    return {x:from.x+(to.x-from.x)*s,y:from.y+(to.y-from.y)*s+dy*4*s*(1-s),
        size:68-46*s,opacity:Math.min(1,5*(1-s))};
}
function destinationTrail(root,move,data,w,h,left,top,art){
    var g=destinationLayout(move,data,w,h,left,top);
    var from=move.start||{x:w/2,y:h/2},to=g.end;
    var reduced=false;
    try{reduced=!!$.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion;}catch(unavailable){}
    var layer=container(root,area(0,0,w,h));
    var note=container(layer,area(g.x,h-g.y-64,g.w,64));
    box(note,area(0,0,g.w,64),16,rgba(0,0,0,.12),rgba(1,1,1,.99),.75);
    picture(note,area(14,12,40,40),true).image=art('safeFolder');
    function line(txt,y,size,bold,shade){
        var f=label(note,area(64,y,g.w-80,19),size,bold);
        f.alignment=0;f.textColor=rgba(shade,shade,shade,1);
        f.cell.usesSingleLineMode=true;f.cell.lineBreakMode=5;
        f.stringValue=$(txt);f.toolTip=$(move.path);
    }
    var clean=move.path.replace(/[\r\n\t]/g,' ');
    line('已将 '+move.count+' 项移入「'+fileName(clean)+'」',33,13,true,.1);
    line(clean.indexOf(move.base+'/')===0?'桌面 / '+clean.slice(move.base.length+1).split('/').join(' / '):clean,11,11,false,.37);
    var side=data.radius*2+14,ring;
    if(g.visible)ring=box(layer,area(to.x-side/2,h-to.y-side/2,side,side),13,rgba(.1,.53,1,1),rgba(.1,.53,1,.15),2);
    var deck,icon;
    if(!reduced){
        deck=picture(layer,area(0,0,68,68));deck.image=art('deck');
        icon=picture(layer,area(0,0,40,40),true);icon.image=move.preview||art('safeFile');
    }
    var born=Date.now(),done=false,landed=reduced,quiet=false;
    function hide(){if(!done){layer.hidden=true;done=true;}}
    function tick(now){
        if(done)return false;
        var age=Math.max(0,now-born);
        if(age>=4300){hide();return true;}
        if(!landed){
            var p=flightPoint(from,to,age/460),r=p.size/2;
            deck.setFrame(area(p.x-r,h-p.y-r,r*2,r*2));deck.alphaValue=p.opacity;
            icon.setFrame(area(p.x-r*.61,h-p.y-r*.48,r*1.22,r*.96));icon.alphaValue=p.opacity;
            if(age>=460){deck.hidden=icon.hidden=true;landed=true;}
        }
        if(ring&&!quiet&&!reduced)ring.alphaValue=age<460 ? .35 : Math.max(0,1-(age-460)/1150);
        if(age>=1610&&!quiet){if(ring)ring.hidden=true;quiet=true;return true;}
        if(!reduced&&age>3980){note.alphaValue=(4300-age)/320;return true;}
        return !reduced && (!landed || (ring && !quiet));
    }
    tick(born);
    return {tick:tick,hide:hide};
}
function overlay(app,screen,data,photos,session) {
    var frame=screen.visibleFrame, height=screen.frame.size.height;
    var win=$.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(frame,1|(1<<15),2,false);
    win.releasedWhenClosed=false;
    win.titlebarAppearsTransparent=true;win.titleVisibility=1;
    win.movable=false;win.hasShadow=false;win.opaque=false;
    win.backgroundColor=rgba(.055,.055,.055,.035);
    win.level=3;win.setFrameDisplay(frame,true);
    win.acceptsMouseMovedEvents=true;
    win.disableCursorRects;
    var root=win.contentView, w=win.frame.size.width,h=win.frame.size.height;
    var top=height-win.frame.origin.y-h,left=win.frame.origin.x;
    var folderHost=container(root,root.bounds),sheet=null;
    var browser=folderBrowser(session&&session.disk,data,w,h,left,top);
    var noop=function(){};
    var trail=compatibility?{begin:noop,segment:noop,finish:noop,setPage:noop,draw:noop}:sweepTrail(root,left,top,w,h,data.items,data.radius);
    var art=artCache(),model=collectModel(data.items,data.radius),drag=visualDrag(trail);
    var clear=rgba(1,1,1,.06);
    var radius=data.radius+4,side=2*radius;
    var hover=box(root,area(0,0,side,side),11,rgba(1,1,1,.52),clear,.9);
    hover.hidden=true;
    var markers=container(root,root.bounds),colors=markerColors();
    var width=Math.min(w-20,498),hud=container(root,area((w-width)/2,18,width,38));
    box(hud,area(0,0,width,38),19,rgba(1,1,1,.28),rgba(.115,.115,.122,.84),1);
    var hint=label(hud,area(12,10,width-24,18),13,false);
    // A field draws its text from its top inset. Fit a single intrinsic line,
    // then center that line in the 38 pt capsule rather than centering a tall field.
    try{
        hint.cell.usesSingleLineMode=true;hint.cell.lineBreakMode=5;
        hint.stringValue=$('回形针 Ag 09');
        var lineH=Math.ceil(Number(hint.intrinsicContentSize.height));
        if(lineH>=14&&lineH<=22)hint.setFrame(area(12,Math.floor((38-lineH)/2),width-24,lineH));
    }catch(noMetrics){}
    hint.stringValue=$('回形针 0.4.9 R2    ·    双击或 F 进文件夹    ·    空格整理    ·    右键结束');
    var arrival=null,originPoint=null;
    var clip=pointer(root,art,photos);
    var curImg=art('clear');curImg.size=$.NSMakeSize(4,4);
    var blank=$.NSCursor.alloc.initWithImageHotSpot(curImg,at(0,0));
    var lastX=-1,lastY=-1,hovering=null,inside=false,dirty=true,hintUntil=Date.now()+5600;
    var guard=cursorGuard(blank),orbit=actionOrbit(root,art,w,h);
    var pending=null,downItem=null,navPress='',doubleTarget=null,downPoint=null;
    var erasing=false,eraseTap=false,minusUntil=0,shownCount=0,hoverMinus=false;
    var gate=spaceGate(),probeOK=true,probeSeen=false,nativeSpaces=0,backupSpaces=0,openedMenus=0,highestCount=0,focusIssue=false;
    var wantOrbit=false,blankTwice=false,stillSince=0,menuError=false,waitBegan=0,lastBlank=null;
    function focus(){
        app.activateIgnoringOtherApps(true);
        win.makeKeyAndOrderFront(null);
        try{win.makeFirstResponder(win);}catch(ignored){}
    }
    function refreshMinus(t){
        clip.erasing(erasing||hoverMinus||t<minusUntil);
        dirty=true;
    }
    function setErase(on,now){
        if(erasing===on)return;
        erasing=on;if(on)stageLog('option-remove');if(!on)minusUntil=0;refreshMinus(now);
        if(on&&model.eraseHere())queued=true;
        if(!orbit.active()&&!navPress&&!doubleTarget)
            say(on?'减选    ·    按住鼠标划过已选项目    ·    松开 ⌥ 恢复收集':'继续收集    ·    已选 '+model.selected().length+' 项    ·    ⌘Z 撤销',now);
    }
    var lastFolderTap=null,diagnosticUntil=0,hoverFolder=null,hoverDue=0,pressAt=0;
    function eventMillis(ev){
        try{var t=Number(ev.timestamp);if(t>0&&isFinite(t))return Math.round(t*1000);}catch(e){}
        return 0;
    }
    var interval=500;
    try{interval=Math.max(500,Number($.NSEvent.doubleClickInterval)*1000||500);}catch(noTime){}
    function badgeTarget(q){
        // Match selectionMarker's exact dimensions, including its overhang.
        var edge=2*(data.radius+4),sz=Math.min(22,Math.max(15,Math.round(edge*.35)));
        var offset=edge/2+Math.round(sz*.23)-sz/2;
        for(var k=data.items.length-1;k>=0;k--){
            var item=data.items[k];
            if(item.hit&&Math.hypot(q.x-item.x-offset,q.y-item.y+offset)<=sz/2+3)return item;
        }
        return null;
    }
    function clickTarget(q){
        var badgeItem=badgeTarget(q);
        if(badgeItem)return badgeItem;
        var direct=model.under(q);
        if(direct)return direct;
        var target=null,best=Infinity,r=data.radius;
        for(var i=0;i<data.items.length;i++){
            var t=data.items[i],dx=Math.abs(q.x-t.x),dy=q.y-t.y;
            var d=dx*dx+dy*dy;
            if(d>=best)continue;
            if(dx<=r+6&&Math.abs(dy)<=r+6 ||
                dy>=r&&dy<=r+(data.folder?29:41)&&dx<=(data.folder?54:58)){
                best=d;target=t;
            }
        }
        return target;
    }
    function problem(message,now){
        console.log('📎 '+message);
        diagnosticUntil=now+3600;say(message.slice(0,35),now);
    }
    function finishClick(){
        if(!pending)return;
        var tap=pending,q={x:tap.p.x,y:tap.p.y};pending=null;model.down(q);
        if(model.up(q,false,tap.p)){queued=true;tap.committed=true;}
    }
    function changePage(action,now){
        lastFolderTap=null;hoverFolder=null;hoverDue=0;
        var stage='读取目录',rollback=browser.checkpoint(),nextSheet=null;
        try{
            stageLog('folder-read');
            var page=typeof action==='string'?browser.navigate(action):browser.open(action);
            if(page===data)return;
            stage='显示文件夹';stageLog('folder-render');
            if(page.folder)nextSheet=folderSurface(folderHost,page,w,h);
            rollback=null;diagnosticUntil=0;
            stageLog('folder-switch');
            if(sheet){sheet.removeFromSuperview;sheet=null;}
            data.items.forEach(function(p){
                if(p.marker){p.marker.removeFromSuperview;p.marker=null;p.shown=false;}
            });
            data=page;lastBlank=null;
            sheet=nextSheet;
            model.setPage(page);trail.setPage(page);
            radius=page.radius+4;side=2*radius;
            hover.setFrame(area(0,0,side,side));hover.hidden=true;hovering=null;
            lastX=lastY=-1;dirty=true;queued=false;
            reflect(now);
            if(page.folder){
                now=Date.now();
                console.log('目录 · 已进入第 '+(1+(page.folder.parents||[]).length)+' 层 · '+page.total+' 项');
                say('已选 '+model.selected().length+' 项    ·    继续划选    ·    空格整理    ·    Esc 返回',now);
            }
            win.displayIfNeeded;stageLog('folder-ready');
        }catch(err){
            if(rollback)rollback();
            problem(stage+' · '+String(err.message||err)+(err.line?' (行 '+err.line+')':''),Date.now());
        }
    }
    function enterTarget(item,reason,now){
        console.log('目录 · '+reason+' · '+(!item?'未命中':item.folder?'文件夹':item.id?'非普通目录':'未识别'));
        if(!item){problem('请将回形针顶端移到文件夹图标，再按 F',now);return;}
        if(item.hit){problem('已选中整个文件夹，先单击取消，等勾消失再进入',now);return;}
        if(!item.folder&&item.path&&(!item.id||item.finderFolder)&&session&&session.disk){
            // A missing Finder hint must not permanently disable an ordinary directory.
            try{
                var entry=session.disk.stat(item.path);
                if(entry&&entry.dir&&entry.safe&&(!item.id||item.id===entry.id)&&!session.disk.package(item.path)){
                    item.id=entry.id;item.folder=true;item.issue='';
                }
            }catch(unavailable){}
        }
        if(!item.folder){problem(item.issue||'该项目未识别为普通文件夹',now);return;}
        say('正在打开文件夹…',now);
        changePage(item,now);
    }
    function exitSelection(){
        var all=model.selected(),desk=all.filter(function(p){return !p.parents;});
        if(desk.length===all.length)return desk;
        hideCursorGroup();win.orderOut(null);
        var a=alertBox('结束跨文件夹收集？','访达桌面只会保留 '+desk.length+' 个桌面项目的选中状态。文件夹里的 '+(all.length-desk.length)+' 个选择将取消，文件不会移动。');
        a.addButtonWithTitle($('继续收集'));a.addButtonWithTitle($('退出'));
        if(Number(a.runModal)===1001)return desk;
        focus();
        last=Date.now();lostAt=0;queued=true;return null;
    }
    function gesture(kind,q,ev,now){
        if(kind===1){
            try{if(win.isKeyWindow===false||win.isKeyWindow===0)focus();}catch(noKeyInfo){}
            navPress=browser.button(q);downPoint=q;doubleTarget=null;eraseTap=erasing;
            var p=clickTarget(q),count=0;
            if(!compatibility&&p&&(p.folder||p.finderFolder)){try{count=Number(ev.clickCount);}catch(ignore){}}
            blankTwice=!!(lastBlank&&now-lastBlank.time<=interval&&touches(q,lastBlank.q,lastBlank.q,7)&&
                !navPress&&!p&&!erasing&&!pending&&model.selected().length);
            lastBlank=null;
            var stamp=compatibility?0:eventMillis(ev),tap=lastFolderTap;
            lastFolderTap=null;pressAt=stamp;
            var elapsed=tap&&stamp&&tap.stamp?stamp-tap.stamp:tap?now-tap.time:Infinity;
            var same=!!(p&&tap&&tap.p===p);
            var paired=same&&elapsed>=0&&(elapsed<=interval||count===2);
            // The top-right badge is a removal target, never a folder command.
            if(badgeTarget(q))paired=false;
            if(!erasing&&!navPress&&p&&(paired||(!tap&&count===2&&(p.folder||p.finderFolder)&&!p.hit&&!pending))){
                if(pending&&pending.p===p)pending=null;
                // AppKit timestamps describe the input even if the UI thread was late.
                // Revert only this tap's own single-click action. Any other input
                // breaks lastFolderTap, so unconnected prior selections stay intact.
                if(same&&tap.committed&&model.undo()){queued=true;reflect(now);queued=false;}
                downItem=null;doubleTarget=p;
                enterTarget(p,'双击',now);
                return;
            }

            finishClick();
            if(navPress)return;
            downItem=p;
            drag.down(q);model.down(q,erasing);previous=0;return;
        }
        if(navPress||doubleTarget){
            if(kind===2){
                var cmd=navPress;
                navPress='';doubleTarget=null;
                if(cmd&&browser.button(q)===cmd)changePage(cmd,now);
            }
            return;
        }
        if(kind===6){
            if(blankTwice&&!touches(q,downPoint,downPoint,4))blankTwice=false;
            if(downItem&&touches(q,downPoint,downPoint,downItem.folder?10:7))return;
            downItem=null;
            if(model.move(q,erasing))queued=true;
        }else if(kind===2){
            if(downItem&&model.active()&&touches(q,downPoint,downPoint,downItem.folder?10:7)){
                // The exact pressed item wins over the smaller sweep circle.
                // A selected folder can be removed immediately, like any file.
                if(eraseTap||erasing||downItem.hit||!(downItem.folder||downItem.finderFolder||downItem.issue)){
                    if(downItem.hit)stageLog('tap-remove');
                    var removedFolder=downItem.hit&&downItem.folder&&!eraseTap&&!erasing;
                    if(model.up(downPoint,eraseTap||erasing,downItem))queued=true;
                    if(removedFolder)lastFolderTap={p:downItem,time:now,stamp:pressAt,committed:false};
                }else{
                    model.cancelTap();
                    pending=lastFolderTap={p:downItem,q:downPoint,until:now+interval,time:now,stamp:pressAt,committed:false};
                }
            }else if(model.up(q,erasing))queued=true;
            downItem=null;drag.up(q,now);previous=0;stillSince=now;
            if(!pending&&downPoint&&touches(q,downPoint,downPoint,4)&&!clickTarget(q)&&!clickTarget(downPoint)&&!erasing){
                if(blankTwice)wantOrbit=true;
                else lastBlank={time:now,q:q};
            }
            blankTwice=false;
        }
    }
    function say(text,now){
        hint.stringValue=$(text);hud.hidden=false;hintUntil=now+3600;dirty=true;
    }
    function showMenuArrow(){
        clip.hide();
        guard.release();
        $.NSCursor.arrowCursor.set;
        inside=true;
    }
    function toggleOrbit(now,reason){
        if(orbit.active()){closeMenu();return false;}
        hoverDue=0;diagnosticUntil=0;
        lastFolderTap=null;
        finishClick();
        if(model.active()){
            wantOrbit=true;waitBegan=now;say('松开鼠标后展开整理',now);return false;
        }
        wantOrbit=false;lastBlank=null;
        var list=model.selected();
        if(!list.length){say('请先选中文件，再按空格整理',now);return false;}
        if(queued){reflect(now);queued=false;}
        var loc=$.NSEvent.mouseLocation;
        var x=loc.x-left,y=height-loc.y-top;
        if(x<0||x>=w||y<0||y>=h){x=w/2;y=h/2;}
        // Both modes share the same input and navigation. The read-only
        // boundary belongs at the action dispatcher, never at the menu.
        stageLog('menu-open');
        say('已收到整理请求    ·    正在展开 '+list.length+' 项',now);win.displayIfNeeded;
        if(!menuError){
            try{
                trail.begin();hover.hidden=true;hovering=null;
                originPoint=orbitCenter(x,y,w,h);
                orbit.show(x,y,list,clip.preview());
                showMenuArrow();hud.hidden=true;
                if(compatibility)say('只读预览    ·    已选 '+list.length+' 项    ·    点图标预览操作    ·    空格收起',now);
                dirty=true;win.display;
                openedMenus++;
                if(!compatibility){
                    say('整理已展开    ·    已选 '+list.length+' 项    ·    空格或 Esc 收起',now);
                    hintUntil=now+1650;
                }
                stageLog('menu-visible');
                console.log('整理 · '+reason+' · 已展开 '+list.length+' 项');
                return false;
            }catch(err){
                menuError=true;orbit.hide();
                console.log('整理 · 圆钮创建失败 · '+String(err.message||err)+(err.line?' · 行 '+err.line:''));
            }
        }
        // A failed material or image must not drop the user's selection.
        hideCursorGroup();win.orderOut(null);
        stageLog('menu-fallback');
        var dialog=alertBox((compatibility?'只读预览 · ':'')+'整理已选的 '+list.length+' 项',
            compatibility?'圆钮未能显示。以下三个选项仅供预览，不会改动文件。':'圆钮暂不可用。可以继续整理，也可以取消并保留选区。');
        dialog.addButtonWithTitle($('取消'));
        dialog.addButtonWithTitle($('新建文件夹并移入'));
        dialog.addButtonWithTitle($('移入已有文件夹'));
        dialog.addButtonWithTitle($('移到废纸篓'));
        var act=['','new','existing','trash'][Number(dialog.runModal)-1000];
        if(act&&!compatibility)return execute(act);
        focus();lostAt=0;last=Date.now();queued=true;
        if(act)return execute(act);
        return false;
    }
    function closeMenu(openingDialog){
        var wasOpen=orbit.active();
        orbit.hide();inside=false;dirty=true;lastX=lastY=-1;stillSince=Date.now();
        if(wasOpen){
            hud.hidden=true;hoverDue=0;diagnosticUntil=0;
            if(!openingDialog&&app.isActive){
                var pos=$.NSEvent.mouseLocation;
                update({x:pos.x,y:height-pos.y});
                win.displayIfNeeded;
            }
        }
    }
    function execute(intent){
        if(compatibility){
            closeMenu();
            var previewName={new:'新建文件夹并移入',existing:'移入已有文件夹',trash:'移到废纸篓'}[intent]||'整理';
            var previewAt=Date.now();
            diagnosticUntil=previewAt+3200;hoverDue=0;
            say('只读预览    ·    '+previewName+' '+model.selected().length+' 项    ·    文件未改动',previewAt);
            stageLog('preview-'+intent);
            return false;
        }
        closeMenu(true);hideCursorGroup();trail.begin();
        win.orderOut(null);
        var preview=clip.preview();
        var reload=session.execute(intent,model.selected());
        if(reload&&session.moved){
            session.moved.start=originPoint;
            session.moved.preview=preview&&preview.img;
        }
        if(!reload){
            focus();
            last=Date.now();lostAt=0;previous=0;queued=true;
        }
        return reload;
    }
    function hideCursorGroup() {
        guard.release();
        if(orbit.active())orbit.visible(false);
        if(inside||orbit.active()){clip.hide();hover.hidden=true;hovering=null;inside=false;dirty=true;}
    }
    function update(q){
        var x=q.x-left,y=q.y-top;
        if(x<0||y<0||x>=w||y>=h){hideCursorGroup();return;}
        if(!inside){guard.take();inside=true;}
        lastX=x;lastY=y;clip.place(x,y,w,h);
        var p=clickTarget(q);
        var folderPreview=p&&(p.folder||p.finderFolder||p.issue)&&!erasing&&!model.active()?p:null;
        if(folderPreview!==hoverFolder){
            hoverFolder=folderPreview;hoverDue=folderPreview?Date.now()+360:0;
        }
        hoverMinus=!!(p&&p.hit&&!model.active());
        refreshMinus(Date.now());
        if(p && (p.hit||erasing))p=null;
        if(p!==hovering){
            hover.hidden=!p;
            if(p)hover.setFrameOrigin(at(p.x-left-radius,h+top-p.y-radius));
            hovering=p;
        }
        dirty=true;
    }
    function reflect(now) {
        var set=model.selected(),decreased=shownCount>set.length;
        if(decreased)stageLog('remove-markers');
        data.items.forEach(function(p){
            if(p.hit && !p.marker){
                var x=p.x-left-radius,y=h+top-p.y-radius;
                p.marker=selectionMarker(markers,x,y,side,art,colors);
            }
            if(p.marker&&p.shown!==p.hit){p.marker.hidden=!p.hit;p.shown=p.hit;}
        });
        if(shownCount>set.length&&shownCount-set.length===1&&!erasing)minusUntil=now+310;
        shownCount=set.length;highestCount=Math.max(highestCount,shownCount);
        if(decreased)stageLog('remove-stack');
        clip.setStack(set,now);refreshMinus(now);
        if(decreased)stageLog('remove-ready');
        if(now<diagnosticUntil){dirty=true;return;}
        if(compatibility&&!erasing){
            hint.stringValue=$('只读验证    ·    已选 '+set.length+' 项    ·    空格整理    ·    点勾减选    ·    ⌘⇧A 清空');
            hud.hidden=false;hintUntil=now+4200;dirty=true;return;
        }
        hint.stringValue=$(erasing?'减选    ·    还选中 '+set.length+' 项    ·    松开 ⌥ 恢复收集':set.length?'已选 '+set.length+' 项    ·    ⌥ 减选    ·    空格或双击空白处整理    ·    ⌘Z 撤销':'回形针 0.4.9 R2    ·    双击或 F 进文件夹    ·    空格整理    ·    右键结束');
        hud.hidden=false;hintUntil=now+3000;
        dirty=true;
    }
    try {
        focus();
        if(session&&session.initial())say(session.initial(),Date.now());
        else if(compatibility)say('回形针 0.4.9 R2 只读预览    ·    空格整理    ·    双击或 F 进入',Date.now());
        console.log('目录 · 双击或按 F 进入 · Esc 返回');
        var pos=$.NSEvent.mouseLocation;
        update({x:pos.x,y:height-pos.y});
        if(session&&session.moved){
            var receipt=session.moved;session.moved=null;
            try{
                arrival=destinationTrail(root,receipt,data,w,h,left,top,art);
                say('⌘Z 撤销本次移入    ·    继续划选收集文件',Date.now());
            }
            catch(noAnimation){stageLog('move-caption-only');}
        }
        win.display;stageLog('desktop-ready');
        var hz=60;
        try{hz=Number(screen.maximumFramesPerSecond)||60;}catch(e){}
        var clock=frameClock(hz),last=Date.now(),lostAt=0,queued=false;
        var intervals=[],costs=[],previous=0;
        if(session&&session.practice){
            session.practice=false;
            var practiceFolder=data.items.filter(function(p){return p.path&&fileName(p.path)==='回形针练习';})[0];
            if(practiceFolder&&practiceFolder.folder)changePage(practiceFolder,Date.now());
            else problem(practiceFolder?'练习目录无法识别 · '+(practiceFolder.issue||'请检查访问权限'):'桌面未找到「回形针练习」，可对准其他文件夹按 ⌘↓',Date.now());
        }
        while(Date.now()-last<180000) {
            if(session&&session.control&&session.control.stopping())return null;
            // Only wait for the time still available before the next frame.
            var ev=app.nextEventMatchingMaskUntilDateInModeDequeue(
                0xffffffff,$.NSDate.dateWithTimeIntervalSinceNow(clock.wait(Date.now())),$.NSDefaultRunLoopMode,true);
            var now=Date.now();
            if(ev && !ev.isNil()){
                var kind=Number(ev.type);
                var flags=Number(ev.modifierFlags)||0;
                if(arrival&&(kind===1||kind===10||kind===3)){
                    arrival.hide();arrival=null;dirty=true;
                }
                if(kind===12||kind===10||kind===1||kind===2||kind===6||kind===5){
                    setErase((flags&(1<<19))!==0,now);
                }
                if(session&&session.control&&kind>=1&&kind<=7&&Number(ev.windowNumber)!==Number(win.windowNumber)){
                    // Dispatch the status item click instead of treating it as a file gesture.
                    if(kind===1||kind===3)hideCursorGroup();
                    app.sendEvent(ev);
                    if(session.control.stopping())return null;
                    last=Date.now();continue;
                }
                if(kind===3){
                    if(orbit.active()){closeMenu();continue;}
                    return null;
                }
                if(kind===12)continue; // modifier state was handled above
                if(kind===10)lastFolderTap=null;
                if((kind===10||kind===11)&&isSpaceEvent(ev)){
                    last=now;
                    if(!gate.event(kind,flags,kind===10&&isRepeatKey(ev),now))continue;
                    nativeSpaces++;
                    stageLog('space');
                    console.log('整理 · 收到空格 · '+(model.active()?'等松手':orbit.active()?'收起':'请求展开'));
                    if(toggleOrbit(now,kind===10?'空格':'空格抬起'))return {reload:true};
                    continue;
                }
                if(kind===10){
                    last=now;
                    var key=Number(ev.keyCode),cmd=(Number(ev.modifierFlags)&(1<<20))!==0;
                    if(cmd&&key===0&&(flags&(1<<17))&&!(flags&((1<<19)|(1<<18)))){
                        if(isRepeatKey(ev))continue;
                        if(orbit.active())closeMenu();
                        if(model.active())drag.up({x:lastX<0?0:lastX+left,y:lastY<0?0:lastY+top},now);
                        doubleTarget=downItem=null;navPress='';
                        finishClick();
                        stageLog('clear');wantOrbit=blankTwice=false;var cleared=model.clear();
                        reflect(now);queued=false;
                        say(cleared?'已取消全部选择    ·    ⌘Z 恢复    ·    继续划选':'没有已选项目    ·    继续划选',now);
                        continue;
                    }
                    if(((cmd&&key===125)||(key===3&&!(flags&((1<<20)|(1<<18)|(1<<19)))))&&!model.active()&&!orbit.active()){
                        if(isRepeatKey(ev))continue;
                        var ptNow=$.NSEvent.mouseLocation;
                        var pointed=clickTarget({x:ptNow.x,y:height-ptNow.y});
                        if(pending&&pending.p===pointed)pending=null;
                        else finishClick();
                        enterTarget(pointed,key===3?'F':'⌘↓',now);
                        continue;
                    }
                    finishClick();
                    if(cmd && (key===47||key===12))return null;
                    if(key===53||key===36||key===76){
                        if(orbit.active()){closeMenu();continue;}
                        if(model.active()){wantOrbit=false;continue;}
                        if(data.folder){changePage('back',now);continue;}
                        if(compatibility)return model.selected();
                        var exit=exitSelection();
                        if(exit!==null)return exit;
                        continue;
                    }
                    if(!model.active()&&!isRepeatKey(ev)){
                        if(data.folder&&!orbit.active()&&(key===123||key===124||key===51||(cmd&&key===126))){
                            changePage(key===123?'prev':key===124?'next':'back',now);
                        }else if(cmd&&key===6){
                            if(orbit.active())closeMenu();
                            if(model.undo())queued=true;
                            else if(session&&session.canUndo()){
                                if(execute('undo'))return {reload:true};
                            }else say('当前没有可撤销的操作',now);
                        }else if(cmd&&(key===51||key===117)&&model.selected().length){
                            if(execute('trash'))return {reload:true};
                        }
                    }
                } else if(kind===1||kind===2||kind===5||kind===6) {
                    if(Number(ev.windowNumber)===Number(win.windowNumber)) {
                        last=now;
                        if(kind===2&&app.isActive){
                            try{if(win.isKeyWindow===false||win.isKeyWindow===0)focus();}catch(noKeyInfo){}
                        }
                        if(orbit.active()){
                            if(kind===5)app.sendEvent(ev);
                            var here=ev.locationInWindow;
                            var choice=orbit.click(kind,here.x,h-here.y);
                            dirty=true;
                            if(choice==='close')closeMenu();
                            else if(choice&&execute(choice))return {reload:true};
                        }else if(kind!==5){
                            var pt=ev.locationInWindow;
                            var q={x:left+pt.x,y:top+h-pt.y};
                            gesture(kind,q,ev,now);
                            if(kind===2&&wantOrbit&&!model.active()){
                                if(toggleOrbit(now,'松手或双击空白'))return {reload:true};
                            }
                        }
                    }
                } else {
                    app.sendEvent(ev);
                }
            }
            if(clock.ready(now)) {
                if(app.isActive===false || app.isActive===0) {
                    hideCursorGroup();
                    if(!lostAt){lastFolderTap=null;lostAt=now;gate.reset();wantOrbit=blankTwice=false;lastBlank=null;}
                    if(now-lostAt>1800)return null;
                } else {
                    lostAt=0;
                    if(probeOK&&(shownCount||pending||orbit.active()||model.active())){
                        var sample=null;
                        try{sample=activeSpace(app,win);}catch(unavailable){probeOK=false;}
                        if(sample){
                            probeSeen=true;focusIssue=false;
                            if(gate.sample(sample.down,sample.flags,now)){
                                backupSpaces++;last=now;lastFolderTap=null;
                                stageLog('space-recovered');
                                if(toggleOrbit(now,'空格补收'))return {reload:true};
                            }
                        }else if(!focusIssue&&shownCount&&app.isActive&&(win.isKeyWindow===false||win.isKeyWindow===0)){
                            focusIssue=true;
                            say('收集窗口未获得键盘焦点    ·    点一下空白处再按空格',now);
                        }
                    }
                    // If the release was delivered to another window, finish only after
                    // the event queue is idle and AppKit confirms the button is up.
                    if(wantOrbit&&model.active()&&now-waitBegan>110&&(!ev||ev.isNil())){
                        var upConfirmed=false;
                        try{upConfirmed=Number($.NSEvent.pressedMouseButtons)===0;}catch(noButtons){}
                        if(upConfirmed){
                            var finishAt=$.NSEvent.mouseLocation;
                            gesture(2,{x:finishAt.x,y:height-finishAt.y},null,now);
                            if(toggleOrbit(now,'补齐松手'))return {reload:true};
                            continue;
                        }
                    }
                    // Batch expensive marker/preview changes, then sample the live pointer.
                    if(pending&&now>=pending.until)finishClick();
                    var refresh=queued;
                    if(queued){reflect(now);queued=false;}
                    var loc=$.NSEvent.mouseLocation,x=loc.x-left,y=height-loc.y-top;
                    if(x<0||y<0||x>=w||y>=h)hideCursorGroup();
                    else if(orbit.active()){
                        if(!inside){showMenuArrow();orbit.visible(true);dirty=true;}
                        if(orbit.hover(x,y))dirty=true;
                    }
                    else if(refresh||!inside||lastX!==x||lastY!==y){
                        var live={x:loc.x,y:height-loc.y};
                        stillSince=now;drag.sample(live);
                        update(live);
                    }else if(!model.active()&&!pending&&now-stillSince>=185&&clip.settle())dirty=true;
                }
                if(hoverFolder&&hoverDue&&now>=hoverDue&&inside&&!pending&&!model.active()&&!orbit.active()&&now>=diagnosticUntil){
                    hoverDue=0;
                    say(hoverFolder.hit?'已选整个文件夹    ·    单击取消后再进入':hoverFolder.folder?'文件夹    ·    双击或按 F 进入    ·    单击选中':'无法进入    ·    按 F 查看原因',now);
                }
                var notice=model.notice();if(notice&&now>=diagnosticUntil)say(notice,now);
                if(!hud.hidden && now>hintUntil){hud.hidden=true;dirty=true;}
                if(arrival&&arrival.tick(now))dirty=true;
                if(trail.draw(now))dirty=true;
                if(minusUntil&&now>=minusUntil){minusUntil=0;refreshMinus(now);}
                if(clip.animate(now))dirty=true;
                if(dirty){
                    win.displayIfNeeded;dirty=false;app.updateWindows;
                    if(model.active()&&costs.length<20000){
                        if(previous)intervals.push(now-previous);
                        previous=now;costs.push(Date.now()-now);
                    }
                } else previous=0;
                guard.refresh();
            }
        }
        return null;
    } finally {
        console.log('整理诊断 · '+(compatibility?'只读':'完整版')+' · 最多选中 '+highestCount+' · 空格 '+nativeSpaces+' · 补收 '+backupSpaces+' · 展开 '+openedMenus+(menuError?' · 圆钮异常':'')+(focusIssue?' · 焦点丢失':!probeOK?' · 补收不可用':!probeSeen?' · 未检测到前台选区':''));
        guard.release();
        win.orderOut(null);win.close;
        if(intervals&&intervals.length>=10){
            intervals.sort(function(a,b){return a-b;});
            costs.sort(function(a,b){return a-b;});
            console.log('拖动刷新间隔 中位数 '+intervals[Math.floor(intervals.length*.5)]+' ms · P95 '+intervals[Math.floor(intervals.length*.95)]+' ms · 绘制耗时 P95 '+costs[Math.floor(costs.length*.95)]+' ms · 样本 '+intervals.length);
        }
    }
}
function phaseThree(app,screen,photos,practice,control){
    stageLog('desktop-read');
    var fs=macDisk(),journal=[],width=screen.frame.size.width,height=screen.frame.size.height;
    var message='',data=snapshot(fs,width,height,false),changed=false;
    var session={disk:fs,practice:practice,control:control,
        canUndo:function(){return journal.length>0;},
        initial:function(){return message;},
        execute:function(action,set){
            if(compatibility)return false;
            var before=journal.length;session.moved=null;
            try{
                if(action==='undo'){
                    if(!journal.length)return false;
                    var tx=journal[before-1],n=tx.done.length;
                    var retained=restoreBatch(fs,tx);
                    journal.pop();message='已撤销整理，恢复 '+n+' 项'+(retained?' · 已保留新文件夹':'');
                }else{
                    if(!set.length||set.some(function(i){return !i.id||!i.path;}))
                        throw Error('未能核对选中项目，已停止。');
                    var plan=askForBatch(fs,action,set);
                    if(!plan)return false;
                    recheck(set,snapshot(fs,width,height,true));
                    var completed=commitBatch(fs,plan,journal);
                    if(action==='trash')message='已移到废纸篓 '+set.length+' 项    ·    ⌘Z 撤销';
                    else{
                        session.moved={id:completed.dirID,path:completed.dir,base:completed.base,count:completed.done.length};
                        message='已移入「'+fileName(completed.dir).replace(/[\r\n\t]/g,' ')+'」 '+set.length+' 项    ·    ⌘Z 撤销';
                    }
                }
                changed=true;return true;
            }catch(e){
                inform('整理未完成',String(e.message||e));
                if(action==='undo'&&journal.length&&journal[journal.length-1].action==='trash') console.log('若系统不允许访问废纸篓，请在访达中核对并恢复文件。');
                if(action==='undo'||before!==journal.length){
                    message='请核对桌面    ·    ⌘Z 再试    ·    Esc 退出';
                    return true;
                }
                return false;
            }
        }
    };
    var folders=data.items.filter(function(it){return it.folder;}).length;
    var unknown=data.items.filter(function(it){return !it.id;});
    console.log('Paperclip v0.4.9 R2  ·  '+data.items.length+' 个图标  ·  '+folders+' 个文件夹  ·  '+unknown.length+' 项未识别  ·  双击或 ⌘↓ 进入');
    console.log('目录 · 访达标记 '+data.items.filter(function(t){return t.finderFolder;}).length+' · 可进入 '+folders+' · 未识别 '+unknown.length);
    if(unknown.length)console.log('📎 '+(unknown[0].issue||'无法核对项目，请检查终端的目录访问权限'));
    while(true){
        stageLog('desktop-overlay');
        var picked=overlay(app,screen,data,photos,session);
        if(picked&&picked.reload){
            // Finder may need a moment to assign positions after moves.
            if(!session.moved)delay(.25);
            for(var retry=0;retry<4;retry++){
                try{
                    data=snapshot(fs,width,height,true);
                    var waitFolder=session.moved&&parentOf(session.moved.path)===session.moved.base&&
                        !data.items.some(function(p){return p.id===session.moved.id;});
                    if(!waitFolder&&!data.items.some(function(p){return !p.id;}))break;
                }catch(e){if(retry===3)throw e;}
                if(retry<3)delay(.13);
            }
            continue;
        }
        if(compatibility)return '已结束兼容验证，没有更改文件。';
        if(changed)return picked&&picked.length?verify(picked):'已退出回形针。已完成的文件整理会保留。';
        if(picked===null)return '已结束本次收集，未提交当前选区。';
        if(!picked.length)return '没有待提交的选区。';
        return verify(picked);
    }
}
// Keep AppKit callbacks short. The event loop starts the next collection only
// after menu tracking has ended. No system-wide event taps or login items.
function menuController(){
    var active=false,pending='',closed=false;
    return {
        active:function(){return active;},
        closed:function(){return closed;},
        request:function(action){
            if(closed)return;
            if(action==='quit'){closed=true;pending='quit';return;}
            if(active){if(action==='toggle')pending='stop';return;}
            if(!pending&&(action==='toggle'||action==='help'))pending=action;
        },
        stopping:function(){return closed||pending==='stop';},
        next:function(){
            var job=pending;pending='';
            if(job==='toggle')active=true;
            return job;
        },
        finish:function(){active=false;pending='';}
    };
}
function nativeMenu(control){
    ObjC.registerSubclass({
        name:'PaperclipBarReceiver049',
        superclass:'NSObject',
        methods:{
            'paperclipCommand:':{types:['void',['id']],implementation:function(sender){
                control.request(['','toggle','help','quit'][Number(sender.tag)]);
                if(appletSession&&!control.active()){
                    try{receiver.performSelectorWithObjectAfterDelay('paperclipDispatch:',null,0.01);}catch(ignore){}
                }
            }},
            'paperclipDispatch:':{types:['void',['id']],implementation:function(sender){appletStep();}}
        }
    });
    var receiver=$.PaperclipBarReceiver049.alloc.init;
    var bar=$.NSStatusBar.systemStatusBar,item=bar.statusItemWithLength(-1);
    try{
        var menu=$.NSMenu.alloc.init,button=item.button;
        menu.autoenablesItems=false;
        function add(title,tag){
            var entry=$.NSMenuItem.alloc.init;
            entry.title=$(title);entry.tag=tag;
            entry.target=receiver;entry.action='paperclipCommand:';
            entry.enabled=true;menu.addItem(entry);return entry;
        }
        var toggle=add('开始收集',1),help=add('使用说明',2);
        menu.addItem($.NSMenuItem.separatorItem);
        add('退出回形针',3);
        item.menu=menu;
        var symbol=false;
        try{
            var img=$.NSImage.imageWithSystemSymbolNameAccessibilityDescription($('paperclip'),$('回形针'));
            if(img&&!img.isNil()){button.image=img;button.imagePosition=2;symbol=true;}
        }catch(noSymbol){}
        function update(active){
            button.title=$((symbol?'':'📎 ')+(active?'收集中':'回形针'));
            button.toolTip=$(active?'右键结束本轮，也可在桌面按 Esc 保留选区':'点开菜单，选择「开始收集」');
            toggle.title=$(active?'结束本轮并取消待选项':'开始收集');
            help.enabled=!active;
        }
        update(false);
        return {update:update,receiver:receiver,item:item,menu:menu,
            dispose:function(){bar.removeStatusItem(item);}};
    }catch(e){bar.removeStatusItem(item);throw e;}
}
function startRound(app,photos,practice,control){
    if(Number($.NSScreen.screens.count)!==1)throw Error('请只保留一块显示屏后再开始收集。');
    return phaseThree(app,$.NSScreen.mainScreen,photos,practice,control);
}
function roundHelp(app){
    app.activateIgnoringOtherApps(true);
    inform('回形针  ·  0.4.9 R2',
        '启动后直接收集。结束后点程序坞里的回形针 App 可再次收集。\n\n按住划过文件，单击可选中或取消。双击未选中的文件夹或指向后按 F 进入，Esc 返回。\n\n按住 ⌥ 划过可减选，松开继续收集。⌘⇧A 清空所有目录的选区，⌘Z 撤销上一步。\n\n空格展开整理控件。确认整理会移动真实文件，结束本轮后撤销记录清空。\n\n在桌面按 Esc 保留桌面选区。右键放弃待选项，已完成的移动会保留。两种方式都会回到菜单栏。');
}
function dispatchMenu(app,control,ui,photos){
    var job=control.next();
    if(job==='help'){roundHelp(app);return;}
    if(job!=='toggle')return;
    try{
        ui.update(true);
        var result=startRound(app,photos,false,control);
        console.log(result);
        if(/未确认选中|选区不一致/.test(result))inform('请核对访达选区',result);
    }catch(e){
        var message=String(e.message||e)+(e.line?'  第 '+e.line+' 行':'');
        console.log('启动收集失败 · '+message);
        app.activateIgnoringOtherApps(true);
        inform('本轮收集未完成',message+'\n\n处理后可从菜单栏重新开始。');
    }finally{
        control.finish();ui.update(false);
    }
}
function runInMenu(app,photos){
    var control=menuController(),ui=nativeMenu(control);
    try{
        console.log('📎 回形针 0.4.9 R2 已就绪。点右上角「回形针」→「开始收集」。关闭临时版请选「退出回形针」。');
        while(!control.closed()){
            var pool=$.NSAutoreleasePool.alloc.init;
            try{
                var event=app.nextEventMatchingMaskUntilDateInModeDequeue(
                    0xffffffff,$.NSDate.dateWithTimeIntervalSinceNow(1),$.NSDefaultRunLoopMode,true);
                if(event&&!event.isNil())app.sendEvent(event);
                if(!control.closed())dispatchMenu(app,control,ui,photos);
                app.updateWindows;
            }finally{pool.drain;}
        }
    }finally{ui.dispose();}
    return '已退出回形针。';
}
// A compiled stay-open applet already has an AppKit event loop. Return from
// launch immediately. A deferred selector handles commands after menu tracking.
var appletSession=null;
function appletStep(){
    var host=appletSession;
    if(!host||host.control.active())return;
    if(host.control.closed()){
        appletSession=null;
        host.ui.dispose();
        host.app.terminate(null);
    }else dispatchMenu(host.app,host.control,host.ui,true);
}
function idle(){
    if(appletSession)appletStep();
    return 1;
}
function reopen(){
    if(appletSession&&!appletSession.control.active()){
        appletSession.control.request('toggle');
        appletStep();
    }
}
function run(argv){
    ObjC.import('Cocoa');
    try{ObjC.import('CoreGraphics');}catch(unavailable){}
    var app=$.NSApplication.sharedApplication;
    try{
        // Keep a Dock entry for the compiled app, even with a crowded menu bar.
        app.setActivationPolicy(typeof PAPERCLIP_APP!=='undefined'&&PAPERCLIP_APP?0:1);
        if(typeof PAPERCLIP_APP!=='undefined'&&PAPERCLIP_APP){
            if(appletSession)return;
            var control=menuController();
            appletSession={app:app,control:control,ui:nativeMenu(control)};
            control.request('toggle'); // idle() starts the first round after AppKit launch.
            return;
        }
        if(!app.isRunning)app.finishLaunching;
        argv=Array.isArray(argv)?argv:[];
        compatibility=argv.indexOf('compat')>=0;
        if(argv.indexOf('once')>=0||argv.indexOf('practice')>=0){
            console.log('📎 正在直接进入桌面收集。无需点击菜单栏。若系统询问，请允许访问访达和桌面。');
            return startRound(app,!compatibility&&argv.indexOf('photos')>=0,argv.indexOf('practice')>=0,null);
        }
        return runInMenu(app,argv.indexOf('icons')<0);
    }catch(e){
        var failure='未能启动回形针 · '+String(e.message||e)+(e.line?'  第 '+e.line+' 行':'');
        try{app.activateIgnoringOtherApps(true);inform('回形针 0.4.9 R2',failure);}catch(ignore){}
        if(typeof PAPERCLIP_APP!=='undefined'&&PAPERCLIP_APP)app.terminate(null);
        return failure;
    }
}
