const {chromium}=require('playwright'); const fs=require('fs');
const DET=process.env.MODE==='detail', DIR=DET?'shots-detail':'shots', URL_=process.env.APP||'http://localhost:8765/'; fs.mkdirSync(DIR,{recursive:true}); const B={};
async function open(geo){
  const b=await chromium.launch({args:['--lang=ja-JP'],env:{...process.env,LANG:'ja_JP.UTF-8',LANGUAGE:'ja'},proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'localhost'}:undefined});
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'ja-JP',timezoneId:'Asia/Tokyo',serviceWorkers:'block',...(geo?{permissions:['geolocation'],geolocation:geo}:{})});
  const p=await c.newPage(); await p.addInitScript(()=>{const R=Date,off=new R('2027-01-09T10:00:00+09:00').getTime()-R.now();class D extends R{constructor(...a){super(...(a.length?a:[R.now()+off]))}static now(){return R.now()+off}}window.Date=D});
  p.on('pageerror',e=>console.log('ERR',e.message));
  await p.route(u=>!['localhost','cyberjapandata.gsi.go.jp','fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname),r=>r.abort());
  await p.route('**/douga.js',async r=>{const t=fs.readFileSync(process.env.DOUGA||'../../douga.js','utf8').replace('return ready() && !isPractice() && list().length > 0;','return ready() && list().length > 0;');r.fulfill({contentType:'application/javascript',body:t})}); // 本番と同じく動画の行を出して撮る
  await p.goto(URL_+'?renshu=1&m='+(DET?'detail':'simple')); await p.waitForTimeout(2500);
  await p.addStyleTag({content:'#renshuBar,#modePill,#renshuMapNote,#homeDouga{display:none!important}.qbtn[hidden]{display:flex!important}'});
  await p.evaluate(()=>{const d=Store.data; const u1=d.users.find(u=>u.id==='u1'); u1.name='見本 はな子'; delete u1.leader; delete u1.overseer; UI.fFollow='off'; uiSave();
    d.territories.forEach(t=>t.name=t.name.replace('試作','見本の'));
    d.visits.forEach(v=>{if(v.result==='refused')v.result='away'}); d.dnc={};
    Store.save(); updateTabs(); const n=document.querySelector('#whoName'); if(n)n.textContent=me().name+'さん'; renderAll(); window.dispatchEvent(new Event('resize'));});
  await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(800);
  const cdp=await c.newCDPSession(p); await cdp.send('DOM.enable'); await cdp.send('CSS.enable'); const {root}=await cdp.send('DOM.getDocument'); const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#tabs button'}); const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId}); console.log('FONT',JSON.stringify(fonts.map(f=>[f.familyName,f.isCustomFont])));
  return {b,p};
}
const shot=async(p,n,w=900)=>{await p.waitForTimeout(w); await p.screenshot({path:`${DIR}/${n}.png`}); console.log('shot',n)};
const vis=(p,sel,re)=>p.locator(sel+':visible').filter({hasText:re}).first();
const box=async(n,l)=>{const b=await l.boundingBox().catch(()=>null); if(!b){console.log('NOBOX',n);return;} B[n]=[b.x,b.y,b.width,b.height].map(Math.round)};
const zoomTo=async(p,id,z=18)=>{await p.evaluate(([id,z])=>{const h=D().houses.find(h=>h.id===id);map.setView([h.lat,h.lng],z,{animate:false})},[id,z]); await p.waitForTimeout(3000);
 return p.evaluate(id=>{const h=D().houses.find(h=>h.id===id),q=map.latLngToContainerPoint([h.lat,h.lng]),r=map.getContainer().getBoundingClientRect();return [r.x+q.x,r.y+q.y]},id)};
const hb=(n,[x,y])=>{B[n]=[Math.round(x-26),Math.round(y-26),52,52]};
const longPress=async(p)=>{const bb=await vis(p,'#sheet button',/会えた/).boundingBox(); await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2); await p.mouse.down(); await p.waitForTimeout(1500); await p.mouse.up(); await p.waitForTimeout(1200)};
const parts={
 async cards(){const {b,p}=await open();
  await p.evaluate(()=>showView('home')); await shot(p,'home',2500); await p.evaluate(()=>showView('cards')); await shot(p,'cards',1500); await box('tabcards',vis(p,'#tabs button',/カード/)); await box('morau',vis(p,'button',/区域をもらう/)); await box('kaesu',vis(p,'button',/^返す$/));
  await p.evaluate(()=>openRequestSheet()); await shot(p,'request',1500); await box('uketoru',vis(p,'#sheet button',/受け取る/));
  await vis(p,'#sheet button',/受け取る/).click(); await shot(p,'request2',1500); await box('uketoru2',p.getByRole('button',{name:'受け取る'}).last());
  await p.getByRole('button',{name:'受け取る'}).last().click(); await shot(p,'cards2',900);
  await p.evaluate(()=>{closeSheet();openReturnSheet('t1')}); await shot(p,'return',1500); await box('kaesu2',vis(p,'#sheet button',/返す/)); await vis(p,'#sheet button',/返す/).click(); await shot(p,'returned',900); await b.close()},
 async record(){const {b,p}=await open();
  await p.evaluate(()=>openTerr('t1')); await p.waitForTimeout(12000); await shot(p,'map');
  let xy=await zoomTo(p,'h1_8'); await p.waitForTimeout(9000); await shot(p,'r1'); hb('house',xy);
  await p.touchscreen.tap(...xy); await shot(p,'r2',1500); await box('met',vis(p,'#sheet button',/会えた/)); await box('both',vis(p,'#sheet button',/会えた/).locator('..'));
  await vis(p,'#sheet button',/会えた/).click(); await shot(p,'r3',DET?2200:1200); await box('undo',vis(p,'#toast button',/取り消す/)); hb('house3',xy);
  await p.waitForTimeout(14000); await shot(p,'r4');
  await p.touchscreen.tap(...xy); await shot(p,'r5',1500); await box('naosu',vis(p,'#sheet button',/^直す$/));
  await vis(p,'#sheet button',/^直す$/).click(); await shot(p,'r6',1500); await box('henkou',vis(p,'#sheet button',/に変える/)); await vis(p,'#sheet button',/に変える/).click(); await shot(p,'r7',900); await p.evaluate(()=>closeSheet()); await p.waitForTimeout(10000);
  xy=await zoomTo(p,'a1_0'); await p.waitForTimeout(8000); await shot(p,'a1'); hb('apt',xy);
  await p.touchscreen.tap(...xy); await shot(p,'a2',1500); await box('room',vis(p,'#sheet button',/101/));
  await vis(p,'#sheet button',/留守/).click(); await shot(p,'a3',1500); await box('aptres',vis(p,'#sheet button',/会えた/).locator('..')); await box('room104',vis(p,'#sheet button',/104/)); await vis(p,'#sheet button',/104/).click(); await shot(p,'a4',900); await b.close()},
 async naosu(){const {b,p}=await open(); await p.evaluate(()=>openTerr('t1')); await p.waitForTimeout(3000);
  for(const [id,re] of [['h1_11',/留守/],['h1_8',/会えた/]]){const xy=await zoomTo(p,id); await p.waitForTimeout(2500); await p.touchscreen.tap(...xy); await p.waitForTimeout(1200); await vis(p,'#sheet button',re).click(); await p.waitForTimeout(1500);}
  await p.waitForTimeout(14000); await shot(p,'n0');
  await p.evaluate(()=>showView('cards')); await shot(p,'n1',1500); await box('nbtn',p.locator('[data-fixmine]'));
  await p.locator('[data-fixmine]').click(); await shot(p,'n2',1200); await box('nmap',p.locator('#sheet [data-fxmap]').first()); await box('nfix',p.locator('#sheet [data-fxv]').first());
  await p.locator('#sheet [data-fxv]').first().click(); await shot(p,'n4',1200); await box('nchg',vis(p,'#sheet button',/に変える/));
  await vis(p,'#sheet button',/に変える/).click(); await p.waitForTimeout(14000); await shot(p,'n5b'); await box('nmap',p.locator('#sheet [data-fxmap]').first());
  await p.locator('#sheet [data-fxmap]').first().click(); await p.waitForTimeout(9000); await shot(p,'n3'); await box('nbar',p.locator('#fxbFix'));
  await p.evaluate(()=>{closeSheet();openTerr('t1')}); await p.waitForTimeout(2000); const xy=await zoomTo(p,'h1_8'); await p.waitForTimeout(8000); await shot(p,'n6'); hb('nhouse',xy);
  await p.touchscreen.tap(...xy); await shot(p,'n7',1500); await box('nline',vis(p,'#sheet button',/^直す$/));
  await vis(p,'#sheet button',/^直す$/).click(); await shot(p,'n8',1500); await b.close()},
 async refuse(){const {b,p}=await open(); await p.evaluate(()=>openTerr('t1')); await p.waitForTimeout(2500); const xy=await zoomTo(p,'h1_11'); await p.waitForTimeout(6000);
  await p.touchscreen.tap(...xy); await p.waitForTimeout(1500); await shot(p,'k1'); await box('kmet',vis(p,'#sheet button',/会えた/)); await longPress(p); await shot(p,'k2'); await box('refuse',vis(p,'#sheet button',/拒否/));
  await vis(p,'#sheet button',/拒否/).click(); await shot(p,'k3',1500); await box('refsend',vis(p,'#sheet button',/区域係に知らせる|拒否として記録する/)); await b.close()},
 async mapview(){const {b,p}=await open(); await p.evaluate(()=>openTerr('t1')); await p.waitForTimeout(3000);
  await zoomTo(p,'h1_8',15); await p.waitForTimeout(10000); await shot(p,'m1');
  await zoomTo(p,'h1_8',18); await p.waitForTimeout(10000); await shot(p,'m2');
  await box('hatena',p.locator('#legendBtn')); await box('gps',p.locator('#btnLocate'));
  await p.locator('#legendBtn').click(); await shot(p,'m3',1500); await box('marksrow',p.locator('#sheet [data-dg-marks]')); await p.locator('#sheet [data-dg-marks]').click(); await shot(p,'m4a',900); await box('legend',p.locator('#legend')); await p.evaluate(()=>{const g=document.querySelector('#legend'),n=document.querySelector('#legendNow');g.scrollTop=n.offsetTop-60}); await shot(p,'m4',1200);
  await b.close(); const g=await open({latitude:26.17,longitude:127.68,accuracy:8});
  await g.p.evaluate(()=>openTerr('t1')); await g.p.waitForTimeout(3000); const h=await g.p.evaluate(()=>{const h=D().houses.find(h=>h.id==='h1_8');return {latitude:h.lat-0.00012,longitude:h.lng+0.00008,accuracy:8}});
  await g.p.context().setGeolocation(h); await zoomTo(g.p,'h1_8',18); await g.p.waitForTimeout(8000); await g.p.locator('#btnLocate').click(); await shot(g.p,'m5',3500); await g.b.close()},
 async follow(){{const {b,p}=await open(); await box('gear',p.locator('#btnUi')); await p.evaluate(()=>openUiSheet()); await p.waitForTimeout(1200); await vis(p,'#sheet summary,#sheet button',(DET?/使う機能/:/機能をふやす/)).evaluate(e=>e.scrollIntoView({block:'center'})); await shot(p,'f00',900); await box('kmore',vis(p,'#sheet summary,#sheet button',(DET?/使う機能/:/機能をふやす/)).locator(DET?'xpath=.':'..')); await vis(p,'#sheet summary,#sheet button',(DET?/使う機能/:/機能をふやす/)).click(); await p.waitForTimeout(600);
  await p.locator('#sheet .featrow:visible').filter({hasText:'再訪問'}).first().evaluate(e=>e.scrollIntoView({block:'center'})); await shot(p,'f0a',1200); await b.close()}
  const {b,p}=await open(); await p.evaluate(()=>{UI.fFollow='on';uiSave();updateTabs();renderAll()});
  await p.evaluate(()=>openTerr('t1')); await p.waitForTimeout(2500); const xy=await zoomTo(p,'h1_18'); await p.waitForTimeout(6000);
  await p.touchscreen.tap(...xy); await p.waitForTimeout(1500); await shot(p,'f1'); await box('fmet',vis(p,'#sheet button',/会えた/)); await longPress(p); await shot(p,'f2'); await box('saihou',vis(p,'#sheet button',/再訪問する/));
  await vis(p,'#sheet button',/再訪問する/).click(); await shot(p,'f3',1500); await box('memosave',vis(p,'#sheet button',/^記録する$/)); await vis(p,'#sheet button',/^記録する$/).click(); await shot(p,'f3b',1500);
  await p.evaluate(()=>{closeSheet();showView('follow')}); await shot(p,'f4',2000); await box('ftab',vis(p,'#tabs button',/再訪問/))
  await p.evaluate(()=>openUiSheet()); await p.waitForTimeout(1200); await vis(p,'#sheet summary,#sheet button',(DET?/使う機能/:/機能をふやす/)).click(); await p.waitForTimeout(600);
  const row=p.locator('#sheet .featrow:visible').filter({hasText:'再訪問'}).first(); await row.evaluate(e=>e.scrollIntoView({block:'center'})); await shot(p,'f0',1200); await box('feat',row); await box('use',row.getByRole('button',{name:'使う',exact:true}));  await b.close()},
};
(async()=>{const want=process.argv.slice(2); try{Object.assign(B,JSON.parse(fs.readFileSync(DIR+'/box.json')))}catch{}
 for(const k of (want.length?want:Object.keys(parts))){try{await parts[k]()}catch(e){console.log('FAIL',k,e.message.slice(0,300))}}
 fs.writeFileSync(DIR+'/box.json',JSON.stringify(B)); console.log(JSON.stringify(B)); process.exit(0)})();
