// The player owns the only running clock. Each chapter gets a read-only
// presentation of its page and a link out to the full, interactive version.
const duration=80;
const sims='transit.html?time=27000';
const makaha='stations.html?station=makaha&view=';
const pages={
  explorer:{name:'Oʻahu today',label:'Oʻahu today',short:'Today'},
  sims:{name:'Compare networks',label:'Compare & ride',short:'Compare',url:sims+'#compare'},
  design:{name:'Design & compare',label:'Edit routes',short:'Design',url:'transit.html'},
  atlas:{name:'Station Atlas',label:'Station Atlas',short:'Atlas',url:makaha+'3d&light=golden'},
  study:{name:'Case Study',label:'Case Study',short:'Story',url:'case-study.html'},
};
const stops=[
  {at:0,page:'explorer',id:'island',title:'Oʻahu wakes up',copy:'It’s 6 AM. Each moving dot represents five cars. Watch the first wave of commuters head toward town.',action:'Try the map'},
  {at:6,page:'explorer',id:'west',title:'The drive from Kapolei',copy:'Now it’s 7:30 AM. Look for clusters of red dots where traffic slows on H-1 near Pearl City.',action:'Try the map'},
  {at:13,page:'sims',id:'compare',title:'One morning, two networks',copy:'Compare the same commute with today’s transit on the left and the proposed network on the right.',action:'Compare traffic',url:sims+'#compare'},
  {at:21,page:'sims',id:'ride',title:'All aboard at Mākaha',copy:'Ride inside an East–West train, then look through the front window as the track follows the coast.',action:'Ride the train',url:'transit.html?time=27000&station=makaha&lens=cabin#ride',
    alternate:{title:'Follow a train across Oʻahu',copy:'The departures board puts trains on a line diagram. Follow their progress between stations in both directions.',action:'See the trains',url:sims+'#board'}},
  {at:30,page:'sims',id:'ferry',title:'A shortcut across the water',copy:'Approach Honolulu Harbor on the proposed ʻEwa express ferry. A connecting bus would take passengers on to Ala Moana.',action:'Board the ferry',url:sims+'#ferry',
    alternate:{title:'From home to work',copy:'Compare a drive with a transit trip from door to door, including time spent walking and waiting.',action:'Compare a commute',url:sims+'#commute'}},
  {at:38,page:'design',id:'service',title:'What if trains ran twice as often?',copy:'Watch the East–West interval drop from ten minutes to five. How many more people would ride?',action:'Edit the network',url:'transit.html?eastWestInterval=10#transit'},
  {at:46,page:'design',id:'results',title:'What do those extra trains buy?',copy:'Compare the drop in daily car trips with the annual public cost of building and running the network.',action:'Explore the results',url:'transit.html?eastWestInterval=5#results'},
  {at:52,page:'atlas',id:'atlas',title:'Back to Mākaha',copy:'Zoom in from the network to a single stop. See how the proposed station fits between the coast and the mountains.',action:'Explore Mākaha',url:pages.atlas.url,
    alternate:{action:'See the station',url:makaha+'render&angle=overhead'}},
  {at:59,page:'atlas',id:'platform',title:'At platform level',copy:'Step onto the platform at golden hour. In Station Atlas you can look around, change the light, or board a train.',action:'Step onto the platform',url:pages.atlas.url+'&spot=platform',
    alternate:{title:'A passenger’s view',copy:'Look along the Mākaha platform from a passenger’s perspective. Station Atlas pairs aerial views with architectural renderings.',action:'Explore the station',url:makaha+'render&angle=passenger'}},
  {at:66,page:'study',id:'story',title:'Why start in Kapolei?',copy:'After growing up in Kapolei and living in Japan, Kai wanted to see what a more connected Oʻahu could look like.',action:'Read the story',url:'case-study.html#story'},
  {at:73,page:'study',id:'return',title:'Is the time saved worth the cost?',copy:'Costs rise by 50%. The study compares benefits for 60,000 daily trips with costs for the whole network.',action:'Test the costs',url:'case-study.html#return'},
];
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const startOf=page=>stops.find(s=>s.page===page).at;

// Keep the real controls, map and computed values together as the available
// space changes. This layout only exists inside the walkthrough frame.
function prepareDesigner(doc){
  const el=q=>doc.querySelector(q);
  const plan=doc.createElement('div');
  plan.className='walk-plan';
  plan.innerHTML=`<div class="walk-plan-map"></div>
    <div class="walk-plan-side"><div><span>East–West</span><h2>Mākaha → Hawaiʻi Kai</h2></div></div>
    <section class="walk-results"><h2>Network results · 5-minute East–West service</h2></section>`;
  const frame=el('.rail-map-frame'), box=plan.querySelector('.walk-plan-map');
  const attribution=el('.map-attribution');
  box.append(frame);
  if(attribution)box.append(attribution);
  plan.querySelector('.walk-plan-side').append(el('#cfg-headwayMinutes').closest('.rail-field'),el('#design-glance'));
  plan.querySelector('.walk-results').append(el('#rail-results'));
  doc.body.append(plan);
}
function prepareStudy(doc){
  const story=doc.querySelector('#story');
  const map=doc.createElement('img');
  map.src='case-network.svg';map.alt='';
  story.append(map);
  const input=doc.getElementById('return-cost');
  return {render(id,t){
    if(id!=='return')return;
    const cost=1+Math.round(Math.min(5,Math.max(0,(t-1)*1.25)))/10;
    if(Number(input.value)!==cost){
      input.value=cost;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
  }};
}
function prepareStillViews(doc){
  for(const [id,suffix] of [['atlas',''],['platform','-passenger']]){
    const img=doc.createElement('img');
    img.className='walk-still '+id;
    img.src='station-renders/makaha'+suffix+'.png';
    doc.body.append(img);
  }
  return {has3D:false,render(){}};
}

// A frame can be ready before unrelated fonts or map tiles finish loading.
// Check for the page's own ready signal and the scoped presentation CSS.
function makePage(stage,key){
  const frame=document.createElement('iframe');
  frame.dataset.walkPage=key;
  frame.inert=true;frame.tabIndex=-1;frame.setAttribute('aria-hidden','true');
  frame.title=pages[key].name;
  frame.src=pages[key].url;
  frame.addEventListener('load',()=>{
    if(!frame.isConnected)return;
    if(document.activeElement===frame)stage.closest('dialog').querySelector('.walk-play').focus({preventScroll:true});
    addStyle();
  });
  stage.append(frame);
  let style,api;
  const begin=performance.now();
  function addStyle(){
    const doc=frame.contentDocument;
    if(!doc?.body||doc.URL==='about:blank'||doc.readyState==='loading')return;
    if(!style){
      style=doc.createElement('link');
      style.rel='stylesheet';style.href='walkthrough-views.css?v=5.6.0';doc.head.append(style);
    }
    return style.sheet?doc:null;
  }
  return {node:frame,getScene(){
    if(api)return api;
    const doc=addStyle();
    if(!doc)return;
    if(key==='study'){
      if(!doc.querySelector('#return-bars > *'))return;
      api=prepareStudy(doc);
    }else if(key==='atlas'&&(frame.walkScene?.has3D===false||doc.querySelector('.station3d-unavailable, .atlas-loading [data-view="render"]'))){
      api=prepareStillViews(doc);
    }else{
      if(!frame.walkScene)return;
      if(key==='atlas'&&!doc.querySelector('[data-context-loaded][data-aerial-loaded]')&&performance.now()-begin<8000)return;
      if(key==='design')prepareDesigner(doc);
      api=frame.walkScene;
    }
    return api;
  }};
}

export function installWalkthrough(borrowExplorer){
  const dialog=document.getElementById('walkthrough');
  if(!dialog)return;
  const $=selector=>dialog.querySelector(selector);
  const stage=$('.walk-stage'),home=$('.walk-home'),wait=$('.walk-wait'),end=$('.walk-end');
  const play=$('.walk-play'),track=$('.walk-track'),range=$('.walk-track input'),visit=$('.walk-visit');
  const launch=document.getElementById('play-walkthrough');
  const frames=new Map(),chapters=new Map();
  const narrow=matchMedia('(max-width: 860px)');
  let explorer,ready=false,time=0,step=-1,lastTick,raf,playing=false,scene,failed=false,resize=true,loadingSince;
  for(const [key,page] of Object.entries(pages)){
    const button=document.createElement('button');
    button.type='button';button.setAttribute('aria-label',page.name);
    button.innerHTML=`<span>0${chapters.size+1}</span>`;
    const label=document.createTextNode('');
    const updateLabel=()=>{label.data=narrow.matches?page.short:page.label};
    updateLabel();narrow.addEventListener('change',updateLabel);button.append(label);
    button.onclick=()=>seek(startOf(key));
    $('.walk-chapters').append(button);
    chapters.set(key,button);
    if(startOf(key)){
      const notch=document.createElement('i');
      notch.style.left=100*startOf(key)/duration+'%';track.append(notch);
    }
  }

  function status(){
    const state=time>=duration?'finished':playing?'playing':'paused';
    const action={finished:'Replay',playing:'Pause',paused:'Resume'}[state];
    dialog.dataset.status=state;
    play.setAttribute('aria-label',action+' walkthrough');
    play.title=action+' walkthrough (Space)';
  }
  function caption(stop){
    $('.walk-caption h2').textContent=stop.title;
    $('.walk-caption p').textContent=stop.copy;
    visit.hidden=!stop.action;
    $('.walk-visit span').textContent=stop.action||'';
    visit.href=stop.url||'./';
  }
  function keep(current,next){
    for(const [key,frame] of frames){
      if(key!==current&&key!==next){frame.node.remove();frames.delete(key)}
    }
    if(next&&next!=='explorer'&&!frames.has(next))frames.set(next,makePage(stage,next));
  }
  function select(index){
    step=index;scene=null;failed=false;resize=true;loadingSince=performance.now();
    const stop=stops[step];
    const key=stop?.page;
    for(const [name,b] of chapters){
      if(name===key)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    }
    $('.walk-back').disabled=step===0;
    $('.walk-next').disabled=!stop;
    end.hidden=!!stop;
    wait.hidden=true;
    for(const node of stage.querySelectorAll('.is-current'))node.classList.remove('is-current');
    status();
    if(!stop){
      keep();playing=false;
      caption({title:'Walkthrough complete',copy:'Replay the tour or choose a page to explore at your own pace.'});
      return;
    }
    caption(stop);
    const upcoming=stops.find(s=>s.at>stop.at&&s.page!==key);
    keep(key,upcoming?.at-time<=9?upcoming.page:null);
    if(key!=='explorer'&&!frames.has(key))frames.set(key,makePage(stage,key));
  }
  function update(){
    const index=time>=duration?stops.length:stops.findLastIndex(s=>s.at<=time);
    if(step!==index)select(index);
    if(Number(range.value)!==Math.round(time*10)/10)range.value=time;
    track.style.setProperty('--walked',100*time/duration+'%');
    if($('.walk-clock b').textContent!==clock(time)||!range.hasAttribute('aria-valuetext')){
      $('.walk-clock b').textContent=clock(time);
      range.setAttribute('aria-valuetext',clock(time)+' of 1:20');
    }
    const stop=stops[step];
    if(!stop||failed)return;
    const {id,page,at}=stop;
    try{
      if(!scene){
        const frame=frames.get(page);
        if(page==='explorer'&&ready===false&&explorer.failed)throw new Error('Map unavailable');
        scene=frame?frame.getScene():ready?explorer:null;
        if(!scene){
          if(performance.now()-loadingSince>15000)throw new Error('Page did not load in time');
          if(wait.hidden){wait.textContent='Loading '+pages[page].name+'…';wait.hidden=false}
          return;
        }
        wait.hidden=true;
        if(frame){
          frame.node.contentDocument.documentElement.dataset.walkView=id;
          if(scene.has3D===false&&stop.alternate)caption({...stop,...stop.alternate});
        }
        (frame?.node||home).classList.add('is-current');
      }
      if(resize){scene.resize?.();resize=false}
      const elapsed=time-at;
      scene.render(id,elapsed);
      if(id==='service')visit.href='transit.html?eastWestInterval='+(elapsed<3?10:5)+'#transit';
      if(id==='return'){
        const cost=frames.get(page).node.contentDocument.getElementById('return-cost').value;
        visit.href='case-study.html?costMultiplier='+cost+'#return';
      }
      // Load only the following page, shortly before the chapter boundary.
      const next=stops.find(s=>s.page!==page&&s.at>time);
      if(next&&next.at-time<=8&&!frames.has(next.page))keep(page,next.page);
    }catch(error){
      console.warn('Walkthrough',id,error);
      failed=true;scene=null;
      wait.textContent='This highlight couldn’t load. ';
      const skip=document.createElement('button');
      skip.textContent='Skip highlight';skip.onclick=forward;wait.append(skip);wait.hidden=false;
    }
  }
  function tick(now){
    if(!explorer)return;
    if(playing&&(scene||failed))time=Math.min(duration,time+Math.max(0,now-lastTick)/1000);
    lastTick=now;
    update();
    if(playing||(!scene&&!failed&&time<duration))raf=requestAnimationFrame(tick);
  }
  function refresh(){
    cancelAnimationFrame(raf);lastTick=performance.now();tick(lastTick);
  }
  function seek(value){
    if(time>=duration&&value<duration)playing=true;
    time=Math.max(0,Math.min(duration,value));
    refresh();
  }
  function toggle(){
    if(time>=duration){seek(0);return}
    playing=!playing;status();refresh();
  }
  function forward(){seek(stops[step+1]?.at??duration)}
  function back(){seek(stops[Math.max(0,step-1)].at)}
  function open(){
    if(explorer)return;
    dialog.showModal();
    const borrowed=borrowExplorer(home);
    explorer=borrowed;
    ready=false;time=0;step=-1;playing=true;
    borrowed.ready.then(ok=>{if(explorer===borrowed){ready=ok;borrowed.failed=!ok}});
    refresh();
  }
  function exit(){
    if(!explorer)return;
    playing=false;cancelAnimationFrame(raf);
    if(dialog.open)dialog.close();
    keep();home.classList.remove('is-current');
    explorer.restore();explorer=null;scene=null;
    launch.focus({preventScroll:true});
  }

  launch.onclick=open;
  $('.walk-exit').onclick=$('.walk-done').onclick=exit;
  dialog.addEventListener('cancel',e=>{e.preventDefault();exit()});
  dialog.addEventListener('close',()=>{if(!dialog.open)exit()});
  $('.walk-end a').addEventListener('click',exit);
  document.addEventListener('visibilitychange',()=>{if(explorer&&document.hidden&&playing)toggle()});
  visit.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    if(stops[step]?.page==='explorer')e.preventDefault();
    exit();
  };
  range.oninput=()=>seek(Number(range.value));
  play.onclick=toggle;$('.walk-back').onclick=back;$('.walk-next').onclick=forward;
  dialog.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.key===' '&&(e.target===play||!e.target.closest('button')))toggle();
    else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      if(e.target===range)seek(time+(e.key==='ArrowRight'?1:-1));
      else if(e.key==='ArrowRight')forward();
      else back();
    }else return;
    e.preventDefault();
  });
  new ResizeObserver(()=>{if(explorer&&time<duration){resize=true;refresh()}}).observe(stage);
  return exit;
}

