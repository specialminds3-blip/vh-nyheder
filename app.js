'use strict';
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
const KEY='vh-nyheder-settings-v1', CACHE='vh-nyheder-last-v1';
let cfg={feeds:defaults,proxy:'',limit:10,font:'normal',interval:30,images:true,summaries:true,links:false};
try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&Array.isArray(saved.feeds))cfg={...cfg,...saved}}catch{}
let all=[],visible=[],filter='',draft=[],loadSerial=0,refreshTimer,loading=false;
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
function safeUrl(s,base){try{const u=new URL(String(s||''),base);return s&&u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
function clean(s,max){const t=document.createElement('template');t.innerHTML=String(s||'').replace(/<\/(?:p|div|li)>|<br\s*\/?\s*>/gi,' ');t.content.querySelectorAll('script,style,noscript').forEach(e=>e.remove());const out=(t.content.textContent||'').replace(/\s+/g,' ').trim();return out.length>max?out.slice(0,max).replace(/\s+\S*$/,'')+'…':out}
const children=(e,n)=>Array.from(e.children).filter(x=>x.localName===n);
const field=(e,n)=>children(e,n)[0]?.textContent||'';
function parseFeed(xml,feed){
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror')||!['rss','RDF','feed'].includes(doc.documentElement.localName))throw Error('Adressen gav ikke et gyldigt RSS- eller Atom-feed.');
 const rows=Array.from(doc.getElementsByTagNameNS('*','item')).concat(Array.from(doc.getElementsByTagNameNS('*','entry')));
 return rows.slice(0,40).map(row=>{
  const title=clean(field(row,'title'),230), desc=clean(field(row,'description')||field(row,'summary'),400);
  const links=children(row,'link');const link=safeUrl(links.find(x=>!x.getAttribute('rel')||x.getAttribute('rel')==='alternate')?.getAttribute('href')||field(row,'link'),feed.url);
  const date=Date.parse(field(row,'pubDate')||field(row,'published')||field(row,'updated')||field(row,'date'))||0;
  let image='';
  for(const n of row.getElementsByTagName('*')){
   if(!['thumbnail','content','enclosure'].includes(n.localName))continue;
   const url=n.getAttribute('url'),type=n.getAttribute('type')||'',medium=n.getAttribute('medium')||'';
   if(url&&(n.localName==='thumbnail'||type.startsWith('image/')||medium==='image'||/\.(jpe?g|png|webp)(\?|$)/i.test(url))){image=safeUrl(url,feed.url);if(image)break}
  }
  if(!image){const t=document.createElement('template');t.innerHTML=field(row,'description')||field(row,'summary');image=safeUrl(t.content.querySelector('img')?.getAttribute('src'),feed.url)}
  return {title,desc,link,date,image,source:feed.name,feedUrl:feed.url};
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
  if(cfg.summaries&&item.desc&&item.desc!==item.title)card.append(el('p','description',item.desc));
  const read=el('button','readOne','🔊 Læs op');read.setAttribute('aria-pressed','false');read.onclick=()=>reading&&activeIndex===i?stopReading():startReading([i]);card.append(read);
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
function stopReading(){run++;reading=false;clearTimeout(speechTimer);const id=speechId;speechId='';completion=failed=null;try{if(portalFully){if(id)parent.postMessage({type:'VH_TTS_STOP',id},location.origin)}else if(nativeFully&&typeof fully.stopTextToSpeech==='function')fully.stopTextToSpeech();else window.speechSynthesis?.cancel()}catch{}utterance=null;mark(-1);$('readAll').textContent='🔊 Læs alle nyheder';$('readAll').setAttribute('aria-pressed','false')}
function startReading(indices){
 stopReading();if(!nativeFully&&!window.speechSynthesis){$('status').textContent='Oplæsning er ikke tilgængelig her.';return}
 reading=true;const token=run;$('readAll').textContent='■ Stop oplæsning';$('readAll').setAttribute('aria-pressed','true');
 if(nativeFully&&!portalFully&&typeof fully.bind==='function'){try{fully.bind('ttsUtteranceDone','window.vhNewsDone();');fully.bind('ttsUtteranceError','window.vhNewsError();')}catch{}}
 function next(pos){
  if(token!==run||!reading)return;
  if(pos>=indices.length){stopReading();return}
  const i=indices[pos],x=visible[i];if(!x){stopReading();return}mark(i);
  const text=x.title+(cfg.summaries&&x.desc&&x.desc!==x.title?'. '+x.desc:'');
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
  test.onclick=async()=>{const p=$('proxy').value.trim();if(p&&!getProxy(p)){$('notice').textContent='Apps Script-adressen er ikke gyldig.';return}test.disabled=true;test.textContent='Tester …';try{const items=await fetchFeed({...f,url:f.url.trim()},p);$('notice').textContent=f.name+': '+items.length+' nyheder fundet.'}catch(e){$('notice').textContent=f.name+': '+(e.message||'Kunne ikke hente feedet.')}finally{test.disabled=false;test.textContent='Test'}};
  del.onclick=()=>{draft.splice(i,1);feedEditor()};actions.append(test,del);det.append(nl,ul,actions);row.append(check,det);root.append(row);
 });
}
function openAdmin(){stopReading();draft=JSON.parse(JSON.stringify(cfg.feeds));feedEditor();for(const id of ['proxy','limit','font','interval'])$(id).value=cfg[id];for(const id of ['images','summaries','links'])$(id).checked=!!cfg[id];$('notice').textContent='';$('admin').showModal()}
$('add').onclick=()=>{draft.push({name:'',url:'',enabled:true});feedEditor();const last=$('feedList').lastElementChild?.querySelector('details');if(last){last.open=true;last.querySelector('input').focus()}};
$('close').onclick=()=>$('admin').close();
$('settings').onsubmit=e=>{
 e.preventDefault();const p=$('proxy').value.trim();
 if(p&&!getProxy(p)){$('notice').textContent='Indtast en gyldig Apps Script /exec-adresse.';return}
 if(draft.some(f=>!f.name.trim()||!safeUrl(f.url.trim()))){$('notice').textContent='Alle kilder skal have navn og en https:// RSS-adresse.';return}
 cfg={feeds:draft.map(f=>({...f,name:f.name.trim(),url:f.url.trim()})),proxy:p,limit:Number($('limit').value),font:$('font').value,interval:Number($('interval').value),images:$('images').checked,summaries:$('summaries').checked,links:$('links').checked};
 try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch{$('notice').textContent='Indstillinger kunne ikke gemmes på enheden.';return}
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
