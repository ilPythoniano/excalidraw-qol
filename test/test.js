// Logic tests with fake Obsidian and Excalidraw: run with  node test/test.js
const Module=require("module");const _load=Module._load;
const notices=[];class Notice{constructor(m){notices.push(m)}}
class Plugin{constructor(app,manifest){this.app=app;this.manifest=manifest;this.h={};this.cmds={}}registerDomEvent(w,t,f){this.h[t]=f}registerEvent(){}registerInterval(id){this.interval=id}async loadData(){if(this.app.dataFails)throw new Error("x");return this.app.data??null}async saveData(d){this.app.saves=(this.app.saves||0)+1;this.app.data=JSON.parse(JSON.stringify(d))}addCommand(c){this.cmds[c.id]=c}}
// minimal fake of Obsidian's DOM helpers, enough to drive the dialog
function fakeEl(tag="div"){const e={tag,children:[],classes:new Set(),listeners:{},text:"",value:"",selectionStart:0,selectionEnd:0,attr:{},
  _add(c){c.parent=e;e.children.push(c);return c},
  createDiv(o={}){const c=fakeEl("div");(o.cls||"").split(" ").filter(Boolean).forEach(k=>c.classes.add(k));if(o.text)c.text=o.text;return e._add(c)},
  createEl(tag,o={}){const c=e.createDiv(o);c.tag=tag;c.attr=o.attr||{};return c},
  createSpan(o={}){const c=e.createDiv(o);c.tag="span";return c},
  setText(x){e.text=x},addClass(k){e.classes.add(k)},hasClass(k){return e.classes.has(k)},toggleClass(k,on){on?e.classes.add(k):e.classes.delete(k)},
  empty(){e.children=[]},appendChild(c){return e._add(c)},addEventListener(t,f){(e.listeners[t]=e.listeners[t]||[]).push(f)},
  fire(t,ev={}){const evt=Object.assign({target:e,key:"",preventDefault(){evt.defaultPrevented=true},stopPropagation(){evt.stopped=true}},ev);let n=e;while(n){(n.listeners[t]||[]).forEach(f=>f(evt));if(evt.stopped)break;n=n.parent}return evt},
  focus(){fakeEl.focused=e},select(){},setSelectionRange(a,b){e.selectionStart=a;e.selectionEnd=b},
  find(k){if(e.classes.has(k))return e;for(const c of e.children){const r=c.find(k);if(r)return r}return null},
  all(k,out=[]){if(e.classes.has(k))out.push(e);e.children.forEach(c=>c.all(k,out));return out}};return e}
const rendered=[];
class Modal{constructor(app){this.app=app;this.contentEl=fakeEl();this.titleEl=fakeEl()}open(){Modal.opened.push(this);this.onOpen()}close(){this.closed=true;this.onClose()}}class ItemView{}
Modal.opened=[];
const obsidianStub={Plugin,Notice,Modal,ItemView,setIcon(el,name){el.icon=name},loadMathJax:async()=>{},renderMath:(src,display)=>{rendered.push(src);const e=fakeEl("mjx");e.text=src;return e},finishRenderMath:async()=>{}};
Module._load=function(r,...a){return r==="obsidian"?obsidianStub:_load.call(this,r,...a)};
const assert=require("assert");
let timers=[],now=0,tid=0,intervals=[];
const runUntil=(t)=>{for(;;){timers.sort((a,b)=>a.at-b.at);const x=timers[0];if(!x||x.at>t)break;timers.shift();now=x.at;x.f()}now=t};
global.window={setInterval:(f,ms)=>{intervals.push([f,ms]);return 1000+intervals.length},setTimeout:(f,ms)=>{const id=++tid;timers.push({id,f,at:now+ms});return id},clearTimeout:(id)=>{timers=timers.filter(x=>x.id!==id)},innerWidth:1000,innerHeight:800};
function el(){const e={children:[],classes:[],style:{},listeners:{},removed:false,
  createDiv(o){const c=el();c.classes.push(...[].concat(o.cls));if(o.text)c.text=o.text;c.parent=e;e.children.push(c);return c},
  createEl(tag,o){const c=el();c.tag=tag;c.classes.push(...[].concat(o.cls));c.attr=o.attr;c.parent=e;e.children.push(c);return c},
  addClass(k){e.classes.push(k)},empty(){e.children=[]},setAttr(k,v){(e.attr=e.attr||{})[k]=v},createSpan(o={}){const c=e.createDiv({cls:o.cls||[]});c.tag="span";if(o.text)c.text=o.text;return c},toggleClass(k,on){e.classes=e.classes.filter(c=>c!==k);if(on)e.classes.push(k)},setText(x){e.text=x},
  addEventListener(t,f){e.listeners[t]=f},remove(){e.removed=true},
  contains(t){return t===e||e.children.some(c=>c.contains(t))},getBoundingClientRect:()=>({width:250,height:60})};return e}
global.document={body:el(),elementFromPoint:()=>null};
global.PointerEvent=class{constructor(type,init){Object.assign(this,init);this.type=type;this.synthetic=true}};
const P=require("../main.js");
async function mk(tool,{data,dataFails,penMode=true,setting=true,palette,zoom=1,files={},vaultFiles=[],exSettings={},leaves}={}){
  timers=[];now=0;
  const calls=[];let els=[{id:"a",type:"freedraw",width:200,height:50,isDeleted:false,version:1}];
  let state={penMode,activeTool:tool,zoom:{value:zoom},currentItemStrokeColor:"#1e1e1e",colorPalette:palette,newElement:null};
  const hist={undo:0,redo:0};let p;
  const step=(a,b)=>()=>{calls.push(["history",a]);if(hist[a]>0){hist[a]--;hist[b]++;els=[...els]}};
  const api={getSceneElementsIncludingDeleted:()=>els,getAppState:()=>state,history:{undo:step("undo","redo"),redo:step("redo","undo")},
    setActiveTool:(t)=>{calls.push(["tool",t]);state={...state,activeTool:t}},updateScene:(s)=>{calls.push(["scene",s]);if(s.elements)els=s.elements;if(s.appState)state={...state,...s.appState}}};
  // like the browser: our window listener sees the event first, then Excalidraw ends the stroke
  const canvas={tagName:"CANVAS",dispatchEvent(e){calls.push(["dispatch",e.type,e.clientX,e.clientY]);let stopped=false;p.h[e.type](Object.assign({stopPropagation(){stopped=true},preventDefault(){},target:canvas},e));if(e.type==="pointerup"&&!stopped)state={...state,newElement:null}}};const view={excalidrawAPI:api,containerEl:{contains:(t)=>t===canvas}};
  const adapter={files:{...files},async exists(f){return f in this.files},async read(f){return this.files[f]},async write(f,d){this.files[f]=d}};
  const workspace={leaves:leaves||[{view}],ev:{},getLeavesOfType(){return this.leaves},on(n,f){(this.ev[n]=this.ev[n]||[]).push(f)},onLayoutReady(f){f()},trigger(n){(this.ev[n]||[]).forEach(f=>f())}};
  const app={data,dataFails,vault:{adapter,getFiles:()=>vaultFiles},workspace,plugins:{plugins:{"obsidian-excalidraw-plugin":{settings:{penModeDoubleTapEraser:setting,...exSettings}}}}};
  p=new P(app,{dir:"PLUGIN"});await p.onload();
  const res={stopped:false};
  const ev=(type,t,x,y,extra={})=>{runUntil(t);let prevented=false;res.stopped=false;p.h[type](Object.assign({type,pointerType:"pen",pointerId:1,button:0,target:canvas,timeStamp:t,clientX:x,clientY:y,cancelable:true,preventDefault(){prevented=true},stopPropagation(){res.stopped=true}},extra));if(type==="pointerup"&&!res.stopped)state={...state,newElement:null};return prevented};
  const down=(t,x,y,extra)=>{const r=ev("pointerdown",t,x,y,extra);if(!r&&!res.stopped&&state.activeTool.type==="freedraw"&&(!extra||extra.pointerType!=="touch")){const dot={id:"d"+t,type:"freedraw",width:0,height:0,isDeleted:false,version:1};els=[...els,dot];state={...state,newElement:dot}}return r};
  const tap=(t,x,y,{dur=80,extra}={})=>{down(t,x,y,extra);ev("pointerup",t+dur,x,y,extra)};
  return {p,calls,tap,down,ev,els:()=>els,state:()=>state,canvas,adapter,hist,res,view,app};
}
(async()=>{
const tools=(m)=>m.calls.filter(c=>c[0]==="tool");
let fd={type:"freedraw",lastActiveTool:null},m;
// 1 double tap -> eraser, dots removed
m=await mk(fd);m.tap(0,100,100);m.tap(200,103,101);runUntil(1000);
assert.equal(tools(m).length,1);assert.equal(tools(m)[0][1].type,"eraser");assert.equal(tools(m)[0][1].lastActiveTool,fd);
assert.deepEqual(m.els().map(e=>[e.id,e.isDeleted]),[["a",false],["d0",true],["d200",true]]);
// 2 threshold: 15px yes, 20px no
m=await mk(fd);m.tap(0,100,100);m.tap(200,100,115);runUntil(1000);assert.equal(tools(m).length,1);
m=await mk(fd);m.tap(0,100,100);m.tap(200,100,120);runUntil(1000);assert.equal(m.calls.length,0);
// 3 from the eraser back to the pen
m=await mk({type:"eraser",lastActiveTool:fd});m.tap(0,100,100);m.tap(200,100,100);runUntil(1000);assert.equal(tools(m)[0][1].type,"freedraw");
// 4 too slow / stroke / finger -> nothing
m=await mk(fd);m.tap(0,100,100);m.tap(500,100,100);runUntil(2000);assert.equal(m.calls.length,0);
m=await mk(fd);m.down(0,100,100);m.ev("pointermove",20,130,100);m.ev("pointerup",60,130,100);m.tap(150,130,100);runUntil(1000);assert.equal(m.calls.length,0);
m=await mk(fd);m.tap(0,100,100,{extra:{pointerType:"touch"}});m.tap(200,100,100,{extra:{pointerType:"touch"}});runUntil(2000);assert.equal(m.calls.length,0);
// helpers: long press (options mode), then swipe up to the colors
const lp=(m,x=300,y=300)=>{m.down(0,x,y);runUntil(600)};
const toColors=(m,x=300,y=300)=>{lp(m,x,y);m.ev("pointermove",650,x,y-40)};
// 5 long press -> options mode: the dot is hidden before Excalidraw ends the stroke, icons shown, no menu yet
m=await mk(fd);lp(m);
assert.ok(m.p.opts,"options mode on");assert.equal(m.p.menu,null);
const iDel=m.calls.findIndex(c=>c[0]==="scene"&&c[1].elements),iUp=m.calls.findIndex(c=>c[0]==="dispatch");
assert.ok(iDel>=0&&iUp>iDel,"dot deleted, then the stroke is ended");assert.equal(m.calls[iDel][1].captureUpdate,"NEVER");assert.equal(m.calls[iDel][1].storeAction,"update");
assert.deepEqual(m.calls[iUp],["dispatch","pointerup",300,300]);assert.ok(m.p.opts,"our own pointerup does not end options mode");
assert.deepEqual(m.els().map(e=>[e.id,e.isDeleted]),[["a",false],["d0",true]]);
const hint=m.p.opts.hint;assert.deepEqual(hint.children.filter(c=>c.icon).map(c=>c.icon),["undo-2","redo-2","palette","command"]);
// swipe up -> colors around the long press point, icons gone
m.ev("pointermove",620,302,280);assert.equal(m.p.menu,null,"20px: not yet");assert.ok(m.res.stopped,"moves don't reach the drawing");
m.ev("pointermove",650,303,260);assert.ok(m.p.menu,"menu open");assert.ok(hint.removed);
const sw=m.p.menu.children;assert.equal(sw.length,5);assert.equal(sw[0].style.backgroundColor,"#1e1e1e");assert.ok(sw[0].classes.includes("is-active"));
m.ev("pointerup",700,303,260);assert.ok(m.res.stopped,"the real pointerup is kept from Excalidraw");assert.equal(m.p.opts,null);
assert.ok(m.p.menu,"menu still open after lifting the pen");
sw[1].listeners.click({preventDefault(){}});assert.equal(m.state().currentItemStrokeColor,"#e03131");assert.equal(m.p.menu,null);assert.ok(sw[0].parent.removed);
// 5b lifting the pen on a circle picks it
m=await mk(fd);toColors(m);document.elementFromPoint=(x,y)=>x===350&&y===230?m.p.menu.children[3]:null;
m.ev("pointerup",700,350,230);document.elementFromPoint=()=>null;assert.equal(m.state().currentItemStrokeColor,"#1971c2");assert.equal(m.p.menu,null);
// 6 tap outside the menu closes it without drawing
m=await mk(fd);toColors(m);m.ev("pointerup",700,300,260);runUntil(1000);const n=m.els().length;
assert.equal(m.down(1200,50,50),true);assert.equal(m.p.menu,null);assert.equal(m.els().length,n);
// 7 contextmenu blocked right after a long press
m=await mk(fd);m.down(0,300,300);let pd=false;runUntil(600);m.p.h.contextmenu({preventDefault(){pd=true},stopPropagation(){}});assert.ok(pd);
// 8 press with movement: no options mode; custom palette is used; picking a color from the eraser goes back to the pen
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({straightLine:{enabled:false}})}});m.down(0,300,300);m.ev("pointermove",100,320,300);runUntil(800);assert.equal(m.p.opts,null);assert.ok(!m.calls.some(c=>c[0]==="dispatch"));
m=await mk({type:"eraser",lastActiveTool:fd},{palette:{topPicks:{elementStroke:["#000","#f0f"]}}});toColors(m);
assert.equal(m.p.menu.children.length,2);m.p.menu.children[1].listeners.click({preventDefault(){}});assert.equal(m.state().currentItemStrokeColor,"#f0f");assert.equal(m.state().activeTool.type,"freedraw");
// 9 selection tool / penMode off: no options mode
for(const [tl,o] of [[{type:"selection"},{}],[fd,{penMode:false}]]){m=await mk(tl,o);lp(m);assert.equal(m.p.opts,null);assert.equal(m.calls.length,0)}
// 10 a quick tap after a long press is not a double tap
m=await mk(fd);lp(m);m.ev("pointerup",650,300,300);m.tap(700,300,300);runUntil(1500);assert.equal(tools(m).length,0);
console.log("OK: scenarios 1-10 passed");
// 11 circles on an upper half circle centered on the long press point
m=await mk(fd);toColors(m,500,400);
const mn=m.p.menu;assert.equal(mn.style.left,"500px");assert.equal(mn.style.top,"400px");
const pts=mn.children.map(c=>[parseFloat(c.style.left),parseFloat(c.style.top)]);
for(const [x,y] of pts){assert.ok(Math.abs(Math.hypot(x,y)-75)<0.01,"on the circle");assert.ok(y<0,"above the pen")}
assert.ok(pts[0][0]<0&&pts[4][0]>0&&Math.abs(pts[2][0])<1e-9,"left to right, middle one on top");
// 12 near the top edge: arc below
m=await mk(fd);lp(m,500,30);m.ev("pointermove",650,500,-10);assert.ok(m.p.menu.children.every(c=>parseFloat(c.style.top)>0));
console.log("OK: scenarios 11-12 (arc) passed");

// 41 swipe left = undo, step by step; back to the right = redo; one step per pointer event
m=await mk(fd);m.hist.undo=3;lp(m);
const H=()=>m.calls.filter(c=>c[0]==="history").map(c=>c[1]).join(",");
m.ev("pointermove",610,285,300);assert.equal(H(),"","15px: nothing yet");
m.ev("pointermove",620,270,300);assert.equal(H(),"undo");assert.equal(m.p.opts.steps,-1);assert.ok(m.res.stopped);
assert.ok(m.p.opts.hintItems.left.classes.includes("is-active"));assert.equal(m.p.opts.count.text,"−1");
m.ev("pointermove",630,268,330);assert.equal(H(),"undo","same step, vertical moves ignored once going sideways");assert.equal(m.p.menu,null);
m.ev("pointermove",640,235,300);assert.equal(m.p.opts.steps,-2);
m.ev("pointermove",650,150,300);m.ev("pointermove",660,150,300);m.ev("pointermove",670,150,300);
assert.equal(m.p.opts.steps,-3,"only 3 things to undo");assert.equal(m.hist.undo,0);
m.ev("pointermove",680,250,300);assert.equal(m.p.opts.steps,-2,"coming back: redo");assert.equal(m.hist.redo,2);
for(let i=0;i<5;i++)m.ev("pointermove",690+i,300,300);assert.equal(m.p.opts.steps,0,"back at the start: all redone");assert.equal(m.hist.redo,0);
assert.equal(m.p.opts.count.text,"");
m.ev("pointermove",700,400,300);assert.equal(m.p.opts.steps,0,"nothing to redo");
{const h41=m.p.opts.hint;m.ev("pointerup",710,400,300);assert.equal(m.p.opts,null);assert.ok(h41.removed,"icons removed");assert.ok(m.res.stopped)}
// 42 swipe right first = redo
m=await mk(fd);m.hist.redo=1;lp(m);m.ev("pointermove",620,335,300);assert.equal(m.hist.redo,0);assert.equal(m.p.opts.steps,1);assert.equal(m.p.opts.count.text,"+1");
// 43 swipe down: tools menu below the pen; sideways moves after that don't undo; lifting elsewhere keeps it open
m=await mk(fd);m.hist.undo=1;lp(m);m.ev("pointermove",620,300,320);assert.equal(m.p.menu,null,"20px: not yet");
m.ev("pointermove",630,300,340);const cm=m.p.menu;assert.ok(cm&&cm.classes.includes("qol-cmd-menu"));assert.ok(m.p.opts.hint===null);
assert.deepEqual(cm.children.map(c=>c.children[1].text),["Function plot","Shape"]);assert.equal(cm.children[1].children[0].icon,"shapes");assert.equal(cm.children[0].children[0].icon,"line-chart");
assert.equal(cm.style.left,"300px");assert.equal(cm.style.top,"300px");assert.ok(parseFloat(cm.children[0].style.top)>0,"below the pen");
m.ev("pointermove",640,200,350);m.ev("pointerup",650,200,350);assert.equal(m.hist.undo,1);assert.equal(m.p.opts,null);assert.ok(m.p.menu,"still open");
// tapping the button opens the function plot dialog for this drawing, menu closed
const before43=Modal.opened.length;cm.children[0].listeners.click({preventDefault(){}});
assert.equal(Modal.opened.length,before43+1);assert.equal(Modal.opened.at(-1).view,m.view);assert.equal(m.p.menu,null);assert.ok(cm.removed);
// lifting the pen on the button opens it too
m=await mk(fd);lp(m);m.ev("pointermove",620,300,380);const cm2=m.p.menu;document.elementFromPoint=()=>cm2.children[0];
m.ev("pointerup",650,300,380);document.elementFromPoint=()=>null;assert.equal(Modal.opened.at(-1).view,m.view);assert.equal(m.p.menu,null);
// near the bottom edge: buttons above the pen
m=await mk(fd);lp(m,300,780);m.ev("pointermove",620,300,815);assert.ok(parseFloat(m.p.menu.children[0].style.top)<0);
// turned off: swipe down does nothing, no icon
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({commandMenu:{enabled:false}})}});lp(m);
assert.ok(!m.p.opts.hint.children.some(c=>c.icon==="command"));m.ev("pointermove",620,300,350);m.ev("pointerup",640,300,350);assert.equal(m.p.menu,null);
// lifting without a swipe: nothing
m=await mk(fd);lp(m);m.ev("pointerup",900,300,300);assert.equal(m.p.menu,null);assert.equal(m.p.opts,null);
// 44 in options mode other pointers (a finger, the palm) don't reach the drawing either
m=await mk(fd);lp(m);assert.equal(m.down(700,50,50,{pointerType:"touch",pointerId:2}),true);assert.ok(m.res.stopped);
m.ev("pointermove",710,60,60,{pointerType:"touch",pointerId:2});assert.ok(m.res.stopped);assert.equal(m.p.opts.dir,null,"finger moves don't swipe");
// 45 pointercancel ends options mode
m=await mk(fd);lp(m);const hc=m.p.opts.hint;m.ev("pointercancel",700,300,300);assert.equal(m.p.opts,null);assert.ok(hc.removed);
// 46 older Excalidraw without api.history: the undo button is clicked
m=await mk(fd);delete m.view.excalidrawAPI.history;let clicks=0;
m.view.containerEl.querySelector=(q)=>q==='[data-testid="button-undo"]'?{disabled:false,click(){clicks++;m.view.excalidrawAPI.updateScene({elements:[...m.els()]})}}:null;
lp(m);m.ev("pointermove",620,265,300);assert.equal(clicks,1);assert.equal(m.p.opts.steps,-1);
m.ev("pointermove",630,400,300);m.ev("pointermove",640,400,300);assert.equal(m.p.opts.steps,-1,"no redo button: stays");
// 47 tapDots.remove off: the long press dot stays, the stroke is still ended
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({tapDots:{remove:false}})}});lp(m);
assert.ok(m.els().every(e=>!e.isDeleted));assert.ok(m.calls.some(c=>c[0]==="dispatch"));
// 48 settings from 1.6: the long press values move from colorMenu to optionsMode
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({colorMenu:{longPressMs:700,maxMovementPx:12,swatchSizePx:44}})}});
const mig=JSON.parse(m.adapter.files["PLUGIN/settings.json"]);
assert.equal(mig.optionsMode.longPressMs,700);assert.equal(mig.optionsMode.maxMovementPx,12);assert.ok(!("longPressMs" in mig.colorMenu)&&!("maxMovementPx" in mig.colorMenu));
assert.equal(mig.colorMenu.swatchSizePx,44);m.down(0,300,300);runUntil(650);assert.equal(m.p.opts,null);runUntil(750);assert.ok(m.p.opts);
console.log("OK: scenarios 41-48 (options mode: undo/redo, blocking, settings) passed");

// 49-55 auto grid
const SG={path:"Excalidraw/Scripts/Downloaded/Set Grid.md",basename:"Set Grid",extension:"md"};
const drawing=(path,{grid=false,loaded=true}={})=>{const file={path};const v={file,isLoaded:loaded,semaphores:{justLoaded:false},textFileViewLoadedFile:loaded?file:null,ups:[]};
  let st={gridModeEnabled:grid,gridSize:20,gridStep:5,isLoading:false};
  v.excalidrawAPI={getAppState:()=>st,updateScene:(s)=>{v.ups.push(s);st={...st,...s.appState}}};v.st=()=>st;return v};
// 49 drawing opened with the script installed: grid on, sizes from settings, not an undo step
{const d=drawing("a.excalidraw.md");m=await mk(fd,{vaultFiles:[SG],leaves:[{view:d}],files:{"PLUGIN/settings.json":JSON.stringify({autoGrid:{size:40,majorFrequency:4}})}});
 assert.equal(d.ups.length,1);assert.deepEqual(d.ups[0].appState,{gridSize:40,gridStep:4,gridModeEnabled:true});assert.equal(d.ups[0].captureUpdate,"NEVER");
 m.app.workspace.trigger("file-open");m.app.workspace.trigger("layout-change");assert.equal(d.ups.length,1,"checked once per opening")}
// 50 grid already on: left as it is
{const d=drawing("a.excalidraw.md",{grid:true});await mk(fd,{vaultFiles:[SG],leaves:[{view:d}]});assert.equal(d.ups.length,0)}
// 51 script missing, in another folder, or Excalidraw missing: nothing
{const d=drawing("a.excalidraw.md");await mk(fd,{vaultFiles:[{path:"notes/x.md",basename:"x",extension:"md"}],leaves:[{view:d}]});assert.equal(d.ups.length,0)}
{const d=drawing("a.excalidraw.md");await mk(fd,{vaultFiles:[{path:"Other/Set Grid.md",basename:"Set Grid",extension:"md"}],leaves:[{view:d}]});assert.equal(d.ups.length,0)}
{const d=drawing("a.excalidraw.md");await mk(fd,{vaultFiles:[{path:"My/Scripts/Set Grid.md",basename:"Set Grid",extension:"md"}],exSettings:{scriptFolderPath:"My/Scripts/"},leaves:[{view:d}]});assert.equal(d.ups.length,1,"custom script folder")}
{const d=drawing("a.excalidraw.md");const mm=await mk(fd,{vaultFiles:[SG],leaves:[]});delete mm.app.plugins.plugins["obsidian-excalidraw-plugin"];mm.app.workspace.leaves=[{view:d}];mm.app.workspace.trigger("file-open");assert.equal(d.ups.length,0)}
// 52 waits for Excalidraw to finish loading the file
{const d=drawing("a.excalidraw.md",{loaded:false});d.semaphores.justLoaded=true;await mk(fd,{vaultFiles:[SG],leaves:[{view:d}]});runUntil(300);assert.equal(d.ups.length,0,"not loaded yet");
 d.isLoaded=true;runUntil(600);assert.equal(d.ups.length,0,"previous file still shown");d.textFileViewLoadedFile=d.file;runUntil(900);assert.equal(d.ups.length,0,"justLoaded");
 d.semaphores.justLoaded=false;runUntil(1200);assert.equal(d.ups.length,1)}
// 53 another file in the same tab: checked again; the old wait stops when the file changes
{const d=drawing("a.excalidraw.md",{loaded:false});m=await mk(fd,{vaultFiles:[SG],leaves:[{view:d}]});
 d.file={path:"b.excalidraw.md"};d.textFileViewLoadedFile=d.file;d.isLoaded=true;m.app.workspace.trigger("file-open");assert.equal(d.ups.length,1);runUntil(2000);assert.equal(d.ups.length,1,"the wait for a.excalidraw.md does nothing")
 d.st().gridModeEnabled=false;d.file={path:"a.excalidraw.md"};d.textFileViewLoadedFile=d.file;m.app.workspace.trigger("file-open");assert.equal(d.ups.length,2,"a opened again")}
// 54 turned off in settings
{const d=drawing("a.excalidraw.md");await mk(fd,{vaultFiles:[SG],leaves:[{view:d}],files:{"PLUGIN/settings.json":JSON.stringify({autoGrid:{enabled:false}})}});assert.equal(d.ups.length,0)}
// 55 gives up after 15 s if the drawing never loads, and stops after unload
{const d=drawing("a.excalidraw.md",{loaded:false});m=await mk(fd,{vaultFiles:[SG],leaves:[{view:d}]});runUntil(20000);assert.equal(timers.length,0,"no timer left");
 const d2=drawing("c.excalidraw.md",{loaded:false});m.app.workspace.leaves=[{view:d2}];m.app.workspace.trigger("file-open");m.p.onunload();d2.isLoaded=true;d2.textFileViewLoadedFile=d2.file;runUntil(25000);assert.equal(d2.ups.length,0)}
console.log("OK: scenarios 49-55 (auto grid) passed");

const nearS=(a,b,msg)=>assert.ok(Math.abs(a-b)<3,`${msg}: ${a} != ${b}`);
// 56-61 shape: pick "Shape" in the tools menu, the next pen stroke becomes a clean shape
const shapeEA=()=>{const r={els:{},view:null,style:{}};let id=0;
  const add=(type)=>(x,y,w,h)=>{const k=type[0]+id++;r.els[k]={id:k,type,x,y,width:w,height:h,angle:0};return k};
  const ea={style:r.style,reset(){},setView(v){r.view=v},addEllipse:add("ellipse"),addRect:add("rectangle"),addDiamond:add("diamond"),
    addLine(pts){const k="l"+id++;r.els[k]={id:k,type:"line",pts};return k},getElement:(k)=>r.els[k]};
  global.window.ExcalidrawAutomate={getAPI:()=>ea};return r};
const ring=(cx,cy,rx,ry,n=80)=>Array.from({length:n+6},(_,i)=>[cx+rx*Math.cos(i/n*2*Math.PI),cy+ry*Math.sin(i/n*2*Math.PI)]);
const pickShape=(m,x=300,y=300)=>{lp(m,x,y);m.ev("pointermove",620,x,y+40);m.ev("pointerup",630,x,y+40);m.p.menu.children[1].listeners.click({preventDefault(){}})};
// draws one stroke: points in drawing units, the fake Excalidraw stores them on the new freedraw element
const stroke=(m,t,pts,{strokeColor="#e03131",strokeWidth=2,groupIds=["g1"]}={})=>{m.down(t,100,100);const el=m.els().at(-1);
  Object.assign(el,{x:0,y:0,points:pts,strokeColor,strokeWidth,opacity:100,groupIds,frameId:null});m.ev("pointermove",t+20,160,100);m.ev("pointerup",t+60,160,100);runUntil(t+200);return el};
// 56 not on the pen tool: a notice, nothing armed
{const mm=await mk({type:"eraser",lastActiveTool:fd});const n0=notices.length;pickShape(mm);assert.equal(mm.p.shape,null);assert.ok(notices.slice(n0).some(n=>n.includes("pen")))}
// 57 circle: the stroke is replaced by an ellipse in one undo step, same color/width/group, clean look
{const r=shapeEA();m=await mk(fd);pickShape(m);assert.ok(m.p.shape,"armed");const pill=m.p.shape.pill;assert.ok(pill.text.includes("Draw a shape"));
 assert.equal(pill.style.left,"300px");
 const s=stroke(m,1000,ring(500,400,60,60));assert.ok(pill.removed,"label gone when the pen touches");assert.equal(m.p.shape,null,"one stroke only");
 const up=m.calls.filter(c=>c[0]==="scene").at(-1)[1];assert.equal(up.captureUpdate,"IMMEDIATELY");
 assert.ok(up.elements.find(e=>e.id===s.id).isDeleted,"hand-drawn stroke deleted");const made=up.elements.at(-1);
 assert.equal(made.type,"ellipse");nearS(made.width,120,"w");nearS(made.height,120,"h");nearS(made.x,440,"x");nearS(made.y,340,"y");
 assert.deepEqual(made.groupIds,["g1"]);assert.equal(r.view,m.view);
 assert.equal(r.style.strokeColor,"#e03131");assert.equal(r.style.strokeWidth,4,"pen width x2");assert.equal(r.style.roughness,0);assert.equal(r.style.backgroundColor,"transparent");
 // 58 the next stroke is a normal stroke again
 const n=m.calls.length;stroke(m,2000,ring(500,400,60,60));assert.equal(m.calls.length,n,"not converted")}
// 59 rotated rectangle keeps its angle (0..2pi); triangle -> closed line; open stroke -> straight line
{const r=shapeEA();m=await mk(fd);pickShape(m);
 const rot=(pts,a)=>pts.map(([x,y])=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)]);
 const box=[];for(const [a,b] of [[[0,0],[200,0]],[[200,0],[200,100]],[[200,100],[0,100]],[[0,100],[0,0]]])for(let i=0;i<30;i++)box.push([a[0]+(b[0]-a[0])*i/30,a[1]+(b[1]-a[1])*i/30]);box.push([0,0],[20,0]);
 stroke(m,1000,rot(box,-0.5));let made=m.calls.filter(c=>c[0]==="scene").at(-1)[1].elements.at(-1);
 assert.equal(made.type,"rectangle");nearS(made.width,200,"w");assert.ok(Math.abs(made.angle-(2*Math.PI-0.5))<0.02,"angle "+made.angle);
 pickShape(m);const tri=[];for(const [a,b] of [[[0,0],[160,0]],[[160,0],[80,-130]],[[80,-130],[0,0]]])for(let i=0;i<30;i++)tri.push([a[0]+(b[0]-a[0])*i/30,a[1]+(b[1]-a[1])*i/30]);tri.push([0,0]);
 stroke(m,3000,tri);made=m.calls.filter(c=>c[0]==="scene").at(-1)[1].elements.at(-1);assert.equal(made.type,"line");assert.equal(made.polygon,true);assert.equal(made.pts.length,4);
 pickShape(m);stroke(m,5000,Array.from({length:40},(_,i)=>[i*5,i*0.2]));made=m.calls.filter(c=>c[0]==="scene").at(-1)[1].elements.at(-1);
 assert.equal(made.type,"line");assert.equal(made.pts.length,2);nearS(made.pts[1][1],0,"snapped horizontal")}
// 59b switched to the eraser before drawing: that stroke doesn't count, still waiting
{shapeEA();m=await mk(fd);pickShape(m);m.view.excalidrawAPI.setActiveTool({type:"eraser"});const n=m.calls.length;stroke(m,1000,ring(500,400,60,60));
 assert.ok(m.p.shape,"still armed");assert.ok(!m.calls.slice(n).some(c=>c[0]==="scene"&&c[1].captureUpdate==="IMMEDIATELY"))}
// 60 not a shape (scribble): notice, the stroke stays
{shapeEA();m=await mk(fd);pickShape(m);const n0=notices.length;const s=stroke(m,1000,Array.from({length:200},(_,i)=>[i*2+30*Math.sin(i/5),60*Math.sin(i/7)+20*Math.cos(i/3)]));
 assert.ok(notices.slice(n0).some(n=>n.includes("no shape")));assert.ok(!s.isDeleted);assert.equal(m.p.shape,null)}
// 61 a tap keeps waiting; Esc or tapping the label cancels
{shapeEA();m=await mk(fd);pickShape(m);m.tap(1000,500,500);runUntil(1200);assert.ok(m.p.shape,"a tap is not the shape");
 m.p.h.keydown({key:"Escape"});assert.equal(m.p.shape,null);
 pickShape(m,300,300);const pill=m.p.shape.pill;pill.listeners.click({preventDefault(){}});assert.equal(m.p.shape,null);assert.ok(pill.removed)}
// 62 recognizer on hand-drawn-like strokes (wobble, noise, pen going past the start), 20 random draws each
{const {recognizeShape:RS}=P.math;let sd=1;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
 const poly=(vs,{noise=2,closed=true,per=40}={})=>{const o=[],rg=closed?[...vs,vs[0]]:vs;for(let i=0;i<rg.length-1;i++){const a=rg[i],b=rg[i+1];for(let k=0;k<per;k++){const q=k/per;o.push([a[0]+(b[0]-a[0])*q+(rnd()-.5)*noise,a[1]+(b[1]-a[1])*q+(rnd()-.5)*noise])}}
   if(closed)for(let k=0;k<4;k++)o.push([rg[0][0]+(rg[1][0]-rg[0][0])*k/per,rg[0][1]+(rg[1][1]-rg[0][1])*k/per]);else o.push(rg.at(-1));return o};
 const ell=(rx,ry,{rot=0,turns=1.06,wob=.04,noise=2}={})=>{const o=[],ph=rnd()*6;for(let i=0;i<150;i++){const q=ph+i/150*2*Math.PI*turns,k=1+wob*Math.sin(3*q+1),x=rx*k*Math.cos(q),y=ry*k*Math.sin(q);o.push([x*Math.cos(rot)-y*Math.sin(rot)+(rnd()-.5)*noise,x*Math.sin(rot)+y*Math.cos(rot)+(rnd()-.5)*noise])}return o};
 const cases={circle:[()=>ell(80,80),"circle"],wobblyCircle:[()=>ell(80,75,{wob:.08,noise:4}),"circle"],overdrawnO:[()=>ell(40,60,{turns:1.3}),"ellipse"],
  tiltedEllipse:[()=>ell(120,50,{rot:.6}),"ellipse"],square:[()=>poly([[0,0],[100,8],[94,106],[-6,98]],{noise:3}),"square"],
  rect:[()=>poly([[0,0],[200,0],[200,90],[0,90]]),"rectangle"],triangle:[()=>poly([[0,0],[0,120],[150,120]],{noise:4}),"triangle"],
  diamond:[()=>poly([[0,-60],[80,0],[0,60],[-80,0]]),"diamond"],pentagon:[()=>poly([0,1,2,3,4].map(i=>[100*Math.cos(i*1.2566-1.57),100*Math.sin(i*1.2566-1.57)])),"pentagon"],
  trapezoid:[()=>poly([[0,0],[200,0],[150,90],[50,90]]),"quadrilateral"],line:[()=>poly([[0,0],[150,140]],{closed:false,noise:3}),"line"],
  angle:[()=>poly([[0,0],[60,120],[120,0]],{closed:false}),"lines"],scribble:[()=>Array.from({length:200},(_,i)=>[i*2+30*Math.sin(i/5),60*Math.sin(i/7)+20*Math.cos(i/3)]),null],
  dot:[()=>[[0,0],[1,1],[2,0]],null]};
 for(const [k,[f,want]] of Object.entries(cases))for(let s=0;s<20;s++){sd=11+s*97;const r=RS(f());assert.equal(r?r.name:null,want,`${k} draw ${s}`)}
 sd=5;const sq=RS(poly([[0,0],[100,0],[100,100],[0,100]]));assert.equal(sq.angle,0);assert.equal(sq.w,sq.h,"square: equal sides");
 sd=5;const tr=RS(poly([[0,0],[173,100],[123,187],[-50,87]]));assert.ok(Math.abs(tr.angle-Math.PI/6)<0.03,"tilted rectangle keeps its angle");
 sd=5;const ln=RS(poly([[0,0],[200,6]],{closed:false,noise:3}));assert.ok(Math.abs(ln.points[1][1]-ln.points[0][1])<1e-9,"almost flat line snaps flat")}
console.log("OK: scenarios 56-62 (shape) passed");

// 69-71 hold at the end of a stroke: straight line
{const holdStroke=(m,{pts,moves,still=[[201,141],[203,139]],t0=0}={})=>{m.down(t0,100,100);const el=m.els().at(-1);
   Object.assign(el,{x:0,y:0,points:pts,strokeColor:"#1971c2",strokeWidth:1,opacity:100,groupIds:[],frameId:null});
   let t=t0;for(const [x,y] of moves){t+=40;m.ev("pointermove",t,x,y)}for(const [x,y] of still){t+=100;m.ev("pointermove",t,x,y)}return {el,t}};
 const path=Array.from({length:30},(_,i)=>[i*5,i*1.5+Math.sin(i)*3]);
 // 69 the stroke ends, a line from start to end replaces it in one undo step; the rest of the contact is ignored
 let r=shapeEA();m=await mk(fd);let {el,t}=holdStroke(m,{pts:path,moves:[[140,110],[180,130],[200,140]]});
 runUntil(t+450);assert.ok(!m.calls.some(c=>c[0]==="dispatch"),"not yet: 700 ms from the last real movement (t=120) is 820");runUntil(t+510);
 assert.deepEqual(m.calls.find(c=>c[0]==="dispatch"),["dispatch","pointerup",203,139],"Excalidraw's stroke ended where the pen is");
 assert.equal(m.state().newElement,null,"our own pointerup reached Excalidraw");runUntil(t+700);
 const up=m.calls.filter(c=>c[0]==="scene").at(-1)[1];assert.equal(up.captureUpdate,"IMMEDIATELY");assert.ok(up.elements.find(e=>e.id===el.id).isDeleted);
 let made=up.elements.at(-1);assert.equal(made.type,"line");assert.deepEqual(made.pts[0],path[0]);nearS(Math.hypot(...made.pts[1]),Math.hypot(...path.at(-1)),"length");
 assert.equal(r.style.strokeColor,"#1971c2");assert.equal(r.style.strokeWidth,2);
 m.ev("pointermove",t+950,300,300);assert.ok(m.res.stopped,"moves after it don't draw");m.ev("pointerup",t+1000,300,300);assert.ok(m.res.stopped);
 const n=m.calls.length;m.down(t+2000,50,50);assert.ok(!m.res.stopped,"next stroke is normal");m.ev("pointerup",t+2050,50,50);
 // almost flat: exactly horizontal
 r=shapeEA();m=await mk(fd);({t}=holdStroke(m,{pts:Array.from({length:20},(_,i)=>[i*10,i*0.5]),moves:[[150,105],[200,108]],still:[[200,108]]}));runUntil(t+900);
 made=m.calls.filter(c=>c[0]==="scene").at(-1)[1].elements.at(-1);assert.equal(made.pts[1][1],made.pts[0][1],"snapped flat")}
// 70 no line: pen keeps moving, short stroke, other tool, Shape waiting, turned off; holdMs from settings
{const mv=(m,n,x0=100)=>{let t=0;m.down(0,100,100);for(let i=1;i<=n;i++){t=i*300;m.ev("pointermove",t,x0+i*10,100)}return t};
 m=await mk(fd);let t=mv(m,6);runUntil(t+100);assert.ok(!m.calls.some(c=>c[0]==="dispatch"),"moving: 10px every 300ms");
 m=await mk(fd);m.down(0,100,100);m.ev("pointermove",40,112,100);runUntil(2000);assert.ok(!m.calls.some(c=>c[0]==="dispatch"),"12px stroke is too short");
 m=await mk({type:"eraser",lastActiveTool:fd});m.down(0,100,100);m.ev("pointermove",40,200,100);runUntil(2000);assert.ok(!m.calls.some(c=>c[0]==="dispatch"),"eraser");
 shapeEA();m=await mk(fd);pickShape(m);m.down(1000,100,100);m.ev("pointermove",1040,200,100);runUntil(3000);assert.ok(!m.calls.some(c=>c[0]==="dispatch"&&c[2]===200),"Shape waiting");
 m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({straightLine:{enabled:false}})}});m.down(0,100,100);m.ev("pointermove",40,200,100);runUntil(3000);assert.ok(!m.calls.some(c=>c[0]==="dispatch"));
 m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({straightLine:{holdMs:1200}})}});m.down(0,100,100);m.ev("pointermove",40,200,100);runUntil(1000);
 assert.ok(!m.calls.some(c=>c[0]==="dispatch"));runUntil(1300);assert.ok(m.calls.some(c=>c[0]==="dispatch"),"after 1.2 s")}
// 71 two finger tap: undo; not for one or three fingers, moving fingers (pinch), slow taps, pen mode off; touches are not blocked
{const T=(m,id,type,t,x,y)=>{m.ev(type,t,x,y,{pointerType:"touch",pointerId:id});return m.res.stopped};
 const tap2=async(opt={},f=(m)=>{T(m,2,"pointerdown",0,100,100);T(m,3,"pointerdown",40,200,100);T(m,2,"pointerup",150,100,100);T(m,3,"pointerup",180,200,100)})=>{const m=await mk(fd,opt);m.hist.undo=2;f(m);runUntil(1000);return m};
 m=await tap2();assert.equal(m.hist.undo,1,"one undo");assert.deepEqual(m.calls.filter(c=>c[0]==="history").map(c=>c[1]),["undo"]);
 m=await mk(fd);m.hist.undo=2;assert.equal(T(m,2,"pointerdown",0,100,100),false,"not blocked: Excalidraw still pans and zooms");
 m=await tap2({},(m)=>{T(m,2,"pointerdown",0,100,100);T(m,2,"pointerup",100,100,100)});assert.equal(m.hist.undo,2,"one finger");
 m=await tap2({},(m)=>{T(m,2,"pointerdown",0,100,100);T(m,3,"pointerdown",20,200,100);T(m,4,"pointerdown",40,300,100);[2,3,4].forEach((i)=>T(m,i,"pointerup",150,100*i-100,100))});assert.equal(m.hist.undo,2,"three fingers");
 m=await tap2({},(m)=>{T(m,2,"pointerdown",0,100,100);T(m,3,"pointerdown",40,200,100);T(m,3,"pointermove",80,240,100);T(m,2,"pointerup",150,100,100);T(m,3,"pointerup",180,240,100)});assert.equal(m.hist.undo,2,"pinch");
 m=await tap2({},(m)=>{T(m,2,"pointerdown",0,100,100);T(m,3,"pointerdown",40,200,100);T(m,2,"pointerup",350,100,100);T(m,3,"pointerup",380,200,100)});assert.equal(m.hist.undo,2,"too slow");
 m=await tap2({},(m)=>{T(m,2,"pointerdown",0,100,100);T(m,3,"pointerdown",200,200,100);T(m,2,"pointerup",250,100,100);T(m,3,"pointerup",280,200,100)});assert.equal(m.hist.undo,2,"second finger too late");
 m=await tap2({penMode:false});assert.equal(m.hist.undo,2,"pen mode off: fingers draw, no gesture");
 m=await tap2({files:{"PLUGIN/settings.json":JSON.stringify({twoFingerTap:{enabled:false}})}});assert.equal(m.hist.undo,2,"turned off");
 m=await tap2({},(m)=>{T(m,2,"pointerdown",0,100,100);T(m,3,"pointerdown",40,200,100);T(m,2,"pointercancel",150,100,100);T(m,3,"pointerup",180,200,100)});assert.equal(m.hist.undo,2,"cancelled");
 m=await tap2();T(m,5,"pointerdown",2000,100,100);T(m,6,"pointerdown",2030,200,100);T(m,5,"pointerup",2100,100,100);T(m,6,"pointerup",2120,200,100);assert.equal(m.hist.undo,0,"again: second undo")}
console.log("OK: scenarios 69-71 (hold to straighten, two finger tap) passed");



// 75-77 brush slider
{const M=P.math,bs={min:1,max:100,minWidth:0.25,maxWidth:8};
 // 75 scale: ends, geometric middle, inverse, presets
 nearS(M.brushWidth(1,bs),0.25);nearS(M.brushWidth(100,bs),8);nearS(M.brushWidth(50.5,bs),Math.sqrt(2));
 for(const v of [1,7,50,73,100])assert.equal(M.brushValue(M.brushWidth(v,bs),bs),v,"inverse "+v);
 assert.equal(M.brushValue(100,bs),100,"clamped");assert.equal(M.brushValue(0.01,bs),1);
 assert.ok(M.brushWidth(30,bs)<M.brushWidth(31,bs),"up = bigger");
 // 76 shown only with the pen tool in the active drawing; default once; follows Excalidraw's buttons; hides
 const brushEnv=async(opt={},tool=fd)=>{const m=await mk(tool,opt);const ce=el();ce.getBoundingClientRect=()=>({left:300,top:50,width:800,height:600});
   ce.removeClass=(k)=>{ce.classes=ce.classes.filter(c=>c!==k)};
   Object.assign(m.view,{contentEl:ce,getViewType:()=>"excalidraw"});m.app.workspace.getActiveViewOfType=()=>m.view;
   const tick=()=>intervals.at(-1)[0]();return {m,ce,tick,root:()=>document.body.children.filter(c=>c.classes.includes("qol-brush")&&!c.removed)}};
 let {m,ce,tick,root}=await brushEnv();assert.equal(intervals.at(-1)[1],200);tick();
 assert.equal(root().length,1);const r=root()[0];
 assert.deepEqual(r.children.filter(c=>c.classes.includes("qol-brush-label")).map(c=>c.text),["100","1","100%","10%"],"max above, min below; then the opacity");
 const track=r.children.find(c=>c.classes.includes("qol-brush-track"));const part=(k)=>track.children.find(c=>c.classes.includes(k));
 nearS(m.state().currentItemStrokeWidth,M.brushWidth(50,bs),"default 50");assert.equal(part("qol-brush-thumb").style.bottom,`${100*49/99}%`);
 const sc=m.calls.filter(c=>c[0]==="scene").at(-1)[1];assert.equal(sc.captureUpdate,"NEVER");
 {const k=390/(270+132);assert.equal(track.style.height,`${270*k}px`,"45% of 600, shrunk to fit with the opacity slider");
  assert.equal(r.style.left,"316px");assert.equal(r.style.top,`${50+(600-390-170)/2}px`)}
 assert.ok(ce.classes.includes("qol-brush-on"),"Excalidraw's buttons hidden");assert.ok(part("qol-brush-value").classes.includes("is-hidden"),"value only while dragging");
 const n=m.calls.length;tick();tick();assert.equal(root().length,1,"one slider");assert.equal(m.calls.length,n,"default set once");
 // Excalidraw's button picked: the slider follows
 m.state().currentItemStrokeWidth=undefined;m.state().currentItemStrokeWidthKey="extraBold";tick();assert.equal(part("qol-brush-thumb").style.bottom,`${100*(M.brushValue(4,bs)-1)/99}%`);
 // other tool: gone, buttons back
 m.state().activeTool={type:"selection"};tick();assert.equal(root().length,0);assert.ok(!ce.classes.includes("qol-brush-on"));
 m.state().activeTool=fd;tick();assert.equal(root().length,1,"back with the pen");assert.equal(m.state().currentItemStrokeWidthKey,"extraBold");
 assert.equal(m.state().currentItemStrokeWidth,undefined,"default not applied again in the same drawing");
 // no active drawing, or hidden view
 m.app.workspace.getActiveViewOfType=()=>null;tick();assert.equal(root().length,0);
 // 77 dragging: up = bigger, value shown while dragging, clamps, settings
 ({m,ce,tick,root}=await brushEnv({files:{"PLUGIN/settings.json":JSON.stringify({brushSlider:{default:10,max:50,hideStrokeButtons:false}})}}));tick();
 const r2=root()[0],tr=r2.children.find(c=>c.classes.includes("qol-brush-track"));const pt=(k)=>tr.children.find(c=>c.classes.includes(k));
 const s2={...bs,max:50};nearS(m.state().currentItemStrokeWidth,M.brushWidth(10,s2),"default from settings");assert.ok(!ce.classes.includes("qol-brush-on"));
 assert.equal(r2.children.find(c=>c.classes.includes("qol-brush-label")).text,"50");
 tr.getBoundingClientRect=()=>({top:100,height:200,left:0,width:28});let stop=0;const pe=(y,id=7)=>({clientY:y,pointerId:id,preventDefault(){},stopPropagation(){stop++}});
 tr.listeners.pointerdown(pe(100));assert.equal(stop,1,"kept from the drawing");assert.ok(!pt("qol-brush-value").classes.includes("is-hidden"));assert.equal(pt("qol-brush-value").text,"50","top = max");
 nearS(m.state().currentItemStrokeWidth,M.brushWidth(50,s2));
 tr.listeners.pointermove(pe(200));assert.equal(pt("qol-brush-value").text,"26","middle");
 tr.listeners.pointermove(pe(900));assert.equal(pt("qol-brush-value").text,"1","below: min");nearS(m.state().currentItemStrokeWidth,0.25);
 tr.listeners.pointermove(pe(100,8));assert.equal(pt("qol-brush-value").text,"1","other pointer ignored");
 m.state().currentItemStrokeWidth=8;tick();assert.equal(pt("qol-brush-value").text,"1","not moved by the sync while dragging");
 tr.listeners.pointermove(pe(900));
 tr.listeners.pointerup(pe(900));assert.ok(pt("qol-brush-value").classes.includes("is-hidden"),"value hidden after");
 m.p.onunload();assert.equal(root().length,0,"removed on unload");
 m=(await brushEnv({files:{"PLUGIN/settings.json":JSON.stringify({brushSlider:{enabled:false}})}}));m.tick();assert.equal(m.root().length,0,"turned off");
 m.m.p.onunload()}
console.log("OK: scenarios 75-77 (brush slider) passed");

// 78 brush kinds: menu above the slider, pen options only, width scale, follows Excalidraw's pens
{const M=P.math,bs={min:1,max:100,minWidth:0.25,maxWidth:8};
 const env=async(opt={})=>{const m=await mk(fd,opt);const ce=el();ce.getBoundingClientRect=()=>({left:300,top:50,width:800,height:600});ce.removeClass=(k)=>{ce.classes=ce.classes.filter(c=>c!==k)};
   Object.assign(m.view,{contentEl:ce,getViewType:()=>"excalidraw"});m.app.workspace.getActiveViewOfType=()=>m.view;const tick=()=>intervals.at(-1)[0]();tick();
   const r=document.body.children.filter(c=>c.classes.includes("qol-brush")&&!c.removed).at(-1);return {m,tick,r,kind:r.children.find(c=>c.classes.includes("qol-brush-kind")),
     menu:()=>r.children.find(c=>c.classes.includes("qol-brush-menu")&&!c.removed)}};
 let {m,tick,r,kind,menu}=await env();
 assert.equal(r.children[0],kind,"brush button on top");assert.equal(kind.icon,"pen-line");assert.equal(kind.attr["aria-label"],"Pen");
 let stop=0;kind.listeners.pointerdown({preventDefault(){},stopPropagation(){stop++}});assert.equal(stop,1,"kept from the drawing");
 kind.listeners.click();const items=menu().children;
 assert.deepEqual(items.map(i=>i.children[1].text),["Pen","Fineliner","Pencil","Fountain pen","Ink brush","Tapered","Marker","Highlighter","Steady","Outline"]);
 assert.ok(items[0].classes.includes("is-active"));assert.equal(items[7].children[0].icon,"highlighter");
 items[7].listeners.click();assert.equal(menu(),undefined,"closed after picking");
 let st=m.state();assert.equal(st.currentStrokeOptions.highlighter,true);assert.equal(st.currentStrokeOptions.options.thinning,0);assert.equal(st.currentItemStrokeVariability,"constant");
 nearS(st.currentItemStrokeWidth,M.brushWidth(50,bs)*4,"highlighter is 4x wider");assert.equal(kind.icon,"highlighter");
 assert.ok(m.calls.filter(c=>c[0]==="scene").every(c=>c[1].captureUpdate==="NEVER"),"no undo steps");
 assert.ok(!("currentItemStrokeColor" in m.calls.filter(c=>c[0]==="scene").at(-2)[1].appState),"color untouched");
 tick();tick();nearS(m.state().currentItemStrokeWidth,M.brushWidth(50,bs)*4,"sync keeps it");assert.equal(kind.icon,"highlighter");
 const thumb=r.children.find(c=>c.classes.includes("qol-brush-track")).children.find(c=>c.classes.includes("qol-brush-thumb"));assert.equal(thumb.style.bottom,`${100*49/99}%`,"slider stays at 50");
 // back to the plain pen
 kind.listeners.click();menu().children[0].listeners.click();assert.equal(m.state().currentStrokeOptions,null);assert.equal(m.state().currentItemStrokeVariability,"variable");nearS(m.state().currentItemStrokeWidth,M.brushWidth(50,bs));
 // an Excalidraw custom pen picked elsewhere: no brush highlighted
 m.state().currentStrokeOptions={highlighter:false,options:{thinning:0.123}};tick();assert.equal(kind.attr["aria-label"],"Custom pen");kind.listeners.click();assert.ok(menu().children.every(i=>!i.classes.includes("is-active")));
 // tapping elsewhere closes the menu
 m.ev("pointerdown",5000,10,10);assert.equal(menu(),undefined);
 // every brush is a valid Excalidraw pen
 for(const id of ["fineliner","pencil","fountain","brush","calligraphy","marker","smooth","outline"]){kind.listeners.click();const it=menu().children.find(i=>i.children[1].text&&i.children[0].icon);menu().children[["pen","fineliner","pencil","fountain","brush","calligraphy","marker","highlighter","smooth","outline"].indexOf(id)].listeners.click();
   const o=m.state().currentStrokeOptions;assert.ok(o&&o.options&&"thinning" in o.options&&"start" in o.options&&"end" in o.options&&typeof o.highlighter==="boolean"&&typeof o.hasOutline==="boolean",id);tick();assert.ok(!kind.attr["aria-label"].includes("Custom"),id+" recognized")}
 m.p.onunload();
 // list from settings, unknown names skipped
 ({m,r,kind,menu}=await env({files:{"PLUGIN/settings.json":JSON.stringify({brushSlider:{brushes:["marker","nope","pen"]}})}}));kind.listeners.click();
 assert.deepEqual(menu().children.map(i=>i.children[1].text),["Marker","Pen"]);m.p.onunload()}
console.log("OK: scenario 78 (brush kinds) passed");

// 79 opacity slider below the size slider
{const env=async(opt={},H=1000)=>{const m=await mk(fd,opt);const ce=el();ce.getBoundingClientRect=()=>({left:0,top:0,width:800,height:H});ce.removeClass=(k)=>{ce.classes=ce.classes.filter(c=>c!==k)};
   Object.assign(m.view,{contentEl:ce,getViewType:()=>"excalidraw"});m.app.workspace.getActiveViewOfType=()=>m.view;const tick=()=>intervals.at(-1)[0]();tick();
   const r=document.body.children.filter(c=>c.classes.includes("qol-brush")&&!c.removed).at(-1);const tracks=r.children.filter(c=>c.classes.includes("qol-brush-track"));
   const part=(tr,k)=>tr&&tr.children.find(c=>c.classes.includes(k));return {m,ce,tick,r,size:tracks[0],op:tracks[1],part}};
 let {m,ce,tick,r,size,op,part}=await env();
 assert.ok(op&&op.classes.includes("qol-brush-opacity"),"second slider");assert.ok(ce.classes.includes("qol-opacity-on"),"Excalidraw's opacity slider hidden");
 assert.equal(m.state().currentItemOpacity,100,"default 100%");assert.equal(part(op,"qol-brush-thumb").style.bottom,"100%");
 assert.ok(m.calls.filter(c=>c[0]==="scene").every(c=>c[1].captureUpdate==="NEVER"));
 assert.equal(size.style.height,"450px","tall drawing: 45%");assert.equal(op.style.height,"220px","and 22%");
 op.getBoundingClientRect=()=>({top:500,height:200});const pe=(y,id=9)=>({clientY:y,pointerId:id,preventDefault(){},stopPropagation(){}});
 op.listeners.pointerdown(pe(600));assert.equal(m.state().currentItemOpacity,55,"middle");assert.equal(part(op,"qol-brush-value").text,"55%");assert.ok(!part(op,"qol-brush-value").classes.includes("is-hidden"));
 assert.ok(part(size,"qol-brush-value").classes.includes("is-hidden"),"only the slider you drag shows its value");
 op.listeners.pointermove(pe(2000));assert.equal(m.state().currentItemOpacity,10,"min 10%");
 m.state().currentItemOpacity=80;tick();assert.equal(part(op,"qol-brush-value").text,"10%","not moved while dragging");
 op.listeners.pointerup(pe(2000));tick();assert.equal(part(op,"qol-brush-thumb").style.bottom,`${100*70/90}%`,"follows Excalidraw after");
 const w=m.state().currentItemStrokeWidth;op.listeners.pointerdown(pe(500));op.listeners.pointerup(pe(500));assert.equal(m.state().currentItemStrokeWidth,w,"size untouched");
 m.p.onunload();assert.ok(!ce.classes.includes("qol-opacity-on"));
 ({m,ce,r,op}=await env({files:{"PLUGIN/settings.json":JSON.stringify({brushSlider:{opacity:{default:60,min:20,hideOpacitySlider:false}}})}}));
 assert.equal(m.state().currentItemOpacity,60);assert.ok(!ce.classes.includes("qol-opacity-on"));assert.ok(r.children.some(c=>c.text==="20%"));m.p.onunload();
 ({m,ce,r,op}=await env({files:{"PLUGIN/settings.json":JSON.stringify({brushSlider:{opacity:{enabled:false}}})}}));
 assert.equal(op,undefined,"off: one slider");assert.equal(m.state().currentItemOpacity,undefined);assert.ok(!ce.classes.includes("qol-opacity-on"));m.p.onunload()}
console.log("OK: scenario 79 (opacity slider) passed");

// 80 the last brush, size and opacity are remembered (data.json), also after closing Obsidian
{const M=P.math,bs={min:1,max:100,minWidth:0.25,maxWidth:8};
 const env=async(opt={})=>{const m=await mk(fd,opt);const ce=el();ce.getBoundingClientRect=()=>({left:0,top:0,width:800,height:1000});ce.removeClass=(k)=>{ce.classes=ce.classes.filter(c=>c!==k)};
   Object.assign(m.view,{contentEl:ce,getViewType:()=>"excalidraw"});m.app.workspace.getActiveViewOfType=()=>m.view;const tick=()=>intervals.at(-1)[0]();tick();await null;
   const r=document.body.children.filter(c=>c.classes.includes("qol-brush")&&!c.removed).at(-1);const tracks=r.children.filter(c=>c.classes.includes("qol-brush-track"));
   const kind=r.children.find(c=>c.classes.includes("qol-brush-kind"));
   const pick=(name)=>{kind.listeners.click();r.children.find(c=>c.classes.includes("qol-brush-menu")&&!c.removed).children.find(i=>i.children[1].text===name).listeners.click()};
   tracks.forEach(t=>t.getBoundingClientRect=()=>({top:0,height:100}));const pe=(y,id=5)=>({clientY:y,pointerId:id,preventDefault(){},stopPropagation(){}});
   const drag=(tr,y)=>{tr.listeners.pointerdown(pe(y));tr.listeners.pointermove(pe(y));tr.listeners.pointerup(pe(y))};
   return {m,tick,kind,pick,drag,size:tracks[0],op:tracks[1]}};
 const flush=async()=>{for(let i=0;i<5;i++)await null};
 let e=await env();await flush();assert.equal(e.m.app.saves,undefined,"opening saves nothing");
 e.pick("Highlighter");await flush();assert.deepEqual(e.m.app.data.brush,{kind:"highlighter",size:50,opacity:100});
 e.size.listeners.pointerdown(pe0=({clientY:0,pointerId:5,preventDefault(){},stopPropagation(){}}));e.size.listeners.pointermove({...pe0,clientY:10});await flush();
 assert.equal(e.m.app.saves,1,"not saved while dragging");e.size.listeners.pointerup(pe0);await flush();assert.equal(e.m.app.saves,2,"saved when the pen lifts");
 e.drag(e.op,50);await flush();assert.deepEqual(e.m.app.data.brush,{kind:"highlighter",size:90,opacity:55});
 // an Excalidraw custom pen: the last brush of ours is kept
 e.m.state().currentStrokeOptions={options:{thinning:0.1}};e.tick();e.drag(e.size,90);await flush();assert.equal(e.m.app.data.brush.kind,"highlighter");assert.equal(e.m.app.data.brush.size,11);
 const saved=JSON.parse(JSON.stringify(e.m.app.data));e.m.p.onunload();
 // closing and opening again: everything comes back
 e=await env({data:saved});let st=e.m.state();
 assert.equal(st.currentStrokeOptions.highlighter,true,"brush back");nearS(st.currentItemStrokeWidth,M.brushWidth(11,bs)*4,"size back");assert.equal(st.currentItemOpacity,55,"opacity back");assert.equal(e.kind.icon,"highlighter");
 e.m.p.onunload();
 // remember off: defaults, nothing saved
 e=await env({data:saved,files:{"PLUGIN/settings.json":JSON.stringify({brushSlider:{remember:false}})}});st=e.m.state();
 assert.equal(st.currentStrokeOptions,undefined);nearS(st.currentItemStrokeWidth,M.brushWidth(50,bs));assert.equal(st.currentItemOpacity,100);e.pick("Marker");await flush();assert.equal(e.m.app.saves,undefined);e.m.p.onunload();
 // the saved brush was removed from the list: plain pen, saved size kept
 e=await env({data:saved,files:{"PLUGIN/settings.json":JSON.stringify({brushSlider:{brushes:["pen","marker"]}})}});st=e.m.state();
 assert.equal(st.currentStrokeOptions,undefined);nearS(st.currentItemStrokeWidth,M.brushWidth(11,bs));e.m.p.onunload();
 // data.json unreadable: the plugin still starts, with the defaults
 e=await env({dataFails:true});nearS(e.m.state().currentItemStrokeWidth,M.brushWidth(50,bs));e.pick("Pencil");await flush();assert.equal(e.m.app.data.brush.kind,"pencil");e.m.p.onunload()}
console.log("OK: scenario 80 (brush memory) passed");

// 81 hold at the end of a stroke: a closed shape becomes that shape, the rest a straight line
{const N=48;const ring=(f)=>Array.from({length:N+4},(_,i)=>f(2*Math.PI*i/N));
 const sq=(L)=>{const p=[];for(let i=0;i<=12;i++)p.push([i*L/12,0]);for(let i=1;i<=12;i++)p.push([L,i*L/12]);for(let i=1;i<=12;i++)p.push([L-i*L/12,L]);for(let i=1;i<=13;i++)p.push([0,L-i*L/12]);return p.map(([x,y])=>[x+Math.sin(x*7+y)*1.2,y+Math.cos(x+y*5)*1.2])};
 const tri=(L)=>{const A=[0,0],B=[L,0],C=[L/2,L*0.87],seg=(p,q)=>Array.from({length:14},(_,i)=>[p[0]+(q[0]-p[0])*i/14,p[1]+(q[1]-p[1])*i/14]);return [...seg(A,B),...seg(B,C),...seg(C,A),[2,1]]};
 // the pen goes round and comes back near the start (moving), then stays still there
 const hold=async(pts,opt={},moves)=>{shapeEA();const m=await mk(fd,opt);m.down(0,100,100);const el=m.els().at(-1);
   Object.assign(el,{x:0,y:0,points:pts,strokeColor:"#2f9e44",strokeWidth:1,opacity:100,groupIds:[],frameId:null});
   let t=0;for(const [x,y] of (moves||[[160,40],[220,100],[160,160],[110,130],[104,112],[100,104],[108,100],[100,96],[108,92],[100,92],[108,96],[100,100],[108,104],[100,104],[108,100],[100,96]])){t+=100;m.ev("pointermove",t,x,y)}
   const early=m.calls.some(c=>c[0]==="dispatch");for(const [x,y] of [[105,93],[104,93]]){t+=100;m.ev("pointermove",t,x,y)}runUntil(t+900);
   const sc=m.calls.filter(c=>c[0]==="scene").at(-1);return {early,made:sc&&sc[1].elements.at(-1),up:sc&&sc[1],el,m}};
 let r=await hold(ring((a)=>[60+60*Math.cos(a)+Math.sin(a*5),60*Math.sin(a)+Math.cos(a*3)]));
 assert.equal(r.early,false,"still drawing near the start: not yet");assert.equal(r.made.type,"ellipse","circle");nearS(r.made.w||2*r.made.rx||r.made.width,120,"size");
 assert.ok(r.up.elements.find(e=>e.id===r.el.id).isDeleted,"stroke replaced");assert.equal(r.up.captureUpdate,"IMMEDIATELY","one undo step");
 r=await hold(sq(100));assert.equal(r.made.type,"rectangle","square");
 r=await hold(tri(120));assert.equal(r.made.type,"line","triangle: closed line");assert.ok(r.made.polygon,"triangle filled shape");
 // open strokes stay straight lines: an arc, a V
 const arc=Array.from({length:N},(_,i)=>{const a=Math.PI+Math.PI*i/(N-1);return [80+80*Math.cos(a),80+80*Math.sin(a)]});
 r=await hold(arc,{},[[140,40],[200,100],[260,100]]);assert.equal(r.made.type,"line");assert.equal(r.made.pts.length,2,"arc: straight line");
 r=await hold([...Array.from({length:20},(_,i)=>[i*4,i*6]),...Array.from({length:20},(_,i)=>[80+i*4,120-i*6])],{},[[140,160],[200,100]]);assert.equal(r.made.pts.length,2,"V: straight line");
 // shapes off: a circle is a straight line too
 r=await hold(ring((a)=>[60+60*Math.cos(a),60*Math.sin(a)]),{files:{"PLUGIN/settings.json":JSON.stringify({straightLine:{shapes:false}})}});assert.equal(r.made.type,"line");assert.equal(r.made.pts.length,2)}
console.log("OK: scenario 81 (hold: shapes) passed");

// 13 double tap area follows the zoom, within 8..30 px
const dt=async(z,dy)=>{const m=await mk(fd,{zoom:z});m.tap(0,100,100);m.tap(200,100,100+dy);runUntil(1000);return tools(m).length===1};
assert.ok(await dt(1,15)&&!await dt(1,17),"zoom 1: 16px");
assert.ok(await dt(1.5,23)&&!await dt(1.5,25),"zoom 1.5: 24px");
assert.ok(await dt(4,29)&&!await dt(4,32),"zoom 4: max 30px");
assert.ok(await dt(0.75,11)&&!await dt(0.75,13),"zoom 0.75: 12px");
assert.ok(await dt(0.2,7)&&!await dt(0.2,10),"zoom 0.2: min 8px");
console.log("OK: scenario 13 (zoom) passed");

// 14 settings.json: created with all defaults when missing
m=await mk(fd);const written=JSON.parse(m.adapter.files["PLUGIN/settings.json"]);
assert.deepEqual(Object.keys(written),["doubleTap","optionsMode","colorMenu","commandMenu","straightLine","twoFingerTap","brushSlider","shapes","autoGrid","plot3d","tapDots","functionPlot"]);assert.equal(written.doubleTap.distance,16);assert.equal(written.colorMenu.swatchSizePx,38);
// 15 partial / wrong-typed user file: user values kept, wrong types reset, missing keys added, unknown keys kept
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({doubleTap:{distance:40,maxGapMs:"fast"},myNote:"hi"})}});
const merged=JSON.parse(m.adapter.files["PLUGIN/settings.json"]);
assert.equal(merged.doubleTap.distance,40);assert.equal(merged.doubleTap.maxGapMs,300);assert.equal(merged.optionsMode.longPressMs,500);assert.equal(merged.myNote,"hi");
m.tap(0,100,100);m.tap(200,100,129);runUntil(1000);assert.equal(tools(m).length,1,"distance 40 at zoom 1 -> capped at 30px, 29px works");
// 16 complete file is not rewritten
const full=JSON.stringify(written,null,2)+"\n";const weird=full.replace("{","{ ");m=await mk(fd,{files:{"PLUGIN/settings.json":weird}});assert.equal(m.adapter.files["PLUGIN/settings.json"],weird);
// 17 invalid JSON: defaults used, file untouched, notice shown
m=await mk(fd,{files:{"PLUGIN/settings.json":"{ oops"}});assert.equal(m.adapter.files["PLUGIN/settings.json"],"{ oops");assert.equal(m.p.settings.doubleTap.distance,16);assert.ok(notices.some(n=>n.includes("not valid JSON")));
m.tap(0,100,100);m.tap(200,100,100);runUntil(1000);assert.equal(tools(m).length,1);
// 17b settings.json can't be written: the plugin still starts, with the defaults
{const n0=notices.length;const ro=await mk(fd,{});ro.adapter.write=async()=>{throw new Error("EACCES: read-only")};delete ro.adapter.files["PLUGIN/settings.json"];
 await ro.p.loadSettings();assert.equal(ro.p.settings.doubleTap.distance,16);assert.ok(notices.slice(n0).some(n=>n.includes("could not save")&&n.includes("EACCES")));
 ro.tap(0,100,100);ro.tap(200,100,100);runUntil(1000);assert.equal(tools(ro).length,1,"gestures work")}
// 18 feature switches
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({doubleTap:{enabled:false}})}});m.tap(0,100,100);m.tap(200,100,100);runUntil(1000);assert.equal(m.calls.length,0);
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({optionsMode:{enabled:false}})}});lp(m);assert.equal(m.p.opts,null);assert.equal(m.calls.length,0);
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({colorMenu:{enabled:false}})}});lp(m);assert.ok(m.p.opts);
assert.deepEqual(m.p.opts.hint.children.filter(c=>c.icon).map(c=>c.icon),["undo-2","redo-2","command"],"no palette icon");m.ev("pointermove",650,300,240);assert.equal(m.p.menu,null);
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({tapDots:{remove:false}})}});m.tap(0,100,100);m.tap(200,100,100);runUntil(1000);assert.equal(tools(m).length,1);assert.ok(m.els().every(e=>!e.isDeleted));
// 19 long press time and swatch size from settings
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({optionsMode:{longPressMs:900},colorMenu:{swatchSizePx:50}})}});m.down(0,300,300);runUntil(600);assert.equal(m.p.opts,null);runUntil(950);
assert.ok(m.p.opts);m.ev("pointermove",960,300,250);assert.ok(m.p.menu);assert.equal(m.p.menu.children[0].style.width,"50px");assert.equal(m.p.menu.children[0].style.margin,"-25px 0 0 -25px");
// 20 reload command picks up edits
m=await mk(fd);m.adapter.files["PLUGIN/settings.json"]=JSON.stringify({doubleTap:{enabled:false}});await m.p.cmds["reload-settings"].callback();assert.equal(m.p.settings.doubleTap.enabled,false);
console.log("OK: scenarios 14-20 (settings.json) passed");

// ---------- function plot ----------
const {compileExpression:C,parseRange:R,buildPlot:B,formatNumber:F}=P.math;
const near=(a,b,msg)=>assert.ok(Math.abs(a-b)<1e-9,`${msg}: ${a} != ${b}`);
const ev1=(src,x=0)=>C(src)(x);
// 21 parser: precedence, implicit product, constants, functions
near(ev1("1+2*3"),7,"precedence");near(ev1("-x^2",3),-9,"-x^2");near(ev1("2^-1"),0.5,"2^-1");near(ev1("2^3^2"),512,"right assoc");
near(ev1("1/2x",4),2,"1/2x=(1/2)x");near(ev1("2x",3),6,"2x");near(ev1("2sin(x)",Math.PI/2),2,"2sin");near(ev1("(x+1)(x-1)",3),8,"(x+1)(x-1)");
near(ev1("2pi"),2*Math.PI,"2pi");near(ev1("e^x",1),Math.E,"e^x");near(ev1("ln(e)"),1,"ln");near(ev1("log(e)"),1,"log natural");near(ev1("log10(100)"),2,"log10");
near(ev1("x**2",5),25,"**");near(ev1("max(1, x, 3)",7),7,"max");near(ev1("sqrt(16)+abs(-2)"),6,"sqrt abs");near(ev1("3·x×2−1",1),5,"unicode ops");near(ev1("[x+1]*2",1),4,"brackets");
near(ev1("Sin(PI/2)"),1,"case insensitive");near(ev1("1.5e2"),150,"scientific");near(ev1(".5"),0.5,".5");
// 22 parser errors are readable
const err=(fn,re)=>{assert.throws(fn,(e)=>{assert.match(e.message,re);return true})};
err(()=>C("sinx"),/Write sin\(x\) instead of sinx/);err(()=>C("0,5x"),/dot for decimals/);err(()=>C("sin(x"),/Missing "\)"/);
err(()=>C("y+1"),/Unknown name "y"/);err(()=>C(""),/Write a function/);err(()=>C("2+"),/ends too early/);err(()=>C("sin x"),/parentheses/);
err(()=>C("x)"),/Unexpected "\)"/);err(()=>C("2 $ 3"),/Unexpected "\$"/);err(()=>C("sin(1,2)"),/one value/);
// 23 range formats
for(const src of ["x = (0, 2pi)","(0, 2pi)","[0; 2pi]","0, 2pi","x=(0,2*pi)","x in [0, 2pi]"]){const r=R(src);near(r.x0,0,src);near(r.x1,2*Math.PI,src)}
assert.deepEqual(R("(-pi/2, pi/2)").labels,["-pi/2","pi/2"]);
const sw2=R("(3, -1)");assert.deepEqual([sw2.x0,sw2.x1,...sw2.labels],[-1,3,"-1","3"]);
near(R("(min(1,2), 5)").x0,1,"comma inside function");
err(()=>R("(0, x)"),/x can't be used/);err(()=>R("(0,5, 3)"),/dot for decimals/);err(()=>R("(1, 1)"),/different/);err(()=>R("5"),/\(x0, x1\)/);err(()=>R("(ln(0), 1)"),/not a number/);
// 24 layout: x^2 on (-2,2): axes at zero, curve spans the box, single segment
let pl=B(C("x^2"),-2,2,{width:200,height:100,samples:401});
assert.equal(pl.segments.length,1);assert.ok(pl.xAxisAtZero&&pl.yAxisAtZero);near(pl.yAxisX,100,"y axis at x=0");near(pl.ylo,0,"ylo");near(pl.yhi,4,"yhi");
const xsOf=pl.segments[0].map(p=>p[0]);near(Math.min(...xsOf),0,"left");near(Math.max(...xsOf),200,"right");
assert.ok(pl.segments[0].every(([x,y])=>y>=0&&y<=100),"inside the box");
// 25 tan: clipped and split at asymptotes; 1/x split at 0
pl=B(C("tan(x)"),-3,3,{width:200,height:100,samples:600});assert.ok(pl.segments.length>=3,"tan has 3 branches: "+pl.segments.length);assert.ok(pl.yhi<1000,"asymptotes clipped");
pl=B(C("1/x"),-1,1,{width:200,height:100,samples:400});assert.equal(pl.segments.length,2);
// 26 sqrt mostly undefined, nowhere defined, constant, offset range
pl=B(C("sqrt(x)"),-5,1,{width:200,height:100,samples:400});assert.equal(pl.segments.length,1);assert.ok(pl.segments[0][0][0]>160,"starts near x=0");
err(()=>B(C("sqrt(x)"),-5,-1,{width:200,height:100,samples:100}),/not defined anywhere/);
pl=B(C("3"),0,1,{width:200,height:100,samples:50});near(pl.ylo,0,"constant: range reaches 0");near(pl.yhi,3,"constant: its value is the top label");assert.ok(pl.xAxisAtZero);
pl=B(C("int(1, 1, 100)"),1,100,{width:200,height:100,samples:50});near(pl.yhi,99,"int(1,1,100) = 99 labelled");near(pl.xAxisY,pl.sy(0),"x axis at y=0");
pl=B(C("-2"),0,1,{width:200,height:100,samples:50});near(pl.ylo,-2,"negative constant");near(pl.yhi,0,"negative constant");
pl=B(C("0"),0,1,{width:200,height:100,samples:50});near(pl.ylo,-1,"zero constant");near(pl.yhi,1,"zero constant");
pl=B(C("x^2+10"),0,1,{width:200,height:100,samples:50});assert.equal(pl.xAxisAtZero,false);near(pl.xAxisY,100,"x axis at bottom");assert.equal(pl.yAxisX,0);
assert.equal(F(10),"10");assert.equal(F(3.14159),"3.14");assert.equal(F(-1e-15),"0");assert.equal(F(123456),"1.2e+5");
// 27 insertPlot drives ExcalidrawAutomate: grouped, on top, centered on pointer (or screen when pointer is off screen)
const mkEA=(pointer)=>{const r={lines:[],arrows:[],texts:[],groups:[],dots:[],added:null,style:{}};let id=0;
  const ea={style:r.style,reset(){},setView(v){r.view=v},getViewLastPointerPosition:()=>pointer,measureText:(t)=>({width:t.length*8,height:16}),
    addLine(pts){const i="l"+id++;r.lines.push(pts);(r.els||(r.els={}))[i]={id:i,bg:r.style.backgroundColor,sw:r.style.strokeWidth};return i},getElement(i){return r.els&&r.els[i]},addEllipse(x,y,w,h){r.dots.push([x+w/2,y+h/2,w,{...r.style}]);return "e"+id++},addArrow(pts,o){r.arrows.push([pts,o]);return "a"+id++},addText(x,y,t,o){r.texts.push([x,y,t,o]);return "t"+id++},
    addToGroup(ids){r.groups.push(ids)},async addElementsToView(...a){r.added=a;return true}};
  global.window.ExcalidrawAutomate={getAPI:(v)=>{r.apiView=v;return ea}};return r};
m=await mk(fd);const view=m.p.findView(m.canvas);
Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800,currentItemStrokeColor:"#e03131",currentItemFontFamily:5,currentItemStrokeWidth:2});
let r=mkEA({x:400,y:300});await m.p.insertPlot(view,"sin(x)","(0, 2pi)");
assert.equal(r.apiView,view);assert.equal(r.view,view);assert.deepEqual(r.added,[false,true,true]);
assert.equal(r.arrows.length,0,"no Excalidraw arrowheads");const curveLines=()=>r.lines.filter(l=>l.length>3);assert.equal(curveLines().length,1);
assert.equal(r.lines.length,4+1+4,"2 axes + 2 tips + curve + 4 ticks");
assert.equal(r.groups.length,1);assert.equal(r.groups[0].length,r.lines.length+r.arrows.length+r.texts.length,"everything grouped");
assert.equal(r.style.strokeColor,"#e03131");assert.equal(r.style.roughness,0);assert.equal(r.style.fontFamily,5);
const allX=curveLines()[0].map(p=>p[0]);near(Math.min(...allX),400-120,"curve left = pointer - width/2");near(Math.max(...allX),400+120,"curve right");
assert.ok(r.texts.map(t=>t[2]).join("").includes("y=sin(x)")&&r.texts.some(t=>t[2]==="2pi")&&r.texts.some(t=>t[2]==="0"),"labels");
r=mkEA({x:5000,y:5000});await m.p.insertPlot(view,"x^2","(0,1)");near(Math.min(...curveLines()[0].map(p=>p[0])),500-120,"off-screen pointer -> screen center");
m.state().zoom={value:2};r=mkEA({x:400,y:300});const ws=[];{const e0=global.window.ExcalidrawAutomate.getAPI();const al=e0.addLine;e0.addLine=(pts)=>{ws.push([pts.length,e0.style.strokeWidth]);return al(pts)}}
await m.p.insertPlot(view,"x^2","(0,1)");near(Math.max(...curveLines()[0].map(p=>p[0]))-Math.min(...curveLines()[0].map(p=>p[0])),120,"size divided by zoom");
assert.ok(ws.some(([n,w])=>n>3&&w===1.25),"curve width 2.5px / zoom 2");assert.ok(ws.some(([n,w])=>n===2&&w===0.75),"axis width 1.5px / zoom 2");
const tips=r.lines.filter(l=>l.length===3);assert.equal(tips.length,2);near(Math.hypot(tips[0][0][0]-tips[0][1][0],tips[0][0][1]-tips[0][1][1]),Math.hypot(4,2.4),"tip size 8px / zoom");
assert.ok(r.texts.filter(t=>t[3]).every(t=>["left","center","right"].includes(t[3].textAlign)),"labels anchored with textAlign");
assert.ok(!r.texts.some(t=>t[2]==="0"&&t[3].textAlign==="right"),"no redundant y=0 label when the x axis is at 0");
// labels off; bad input never touches the drawing
m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({functionPlot:{labels:false}})}});Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800});
r=mkEA({x:400,y:300});await m.p.insertPlot(m.p.findView(m.canvas),"x","(0,1)");assert.equal(r.texts.length,0);assert.equal(r.lines.length,5,"2 axes + 2 tips + curve");
r=mkEA({x:400,y:300});await assert.rejects(m.p.insertPlot(m.p.findView(m.canvas),"sinx","(0,1)"),/sin\(x\)/);assert.equal(r.added,null);
console.log("OK: scenarios 21-27 (function plot) passed");

// ---------- advanced functions ----------
const {parseFunctions:PF,gamma:G,erf:ERF}=P.math;
const close=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg}: ${a} vs ${b}`);
// 28 integrals: default t, explicit variable, x in bounds and body, endpoint singularity, reversed bounds
close(ev1("int(t^2, 0, x)",3),9,1e-9,"int t^2");close(ev1("int(e^(-t^2), 0, x)",10),Math.sqrt(Math.PI)/2,1e-7,"gaussian");
close(ev1("int(sin(t)/t, 0, x)",1),0.946083070367183,1e-9,"Si(1), 0/0 at t=0 never evaluated");
close(ev1("int(u*x, u, 0, 2)",5),10,1e-9,"explicit var u, x in body");close(ev1("int(1, x, 0)",3),-3,1e-12,"reversed bounds");
close(ev1("int(int(1, s, 0, t), 0, x)",2),2,1e-9,"nested");close(ev1("int(1/sqrt(t), 0, 1)"),2,0.05,"integrable singularity, approx");
// 29 derivatives: d(x^3) at 2 = 12, d(d(sin)) = -sin, d of an integral = integrand, explicit variable
close(ev1("d(x^3)",2),12,1e-6,"d x^3");close(ev1("d(d(sin(x)))",1),-Math.sin(1),1e-3,"second derivative");
close(ev1("d(int(e^(-t^2), 0, x))",0.7),Math.exp(-0.49),1e-6,"FTC");close(ev1("int(d(t^2, t), 0, x)",3),9,1e-6,"d with explicit var");
// 30 piecewise and comparisons
near(ev1("if(x < 0, -x, x^2)",-3),3,"if true");near(ev1("if(x < 0, -x, x^2)",3),9,"if false");assert.ok(Number.isNaN(ev1("if(x > 0, 1)",-1)),"if without else is undefined");
near(ev1("(x >= 1)*x",2),2,"iverson");near(ev1("(x >= 1)*x",0.5),0,"iverson 0");near(ev1("if(0 < x < 1, 1, 0)",0.5),1,"chain");near(ev1("if(0 < x < 1, 1, 0)",2),0,"chain false");
near(ev1("if(x<0 or x>2, 1, 0)",3),1,"or");near(ev1("if(x>0 and x<2, 1, 0)",3),0,"and");near(ev1("if(x>0 && x<2, 1, 0)",1),1,"&&");
near(ev1("if(x = 1, 5, 6)",1),5,"= as ==");near(ev1("if(x != 1, 5, 6)",1),6,"!=");near(ev1("if(x ≤ 1, 5, 6)",1),5,"≤");
near(ev1("1+2 < 4"),1,"+ binds tighter than <");near(ev1("if(x<0, 1/0, 2)",1),2,"lazy: other branch not evaluated issue-free");
// 31 sums, products, factorial
near(ev1("sum(k, k, 1, 100)"),5050,"sum");close(ev1("sum(x^k/k!, k, 0, 15)",1),Math.E,1e-9,"taylor e");near(ev1("prod(k, k, 1, 5)"),120,"prod");
near(ev1("5!"),120,"5!");near(ev1("2x!",3),12,"2*(x!)");near(ev1("3!^2"),36,"! before ^");close(ev1("0.5!"),Math.sqrt(Math.PI)/2,1e-9,"gamma factorial");
near(ev1("sum(k, k, 1, x)",3.7),6,"bounds rounded inwards");near(ev1("sum(1, k, 5, 1)"),0,"empty sum");assert.ok(Number.isNaN(ev1("sum(1, k, 0, 1e9)")),"too many terms -> undefined, no freeze");
near(ev1("sum(sum(1, j, 1, k), k, 1, 3)"),6,"nested sums");
// 32 special functions
close(G(5),24,1e-9,"gamma 5");close(G(0.5),Math.sqrt(Math.PI),1e-9,"gamma 1/2");close(ERF(1),0.8427007929,2e-7,"erf");close(ev1("erfc(0)"),1,1e-7,"erfc");
close(ev1("normpdf(0)"),1/Math.sqrt(2*Math.PI),1e-12,"normpdf");close(ev1("normpdf(x, 1, 2)",1),1/(2*Math.sqrt(2*Math.PI)),1e-12,"normpdf mu sigma");
close(ev1("normcdf(1.96)"),0.975,1e-4,"normcdf");close(ev1("normcdf(x, 10, 2)",10),0.5,1e-7,"normcdf mu");near(ev1("binom(5, 2)"),10,"binom");near(ev1("fact(4)"),24,"fact");
// 33 errors for the new forms
err(()=>C("int(t^2, 0)"),/int needs/);err(()=>C("int(t^2, x+1, 0, 1)"),/single name/);err(()=>C("sum(k^2, 1, 10)"),/sum needs/);err(()=>C("sum(k, pi, 1, 3)"),/can't be used as a variable/);
err(()=>C("t^2"),/Variables other than x only exist inside/);err(()=>C("if(x)"),/if needs/);err(()=>C("d(x, 1, 2)"),/d needs/);err(()=>C("d(t^2, t)"),/not a variable here/);
err(()=>C("intx"),/Write int\(x\) instead of intx/);err(()=>C("int(t, 0, x"),/Missing "\)"/);err(()=>C("normpdf(1,2,3,4)"),/1 to 3 values/);err(()=>C("sum(k, k, 1, 10)k"),/Variables other than x/);
// 34 several curves: shared y range, colors, titles, per-function errors
assert.equal(PF("sin(x); cos(x) ;").length,2);assert.deepEqual(PF("y = x^2; f(x)=2x; g( x ) = 3").map(q=>q.src),["x^2","2x","3"]);near(PF("y = x^2")[0].f(3),9,"y= stripped");near(PF("x == 1")[0].f(1),1,"== kept");assert.equal(PF("if(x<0, 1, 2); x").length,2);err(()=>PF("sin(x); sinx"),/Function 2: Write sin\(x\)/);err(()=>PF(" ; "),/Write a function/);
pl=B([C("x"),C("2x")],0,1,{width:100,height:100,samples:11});assert.equal(pl.curves.length,2);near(pl.yhi,2,"shared range");near(pl.curves[0].segments[0][10][1],pl.sy(1),"x=1 at y=1");
m=await mk(fd);Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800,currentItemStrokeColor:"#2f9e44"});
r=mkEA({x:400,y:300});const colors=[];const realAdd=null;
{const ea0=global.window.ExcalidrawAutomate.getAPI();const addLine=ea0.addLine,addText=ea0.addText;ea0.addLine=(pts)=>{colors.push(["line",ea0.style.strokeColor,pts.length]);return addLine(pts)};ea0.addText=(x,y,t)=>{colors.push(["text",ea0.style.strokeColor,t]);return addText(x,y,t)}}
await m.p.insertPlot(m.p.findView(m.canvas),"sin(x); d(sin(x)); -sin(x)","(0, 2pi)");
const curveCols=colors.filter(c=>c[0]==="line"&&c[2]>3).map(c=>c[1]);assert.deepEqual([...new Set(curveCols)],["#2f9e44","#1e1e1e","#e03131"],"pen color, then other presets");
{const groups=[];colors.forEach((c,k)=>{const nx=colors.slice(k+1).find(q=>q[0]==="text");if(c[0]==="text"&&c[2]==="y"&&nx&&nx[2]==="=")groups.push({t:"",cols:new Set()});const g=groups.at(-1);if(g&&(c[0]==="text"||c[2]===2)){if(c[0]==="text")g.t+=c[2];g.cols.add(c[1])}});
 const titles=groups.slice(0,3).map(g=>{assert.equal(g.cols.size,1,"one color per title: "+g.t);return [g.t,[...g.cols][0]]});
 assert.deepEqual(titles.sort(),[["y=−sin(x)","#e03131"],["y=ddx(sin(x))","#1e1e1e"],["y=sin(x)","#2f9e44"]].sort(),JSON.stringify(titles))}
// 35 heavy input stays reasonable
let t0=Date.now();B(C("int(sin(t)/t, 0, x)"),-20,20,{width:240,height:160,samples:400});const tInt=Date.now()-t0;
t0=Date.now();B(C("d(int(e^(-t^2), 0, x))"),-3,3,{width:240,height:160,samples:400});const tD=Date.now()-t0;
assert.ok(tInt<500&&tD<500,`fast enough: ${tInt}ms, ${tD}ms`);
// 36 signal functions
near(ev1("rect(x)",0.2),1,"rect in");near(ev1("rect(x)",0.5),0.5,"rect edge");near(ev1("rect(x)",0.7),0,"rect out");near(ev1("rect(x/4)",1.9),1,"rect(t/T)");
near(ev1("tri(x)",0.25),0.75,"tri");near(ev1("tri(x)",-2),0,"tri out");near(ev1("sinc(x)",0),1,"sinc 0");close(ev1("sinc(x)",0.5),2/Math.PI,1e-12,"sinc normalized");close(ev1("sinc(x)",3),0,1e-12,"sinc zeros at integers");
near(ev1("u(x)",0),1,"u(0)");near(ev1("u(x)",-0.1),0,"u neg");near(ev1("step(x-1)",2),1,"step");near(ev1("heaviside(x)",-1),0,"heaviside");near(ev1("ramp(x)",-2),0,"ramp");near(ev1("ramp(x)",2),2,"ramp");
near(ev1("sgn(x)",-3),-1,"sgn");near(ev1("mod(x, 3)",-1),2,"mod positive");near(ev1("frac(x)",2.25),0.25,"frac");near(ev1("square(x)",0.25),1,"square");near(ev1("square(x)",0.75),-1,"square");near(ev1("sawtooth(x)",0.75),0.5,"sawtooth");
close(ev1("int(u^2, u, 0, x)",3),9,1e-9,"u still usable as a variable");near(ev1("2u(x)",1),2,"2u(x)");
// 37 jumps: steps keep the vertical edge, asymptotes break
pl=B(C("rect(x)"),-1,1,{width:200,height:100,samples:400});assert.equal(pl.segments.length,1,"rect is one connected line with vertical edges");
pl=B(C("u(x)"),-1,1,{width:200,height:100,samples:401});assert.equal(pl.segments.length,1,"step connected");
pl=B(C("square(x)"),0,3,{width:200,height:100,samples:400});assert.equal(pl.segments.length,1,"square wave connected");
pl=B(C("tan(x)"),-3,3,{width:200,height:100,samples:600});assert.ok(pl.segments.length>=3,"tan still broken at asymptotes");
pl=B(C("1/x"),-1,1,{width:200,height:100,samples:400});assert.equal(pl.segments.length,2,"1/x still broken");
pl=B(C("1/x"),-1,1,{width:200,height:100,samples:401});assert.equal(pl.segments.length,2,"1/x broken even with a sample at 0");
console.log("OK: scenarios 36-37 (signals, jumps) passed");
// 38 LaTeX preview shows how the input is read
const {previewLatex:PL,bracketEdit:BE,LEGEND:LG}=P.math;
const tex=(s)=>{const r=PL(s,"");assert.equal(r.error,null,s+": "+r.error);return r.lines[0]};
assert.equal(tex("1/2x"),"y = \\frac{1}{2} x");assert.equal(tex("2(1/2)"),"y = 2 \\cdot \\frac{1}{2}");assert.equal(tex("(1/2)^2"),"y = {\\left(\\frac{1}{2}\\right)}^{2}");
assert.equal(tex("-x^2"),"y = -{x}^{2}");assert.equal(tex("log(x)"),"y = \\ln\\left(x\\right)");assert.equal(tex("y = 2x"),"y = 2 x");
assert.equal(tex("int(e^(-t^2), 0, x)"),"y = \\int_{0}^{x} {e}^{-{t}^{2}} \\, dt");assert.equal(tex("d(x^3-2x)"),"y = \\frac{d}{dx}\\left({x}^{3} - 2 x\\right)");
assert.equal(tex("if(x<0, -x)"),"y = \\begin{cases} -x & x < 0 \\end{cases}");assert.equal(tex("sum(1/k^2, k, 1, 10)"),"y = \\sum_{k=1}^{10} \\frac{1}{{k}^{2}}");
assert.equal(tex("(x+1)(x-1)"),"y = \\left(x + 1\\right) \\left(x - 1\\right)");assert.equal(tex("x - (x - 1)"),"y = x - \\left(x - 1\\right)");assert.equal(tex("(x - 1) + x"),"y = x - 1 + x");
let pr=PL("sin(x); cos(x)","x = [-pi/2; pi]");assert.deepEqual(pr.lines,["y = \\sin\\left(x\\right)","y = \\cos\\left(x\\right)"]);assert.equal(pr.range,"x \\in \\left[\\frac{-\\pi}{2},\\ \\pi\\right]");
pr=PL("","");assert.deepEqual([pr.lines,pr.range,pr.error],[[],null,null],"empty fields: no preview, no error");
pr=PL("sinx","");assert.match(pr.error,/sin\(x\)/);pr=PL("x","(1, 1)");assert.match(pr.error,/different/);pr=PL("x; 2+","");assert.match(pr.error,/Function 2/);
// every LaTeX string for every legend example parses (no error) and evaluates like the parser
for(const [,items] of LG)for(const it of items){const r=PL(it.ex,"");assert.equal(r.error,null,"legend example "+it.ex+": "+r.error);PF(it.ex)}
// 39 auto-closing brackets
assert.deepEqual(BE("sin",3,3,"("),{value:"sin()",start:4,end:4});assert.deepEqual(BE("x+1",0,3,"("),{value:"(x+1)",start:1,end:4},"wraps the selection");
assert.equal(BE("x+1",0,0,"("),null,"no auto-close right before text");assert.deepEqual(BE("f(, 2)",2,2,"("),{value:"f((), 2)",start:3,end:3},"before a comma");
assert.deepEqual(BE("sin(x)",5,5,")"),{value:"sin(x)",start:6,end:6},"types over the closing one");assert.equal(BE("sin(x",5,5,")"),null);
assert.deepEqual(BE("sin()",4,4,"Backspace"),{value:"sin",start:3,end:3},"deletes the pair");assert.equal(BE("sin(x)",4,4,"Backspace"),null);
assert.deepEqual(BE("",0,0,"["),{value:"[]",start:1,end:1});assert.equal(BE("abc",1,1,"a"),null);
// 40 the dialog: (i) toggles the legend, legend click inserts, brackets, live preview, submit
m=await mk(fd);Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800});
const plugin=m.p;let drawn=null;plugin.insertPlot=async(v,f,r)=>{drawn=[f,r]};
const ModalClass=(()=>{let captured;const orig=obsidianStub.Modal.prototype.open;obsidianStub.Modal.prototype.open=function(){captured=this;orig.call(this)};
  plugin.app.workspace.getActiveViewOfType=()=>({getViewType:()=>"excalidraw",excalidrawAPI:{}});plugin.cmds["insert-function-plot"].checkCallback(false);obsidianStub.Modal.prototype.open=orig;return captured})();
const dlg=ModalClass;const info=dlg.titleEl.find("qol-plot-info");assert.equal(info.icon,"info");
const legend=dlg.contentEl.find("qol-plot-legend");assert.ok(legend.hasClass("is-hidden"));info.fire("click");assert.ok(!legend.hasClass("is-hidden"),"(i) opens");info.fire("click");assert.ok(legend.hasClass("is-hidden"),"(i) closes");
const rows=legend.all("is-clickable");const intRow=rows.find(r=>r.children[0].text.startsWith("int("));
dlg.fnEl.value="2";dlg.fnEl.selectionStart=dlg.fnEl.selectionEnd=1;intRow.fire("click");assert.equal(dlg.fnEl.value,"2int(, 0, x)");assert.equal(dlg.fnEl.selectionStart,5,"cursor inside int(");
let ev=dlg.fnEl.fire("keydown",{key:"("});assert.ok(ev.defaultPrevented);assert.equal(dlg.fnEl.value,"2int((), 0, x)");assert.ok(ev.stopped,"keys never reach Excalidraw");
dlg.fnEl.value="e^(-t^2)";dlg.fnEl.value="int(e^(-t^2), 0, x)";await dlg.updatePreview();
assert.deepEqual(dlg.previewEl.children.map(c=>c.children[0].text),["y = \\int_{0}^{x} {e}^{-{t}^{2}} \\, dt"]);assert.equal(dlg.errEl.text,"");
dlg.fnEl.value="int(e^(-t^2), 0";await dlg.updatePreview();assert.match(dlg.errEl.text,/Missing/);assert.ok(dlg.previewEl.hasClass("is-stale"),"old preview faded");assert.equal(dlg.previewEl.children.length,1);
dlg.fnEl.value="sin(x)";dlg.rangeEl.value="";let en=dlg.fnEl.fire("keydown",{key:"Enter"});assert.equal(fakeEl.focused,dlg.rangeEl,"Enter jumps to the range");
dlg.rangeEl.value="(0, pi)";dlg.rangeEl.fire("keydown",{key:"Enter"});await new Promise(r=>setImmediate(r));assert.deepEqual(drawn,["sin(x)","(0, pi)"]);assert.ok(dlg.closed);
assert.deepEqual(plugin.lastPlot,{fn:"sin(x)",range:"(0, pi)"},"remembered for next time");
console.log("OK: scenarios 38-40 (preview, brackets, legend, dialog) passed");
// 63 named functions, used by the others before or after, with their own variable
near(PF("f(x) = x^2; g(x) = f(x-1) + 1")[1].f(3),5,"g uses f");near(PF("g(x) = f(2x); f(t) = t + 1")[0].f(3),7,"defined later, own variable");
near(PF("h(x)=f(x)*g(x); f(x)=x; g(x)=x+1")[0].f(2),6,"several");assert.deepEqual(PF("f(x) = x^2; y = f(x)/2; f(x)+1").map(q=>q.title),["f(x) = x^2","y = f(x)/2","y = f(x)+1"]);
assert.equal(PF("F(x)=x; F(2)")[1].f(0),2,"case: F and f are the same name");
// 64 derivatives with ': f', f'', f''' (also the prime sign and the smart quote)
{const fs=PF("f(x) = x^3 - 3x; f'(x); f''(x); f'''(x); f′(x); f’(x)").map(q=>q.f);
 near(fs[1](2),9,"f'(2)=3*4-3");assert.ok(Math.abs(fs[2](2)-12)<1e-3,"f''(2)=12 "+fs[2](2));assert.ok(Math.abs(fs[3](2)-6)<1e-2,"f'''=6 "+fs[3](2));near(fs[4](2),9,"prime sign");near(fs[5](2),9,"smart quote")}
assert.ok(Math.abs(PF("f(x)=sin(x); f'(2x)")[1].f(0.5)-Math.cos(1))<1e-8,"f' evaluated at 2x");
// 65 errors
err(()=>PF("f(x)=g(x); g(x)=f(x)"),/f → g → f: a function can't use itself/);err(()=>PF("f(x)=f(x)+1"),/can't use itself/);
err(()=>PF("f(x)=x; f(x)=2x"),/defined twice/);err(()=>PF("d(x)=x"),/reserved name/);err(()=>PF("sin'(x)"),/works after a function you defined/);
err(()=>PF("f(x)=x; f(1,2)"),/Function 2: f takes one value/);err(()=>PF("f(x)=x; f"),/Write f\(\.\.\.\)/);err(()=>PF("f(x)=x; f''''(x)"),/three/);err(()=>PF("f(x) ="),/Write something after the =/);
err(()=>PF("f(t)=x"),/x can't be used here/);
// 66 preview shows the names
{const pv=P.math.previewLatex("f(x) = x^2; f'(x); g(t)=f(t)+1","(0,1)");assert.equal(pv.error,null);
 assert.deepEqual(pv.lines,["f\\left(x\\right) = {x}^{2}","y = f'\\left(x\\right)","g\\left(t\\right) = f\\left(t\\right) + 1"])}
// 67 intersections: sign change refined, jumps (tan) and identical curves ignored, sorted by x
{const cr=(src,a,b)=>B(PF(src).map(q=>q.f),a,b,{width:200,height:100,samples:200}).crossings;
 let c=cr("x^2; x+2",-3,3);assert.equal(c.length,2);near(c[0].x,-1,"x1");near(c[0].y,1,"y1");near(c[1].x,2,"x2");near(c[1].y,4,"y2");assert.deepEqual([c[0].i,c[0].j],[0,1]);
 assert.equal(cr("tan(x); 0",-1.5,4).filter(q=>Math.abs(q.x-Math.PI/2)<0.1).length,0,"asymptote is not a crossing");
 assert.equal(cr("tan(x); 0",-1.5,4).length,2,"0 and pi");assert.equal(cr("sgn(x); 0.5",-1,1).length,0,"a jump inside the plot is not a crossing");assert.equal(cr("x; x",0,1).length,0,"same curve");assert.equal(cr("sin(x)",0,7).length,0,"one curve");
 c=cr("x; 2x; 3-x",-1,4);assert.equal(c.length,3,"pairs: x/2x at 0, 2x/3-x at 1, x/3-x at 1.5");near(c[1].x,1,"sorted");
 const tc=(n)=>B(PF("x^2; 0").map(q=>q.f),-1,1,{width:200,height:100,samples:n}).crossings.length;
 assert.equal(tc(201),1,"touching, a sample exactly on it: counted once");assert.equal(tc(200),0,"touching without crossing: not found (known limit)")}
// 68 drawn: a dot in the pen color and "(x, y)" next to it; too many -> none; setting off -> none
{m=await mk(fd);Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800,currentItemStrokeColor:"#2f9e44"});const vw=m.p.findView(m.canvas);
 let r=mkEA({x:400,y:300});await m.p.insertPlot(vw,"x^2; x+2","(-3, 3)");assert.equal(r.dots.length,2);assert.equal(r.dots[0][3].backgroundColor,"#2f9e44");
 assert.ok(r.texts.some(q=>q[2]==="(-1, 1)")&&r.texts.some(q=>q[2]==="(2, 4)"));assert.ok(r.texts.map(q=>q[2]).join("").includes("y=x2"),"formatted title: x with a raised 2");
 r=mkEA({x:400,y:300});await m.p.insertPlot(vw,"sin(x); cos(x)","(0, 40)");assert.equal(r.dots.length,0,"13 crossings > 10");
 m.p.settings.functionPlot.intersections=false;r=mkEA({x:400,y:300});await m.p.insertPlot(vw,"x^2; x+2","(-3, 3)");assert.equal(r.dots.length,0);
 r=mkEA({x:400,y:300});m.p.settings.functionPlot.intersections=true;await m.p.insertPlot(vw,"f(x)=x^3-3x; f'(x)","(-2, 2)");
 {const j=r.texts.map(q=>q[2]).join("");assert.ok(j.includes("f(x)=x3−3x")&&j.includes("y=f′(x)"),"titles: "+j)}assert.ok(r.dots.length>=2)}
console.log("OK: scenarios 63-68 (named functions, derivatives, intersections) passed");
// 72-74 3D surface z = f(x, y)
{const M=P.math;
 // 72 parsing: y makes it 3D; helpers allowed; mixing with 2D curves or two surfaces is an error; ranges
 let q=M.parseFunctions("sin(x)*cos(y)");assert.equal(q.length,1);assert.ok(q[0].is3d);nearS(q[0].f(1,2),Math.sin(1)*Math.cos(2));assert.equal(q[0].title,"z = sin(x)*cos(y)");
 q=M.parseFunctions("z = x^2 - y^2");assert.equal(q[0].f(1,2),-3);
 q=M.parseFunctions("f(t) = t^2; f(x) + f(y)");assert.equal(q.length,1,"helper not drawn");assert.equal(q[0].f(1,2),5);
 assert.ok(!M.parseFunctions("int(y, y, 0, x)")[0].is3d,"y bound inside int: still a curve");
 nearS(M.parseFunctions("d(x*y, y)")[0].f(3,2),3);
 assert.throws(()=>M.parseFunctions("x^2; x*y"),/drawn alone/);assert.throws(()=>M.parseFunctions("x*y; x+y"),/one 3D/);
 assert.throws(()=>M.parseFunctions("f(x) = x*y"),/Unknown name "y"/);
 assert.deepEqual(((r)=>[r.x.x0,r.x.x1,r.y.x0,r.y.x1])(M.parseRange3d("x = (-2, 2), y = (0, 1)")),[-2,2,0,1]);
 assert.deepEqual(((r)=>[r.x.x0,r.x.x1,r.y.x0,r.y.x1])(M.parseRange3d("(-1, 3)")),[-1,3,-1,3],"one range: both");
 assert.equal(M.previewLatex("sin(x)*cos(y)","(0, 1), y = (0, pi)").range,"x \\in \\left[0,\\ 1\\right],\\ y \\in \\left[0,\\ \\pi\\right]");
 assert.ok(M.previewLatex("x*y","").lines[0].startsWith("z = "));
 // 73 buildSurface: size, painter's order, holes, spikes, flat
 let s=M.buildSurface((x,y)=>x*x-y*y,-2,2,-2,2,{size:260,n:10,azDeg:35,elDeg:28,zAspect:0.6});
 assert.equal(s.quads.length,100);assert.equal(s.zlo,-4);assert.equal(s.zhi,4);nearS(s.width,260);
 const xs=s.quads.flatMap(q=>q.pts.map(p=>p[0])),ys=s.quads.flatMap(q=>q.pts.map(p=>p[1]));
 assert.ok(Math.min(...xs)>=-1e-6&&Math.max(...xs)<=260+1e-6&&Math.min(...ys)>=-1e-6&&Math.max(...ys)<=s.height+1e-6,"inside the box");
 for(let i=1;i<s.quads.length;i++)assert.ok(s.quads[i-1].depth<=s.quads[i].depth,"farthest first");
 // seen from above: a bump's top quad is drawn after (over) the flat corners
 s=M.buildSurface((x,y)=>Math.exp(-(x*x+y*y)),-2,2,-2,2,{size:200,n:8,azDeg:35,elDeg:28,zAspect:0.6});
 const topI=s.quads.findIndex(q=>q.depth===Math.max(...s.quads.map(z=>z.depth)));assert.equal(topI,s.quads.length-1);
 s=M.buildSurface((x,y)=>Math.sqrt(1-x*x-y*y),-1,1,-1,1,{size:200,n:10,azDeg:35,elDeg:28,zAspect:0.6});assert.ok(s.quads.length<100&&s.quads.length>40,"holes where undefined");
 s=M.buildSurface((x,y)=>1/(x*x+y*y)**2,-1,1,-1,1,{size:200,n:20,azDeg:35,elDeg:28,zAspect:0.6});assert.ok(s.zhi<1e3,"spike cut: "+s.zhi);
 s=M.buildSurface(()=>3,-1,1,-1,1,{size:200,n:4,azDeg:35,elDeg:28,zAspect:0.6});assert.equal(s.quads.length,16);assert.ok(s.zlo<3&&s.zhi>3,"flat");
 assert.throws(()=>M.buildSurface(()=>NaN,-1,1,-1,1,{size:200,n:4,azDeg:35,elDeg:28,zAspect:0.6}),/not defined/);
 // 74 insertPlot draws it: axes, filled quads in the background color, labels, one group, zoom
 m=await mk(fd);const v=m.p.findView(m.canvas);
 Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800,currentItemStrokeColor:"#e03131",viewBackgroundColor:"#121212",zoom:{value:1}});
 let r=mkEA({x:400,y:300});await m.p.insertPlot(v,"sin(x)*cos(y)","(-3, 3)");
 const quads=r.lines.filter(l=>l.length===5);assert.equal(quads.length,24*24);
 for(const l of quads){assert.deepEqual(l[0],l[4],"closed")}
 const qe=Object.values(r.els).filter(e=>e.polygon);assert.equal(qe.length,576,"filled");assert.ok(qe.every(e=>e.bg==="#121212"&&e.sw===1));
 assert.equal(r.lines.length,576+6,"3 axes + 3 tips");assert.equal(r.style.strokeColor,"#e03131");
 assert.ok(["x","y","z"].every(n=>r.texts.some(t=>t[2]===n)));assert.ok(r.texts.map(t=>t[2]).join("").includes("z=sin(x)·cos(y)"));
 assert.ok(r.texts.some(t=>/x ∈ \[-3, 3\], {2}y ∈ \[-3, 3\], {2}z ∈ \[-0.997, 0.997\]/.test(t[2])),r.texts.map(t=>t[2]).join("|"));
 assert.equal(r.groups.length,1);assert.equal(r.groups[0].length,r.lines.length+r.texts.length);
 const qx=quads.flatMap(l=>l.map(p=>p[0]));nearS((Math.min(...qx)+Math.max(...qx))/2,400,"centered on the pen");assert.ok(Math.max(...qx)-Math.min(...qx)<=260+1e-6);
 const firstQ=r.lines.findIndex(l=>l.length===5);assert.ok(r.lines.slice(0,firstQ).length===6,"axes drawn before the surface");
 m.state().zoom={value:2};r=mkEA({x:400,y:300});await m.p.insertPlot(v,"x*y","x=(0,1), y=(0,1)");
 const qx2=r.lines.filter(l=>l.length===5).flatMap(l=>l.map(p=>p[0]));assert.ok(Math.max(...qx2)-Math.min(...qx2)<=130+1e-6,"size / zoom");
 for(const [bg,want] of [["transparent","#ffffff"],["#12121200","#ffffff"],["rgba(0,0,0,0.5)","#ffffff"],["#fff8e7","#fff8e7"],["#ffffffff","#ffffffff"]]){m.state().viewBackgroundColor=bg;r=mkEA({x:400,y:300});await m.p.insertPlot(v,"x*y","(0,1)");
  assert.ok(Object.values(r.els).filter(e=>e.polygon).every(e=>e.bg===want),bg+" -> "+want)}
 m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({plot3d:{grid:6}})}});Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800});
 r=mkEA({x:400,y:300});await m.p.insertPlot(m.p.findView(m.canvas),"x+y","(0,1)");assert.equal(r.lines.filter(l=>l.length===5).length,36,"grid from settings")}
console.log("OK: scenarios 72-74 (3D surface) passed");
// 82 plot titles laid out as math (fractions, powers, roots), or as typed with titleStyle "text"
{const M=P.math;const meas=(t,s)=>({w:t.length*0.55*s,h:1.25*s});const title=(src,i=0)=>M.layoutTitle(M.parseFunctions(src)[i],20,meas);
 const texts=(b)=>b.items.filter(i=>i.kind==="text"),lines=(b)=>b.items.filter(i=>i.kind==="line"),find=(b,t)=>texts(b).find(i=>i.text===t);
 let b=title("sin(x)/x");assert.deepEqual(texts(b).map(i=>i.text),["y","=","sin","(","x",")","x"]);
 const bar=lines(b).find(l=>l.pts.length===2);assert.ok(bar,"fraction bar");const by=bar.pts[0][1];
 const [num,den]=texts(b).filter(i=>i.text==="x");assert.ok(num.y+num.h<=by+1e-9&&den.y>=by-1e-9,"numerator above the bar, denominator below");
 assert.ok(find(b,"sin").size<20,"smaller inside the fraction");assert.ok(by<0,"bar above the baseline");
 b=title("x^2+1");const x=find(b,"x"),two=find(b,"2");assert.ok(two.size<x.size,"exponent smaller");assert.ok(two.y+two.h*0.78<x.y+x.h*0.78-5,"exponent raised");
 b=title("sqrt(x+1)");assert.equal(lines(b).find(l=>l.pts.length===5).pts.length,5,"radical sign");
 b=title("(1/x)^2");const parens=lines(b).filter(l=>l.pts.length===11);assert.equal(parens.length,2,"tall brackets drawn around a fraction");
 assert.ok(!texts(b).some(i=>i.text==="("),"no small ( around a fraction");
 b=title("if(x<0, -x, x^2)");assert.ok(lines(b).some(l=>l.pts.length===7),"brace for cases");assert.ok(find(b,"otherwise"));
 b=title("int(sin(t)/t, 0, x)");assert.ok(find(b,"∫")&&find(b,"dt"));b=title("sum(x^k, k, 0, 10)");assert.ok(find(b,"Σ")&&find(b,"10"));
 b=title("f(x)=x^3; f''(x)",1);assert.equal(texts(b)[0].text,"y");assert.ok(find(b,"f′′"));b=title("f(x)=x^3; f(x)");assert.equal(texts(b)[0].text,"f(x)");
 assert.equal(texts(M.layoutTitle(M.parseFunctions("x*y")[0],20,meas))[0].text,"z");
 for(const src of ["sin(x)/tan(x+3)","x^2-3x+1","abs(x)*2","1.5e-7*x","a(x)=x; mod(a(x), 2) < 1 and x > 0"])for(const fn of M.parseFunctions(src))for(const it of texts(M.layoutTitle(fn,20,meas)))assert.equal(it.text,it.text.trim(),"no spaces inside texts: "+JSON.stringify(it.text));
 // in the drawing: pieces in the curve color, grouped with the plot; "text" keeps the old title
 m=await mk(fd);const vw=m.p.findView(m.canvas);Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800,currentItemStrokeColor:"#e03131"});
 let r=mkEA({x:400,y:300});await m.p.insertPlot(vw,"sin(x)/x","(1, 10)");
 assert.ok(!r.texts.some(t=>t[2]==="y = sin(x)/x"),"formatted by default");assert.ok(r.texts.some(t=>t[2]==="sin"));
 assert.equal(r.groups[0].length,r.lines.length+r.arrows.length+r.texts.length+r.dots.length,"title grouped with the plot");
 const top=Math.min(...r.lines.filter(l=>l.length>3).flatMap(l=>l.map(p=>p[1])));assert.ok(r.texts.find(t=>t[2]==="sin")[1]<top,"title above the curve");
 m=await mk(fd,{files:{"PLUGIN/settings.json":JSON.stringify({functionPlot:{titleStyle:"text"}})}});Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800});
 r=mkEA({x:400,y:300});await m.p.insertPlot(m.p.findView(m.canvas),"sin(x)/x","(1, 10)");assert.ok(r.texts.some(t=>t[2]==="y = sin(x)/x"),"as typed");
 r=mkEA({x:400,y:300});await m.p.insertPlot(m.p.findView(m.canvas),"x*y","(0,1)");assert.ok(r.texts.some(t=>t[2]==="z = x*y"),"3D as typed")}
console.log("OK: scenario 82 (formatted plot titles) passed");
// 83 axis labels move to the side the curves leave free
{const M=P.math;assert.ok(M.segmentHitsBox([0,0],[10,10],4,4,6,6));assert.ok(!M.segmentHitsBox([0,0],[10,0],4,4,6,6));assert.ok(M.segmentHitsBox([5,-50],[5,50],4,4,6,6),"a spike through the box");
 m=await mk(fd);Object.assign(m.state(),{scrollX:0,scrollY:0,width:1000,height:800});
 let r=mkEA({x:400,y:300});await m.p.insertPlot(m.p.findView(m.canvas),"if(x > 0.8, -0.1, 1)","(0, 1)");
 const lab=(t)=>r.texts.find(q=>q[2]===t);assert.ok(lab("1")[1]<lab("0")[1]-16,"x1 above the axis, x0 still below: "+JSON.stringify([lab("0"),lab("1")]));
 r=mkEA({x:400,y:300});await m.p.insertPlot(m.p.findView(m.canvas),"if(x < 0, 1, 0.5)","(-1, 1)");
 const yl=r.texts.filter(q=>q[3]&&q[3].textAlign!=="center"&&/^[\d.]+$/.test(q[2]));
 assert.equal(yl.find(q=>q[2]==="1")[3].textAlign,"left","y max right of the axis: the curve is on the left");
 assert.equal(yl.find(q=>q[2]==="0.5")[3].textAlign,"right","y min stays left of the axis");
 r=mkEA({x:400,y:300});await m.p.insertPlot(m.p.findView(m.canvas),"x^2","(-1, 2)");
 assert.ok(r.texts.find(q=>q[2]==="2")[1]>r.texts.find(q=>q[2]==="4")[1],"nothing in the way: usual places")}
console.log("OK: scenario 83 (axis labels avoid the curves) passed");
console.log(`OK: scenarios 28-35 (integrals, derivatives, piecewise, sums, special, multi-curve) passed  [int ${tInt}ms, d(int) ${tD}ms]`);
})().catch(e=>{console.error(e);process.exit(1)});
