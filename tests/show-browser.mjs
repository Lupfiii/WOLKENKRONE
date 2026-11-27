// Local visual acceptance against the built app; run with npm run test:browser.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createNexus } from '../dist/server/server/index.js';
import { io } from 'socket.io-client';

const work=mkdtempSync(resolve('.nexus-test-browser-'));
const output=resolve('.nexus-test-visual');
mkdirSync(output,{recursive:true});
const key=randomUUID();
const server=createNexus(join(work,'session.json'),key);
let chrome,cdp,operator;
async function until(check,label,timeout=12000) {
  const end=Date.now()+timeout;
  while(Date.now()<end) {
    const value=await check();
    if(value) return value;
    await delay(120);
  }
  throw new Error('Zeitüberschreitung: '+label);
}
try {
  const host=process.env.NEXUS_TEST_IPV4 ?? '127.0.0.1';
  server.http.listen(0,host);
  await once(server.http,'listening');
  const base='http://'+host+':'+server.http.address().port;
  const profile=join(work,'browser');
  chrome=spawn(process.env.NEXUS_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
    '--headless','--disable-gpu','--no-first-run','--disable-background-networking','--disable-extensions',
    '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank',
  ],{stdio:['ignore','ignore','pipe']});
  let log='';
  chrome.stderr.on('data',chunk=>{log=(log+chunk).slice(-1200);});
  const port=await until(()=>{
    if(chrome.exitCode!==null) throw new Error('Chrome beendet: '+log);
    const reported=log.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
    if(reported) return reported[1];
    try { return readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]; } catch { return false; }
  },'Browserstart',45000).catch(error=>{ throw new Error(error.message+' '+log); });
  const target=await until(async()=>{
    const pages=await (await fetch('http://127.0.0.1:'+port+'/json')).json();
    return pages.find(page=>page.type==='page');
  },'Browsertab',30000);
  cdp=new WebSocket(target.webSocketDebuggerUrl);
  await once(cdp,'open');
  const pending=new Map(), errors=[];
  let sequence=0;
  cdp.onmessage=event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
    if(msg.id) {
      const callback=pending.get(msg.id);
      pending.delete(msg.id);
      if(msg.error) callback.reject(new Error(msg.error.message)); else callback.resolve(msg.result);
    }
  };
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence;pending.set(id,{resolve,reject});cdp.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async expression=>{
    const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const loaded=selector=>until(()=>evaluate('!!document.querySelector('+JSON.stringify(selector)+')'),selector);
  const screenshot=async name=>{
    await evaluate('Promise.all(Array.from(document.images, img=>img.decode()))');
    await evaluate("Promise.all((document.querySelector('.atlas-camera')?.getAnimations() ?? []).map(animation=>animation.finished))");
    const result=await call('Page.captureScreenshot',{format:'png'});
    writeFileSync(join(output,name+'.png'),Buffer.from(result.data,'base64'));
  };
  const viewport=(width,height)=>call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await call('Runtime.enable');
  await viewport(1440,810);
  await call('Page.navigate',{url:base+'/show'});
  await loaded('.begin');
  await screenshot('01-start');
  await evaluate("document.querySelector('.begin').click()");
  await loaded('.await-director');
  await evaluate("document.querySelector('.screen-settings summary').click();const s=document.querySelector('.screen-settings select');s.value='static';s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('.screen-settings summary').click()");
  await loaded('.profile-static');
  await call('Page.reload');
  await loaded('.profile-static');
  await evaluate("document.querySelector('.screen-settings summary').click();const select=document.querySelector('.screen-settings select');select.value='cinema';select.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('.screen-settings summary').click()");
  let view;
  operator=io(base,{auth:{operatorKey:key},transports:['websocket']});
  operator.on('snapshot',snap=>{view=snap;});
  await until(()=>view,'Regie');
  async function command(action) {
    const revision=view.session.revision;
    const ack=await operator.timeout(2000).emitWithAck('command',{version:1,id:randomUUID(),sessionId:view.session.id,expectedRevision:revision,action});
    assert(ack.accepted,ack.error);
    await until(()=>view.session.revision>revision,'Revision');
  }
  const advance=()=>command({type:'advance'});
  await advance();await loaded('.team-reveal');await delay(2500);
  assert.equal(await evaluate("document.querySelectorAll('.herald').length"),2);
  await screenshot('02-teams');
  await advance();await loaded('.phase-map');
  assert.equal(await evaluate("document.querySelectorAll('.realm:not(:disabled)').length"),1);
  await screenshot('03-map');
  await advance();await loaded('.atlas-close');
  await command({type:'result',team:'a'});await command({type:'result',team:'a'});
  await loaded('.hoist');await delay(2000);await screenshot('04-capture');
  await advance();await loaded('.phase-map');
  assert.equal(await evaluate("document.querySelectorAll('.realm:not(:disabled)').length"),2);
  await viewport(390,844);await screenshot('05-portrait');
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
  await viewport(1440,810);
  for(let index=1;index<7;index++) {
    await delay(1100);
    if(index===6) {
      assert.equal(await evaluate("document.querySelectorAll('.realm:not(:disabled)').length"),7);
      await screenshot('06-atlas');
    }
    await advance();
    for(let t=0;t<(index===6?3:2);t++) await command({type:'result',team:'b'});
    await advance();
  }
  await loaded('.phase-ceremony');
  assert.equal(await evaluate("document.querySelector('.victor').textContent"),view.session.project.teams.b.name);
  assert.equal(view.scores.b,27);
  await screenshot('07-ceremony');
  await evaluate('sessionStorage.setItem("nexus-key",'+JSON.stringify(key)+')');
  await call('Page.navigate',{url:base+'/director'});
  await loaded('.director-grid');
  const oldSession=view.session.id;
  const reset="Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Neue Lobby starten').click()";
  await evaluate("window.confirm=()=>false;"+reset);
  assert.equal(view.session.id,oldSession);
  await evaluate("window.confirm=()=>true;"+reset);
  await loaded('[aria-label="Smartphone-Beitritt"] svg');
  const invite=new URL(await evaluate("document.querySelector('[aria-label=Smartphone-Beitritt] a').href"));
  assert.notEqual(view.session.id,oldSession);
  assert.equal(new URLSearchParams(invite.hash.slice(1)).get('code'),view.joinCode);
  if(host!=='127.0.0.1') assert.equal(invite.hostname,host);
  else invite.hostname=host; // Loopback-only fixture.
  await call('Page.navigate',{url:invite.href});
  await loaded('input[inputmode=numeric]');
  assert.equal(await evaluate("document.querySelector('input[inputmode=numeric]').value"),view.joinCode);
  await evaluate("document.querySelector('form input').focus()");
  await call('Input.insertText',{text:'Testgast'});
  await evaluate("document.querySelector('form').requestSubmit()");
  await until(()=>evaluate("document.querySelector('.panel h2')?.textContent==='Testgast'"),'Beitritt');
  assert.deepEqual(errors,[]);
  console.log('Chrome: Start, Profilwechsel, Reload, zwei Teams, Karte, Eroberung, Hochformat und Siegerehrung geprüft. Bilder unter '+output);
} finally {
  operator?.disconnect();cdp?.close();
  if(chrome && chrome.exitCode===null && chrome.signalCode===null) {
    const done=once(chrome,'exit');chrome.kill();await done;
  }
  await server.io.close();
  rmSync(work,{recursive:true,force:true,maxRetries:3,retryDelay:200});
}
