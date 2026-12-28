{
const $=id=>document.getElementById(id);
// Install and offline support (sw.js sits next to index.html, so this works at a domain root or under a sub-path).
// Registered a few seconds after the page has loaded, once it has gone quiet: it fetches some twenty files, and must never compete
// with the first paint or the first scroll. Skipped on file:// pages.
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))addEventListener('load',()=>{
  const reg=()=>{navigator.serviceWorker.register('sw.js').catch(()=>{})};
  setTimeout(()=>'requestIdleCallback' in window?requestIdleCallback(reg,{timeout:8000}):reg(),4000)},{once:true});
// Here and in the menu, both wordings are written: the one for pre-booking and the one for normal sale (.live, in index.html)
const either=(pre,live)=>'<span class="if-pre">'+pre+'</span><span class="if-live">'+live+'</span>';
const msgs=[['GLYCE EDGE 2.0 LAUNCHES 31 DECEMBER','GLYCE EDGE 2.0 IS OUT NOW'],['3.5 MM NANO-ETCHED GLASS','PAY BY UPI OR CARD'],['LIMITED TO 50 PRE-ORDERS','10 PTFE MOUSE SKATES INCLUDED']];
// Repeated so each of the two copies is wider than any screen, which keeps the loop seamless
const t=[...msgs,...msgs,...msgs].map(m=>either(...m)+'<span>↓</span>').join('');$('tick').innerHTML=t;$('tick2').innerHTML=t;
// It holds still until the graphics card is ready for the page (below), which would have it move in jerks
const ticker=document.querySelector('.ticker'),tickerGo=()=>ticker.classList.remove('wait');if(window.glassReady){ticker.classList.add('wait');setTimeout(tickerGo,8000)}
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
// The screen height with the browser's bars shown (100svh). Unlike innerHeight it doesn't change as a phone's URL bar
// slides in and out mid-scroll, so scroll-driven scenes don't lurch when it does.
const svhEl=document.createElement('div');svhEl.style.cssText='position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';document.body.append(svhEl);
const svh=()=>svhEl.offsetHeight||innerHeight;
// Move the page at once, past the stylesheet's smooth scrolling. The option does it without touching any styles; browsers
// too old for it have no smooth scrolling to get past.
const jumpTo=(()=>{const opt='scrollBehavior' in document.documentElement.style;return y=>{opt?scrollTo({left:0,top:y,behavior:'instant'}):scrollTo(0,y)}})();
// Everything that moves with the scroll runs from one animation frame, in this order: move the page (0), measure (1),
// then draw (2). Measuring never follows drawing, so the browser lays the page out at most once a frame.
const at=(()=>{let id=0,q=[[],[],[]];
  const run=now=>{id=0;const p=q;q=[[],[],[]];for(const phase of p)for(const f of phase)f(now)};
  return (phase,f)=>{q[phase].push(f);if(!id)id=requestAnimationFrame(run)}})();
// What the page looked like when last measured, and who wants to know. Each entry is [measure, draw]; both run once per
// frame while the page scrolls.
const S={y:0,ih:0,sh:0},onScroll=[];
const measure=()=>{S.y=scrollY;S.ih=innerHeight;S.sh=document.documentElement.scrollHeight;onScroll.forEach(o=>o[0]&&o[0]())};
(()=>{let queued=false;addEventListener('scroll',()=>{if(queued)return;queued=true;
  at(1,measure);at(2,()=>{queued=false;onScroll.forEach(o=>o[1]&&o[1]())})},{passive:true})})();
// A refresh always starts at the very top, so the hero reveal plays from the beginning. The browser's own scroll restore is
// turned off; coming back to the page with the Back button still returns you to where you were.
(()=>{const K='glyce.scroll';
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  addEventListener('pagehide',()=>{try{sessionStorage.setItem(K,JSON.stringify({u:location.pathname,y:scrollY}))}catch(e){}});
  const nav=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0],type=nav&&nav.type;
  let y=null;
  if(type==='reload'){y=0;if(location.hash)history.replaceState(null,'',location.pathname+location.search)}
  else if(type==='back_forward'){try{const s=JSON.parse(sessionStorage.getItem(K));if(s&&s.u===location.pathname)y=s.y}catch(e){}}
  if(y==null)return;
  let moved=false;const stop=()=>{moved=true};
  addEventListener('wheel',stop,{passive:true,once:true});addEventListener('touchstart',stop,{passive:true,once:true});addEventListener('keydown',stop,{once:true});addEventListener('pointerdown',stop,{once:true});
  // Stand down as soon as the page has been moved by anything else since we last put it (a scrollbar drag, a link)
  let last=null;const put=()=>{if(moved||(last!=null&&Math.abs(scrollY-last)>2))return moved=true;jumpTo(y);last=scrollY};
  put();requestAnimationFrame(put);
  addEventListener('load',()=>{put();setTimeout(put,150)},{once:true});
})();
// A link to one question (#marks, from the replacement policy) opens it, and goes there at once instead of gliding past everything above
{const q=location.hash.length>1&&document.getElementById(location.hash.slice(1));
  if(q&&q.matches('details')){q.open=true;'scrollBehavior' in document.documentElement.style?q.scrollIntoView({behavior:'instant'}):q.scrollIntoView()}}
// Phones and low-power machines get lighter effects: fewer transition tiles, no live blurs.
const lite=matchMedia('(pointer:coarse)').matches||(navigator.hardwareConcurrency||8)<=4||(navigator.deviceMemory||8)<=4;
if(lite)document.documentElement.classList.add('lite');
// The page transition's tile columns: a multiple of the menu's five panes, so every pane edge is also a tile edge.
const tileCols=()=>innerWidth<700||lite?10:15;
// After the anatomy reveal finishes, it holds still for this fraction of a screen: long enough to take in, short enough not to drag.
// Keep in step with the extra 40svh on .xtrack in styles.css.
const HOLD=.4;
// Smooth scrolling for mouse wheels and trackpads: each wheel step moves a target and the page eases toward it every frame,
// so notches and flicks become one continuous glide. Touch screens keep their own native momentum; reduced motion keeps
// plain scrolling. Anything else that moves the page (scrollbar drag, keys, links, find-in-page) takes over at once.
// glide(y) moves the page there through the same easing. Frame-rate independent, and idle when at rest.
const SMOOTH=!still&&matchMedia('(pointer:fine)').matches;
const glide=(()=>{const html=document.documentElement;let target=scrollY,cur=scrollY,raf=0,last=0,due=false;
  const max=()=>html.scrollHeight-innerHeight,clamp=v=>Math.max(0,Math.min(max(),v));
  const go=()=>{raf=1;if(!due){due=true;at(0,step)}};
  const step=now=>{due=false;if(!raf)return;const dt=last?Math.min(64,now-last):16.7;last=now;
    cur+=(target-cur)*(1-Math.pow(1-.085,dt/16.7));if(Math.abs(target-cur)<.4)cur=target;
    jumpTo(cur);if(cur!==target)go();else{raf=0;last=0}};
  const to=y=>{if(!raf)cur=scrollY;target=clamp(y);if(!raf)go()};
  // Touch screens use the browser's own smooth scrolling
  if(!SMOOTH)return y=>scrollTo({top:y,behavior:'smooth'});
  // Let a scrollable box under the pointer (the bag's steps, say) take the wheel while it still has room to scroll
  const inner=(el,dy)=>{if(!el.closest||!el.closest('.menu,.bag'))return false;for(;el&&el!==document.body&&el!==html;el=el.parentElement){
    if(el.scrollHeight>el.clientHeight+1&&/(auto|scroll)/.test(getComputedStyle(el).overflowY)&&(dy>0?el.scrollTop+el.clientHeight<el.scrollHeight-1:el.scrollTop>0))return true}return false};
  addEventListener('wheel',e=>{
    if(e.ctrlKey||e.defaultPrevented||html.style.overflow==='hidden'||Math.abs(e.deltaX)>Math.abs(e.deltaY)||inner(e.target,e.deltaY))return;
    e.preventDefault();const d=e.deltaY*(e.deltaMode===1?40:e.deltaMode===2?innerHeight:1);
    to((raf?target:scrollY)+d)},{passive:false});
  // Something else moved the page: stop easing and pick up from where it is now
  addEventListener('scroll',()=>{if(raf&&Math.abs(scrollY-cur)>3){raf=0;last=0;cur=target=scrollY}},{passive:true});
  addEventListener('resize',()=>{if(!raf)cur=target=scrollY});
  return to})();
// Scroll-driven reveals ease toward where the scroll says they should be instead of jumping there, so trackpad flicks and
// touch scrolling turn into one continuous glide. With smooth wheel scrolling the page itself already glides, so they follow
// it more tightly. Frame-rate independent; idles when caught up.
const follow=(render,rate=SMOOTH?.22:.1)=>{let cur=null,target=0,raf=0,last=0;
  const tick=now=>{const dt=last?Math.min(64,now-last):16.7;last=now;
    cur+=(target-cur)*(1-Math.pow(1-rate,dt/16.7));if(Math.abs(target-cur)<.0003)cur=target;
    render(cur);if(cur!==target)at(2,tick);else{raf=0;last=0}};
  const to=v=>{target=v;if(cur===null||still){cur=v;render(v);return}if(!raf&&cur!==target){raf=1;at(2,tick)}};
  to.cur=()=>cur;return to};
// When scrolling comes to rest just short of a finished reveal (heading down), glide the rest of the way,
// so the finished pad or the open layers settle fully on screen. Never while dragging, touching, jumping or in the menu.
const magnets=[];
(()=>{let idle=0,lastY=scrollY,dir=0,touching=false;
  addEventListener('touchstart',()=>touching=true,{passive:true});
  ['touchend','touchcancel'].forEach(t=>addEventListener(t,()=>{touching=false;clearTimeout(idle);idle=setTimeout(settle,160)},{passive:true}));
  addEventListener('scroll',()=>{const y=scrollY;if(y!==lastY)dir=y>lastY?1:-1;lastY=y;clearTimeout(idle);idle=setTimeout(settle,160)},{passive:true});
  function settle(){
    if(still||dir<=0||touching||going||document.documentElement.style.overflow==='hidden'||document.querySelector('.sbar.drag'))return;
    measure();for(const m of magnets){const t=m();if(t!=null&&Math.abs(t-scrollY)>2){glide(t);return}}
  }
})();
// Glass tile transition (glass.js): over the screen for links, in step with the menu's stairs; over the gallery's picture
// when it changes, in random order.
const glassTiles=window.glassTiles||{cover:async()=>{},clear:async()=>{}},print=new Image();print.src='assets/images/top.jpg';
// (still downloading, on a slow connection? A moment, then plain dark glass)
const cover=async(box,cols,sync)=>{if(print.decode)await Promise.race([print.decode().catch(()=>{}),new Promise(r=>setTimeout(r,400))]);return glassTiles.cover(box,{cols,sync,print,lite,still})};
let going=false;
// The screen's tiles leave, once what is under them has been drawn
let arrived;window.glyceArrived=new Promise(r=>arrived=r);   // the homepage's tiles, if it opened under them, have gone (checkout.js waits for that)
async function uncover(){const pxc=$('pxc');
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));menu.classList.remove('instant');
  await glassTiles.clear(pxc,{sync:true,still});pxc.style.pointerEvents='none';going=false;arrived()}
async function go(hash){
  const t=document.querySelector(hash);if(!t||going)return;going=true;
  const pxc=$('pxc'),fromMenu=menu.classList.contains('open');pxc.style.pointerEvents='auto';
  await cover(pxc,tileCols(),true);
  if(fromMenu){menu.classList.add('instant');setMenu(false)}
  'scrollBehavior' in document.documentElement.style?t.scrollIntoView({behavior:'instant'}):t.scrollIntoView();
  await uncover();
}
// The logo opens the homepage under the tiles, and so do the link to its story and the ones to the orders page. The other page clears them; uncover() here is for
// when this page stays after all, or is opened again by the Back button (glassTrip in glass.js).
document.addEventListener('click',e=>{
  const a=e.target.closest&&e.target.closest('a.logo,a[href="/account/"],a[href="/#why"]');
  if(!a||still||!window.glassTrip||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();if(going)return;going=true;
  const pxc=$('pxc'),cols=tileCols();pxc.style.pointerEvents='auto';
  glassTrip.leave(a.href,{cols,lite,pics:['assets/images/liquid-noir.jpg'].concat(a.pathname==='/'?'assets/images/landing.jpg':[]).map(p=>'/'+p),cover:()=>cover(pxc,cols,true),back:uncover});
});
const links=[[either('Pre-book','Buy now'),'#buy',either('50 only, launches 31 December','Out now, with free delivery'),'EDGE 2.0  ·  LIQUID NOIR'],['Anatomy','#specs','Nano-etched glass, print and base','LAYER BY LAYER'],['Your orders','/account/','Status and tracking','TRACK YOUR ORDER'],['FAQ','#faq','Care, replacements, ordering','QUESTIONS ANSWERED'],['Contact','#contact','Instagram, email, WhatsApp','SAY HELLO']];
const rep=s=>Array(4).fill('<span>'+s+'</span><img src="assets/images/top.jpg" alt="">').join('');
$('mlinks').innerHTML=links.map(([l,h,s,loop],i)=>'<div class="ml"><a href="'+h+'" style="--i:'+i+'"><span>'+l+'</span><small>'+s+'</small><div class="sl" aria-hidden="true"><div class="loop">'+rep(loop)+'</div><div class="loop">'+rep(loop)+'</div></div></a></div>').join('');
const menu=$('menu'),mBtn=$('menuBtn');
// Opened from the homepage, under its tiles (index.html): clear them
if($('pxc')._shown){clearTimeout($('pxc')._late);going=true;$('pxc')._shown.then(uncover)}else arrived();
// The menu and the bag are modal. While one is open the page behind can't scroll (overflow on the root, plus a touchmove
// guard for older iOS, which ignores that for touch), nothing behind can be reached by Tab or a screen reader (inert), and
// the system Back gesture closes the overlay instead of leaving the site or the installed app. checkout.js uses it too.
const overlay=(()=>{const html=document.documentElement;let on=false,back=null,sy=0,skip=0,sheet=null,ends=0,timer=0;
  // While a sheet opens or closes its panes are layers of their own; going in and out of them one by one would have them redrawn mid-way
  const moving=()=>{sheet.classList.add('moving');ends=performance.now()+1000;clearTimeout(timer);timer=setTimeout(()=>sheet.classList.remove('moving'),1600)};
  const start=e=>{sy=e.touches[0].clientY};
  const guard=e=>{if(e.touches.length>1)return;const y=e.touches[0].clientY,dy=y-sy;sy=y;
    const s=e.target.closest&&e.target.closest('.mwrap,.bmain');
    if(!s||s.scrollHeight<=s.clientHeight+1||(dy>0&&s.scrollTop<=0)||(dy<0&&s.scrollTop+s.clientHeight>=s.scrollHeight-1)){if(e.cancelable)e.preventDefault()}};
  addEventListener('popstate',()=>{if(skip){skip--;return}
    // (or stays open if it can't close now, while a payment is under way: then put our history entry back)
    if(back){const f=back;back=null;if(f()===false){back=f;history.pushState({glyceOverlay:1},'')}}});
  return {
    on:()=>on||performance.now()<ends,   // open, or still closing
    open(keep,onBack){if(on)return;on=true;if(sheet)sheet.classList.remove('moving');sheet=keep[0];moving();
      html.style.overflow='hidden';html.style.overscrollBehavior='none';
      for(const el of document.body.children)el.inert=!keep.includes(el);
      addEventListener('touchstart',start,{passive:true});addEventListener('touchmove',guard,{passive:false});
      back=onBack;history.pushState({glyceOverlay:1},'')},
    close(){if(!on)return;on=false;moving();
      html.style.overflow='';html.style.overscrollBehavior='';
      for(const el of document.body.children)el.inert=false;
      removeEventListener('touchstart',start);removeEventListener('touchmove',guard);
      // Closed from the page rather than by Back: take our history entry off again
      if(back){back=null;skip++;history.back()}}
  }})();
window.glyceOverlay=overlay;
// The menu columns line their print up with the transition tiles: give them the menu's size.
const sizeMenu=()=>{const w=menu.clientWidth,h=menu.clientHeight;menu.style.setProperty('--mw',w+'px');menu.style.setProperty('--mh',h+'px')};
sizeMenu();addEventListener('resize',()=>{if(menu.classList.contains('open'))sizeMenu()});
function setMenu(o){if(o)sizeMenu();menu.classList.toggle('open',o);menu.setAttribute('aria-hidden',!o);mBtn.setAttribute('aria-expanded',o);
  if(o){overlay.open([menu,$('pxc'),svhEl],()=>setMenu(false));setTimeout(()=>$('mclose').focus(),450)}
  else{overlay.close();mBtn.focus({preventScroll:true})}}
mBtn.addEventListener('click',()=>setMenu(true));
$('mclose').addEventListener('click',()=>setMenu(false));
const fine=matchMedia('(hover:hover)').matches;
document.querySelectorAll('.ml a').forEach(a=>{
  const sl=a.querySelector('.sl');
  const side=e=>{const r=a.getBoundingClientRect();return e.clientY-r.top<r.height/2?-100:100};
  if(fine){a.addEventListener('mouseenter',e=>{const from=side(e);sl.style.transition='none';sl.style.transform='translateY('+from+'%)';sl.offsetHeight;sl.style.transition='transform .3s cubic-bezier(.33,1,.68,1)';sl.style.transform='translateY(0%)'});
  a.addEventListener('mouseleave',e=>{sl.style.transform='translateY('+side(e)+'%)'})}
  a.addEventListener('click',e=>{const h=a.getAttribute('href');if(h[0]!=='#')return;e.preventDefault();sl.style.transform='translateY(100%)';go(h)});   // (another page opens as any link does)
});
const prog=$('progress');
onScroll.push([null,()=>{const m=S.sh-S.ih;prog.style.transform='scaleX('+(m>0?S.y/m:0)+')'}]);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.classList.contains('open'))setMenu(false)});
let swapping=false;
document.querySelectorAll('.thumbs button').forEach(b=>b.addEventListener('click',async()=>{
  if(swapping||b.getAttribute('aria-pressed')==='true')return;swapping=true;
  document.querySelectorAll('.thumbs button').forEach(x=>x.setAttribute('aria-pressed','false'));b.setAttribute('aria-pressed','true');
  const g=$('gpx');await cover(g,lite?8:12);
  if(b.dataset.bg)document.documentElement.style.setProperty('--surface',b.dataset.bg);
  // The care page takes the picture's place
  const c=!!b.dataset.care;$('mainImg').hidden=c;$('care').hidden=!c;if(!c){$('mainImg').src=b.dataset.src;$('mainImg').alt=b.dataset.alt;try{await $('mainImg').decode()}catch(e){}}
  await glassTiles.clear(g,{still});swapping=false;
}));
// Custom scrollbar (glass.js), for the page; checkout.js puts one on the checkout's steps as glyceScrollbar
if(window.glassBar){glassBar($('sbar'),null,{jump:jumpTo,moved:f=>onScroll.push([null,()=>f(S.y)])});window.glyceScrollbar=glassBar}
document.querySelectorAll('a[href^="#"]').forEach(a=>{if(a.closest('.ml'))return;a.addEventListener('click',e=>{const h=a.getAttribute('href');if(h.length<2)return;e.preventDefault();go(h)})});
// Scroll reveals for the lower half: each group animates once as it comes into view, its items staggered.
(()=>{
  if(still||!('IntersectionObserver' in window))return;
  const D=(i,step)=>(i*step/1000).toFixed(3)+'s';
  // [container, items inside it (or null for the container itself), reveal class, stagger in ms]
  // [container, items inside it (or null for the container itself), reveal classes, stagger in ms, classes for the first item if different]
  const groups=[
    ['.gallery .main',null,'rv-tilt',0],
    ['.thumbs',':scope>button','rv',60],
    ['.info',':scope>:not(h2):not(.specs)','rv',50],
    ['.specs',':scope>div','rv rv-f rv-lb',55],
    ['.faq',':scope details','rv rv-f rv-lb',55],
    ['footer .wrap',':scope>div','rv',70],
    ['.legal',null,'rv rv-f rv-lt',0]
  ];
  const left=new Set(),show=es=>{const n=new Map();es.forEach(e=>{
    if(!e.isIntersecting)return;const t=e.target,r=e.boundingClientRect;
    // Items of one group that arrive together (a row on wider screens) come in one after another; one arriving alone,
    // or one already passed above the screen, comes in at once
    if(t._grp){const on=r.bottom>0&&r.top<innerHeight,i=n.get(t._grp)||0;t.style.setProperty('--d',on?D(i,t._step):'0s');if(on)n.set(t._grp,i+1)}
    t._rv.forEach(el=>el.classList.add('in'));io.unobserve(t);left.delete(t)})};
  // The huge top margin counts everything above the screen as seen, so a jump past a section (menu link, reload mid-page)
  // still reveals it; the bottom margin waits until an item is a little way onto the screen.
  const io=new IntersectionObserver(show,{rootMargin:'100000px 0px -12% 0px'});
  // On a tall screen the page ends before the last items get that far up, so they come in once the end of the page is reached
  const foot=document.querySelector('footer'),end=new IntersectionObserver(es=>{if(!es.some(e=>e.isIntersecting&&e.intersectionRatio>.99))return;end.disconnect();
    show([...left].map(t=>({target:t,isIntersecting:true,boundingClientRect:t.getBoundingClientRect()})))},{rootMargin:'100000px 0px 8px 0px',threshold:[.99,1]});
  if(foot)end.observe(foot);
  const watch=(box,els)=>{box._rv=els;left.add(box);io.observe(box)};
  // Section headings rise from a mask, their intro line follows
  document.querySelectorAll('.sec-head h2,.info h2').forEach(h=>{
    h.innerHTML='<span class="rv-hi">'+h.innerHTML+'</span>';h.classList.add('rv-h');
    const p=h.parentElement.querySelector(':scope>p');const els=[h];
    if(p){p.classList.add('rv');p.style.setProperty('--d','.12s');els.push(p)}
    watch(h,els);
  });
  groups.forEach(([box,items,cls,step,first])=>document.querySelectorAll(box).forEach(b=>{
    if(!items){b.classList.add(...cls.split(' '));watch(b,[b]);return}
    b.querySelectorAll(items).forEach((el,i)=>{el.classList.add(...(i===0&&first?first:cls).split(' '));el._grp=b;el._step=step;watch(el,[el])});
  }));
})();
// The header blurs what scrolls behind it. Where that is plain black (the pinned scenes), blurring shows nothing, so it rests:
// each scene says when it has nothing behind the header.
const restBlur=(()=>{const head=document.querySelector('.top header'),on={};
  return(scene,v)=>{if(on[scene]===v)return;on[scene]=v;head.classList.toggle('flat',Object.keys(on).some(k=>on[k]))}})();
// The grain on the etched layer is an SVG noise filter, which the browser works out again on every frame the layer moves. Take a
// picture of it once, at this screen's resolution, and show that. Browsers that scramble canvases for privacy keep the filter.
// The layer goes without until the picture is ready, a moment after loading and long before it is seen, and the processor takes it:
// the graphics card would stop for half a second to prepare for the noise.
(()=>{
  const el=document.querySelector('.l1 i');if(!el)return;
  const url=/url\(["']?(data:.*?)["']?\)\s*$/.exec(getComputedStyle(document.documentElement).getPropertyValue('--frost'));if(!url)return;
  let dpr=0,old='';const filter=()=>{if(!old)el.style.removeProperty('--grain')};el.style.setProperty('--grain','none');
  const img=new Image(),draw=()=>{if(dpr===(devicePixelRatio||1))return;dpr=devicePixelRatio||1;try{
    const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});c.width=c.height=8;g.fillStyle='rgb(12,200,40)';g.fillRect(0,0,8,8);
    const d=g.getImageData(4,4,1,1).data;if(Math.abs(d[0]-12)+Math.abs(d[1]-200)+Math.abs(d[2]-40)>9)return filter();
    c.width=c.height=Math.round(180*dpr);g.drawImage(img,0,0,c.width,c.height);
    c.toBlob(b=>{if(!b)return filter();const u=URL.createObjectURL(b),pic=new Image();pic.onload=()=>{el.style.setProperty('--grain','url("'+u+'")');if(old)URL.revokeObjectURL(old);old=u};pic.src=u});
  }catch(e){filter()}};
  img.onerror=filter;img.onload=()=>{draw();addEventListener('resize',draw)};   // again when zooming or moving to another screen
  const start=()=>{if(going)setTimeout(start,50);else img.src=url[1]};start();   // not while the homepage's tiles are clearing
})();
// Anatomy: the layers open with scroll. On desktop they pin mid-screen through a tall track, finishing a little early so the
// open stack holds briefly before the page moves on; on phones they open as the stack crosses the screen.
(()=>{
  const track=$('xtrack'),ex=$('explode');if(!track||!ex)return;
  const stack=ex.querySelector('.stack'),layers=[...ex.querySelectorAll('.layer')],lis=[...ex.querySelectorAll('.callouts li')],topBar=document.querySelector('.top');
  const cl=v=>v<0?0:v>1?1:v,ease=v=>v*v*(3-2*v);let lastE=-1,lastS='';
  let own=false,xt=null;
  const setK=(li,k)=>{k=k.toFixed(3);if(k!==li._k){li._k=k;li.style.setProperty('--k',k)}};
  // The movement goes straight on each layer, as the same transform styles.css starts it from. Handing the layers a variable to
  // work it out from would have the browser redraw their wide soft shadows on every frame. dark: the shade over the print.
  const dark=ex.querySelector('.l2 .dark'),rise=['-8px - ',null,'8px + '];
  const render=f=>{const e=ease(f);if(e===lastE)return;lastE=e;const s=e.toFixed(4);
    if(s!==lastS){lastS=s;if(dark)dark.style.opacity=(.45-s*.45).toFixed(4);
      layers.forEach((l,i)=>l.style.transform='translate(-50%,-50%) translateY('+(rise[i]?'calc('+rise[i]+s+' * var(--zm,120px))':'0px')+') rotateX(58deg) rotateZ('+(s*6-40).toFixed(4)+'deg)')}
    if(!own)lis.forEach((li,i)=>setK(li,ease(cl((e-(.12+i*.26))/.22))));
  };
  const toward=follow(render);
  // Where the scroll would be with the layers just fully open (desktop pin only)
  let openAt=null;
  const m={};
  const look=()=>{m.vh=svh();m.hdr=topBar?topBar.offsetHeight:0;const r=track.getBoundingClientRect();m.top=r.top;m.h=r.height;m.eh=ex.offsetHeight;
    m.pin=still||m.h>m.eh+40;
    // Pinned, with the heading gone above and everything in the scene (the top layer with its glow, the first callout) still
    // well clear below: nothing is behind the header
    m.clear=!still&&m.pin&&m.top<0&&m.top+m.h>m.vh*.5&&layers[0].getBoundingClientRect().top-100>m.hdr&&(!lis[0]||lis[0].getBoundingClientRect().top>m.hdr);
    if(!m.pin){m.stack=stack.getBoundingClientRect().top;m.li=lis.map(li=>li.getBoundingClientRect().top)}};
  const draw=()=>{
    const {vh,hdr,eh}=m;let e;openAt=null;restBlur('layers',m.clear);const was=own;own=false;
    if(still)e=1;
    else if(m.pin){const mid=hdr+(vh-hdr)/2,span=m.h-eh-vh*HOLD,t=Math.round(mid-eh/2)+'px';if(t!==xt)ex.style.setProperty('--xt',xt=t);
      e=cl((mid-(m.top+eh/2))/span);openAt=S.y+m.top-(mid-eh/2-span);if(e<.72||e>=1)openAt=null}
    else{e=cl((vh*.85-m.stack)/(vh*.55));own=true;
      // Not pinned (phones, short landscape screens): each callout comes in as it rises into the lower part of the screen,
      // so its reveal is seen rather than finished below the fold
      lis.forEach((li,i)=>setK(li,ease(cl((vh*.96-m.li[i])/(vh*.22)))))}
    if(own!==was){lastE=-1;lastS='';if(toward.cur()!==null)render(toward.cur())}
    toward(e);
  };
  onScroll.push([look,draw]);
  magnets.push(()=>{draw();return openAt});
  let queued=false;addEventListener('resize',()=>{if(queued)return;queued=true;at(1,measure);at(2,()=>{queued=false;draw()})});
  S.y=scrollY;look();draw();
})();
// Hero reveal, scrubbed by scroll in the manner of Apple's product pages. The scene pins under the header and the reveal
// plays over a short scroll (about one and a half screens): the pad starts edge-on as a line of light, swings open toward
// you, a scan line develops the print, then it settles face-up with the title below. It eases toward the scroll position
// so wheel notches glide. The finished pad then holds for a little over half a screen, and as the page moves on the scene
// drifts up slower than the page and dims while the next section slides over it.
// HERO_HOLD is in screens; keep .hero's height in styles.css in step (100svh scene + 160svh reveal + 60svh hold).
const HERO_HOLD=.6;
(()=>{
  const hero=$('top'),scene=$('scene'),pad=$('pad'),num=$('meterN');if(!hero)return;
  const q=c=>scene.querySelector(c),copy=q('.copy'),hud=q('.hud.tl'),halo=q('.halo'),edge=q('.edge'),glow=q('.glow'),veil=q('.veil'),scan=q('.scan'),strip=q('.scan b'),glint=q('.glint'),
    meter=q('.meter'),bar=q('.meter i'),cue=q('.cue'),fade=q('.fade'),topBar=document.querySelector('.top');
  const cl=v=>v<0?0:v>1?1:v,ease=v=>v*v*(3-2*v),mix=(a,b,t)=>a+(b-a)*t;
  const noMeter=matchMedia('(max-width:760px)');   // as in styles.css
  let W=0,H=0,mobile=false,metered=true,pw=0,hdr=0,lastP=-1,toward=null,lastX=-1,scEnd=.76,cyEnd=0,rxEnd=12,K=1,gw=0,gh=0,far=0,sig='';
  const size=()=>{const h0=topBar.offsetHeight;if(h0!==hdr||!sig){hdr=h0;hero.style.setProperty('--hdr',hdr+'px')}
    const w=scene.clientWidth,h=scene.clientHeight,key=w+'x'+h+'x'+hdr;
    // A phone's URL bar sliding in or out changes none of these (the scene is sized in svh): nothing to redo
    if(key===sig)return;sig=key;W=w;H=h;
    // Which finished pose: portrait phones keep the whole pad in view; portrait tablets get it whole and large; every
    // landscape screen (desktops, landscape tablets, phones on their side) gets the desktop pose described below.
    const portrait=H>W*1.05;mobile=portrait&&W<760;metered=!noMeter.matches;
    // Short phones: the HUD would sit on the pad, and the title already names it
    scene.classList.toggle('nohud',mobile&&H<500);
    pw=mobile?W*.86:Math.min(W*.5,H*.78);hero.style.setProperty('--pw',pw+'px');
    if(portrait){
      // Fit the pad into the free band between the HUD and the title block (offsetTop ignores the title's entrance
      // transform). A phone may tuck the pad's near edge a little under the title; 1.05 allows for that edge's perspective.
      const top=hud.offsetParent?hud.offsetTop+hud.offsetHeight+12:16,room=copy.offsetTop-12-top+(mobile?Math.min(24,pw*.09):0);
      rxEnd=mobile?12:26;const fit=room/(8/9*Math.cos(rxEnd*Math.PI/180)*1.05);
      scEnd=Math.min(mobile?pw:Math.min(W*.8,pw*2.2),fit)/pw;cyEnd=top+room/2;
    }else{
      // Desktop pose: the pad is the focus. It ends large and tilted back a little, like a pad on a desk seen at an angle,
      // its top just under the header and its lower part running off the bottom of the screen behind the headline (the
      // scene's bottom fade darkens it there so the title stays readable).
      rxEnd=26;const wide=Math.min(W*.66,H*1.5);
      scEnd=Math.min(2.2,wide/pw);const seen=pw*8/9*scEnd*Math.cos(rxEnd*Math.PI/180);cyEnd=H*.05+seen/2}
    K=Math.max(1,scEnd,1.12);pad.style.setProperty('--padw',(pw*K)+'px');pad.style.setProperty('--k',K.toFixed(4));
    gw=pw*K-4*K;gh=pw*K*8/9-4*K;
    // How far the scan line's glow reaches, in whole screen pixels so the line stays as thick as it should be
    const dpr=devicePixelRatio||1;far=Math.round(105*K*dpr)/dpr;pad.style.setProperty('--far',far+'px');
    lastP=-1;measure();render(toward&&toward.cur()!=null?toward.cur():target());if(toward)toward(target());exit()};
  let hTop=0,hH=0;const look=()=>{hTop=hero.offsetTop;hH=hero.offsetHeight};
  const total=()=>hH-H-H*HERO_HOLD;
  const target=()=>{const t=total();return still||t<=0?1:cl((S.y+hdr-hTop)/t)};
  // Each value goes straight to the element that shows it, and only when it has changed, so a frame of the reveal
  // restyles a handful of elements rather than the whole scene
  const was={},put=(k,v,f)=>{if(was[k]!==v){was[k]=v;f(v)}};
  let warm=null;const cool=()=>{const w=warm;warm=null;w.remove();exit()};   // the rehearsal, below, and its end
  const render=p=>{if(p===lastP)return;lastP=p;
    const a=ease(cl(p/.14)),b=ease(cl((p-.1)/.3)),s=cl((p-.2)/.46),c=ease(cl((p-.52)/.3)),d=ease(cl((p-.84)/.14));
    const cyMid=H*.5;
    const rx=mix(mix(89.5,58,b),rxEnd,c),rz=mix(-28*b,0,c),sc=mix(mix(1.12,1.06,b),scEnd,c),cy=mix(cyMid,cyEnd,c);
    pad.style.transform='translate('+(W/2)+'px,'+cy.toFixed(1)+'px) translate(-50%,-50%) rotateX('+rx.toFixed(2)+'deg) rotateZ('+rz.toFixed(2)+'deg) scale('+(sc/K).toFixed(4)+')';
    const hdy=(cy-H/2).toFixed(1),ea=a.toFixed(4),gx=mix(120,-20,cl((p-.6)/.3));
    put('halo',hdy,v=>halo.style.transform='translateY(calc(-50% + '+v+'px))');
    put('edge',hdy+' '+ea,()=>edge.style.transform='translate(-50%,-50%) translateY('+hdy+'px) scaleX('+ea+')');
    put('eo',(a*(1-cl(b*2.2))).toFixed(3),v=>edge.style.opacity=v);
    put('eg',(a*(1-c*.7)).toFixed(3),v=>glow.style.opacity=v);
    put('ho',(.35*a+.65*c).toFixed(3),v=>halo.style.opacity=v);
    const at=ease(s)*107;put('veil',(at-7).toFixed(2),v=>veil.style.transform='translateY('+v+'%)');
    const y=(at/100*gh).toFixed(2);put('scan',y,v=>scan.style.transform='translateY('+v+'px)');
    put('so',(s>0&&s<1?Math.min(1,s*8,(1-s)*8):0).toFixed(3),v=>{scan.style.opacity=v;scan.style.visibility=v>0?'visible':'hidden'});
    // The strip reaches this far above and below the line. Near an end of the glass, cut it to the glass's rounded shape.
    const rh=gh*.022;
    put('cut',y-far<rh||+y+far>gh-rh?'inset('+(far-y).toFixed(2)+'px 0px '+(+y+far-gh).toFixed(2)+'px round '+(gw*.022).toFixed(2)+'px/'+rh.toFixed(2)+'px)':'none',v=>strip.style.webkitClipPath=strip.style.clipPath=v);
    // The sheen is clear of the pad before and after its sweep, so it isn't drawn then
    put('gv',gx<120&&gx>-20?'visible':'hidden',v=>glint.style.visibility=v);
    put('gx',(gx.toFixed(1)*-.6667).toFixed(3),v=>glint.style.transform='translateX('+v+'%)');
    put('mo',(1-d).toFixed(3),v=>meter.style.opacity=v);
    if(metered){put('mp',p.toFixed(4),v=>bar.style.setProperty('--mp',v));
      if(num&&!warm)put('n',String(Math.round(p*100)).padStart(3,'0'),v=>num.textContent=v)}
    put('cp',d.toFixed(3),v=>{fade.style.opacity=v;copy.style.opacity=v;copy.style.transform='translateY('+((1-v)*28).toFixed(2)+'px)'});
    put('cue',(1-cl(p*10)).toFixed(3),v=>cue.style.opacity=v);
    put('ready',d>.5,v=>hero.toggleAttribute('data-ready',v));
  };
  // Exit: once the pin releases, the scene trails the page (moves up at 60% speed), eases back a touch and dims.
  const exit=()=>{if(still)return;
    restBlur('hero',!warm&&S.y<hTop+hH-H-hdr-160);
    const x=cl((S.y+hdr-(hTop+hH-H))/H);if(x===lastX)return;lastX=x;
    scene.style.transform=x>0?'translate3d(0,'+(x*H*.4).toFixed(1)+'px,0) scale('+(1-.06*x).toFixed(4)+')':'';
    scene.style.opacity=x>0?(1-.75*x).toFixed(3):''};
  toward=follow(render);
  onScroll.push([look,()=>{if(warm&&target()>0)cool();toward(target());exit()}]);
  addEventListener('resize',()=>{if(warm)cool();size()});size();
  // The title block's height, and so the room above it, settles once the web fonts arrive
  if(document.fonts)document.fonts.ready.then(()=>{sig='';size()});
  // The first time a page draws a kind of effect (a soft glow, a gradient, a rounded cut), the graphics card has to prepare for it, and
  // everything waits: up to a third of a second each time. glass.js shows it samples of nearly all of them, the reveal's first. The
  // reveal then plays through once, quickly, while the page is still at rest, for what only the real thing brings up: a copy of the
  // scene, too faint to see, and with it a copy of the layers further down the page. The first scroll ends it, or the menu.
  const rehearse=()=>new Promise(done=>{const start=()=>{if(still||target()>0||scrollY>0)return done();
    if(going||overlay.on()||toward.cur()>0)return setTimeout(start,100);   // once the homepage's tiles have cleared, and the pad is at rest
    const twin=scene.cloneNode(true),parts=[pad,halo,edge,glow,veil,scan,strip,glint,meter,bar,cue,fade,copy],
      all=[...scene.querySelectorAll('*')],theirs=[...twin.querySelectorAll('*')],twins=parts.map(e=>theirs[all.indexOf(e)]),stack=document.querySelector('.stack');
    warm=document.createElement('div');warm.className='warm';warm.setAttribute('aria-hidden','true');warm.inert=true;warm.append(twin);
    [twin,...twin.querySelectorAll('[id]')].forEach(e=>e.removeAttribute('id'));
    let p=0,out=0,more=stack;const next=()=>{if(!warm)return done();
      // Then a few frames of the scene leaving, as in exit()
      if(p>=1||overlay.on()){if(++out>8||overlay.on()){cool();return done()}twin.style.transform='translate3d(0,'+out+'px,0) scale(.99)';twin.style.opacity=.9;return requestAnimationFrame(next)}
      // Smaller steps to begin with, where the line of light is drawn afresh at each width it grows through
      p=Math.min(1,p+(p<.14?.01:.03));
      if(more&&p>.6){warm.append(more.cloneNode(true));more=null}
      // Pose the scene itself, copy the pose over, and put it back, all before anything is drawn
      render(p);const css=parts.map(e=>e.style.cssText);render(0);
      twins.forEach((e,n)=>{if(e.style.cssText!==css[n])e.style.cssText=css[n]});requestAnimationFrame(next)};
    scene.append(warm);exit();requestAnimationFrame(next)};start()});
  const busy=()=>going||swapping||overlay.on();
  // (the reveal's at once, unless the homepage's tiles are still clearing)
  if(window.glassReady)Promise.all([glyceArrived.then(()=>glassReady(['reveal'],{print})),document.fonts?document.fonts.ready:0,pad.querySelector('img').decode?pad.querySelector('img').decode().catch(()=>{}):0])
    .then(rehearse).then(()=>glassReady(['menu','order','product'],{print,busy})).then(tickerGo);
  // Coming to rest with the pad nearly revealed: glide on to the fully revealed state
  magnets.push(()=>{const p=target();return p>=.86&&p<1?hTop-hdr+total():null});
})();
}
