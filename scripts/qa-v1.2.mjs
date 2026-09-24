import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.QA_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
const base=process.env.QA_URL||'http://127.0.0.1:4173';
const out='output/playwright/v1.2'; await mkdir(out,{recursive:true});
const report={failures:[],errors:[],intro:[],greeting:[],mobile:null};
const check=(v,m)=>{if(!v)report.failures.push(m)};
const watch=p=>{p.on('pageerror',e=>report.errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())})};
const debug=p=>p.evaluate(()=>JSON.parse(JSON.stringify(window.__AXIS_DEBUG__)));
const seek=async(p,n)=>{await p.evaluate(n=>scrollTo(0,n*(document.documentElement.scrollHeight-innerHeight)),n);await p.waitForFunction(n=>Math.abs(window.__AXIS_DEBUG__.progress-n)<.0002,n)};
try {
 const context=await browser.newContext({viewport:{width:1440,height:900}});const page=await context.newPage();watch(page);
 await page.goto(`${base}/?debug=1`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__AXIS_DEBUG__?.introActive);
 await page.addStyleTag({content:'#debug{display:none!important}'});
 const start=Date.now();const startElapsed=(await debug(page)).introElapsed;
 for(const phase of [.3,.9,1.7,2.6]){await page.waitForFunction(t=>window.__AXIS_DEBUG__.introElapsed>=t,phase);report.intro.push(await debug(page));await page.screenshot({path:`${out}/intro-${phase}.png`})}
 await page.waitForFunction(()=>window.__AXIS_DEBUG__.ready);
 report.introDuration=(Date.now()-start)/1000+startElapsed;
 check(report.introDuration>2.7&&report.introDuration<3.7,'Intro duration should be approximately three seconds');
 check((await debug(page)).progress===0,'Intro must not change scroll progress');
 await page.screenshot({path:`${out}/earth.png`});
 for(const progress of [.275,.31,.35]){await seek(page,progress);await page.screenshot({path:`${out}/orbit-${progress}.png`})}
 await page.mouse.move(5,5);await page.waitForTimeout(600);report.greeting.push(await debug(page));
 await page.screenshot({path:`${out}/greeting-default-chinese.png`});
 await page.mouse.move(720,480);await page.waitForFunction(()=>window.__AXIS_DEBUG__.greetingLanguage>.98);
 report.greeting.push(await debug(page));await page.screenshot({path:`${out}/greeting-hover-english.png`});
 await page.mouse.move(-10,-10);await page.waitForFunction(()=>window.__AXIS_DEBUG__.greetingLanguage<.02);report.greeting.push(await debug(page));
 check(report.greeting[0].greetingRenderer==='canvas2d'&&report.greeting[1].greetingProximity,'Greeting must be Canvas 2D with a real hover target');
 check(await page.evaluate(()=>[...document.fonts].some(font=>font.family.includes('LXGW WenKai TC')&&font.status==='loaded')),'Local Chinese font must be loaded');
 check(report.greeting.every(state=>state.memory.geometries===report.greeting[0].memory.geometries&&state.memory.textures===report.greeting[0].memory.textures),'Language morph must reuse geometry and textures');
 for(const p of [.515,.8,1]){await seek(page,p);check((await debug(page)).ambientCount>0,'Ambient stars must persist in all acts');await page.screenshot({path:`${out}/act-${p}.png`})}
 await seek(page,0);await page.reload();await page.waitForFunction(()=>window.__AXIS_DEBUG__?.ready);
 report.repeat=await debug(page);check(!report.repeat.introActive&&report.repeat.introElapsed===3,'Same-session revisit should skip intro');await context.close();
 const early=await browser.newPage({viewport:{width:1440,height:900}});watch(early);
 await early.goto(`${base}/?debug=1`);await early.waitForFunction(()=>window.__AXIS_DEBUG__?.introActive);
 const scrollStart=Date.now();await early.mouse.wheel(0,500);await early.waitForFunction(()=>window.__AXIS_DEBUG__.ready);
 report.takeover={seconds:(Date.now()-scrollStart)/1000,state:await debug(early)};check(report.takeover.seconds<1,'Scroll during intro should fast-forward within one second');
 check(report.takeover.state.targetProgress>.01,'Scroll input must survive intro takeover');
 await early.waitForFunction(()=>Math.abs(window.__AXIS_DEBUG__.progress-window.__AXIS_DEBUG__.targetProgress)<.0002);await early.close();
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});watch(mobile);
 await mobile.goto(`${base}/?debug=1`);await mobile.waitForFunction(()=>window.__AXIS_DEBUG__?.ready);await mobile.addStyleTag({content:'#debug{display:none!important}'});
 await seek(mobile,.35);await mobile.screenshot({path:`${out}/mobile-greeting.png`});report.mobile=await debug(mobile);
 check(report.mobile.greetingLanguage===0&&report.mobile.pointerStrength===0,'Touch must not trigger hover or gravity');check(report.mobile.ambientCount<=650,'Mobile ambient budget exceeded');await mobile.close();
} catch(e){report.failures.push(e.stack||String(e))}
finally{await browser.close();await writeFile(`${out}/report.json`,JSON.stringify(report,null,2))}
console.log(JSON.stringify(report,null,2));if(report.failures.length||report.errors.length)process.exitCode=1;
