'use strict';
function vhValidColor(value){return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)}
function vhColorEditor(root,initial,defaultColor){
 const input=root.querySelector('input[type=color]');
 const buttons=[...root.querySelectorAll('button[data-color]')];
 const palette=root.querySelector('.vh-palette'),preview=root.querySelector('.vh-preview'),label=root.querySelector('.vh-current-text');
 function set(value){
  value=vhValidColor(value)?value.toLowerCase():'';
  root.dataset.value=value;
  input.value=value||defaultColor;
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.color===value));
  palette.dataset.selected=String(!!value&&!buttons.some(b=>b.dataset.color===value));
  preview.style.backgroundColor=value||defaultColor;
  label.textContent=value==='#ffffff'?'Hvid':value==='#000000'?'Sort':value?'Valgt farve':'Standardbaggrund';
 }
 for(const b of buttons)b.onclick=()=>set(b.dataset.color);
 input.oninput=input.onchange=()=>set(input.value);
 const reset=root.querySelector('.vh-color-reset');if(reset)reset.onclick=()=>set('');
 set(initial);
}

const VH_VIEW_ID='nyheder', VH_VIEW_DEFAULT='#f0f4f8', VH_VIEW_PORTAL_KEY='aes-portal-settings-v1',
 VH_VIEW_LOCAL_KEY='vh-view-local-v1:'+VH_VIEW_ID;
function vhViewOrientation(v){return ['default','portrait','landscape'].includes(v)?v:'default'}
function vhViewRecord(){
 try{
  const portal=JSON.parse(localStorage.getItem(VH_VIEW_PORTAL_KEY));
  const app=Array.isArray(portal?.apps)?portal.apps.find(a=>{
   try{const u=new URL(a.url,location.href);return u.origin===location.origin&&u.pathname.split('/')[1]==='vh-'+VH_VIEW_ID}catch{return false}
  }):null;
  if(app)return {portal,app};
 }catch{}
 return null;
}
function vhReadView(){
 let saved=vhViewRecord()?.app;
 if(!saved)try{saved=JSON.parse(localStorage.getItem(VH_VIEW_LOCAL_KEY))}catch{}
 return {orientation:vhViewOrientation(saved?.orientation),background:vhValidColor(saved?.background)?saved.background.toLowerCase():''};
}
function vhViewPaint(){
 const view=vhReadView(),root=document.documentElement;
 const color=view.background||VH_VIEW_DEFAULT;
 const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16));
 // WCAG relative luminance: choose black/dark or white with stronger contrast.
 const lin=rgb.map(n=>{n/=255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4)});
 const lum=lin[0]*.2126+lin[1]*.7152+lin[2]*.0722;
 root.style.setProperty('--vh-view-bg',color);
 root.style.setProperty('--vh-view-fg',view.background?(lum>.179?'#000000':'#ffffff'):'#244b5a');
 root.dataset.vhCustomBackground=view.background?'true':'false';
}
function vhViewOpen(){
 const v=vhReadView();
 document.getElementById('vhViewDetails').open=false;
 document.getElementById('vhViewDirection').value=v.orientation;
 document.getElementById('vhViewHint').textContent=window.parent===window?
 'Retningen gælder, når appen åbnes fra Vores Hverdag. Ved direkte åbning følger appen enhedens skærmretning.':
 'Skærmretningen synkroniseres med portalens samlede oversigt.';
 vhColorEditor(document.getElementById('viewColor'),v.background,VH_VIEW_DEFAULT);
}
function vhViewSave(){
 const view={orientation:vhViewOrientation(document.getElementById('vhViewDirection').value),background:document.getElementById('viewColor').dataset.value||''};
 const record=vhViewRecord();
 if(record){
  record.app.orientation=view.orientation;
  if(vhValidColor(view.background))record.app.background=view.background;else delete record.app.background;
  localStorage.setItem(VH_VIEW_PORTAL_KEY,JSON.stringify(record.portal));
 }else localStorage.setItem(VH_VIEW_LOCAL_KEY,JSON.stringify(view));
 vhViewPaint();
 if(window.parent!==window)window.parent.postMessage({type:'VH_VIEW_CHANGED'},location.origin);
}
vhViewPaint();
window.addEventListener('storage',e=>{if(e.key===VH_VIEW_PORTAL_KEY||e.key===VH_VIEW_LOCAL_KEY)vhViewPaint()});


const vhReadFooter=document.getElementById('vhReadFooter');
function vhMeasureReadFooter(){document.documentElement.style.setProperty('--vh-read-height',vhReadFooter.offsetHeight+'px')}
vhMeasureReadFooter();if(window.ResizeObserver)new ResizeObserver(vhMeasureReadFooter).observe(vhReadFooter);
window.addEventListener('resize',vhMeasureReadFooter);

const $=id=>document.getElementById(id);
const defaults=[
 ['DR Nyheder','https://www.dr.dk/nyheder/service/feeds/allenyheder',true],
 ['TV 2 Nyheder','https://feeds.services.tv2.dk/api/feeds/nyheder/rss',true],
 ['TV 2 Nord','https://www.tv2nord.dk/rss',true],
 ['DR Seneste nyt','https://www.dr.dk/nyheder/service/feeds/senestenyt',false],
 ['DR Indland','https://www.dr.dk/nyheder/service/feeds/indland',false],
 ['DR Sporten','https://www.dr.dk/nyheder/service/feeds/sporten',false],
 ['TV 2 Bornholm','https://content.tv2bornholm.dk/helpers/rss?type=nyheder',false]
].map(([name,url,enabled])=>({name,url,enabled}));
const extraFeeds=[
 ['MigogAalborg','https://migogaalborg.dk/feed/'],
 ['Dagens.dk','https://www.dagens.dk/rss'],
 ['Politiken','https://politiken.dk/rss/senestenyt.rss'],
 ['Kristeligt Dagblad','https://www.kristeligt-dagblad.dk/rss/nyheder']
].map(([name,url])=>({name,url,enabled:false}));
const KEY='vh-nyheder-settings-v1', CACHE='vh-nyheder-last-v1';
let cfg={feeds:defaults,proxy:'',limit:10,font:'normal',interval:30,images:true,length:'extended',links:false};
try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&Array.isArray(saved.feeds)){cfg={...cfg,...saved};if(!saved.length&&saved.summaries===false)cfg.length='headline'}}catch{}
try{if(!localStorage.getItem('vh-nyheder-feeds-101')){cfg.feeds=[...cfg.feeds,...extraFeeds.filter(x=>!cfg.feeds.some(f=>f.url===x.url))];localStorage.setItem(KEY,JSON.stringify(cfg));localStorage.setItem('vh-nyheder-feeds-101','1')}}catch{}
let all=[],visible=[],filter='',draft=[],loadSerial=0,refreshTimer,loading=false;
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
function safeUrl(s,base){try{const u=new URL(String(s||''),base);return s&&u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
function clean(s,max){const t=document.createElement('template');t.innerHTML=String(s||'').replace(/<\/(?:p|div|li)>|<br\s*\/?\s*>/gi,' ');t.content.querySelectorAll('script,style,noscript').forEach(e=>e.remove());const out=(t.content.textContent||'').replace(/\s+/g,' ').trim();return shorten(out,max)}
function shorten(text,max=Infinity){if(text.length<=max)return text;const cut=text.slice(0,max);return (cut.replace(/\s+\S*$/,'')||cut)+'…'}
function storyText(item,mode=cfg.length){const desc=item.desc||'',body=item.body||desc;const text=mode==='headline'?'':mode==='short'?shorten(desc||body,400):mode==='extended'?shorten(body,1500):body;return text===item.title?'':text}
function speechChunks(text,max=700){const out=[];while(text.length>max){let cut=text.lastIndexOf(' ',max);if(cut<max/2)cut=max;out.push(text.slice(0,cut).trim());text=text.slice(cut).trim()}if(text)out.push(text);return out}
const children=(e,n)=>Array.from(e.children).filter(x=>x.localName===n);
const field=(e,n)=>children(e,n)[0]?.textContent||'';
function parseFeed(xml,feed){
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror')||!['rss','RDF','feed'].includes(doc.documentElement.localName))throw Error('Adressen gav ikke et gyldigt RSS- eller Atom-feed.');
 const rows=Array.from(doc.getElementsByTagNameNS('*','item')).concat(Array.from(doc.getElementsByTagNameNS('*','entry')));
 return rows.slice(0,40).map(row=>{
  const title=clean(field(row,'title'),230), desc=clean(field(row,'description')||field(row,'summary'));
  const longFields=Array.from(row.children).filter(n=>n.localName==='encoded'||(n.localName==='content'&&(n.namespaceURI==='http://www.w3.org/2005/Atom'||!n.namespaceURI)&&!n.hasAttribute('url')&&!n.hasAttribute('src'))||['body','fulltext','fullText','articleBody'].includes(n.localName));
  const alternatives=[desc,...longFields.map(n=>clean(n.textContent))];
  const body=alternatives.reduce((longest,t)=>t.length>longest.length?t:longest,'');
  const contentFields=longFields.map(n=>({name:n.nodeName,length:clean(n.textContent).length}));
  const links=children(row,'link');const link=safeUrl(links.find(x=>!x.getAttribute('rel')||x.getAttribute('rel')==='alternate')?.getAttribute('href')||field(row,'link'),feed.url);
  const date=Date.parse(field(row,'pubDate')||field(row,'published')||field(row,'updated')||field(row,'date'))||0;
  let image='';
  for(const n of row.getElementsByTagName('*')){
   if(!['thumbnail','content','enclosure'].includes(n.localName))continue;
   const url=n.getAttribute('url'),type=n.getAttribute('type')||'',medium=n.getAttribute('medium')||'';
   if(url&&(n.localName==='thumbnail'||type.startsWith('image/')||medium==='image'||/\.(jpe?g|png|webp)(\?|$)/i.test(url))){image=safeUrl(url,feed.url);if(image)break}
  }
  if(!image){const t=document.createElement('template');t.innerHTML=field(row,'description')||field(row,'summary')||longFields[0]?.textContent||'';image=safeUrl(t.content.querySelector('img')?.getAttribute('src'),feed.url)}
  return {title,desc,body,contentFields,link,date,image,source:feed.name,feedUrl:feed.url};
 }).filter(x=>x.title);
}
function getProxy(v){try{const u=new URL(v);return u.protocol==='https:'&&u.hostname==='script.google.com'&&/^\/macros\/s\/[\w-]+\/exec\/?$/.test(u.pathname)&&!u.search&&!u.hash?u.href:''}catch{return ''}}
async function fetchFeed(feed,proxy){
 if(!safeUrl(feed.url))throw Error('RSS-adressen skal være HTTPS.');
 let xml;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
 try{
  if(proxy){
   const u=new URL(proxy);u.searchParams.set('feed',feed.url);
   const r=await fetch(u,{signal:controller.signal,cache:'no-store',credentials:'omit'});
   if(!r.ok)throw Error('Apps Script svarede '+r.status);
   const data=await r.json();if(!data.ok)throw Error(data.error||'RSS kunne ikke hentes.');xml=data.xml;
  }else{
   const r=await fetch(feed.url,{signal:controller.signal,cache:'no-store',credentials:'omit'});
   if(!r.ok)throw Error('HTTP '+r.status);xml=await r.text();
  }
  if(typeof xml!=='string'||xml.length>2000000)throw Error('Feedet er for stort eller ugyldigt.');
  return parseFeed(xml,feed);
 }finally{clearTimeout(timeout)}
}
function unique(items){const seen=new Set();return items.sort((a,b)=>b.date-a.date).filter(x=>{const key=x.link||x.title.toLowerCase();if(seen.has(key))return false;seen.add(key);return true})}
function paintFilters(){
 const root=$('filters');root.replaceChildren();
 const selected=cfg.feeds.filter(f=>f.enabled);if(filter&&!selected.some(f=>f.url===filter))filter='';
 if(selected.length<=1)return;
 for(const f of [{name:'Alle',url:''},...selected]){
  const b=el('button','',f.name);b.setAttribute('aria-pressed',String(filter===f.url));b.onclick=()=>{stopReading();filter=f.url;paintFilters();paintArticles()};root.append(b);
 }
}
function formatDate(ts){if(!ts)return '';const d=new Date(ts);return d.toLocaleDateString('da-DK',{day:'numeric',month:'short'})+' kl. '+d.toLocaleTimeString('da-DK',{hour:'2-digit',minute:'2-digit'})}
function paintArticles(){
 if(reading)stopReading();document.body.classList.toggle('large',cfg.font==='large');
 const root=$('articles');root.replaceChildren();
 const enabled=new Set(cfg.feeds.filter(f=>f.enabled).map(f=>f.url));
 visible=unique(all.filter(x=>enabled.has(x.feedUrl)&&(!filter||x.feedUrl===filter))).slice(0,Number(cfg.limit)||10);
 $('readAll').disabled=!visible.length;
 if(!visible.length){root.append(el('div','empty',loading?'Henter nyheder …':!enabled.size?'Ingen nyhedskilder er valgt.':'Ingen nyheder endnu. Tryk Opdater, eller kontrollér RSS-forbindelsen i admin.'));return}
 visible.forEach((item,i)=>{
  const card=el('article','article'),story=el('div','story'),body=el('div','story-body');card.id='story-'+i;
  if(cfg.images&&safeUrl(item.image)){const img=el('img');img.src=item.image;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();story.append(img)}
  body.append(el('p','meta',[item.source,formatDate(item.date)].filter(Boolean).join(' · ')),el('h2','',item.title));story.append(body);card.append(story);
  const description=storyText(item);if(description)card.append(el('p','description',description));
  const read=el('button','readOne vh-read-button','🔊 Læs op');read.setAttribute('aria-pressed','false');read.onclick=()=>reading&&activeIndex===i?stopReading():startReading([i]);card.append(read);
  if(cfg.links&&safeUrl(item.link)){const a=el('a','original','Åbn original artikel');a.href=item.link;a.rel='noopener noreferrer';card.append(a)}
  root.append(card);
 });
}
async function load(){
 const seq=++loadSerial;loading=true;$('refresh').disabled=true;$('status').textContent='Henter nyheder …';
 const feeds=cfg.feeds.filter(f=>f.enabled);paintFilters();if(!all.length)paintArticles();
 const results=await Promise.allSettled(feeds.map(f=>fetchFeed(f,cfg.proxy)));
 if(seq!==loadSerial)return;
 let count=0;const failures=[],fresh=[];
 results.forEach((r,i)=>{if(r.status==='fulfilled'){count++;fresh.push(...r.value)}else failures.push(feeds[i].name)});
 if(count){all=fresh.concat(all.filter(x=>failures.includes(x.source)));try{localStorage.setItem(CACHE,JSON.stringify({items:all,at:Date.now()}))}catch{}}
 if(!feeds.length)all=[];
 loading=false;$('refresh').disabled=false;
 $('status').textContent=!feeds.length?'Vælg nyhedskilder i admin.':count?(failures.length?'Opdateret delvist · fejl: '+failures.join(', '):'Opdateret kl. '+new Date().toLocaleTimeString('da-DK',{hour:'2-digit',minute:'2-digit'})):(all.length?'Ingen forbindelse – viser tidligere nyheder.':'Kunne ikke hente nyheder. Kontrollér RSS i admin.');
 if(!reading)paintArticles();
}
function schedule(){clearInterval(refreshTimer);if(Number(cfg.interval)>0)refreshTimer=setInterval(()=>{if(!document.hidden&&!reading&&!$('admin').open&&!loading)load()},Number(cfg.interval)*60000)}
// Oplæsning: eksisterende Fully/portal-protokol og almindelig browser.
const embedded=parent!==window, nativeFully=typeof fully!=='undefined'&&typeof fully.textToSpeech==='function', portalFully=nativeFully&&embedded&&new URLSearchParams(location.search).get('vhPortal')==='1';
let reading=false,activeIndex=-1,run=0,speechId='',speechTimer,utterance,completion=null,failed=null;
function mark(i){activeIndex=i;document.querySelectorAll('.article').forEach((card,j)=>{card.classList.toggle('reading',i===j);const b=card.querySelector('.readOne');b.textContent=i===j?'■ Stop oplæsning':'🔊 Læs op';b.setAttribute('aria-pressed',String(i===j))});if(i>=0)$('story-'+i)?.scrollIntoView({block:'nearest',behavior:'smooth'})}
function stopReading(){run++;reading=false;clearTimeout(speechTimer);const id=speechId;speechId='';completion=failed=null;try{if(portalFully){if(id)parent.postMessage({type:'VH_TTS_STOP',id},location.origin)}else if(nativeFully&&typeof fully.stopTextToSpeech==='function')fully.stopTextToSpeech();else window.speechSynthesis?.cancel()}catch{}utterance=null;mark(-1);$('readAll').textContent='🔊 Læs op';$('readAll').setAttribute('aria-label','Læs alle nyheder');$('readAll').setAttribute('aria-pressed','false')}
function startReading(indices){
 stopReading();if(!nativeFully&&!window.speechSynthesis){$('status').textContent='Oplæsning er ikke tilgængelig her.';return}
 reading=true;const token=run;$('readAll').textContent='■ Stop oplæsning';$('readAll').setAttribute('aria-label','Stop oplæsning');$('readAll').setAttribute('aria-pressed','true');
 if(nativeFully&&!portalFully&&typeof fully.bind==='function'){try{fully.bind('ttsUtteranceDone','window.vhNewsDone();');fully.bind('ttsUtteranceError','window.vhNewsError();')}catch{}}
 const queue=indices.flatMap(i=>{const x=visible[i];if(!x)return [];const description=storyText(x);return speechChunks(x.title+(description?'. '+description:'')).map(text=>({i,text}))});
 function next(pos){
  if(token!==run||!reading)return;
  if(pos>=queue.length){stopReading();return}
  const {i,text}=queue[pos];if(activeIndex!==i)mark(i);
  const id='news-'+Date.now()+'-'+pos;speechId=id;
  const valid=()=>token===run&&speechId===id;
  completion=()=>{if(!valid())return;clearTimeout(speechTimer);speechId='';completion=failed=null;speechTimer=setTimeout(()=>next(pos+1),650)};
  failed=()=>{if(!valid())return;stopReading();$('status').textContent='Oplæsningen stoppede. Prøv igen.'};
  speechTimer=setTimeout(()=>{if(!valid())return;if(nativeFully&&!portalFully)completion?.();else failed?.()},Math.max(15000,text.length*190+5000));
  try{
   if(portalFully)parent.postMessage({type:'VH_TTS_START',id,text},location.origin);
   else if(nativeFully){window.vhNewsDone=()=>completion?.();window.vhNewsError=()=>failed?.();fully.textToSpeech(text,'da_DK')}
   else{utterance=new SpeechSynthesisUtterance(text);utterance.lang='da-DK';utterance.rate=.85;const voice=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith('da'));if(voice)utterance.voice=voice;const done=completion,err=failed;utterance.onend=done;utterance.onerror=err;speechSynthesis.speak(utterance)}
  }catch{failed?.()}
 }
 next(0);
}
window.addEventListener('message',e=>{if(portalFully&&e.origin===location.origin&&e.source===parent&&e.data?.id===speechId){if(e.data.type==='VH_TTS_DONE')completion?.();if(e.data.type==='VH_TTS_ERROR')failed?.()}});
$('readAll').onclick=()=>reading?stopReading():startReading(visible.map((_,i)=>i));
window.addEventListener('pagehide',stopReading);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopReading()});
$('refresh').onclick=()=>{stopReading();load()};
function feedEditor(){
 const root=$('feedList');root.replaceChildren();
 draft.forEach((f,i)=>{
  const row=el('div','feed'),check=el('input');check.type='checkbox';check.checked=f.enabled;check.setAttribute('aria-label','Aktivér '+f.name);check.onchange=()=>f.enabled=check.checked;
  const det=el('details'),sum=el('summary','',f.name||'Ny kilde');det.append(sum);
  const nl=el('label','','Kildens navn'),name=el('input');name.value=f.name;name.maxLength=60;name.oninput=()=>{f.name=name.value;sum.textContent=f.name||'Ny kilde';check.setAttribute('aria-label','Aktivér '+f.name)};nl.append(name);
  const ul=el('label','','RSS-adresse'),url=el('input');url.type='url';url.value=f.url;url.oninput=()=>f.url=url.value;ul.append(url);
  const actions=el('div','actions'),test=el('button','secondary','Test'),del=el('button','delete','Slet');test.type=del.type='button';
  test.onclick=async()=>{const p=$('proxy').value.trim();if(p&&!getProxy(p)){$('notice').textContent='Apps Script-adressen er ikke gyldig.';return}test.disabled=true;test.textContent='Tester …';try{const items=await fetchFeed({...f,url:f.url.trim()},p);$('notice').textContent=f.name+': '+items.length+' nyheder fundet.\nLængste beskrivelse: '+Math.max(0,...items.map(x=>x.desc.length))+' tegn.\nLængste tekst i feedet: '+Math.max(0,...items.map(x=>x.body.length))+' tegn.\n'+([...new Set(items.flatMap(x=>x.contentFields.filter(f=>f.length>0).map(f=>f.name)))].join(', ')||'Intet separat tekstfelt fundet.')}catch(e){$('notice').textContent=f.name+': '+(e.message||'Kunne ikke hente feedet.')}finally{test.disabled=false;test.textContent='Test'}};
  del.onclick=()=>{draft.splice(i,1);feedEditor()};actions.append(test,del);det.append(nl,ul,actions);row.append(check,det);root.append(row);
 });
}
function openAdmin(){stopReading();vhViewOpen();draft=JSON.parse(JSON.stringify(cfg.feeds));feedEditor();for(const id of ['proxy','limit','font','interval','length'])$(id).value=cfg[id];for(const id of ['images','links'])$(id).checked=!!cfg[id];$('notice').textContent='';$('admin').showModal()}
$('add').onclick=()=>{draft.push({name:'',url:'',enabled:true});feedEditor();const last=$('feedList').lastElementChild?.querySelector('details');if(last){last.open=true;last.querySelector('input').focus()}};
$('close').onclick=()=>$('admin').close();
$('settings').onsubmit=e=>{
 e.preventDefault();const p=$('proxy').value.trim();
 if(p&&!getProxy(p)){$('notice').textContent='Indtast en gyldig Apps Script /exec-adresse.';return}
 if(draft.some(f=>!f.name.trim()||!safeUrl(f.url.trim()))){$('notice').textContent='Alle kilder skal have navn og en https:// RSS-adresse.';return}
 cfg={feeds:draft.map(f=>({...f,name:f.name.trim(),url:f.url.trim()})),proxy:p,limit:Number($('limit').value),font:$('font').value,interval:Number($('interval').value),images:$('images').checked,length:$('length').value,links:$('links').checked};
 try{localStorage.setItem(KEY,JSON.stringify(cfg));vhViewSave()}catch{$('notice').textContent='Indstillinger kunne ikke gemmes på enheden.';return}
 $('admin').close();filter='';paintArticles();schedule();load();
};
let taps=0,lastTap=0;
$('logo').onclick=()=>{const now=Date.now();taps=now-lastTap<900?taps+1:1;lastTap=now;if(taps===3){taps=0;openAdmin()}};
function back(){stopReading();if(embedded)parent.postMessage({type:'VH_BACK'},location.origin);else if(history.length>1)history.back();else location.href='../vh-portal/'}
$('back').onclick=back;
if(window.VHHeader){try{VHHeader.mount($('sharedHeader'),{title:'Nyheder',logoUrl:'../vh-faelles/vh-logo.png',onAdmin:openAdmin,onBack:back});$('fallbackHeader').hidden=true;if(embedded)parent.postMessage({type:'VH_HEADER_READY'},location.origin)}catch{$('sharedHeader').replaceChildren()}}
try{const cached=JSON.parse(localStorage.getItem(CACHE));if(Array.isArray(cached?.items))all=cached.items}catch{}
paintFilters();paintArticles();schedule();load();
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
