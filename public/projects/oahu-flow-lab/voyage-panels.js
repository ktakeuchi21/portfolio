import {roadRoute} from './trip-engine.js?v=5.11.0';
import {RIDERS,POLICIES,normalizeFare,commutePrice,rideTaps} from './fare-policy.js?v=5.9.0';
import {xy,clamp,clock,fmt,gains,money,ridePosition,scheduleTrip} from './motion-model.js?v=5.9.0';
import {nice,departures,weatherNames,growth,scenarios,loadAt,findRun,stoppingPattern,platformInputs,queueAt,exits} from './voyage-model.js?v=5.7.0';
import {doorTrip,renderTrip,disruptionScene,resilience,color} from './journeys.js?v=5.11.0';
import {boardDiagram,platformScene} from './railway.js?v=5.7.0';
import {stat,bar} from './motion-analysis.js?v=5.7.0';
import {driveGraph,accessGraph} from './motion-routing.js?v=5.7.0';

const hm=seconds=>[Math.floor(seconds/3600),Math.floor(seconds/60)%60].map(n=>String(n).padStart(2,'0')).join(':');
const seconds=str=>+str.slice(0,2)*3600+ +str.slice(3)*60;
const asPairs=items=>Object.fromEntries(items.map(c=>[c.id,nice(c)]));
const mins=t=>Number.isFinite(t)?Math.ceil(t/60)+' min':'No route';
const timeline=(t,last)=>[[0,'Start'],[t,Math.round(t/60)+' min'],[last,Math.round(last/60)+' min']];
export function extraPanels(ctx){
  const {s,$,data,base,world,options,side,select,switches,bindGroup,slider,esc,listen,note,key,localClock,move,clockwork,toggle,render,expand,map}=ctx;
  let graph=null,diagram=null,last='',trip=null,test=null,trial=null,tour=null;
  const scene=$('trip-scene');
  const tripSettings={origin:'kapolei',end:'downtown',parking:5,fare:3,fee:10,days:240,person:'worker',month:20,rider:'adult',pricing:'network',back:17.5};
  const pressure={id:'h1',level:100,transit:true,duration:45};
  const crowd={line:'eastWest',reverse:false,id:'sky10053',gap:10,volume:1,capacity:null};
  const zone={id:'sky10047',year:10,mix:70,protect:new Set(['haleiwa','dole-plantation','whitmore'])};
  let hub='sky10053',basePlan;
  function reset(){
    last='';diagram=null;trial=null;tour=null;test=null;trip=null;
    $('diagram').replaceChildren();$('director').replaceChildren();
    for(const id of ['director','trip-scene','diagram'])toggle(id,false);
    delete s.localLimit;delete s.localStart;
    if(s.growth)delete s.growth;
  }
  function timed(start,length,caption,ticks){
    s.localStart=start;s.localLimit=length;last='';
    localClock(caption,length,ticks);move(0);
  }
  function inputTime(id,title,now){
    return `<label>${title}<input id="${id}" type="time" value="${hm(now)}"></label>`;
  }
  function control(id,obj,key,fn,unit=''){
    listen(id,v=>{obj[key]=+v;$(id+'-value').textContent=v+unit;fn()},'input');
  }
  function rebuild(fn){
    clockwork.pause();fn();
    options.querySelectorAll('input[type=range]').forEach(ctx.fillRange);
    render();
  }
  function board(){
    const routes=stoppingPattern(s.rideRoutes,s.express);
    if(!routes.length){options.innerHTML='<p>No operating rail services.</p>';toggle('scrub',false);toggle('expand',false);return}
    const stops=new Map(routes.flatMap(r=>r.calls.map(c=>[c.id,c])));
    if(!stops.has(hub))hub=routes[0].calls[0].id;
    const names=asPairs([...stops.values()]);
    const express=routes.some(r=>r.express);
    options.innerHTML=`<h2>Departures</h2>${select('hub','Station',names,hub)}
      ${s.rideRoutes.some(r=>!r.timetable&&r.calls.length>3)?switches('pattern',{local:'Local',express:'Express'},s.express?'express':'local'):''}
      <p>Choose a train to board it. Select a station to check the next departures in both directions.</p>
      ${express?'<p>Limited stops include interchanges and every third station. Timings save station dwell only.</p>':''}
      <a href="#platform">Watch a platform →</a>`;
    toggle('diagram',true);
    // Keep action targets mounted as the departure board refreshes during a click.
    side.innerHTML=`<div class="live-values" id="board-values"></div>
      <button type="button" class="action" id="board-next" hidden>Board next train →</button>
      <div class="live-values" id="board-transfers"></div>`;
    listen('hub',v=>{hub=v;last='';render()});
    if($('pattern'))bindGroup('pattern',v=>{s.express=v==='express';board();render()});
    diagram=boardDiagram($('diagram'),routes,(r,start)=>{
      s.boardRequest={id:r.l.id,reverse:r.reverse,start};s.lens='cabin';location.hash='ride';
    },(_,stop)=>{$('hub').value=hub=stop.id;last='';render()});
    last='';
  }
  function drawBoard(){
    if(!diagram)return;
    const count=diagram(s.now,hub),sig=hub+'-'+Math.floor(s.now/5)+'-'+count;
    if(last===sig)return;
    last=sig;
    const routes=stoppingPattern(s.rideRoutes,s.express);
    const deps=routes.filter(r=>r.calls.slice(0,-1).some(c=>c.id===hub)).map(r=>findRun(r,hub,s.now)).filter(Boolean).sort((a,b)=>a.departure-b.departure);
    const d=deps[0];
    const connection=exits(routes,hub,d?.route.l.id,s.now).filter(e=>e.missed);
    $('board-values').innerHTML=`<span class="small-cap">Trains running</span><strong class="lead-num">${count}</strong>
    ${d?stat('Next train',esc(nice(d.route.calls.at(-1))))+stat('Departs',clock(d.departure,true))+stat('Section load',fmt(loadAt(d.route,d.call,d.departure/3600).load*100)+'%'):''}
    ${d?'':'<p>Try an earlier time.</p>'}`;
    $('board-transfers').innerHTML=`${connection.map(e=>`<p class="burn">Three minutes to transfer to ${esc(e.to)}. ${e.next?'Catch the '+clock(e.next.departure)+' instead.':'Last connection missed.'}</p>`).join('')}`;
    $('board-next').hidden=!d;
    if(d)$('board-next').onclick=()=>{
      s.boardRequest={id:d.route.l.id,reverse:d.route.reverse,stop:hub};s.lens='cabin';location.hash='ride';
    };
  }
  function platform(){
    const routes=s.rideRoutes;
    const r=routes.find(r=>r.reverse===crowd.reverse&&r.l.id===crowd.line)||routes[0];
    if(!r){options.innerHTML='<p>No rail service for the selected plan.</p>';toggle('scrub',false);toggle('expand',false);return}
    crowd.line=r.l.id;crowd.reverse=r.reverse;
    const stops=r.calls.slice(0,-1).filter(c=>c.id!=='upperkalihi');
    const chosen=stops.find(c=>c.id===crowd.id)||stops[0];
    crowd.id=chosen.id;
    const params=platformInputs(r,crowd.id,s.startAt);
    crowd.capacity??=params.capacity;
    options.innerHTML=`<h2>Platform demand</h2>
      ${select('platform-line','Rail service',Object.fromEntries(routes.map(r=>[r.l.id,r.l.name])),crowd.line)}
      ${select('pdir','Destination',Object.fromEntries(routes.filter(x=>x.l.id===crowd.line).map(x=>[x.reverse?'back':'out',nice(x.calls.at(-1))])),crowd.reverse?'back':'out')}
      ${select('pstop','Board at',asPairs(stops),crowd.id)}
      ${inputTime('peak','Sample hour',s.startAt)}
      <span class="small-cap">Minutes between trains</span>${switches('gap',{3:3,5:5,10:10,15:15,30:30},crowd.gap)}
      ${slider('volume-scale','Demand multiplier',1,12,1,crowd.volume,'×')}
      ${slider('seats','Train capacity',50,Math.max(1000,params.capacity),10,crowd.capacity)}
      <button type="button" class="action" id="arrival">Watch next arrival</button>`;
    listen('platform-line',v=>{crowd.line=v;crowd.capacity=null;rebuild(platform)});
    listen('pdir',v=>{crowd.reverse=v==='back';rebuild(platform)});
    listen('pstop',v=>{crowd.id=v;rebuild(platform)});
    listen('peak',v=>{if(v){s.startAt=seconds(v);rebuild(platform)}});
    trial={params,chosen};
    bindGroup('gap',v=>{crowd.gap=+v;last='';render()});
    for(const [id,k,unit] of [['volume-scale','volume','×'],['seats','capacity','']])control(id,crowd,k,()=>{last='';render()},unit);
    $('arrival').onclick=()=>{
      const gap=crowd.gap*60,t=Math.floor(clockwork.seconds/gap+1)*gap;
      move((t>3600?gap:t)-10);clockwork.play();
    };
    toggle('trip-scene',true);timed(s.startAt,3600,'Station time',timeline(1800,3600));
    move(Math.max(0,crowd.gap*60-9));
  }
  function drawPlatform(t){
    if(!trial)return;
    const {params,chosen}=trial,m=crowd.volume;
    const q=platformScene(scene,{demand:params.demand*m,alight:params.alight*m,incoming:params.incoming*m,capacity:crowd.capacity},crowd.gap,t,nice(chosen));
    const sig=[q.queue,q.boarded,q.left,q.room,Math.floor(t)].join();
    if(last===sig)return;last=sig;
    side.innerHTML=`<span class="small-cap">Waiting on platform</span><strong class="lead-num">${fmt(q.queue)}</strong>${bar(q.queue,Math.max(q.queue,q.room,1),'#218578')}
      ${stat('Boarded so far',fmt(q.boarded))}${stat('Room per train',fmt(q.room))}${stat('Left last time',fmt(q.left))}
      ${stat('Arrivals per hour',fmt(params.demand*m))}${q.left?'<p class="burn">Riders are waiting for another train.</p>':''}
      <p>One hour at the selected demand. Use the clock to replay a train arrival.</p>`;
  }
  function commute(){
    const x=tripSettings,markets=s.result.markets;
    if(s.plannedTrip){
      x.search=s.plannedTrip;
      x.person='custom';
      x.parking=5;
      x.back=Math.min(23.75,s.startAt/3600+10);
      s.plannedTrip=null;
    }
    const orgs=Object.fromEntries(markets.map(m=>[m.origin.id,m.origin.name]));
    if(!orgs[x.origin])x.origin=markets[0].origin.id;
    const pairs=markets.filter(m=>m.origin.id===x.origin);
    const market=x.search||pairs.find(m=>m.destination.id===x.end)||pairs[0];
    if(!x.search)x.end=market.destination.id;
    const cardOptions=Object.fromEntries(Object.entries(RIDERS).map(([k,r])=>[k,r[0]]));
    const fares=normalizeFare(s.entry?.farePlan);
    let returning;
    options.innerHTML=`<h2>Door to door</h2>
      <button id="edit-planned-trip" type="button">${x.search?'Change trip':'Search addresses or places'} →</button>
      ${select('commuter','Traveler',{worker:'Office worker',student:'Student',shift:'Shift worker',shopper:'Shopper',custom:'Custom trip'},x.person)}
      ${x.search?`<p data-clarity-mask="true">${esc(market.origin.name)} → ${esc(market.destination.name)}</p>`:
        select('from-home','Home',orgs,x.origin)+select('to-work','Destination',Object.fromEntries(pairs.map(m=>[m.destination.id,m.destination.name])),x.end)}
      ${inputTime('leave','Leave at',s.startAt)}
      ${inputTime('leave-back','Return at',x.back*3600)}
      ${select('trip-card','Rider card',cardOptions,x.rider)}
      ${select('trip-price','Pricing',{network:POLICIES[fares.policy]+' · network',holo:'HOLO',free:'Fare-free',custom:'Set a flat fare'},x.pricing)}
      <div id="manual-trip-price" ${x.pricing==='custom'?'':'hidden'}>${slider('fare','Adult base fare ($)',0,12,.25,x.fare)}</div>
      ${slider('trip-days','Round trips per month',1,31,1,x.month)}
      <details><summary>Time and cost assumptions</summary>
      ${slider('park-min','Find parking',0,30,1,x.parking,' min')}${slider('paid-park','Parking per day ($)',0,40,1,x.fee)}
      ${slider('work-days','Travel days per year',10,365,5,x.days)}</details>`;
    $('edit-planned-trip').onclick=()=>{
      clockwork.pause();
      if($('trip-planner').hidden)$('trip-open').click();
      $('trip-planner').scrollIntoView({block:'start',behavior:'instant'});
      $('trip-from').focus({preventScroll:true});
    };
    listen('commuter',v=>{
      x.search=null;
      x.person=v;x.rider=v==='student'?'student':'adult';
      const profile={worker:['kapolei','downtown',7,10,240],student:['eastKapolei','uh',8,5,180],shift:['waipahu','airport',5,0,215],shopper:['kapolei','alamoana',11,0,50]}[v];
      if(profile){x.back=profile[2]+10;x.month=Math.round(profile[4]/12);x.origin=profile[0];x.end=profile[1];s.startAt=profile[2]*3600;x.fee=profile[3];x.days=profile[4]}
      rebuild(commute);
    });
    if(!x.search)for(const [id,k] of [['from-home','origin'],['to-work','end']])listen(id,v=>{x[k]=v;x.person='custom';rebuild(commute)});
    listen('leave',v=>{if(v){s.startAt=seconds(v);rebuild(commute)}});
    listen('leave-back',v=>{if(v){x.back=seconds(v)/3600;rebuild(commute)}});
    listen('trip-card',v=>{x.rider=v;totals()});
    listen('trip-price',v=>{x.pricing=v;$('manual-trip-price').hidden=v!=='custom';totals()});
    toggle('trip-scene',true);
    function calculate(){
      const p=s.planSettings;
      if(!basePlan||basePlan.result!==s.result){
        basePlan={result:s.result,g:accessGraph(data.gt,s.routes,s.result.transferLinks,s.result.config.walkSpeedKmh,p.walkCatchmentKm,p.stationOverrides,s.proposalsOnly)};
      }
      const routeAt=now=>roadRoute(data,data.snapshot({...s,now}),s.plan==='current'?null:s.entry.roadProjects);
      const outward=routeAt(s.startAt);
      trip=doorTrip(outward.graph,basePlan.g,market,outward.roads,s.date,s.startAt,x.parking);
      const backAt=x.back*3600;
      const inbound=backAt>s.startAt?routeAt(backAt):null;
      returning=inbound?doorTrip(inbound.graph,basePlan.g,{...market,origin:market.destination,destination:market.origin},
        inbound.roads,s.date,backAt,0):null;
      const total=Math.max(1,trip.driveTime||0,trip.transitTime||0);
      timed(s.startAt,total,'Travel clock',[[0,'Leave'],[total/2,Math.ceil(total/120)+' min'],[total,'Finish']]);
      totals();
    }
    function totals(){
      const available=x.back*3600-s.startAt;
      const drivePair=returning?.driveTime&&trip.driveTime&&available>trip.driveTime;
      const transitPair=returning?.transitTime&&trip.transitTime&&available>trip.transitTime;
      const delta=drivePair&&transitPair?(trip.driveTime+returning.driveTime-trip.transitTime-returning.transitTime)/3600*x.days:null;
      const a=drivePair?((trip.km+returning.km)*s.result.config.drivingCostPerKm+x.fee)*x.month:null;
      const plan=x.pricing==='network'?fares:{policy:x.pricing,flat:x.fare};
      const taps=(journey,minute)=>rideTaps(journey.transit.filter(l=>['bus','rail','ferry'].includes(l.mode)).map(l=>({mode:l.mode,offset:l.from/60,lineId:l.lineId,km:l.length})),minute);
      const price=transitPair?commutePrice(taps(trip,s.startAt/60),taps(returning,x.back*60),plan,x.rider,x.month):null;
      const bill=n=>'$'+fmt(n,2);
      side.innerHTML=`<span class="small-cap" data-clarity-mask="true">${esc(market.origin.name)} → ${esc(market.destination.name)}</span>
      ${Number.isFinite(delta)?`<strong class="lead-num">${fmt(Math.abs(delta))} hr</strong><p>${delta>=0?'Saved':'Added'} per year, including the return trip.</p>`:''}
      ${stat('Monthly driving',drivePair?bill(a):'—')}${stat('Monthly transit',price?bill(price.monthly):'—')}
      ${price&&drivePair?stat(a>=price.monthly?'Monthly savings':'Extra cost per month',bill(Math.abs(a-price.monthly))):''}
      ${price?`<details class="trip-receipt"><summary>Fare breakdown</summary>
       ${stat('Before caps',bill(price.beforeCaps))}${stat('Saved by caps',bill(price.saved))}
       ${price.capDay?stat('Monthly cap reached','Day '+price.capDay):''}
       ${price.supplements?stat('Includes extras',bill(price.supplements)):''}
       <p>First day · both directions</p>
       ${price.rows.map(t=>stat(clock(t.minute*60)+' · '+esc(t.mode)+(t.separate?' ticket':t.transfer?' transfer':'')+(t.capped?' · capped':''),bill(t.paid))).join('')}
      </details>`:''}
      ${trip.transit.map(leg=>`<div class="ticket-line"><i style="background:${color[leg.mode]}"></i>${esc(leg.label)}<strong>${fmt((leg.to-leg.from)/60,1)} min</strong></div>`).join('')}
      <p>${price?`${x.month} round trips. ${esc(POLICIES[plan.policy])} · ${esc(cardOptions[x.rider])}. ${x.rider==='student'?'Assumes an active prepaid U-Pass.':''}${plan.policy==='holo'?' Proposed ferries share the HOLO window.':''}`:'A same-day transit trip each way is needed. Try another departure or return time.'} <a href="#fares">Compare fare policies ↗</a></p>`;
    }
    control('park-min',x,'parking',calculate,' min');
    for(const [id,k] of [['paid-park','fee'],['trip-days','month'],['fare','fare'],['work-days','days']])control(id,x,k,totals);
    calculate();
  }
  function growthPanel(){
    const z=zone;
    const station=data.stationData.get(z.id);
    options.innerHTML=`<h2>Station surroundings</h2>${select('district','Station',asPairs([...data.stationData.values()]),z.id)}
    <div id="years" class="switches">${[[-1,'Today'],[0,'Opening'],[5,'+5 yr'],[10,'+10 yr'],[25,'+25 yr']].map(([id,label])=>`<button type="button" data-key="${id}" aria-pressed="${z.year===id}">${label}</button>`).join('')}</div>
    ${slider('intensity','Development intensity',0,100,5,z.mix,'%')}
    <label class="sound-check"><input type="checkbox" id="protect" ${z.protect.has(z.id)?'checked':''}>Preserve this neighborhood</label>
    <p class="unavailable" id="growth-note" role="status" hidden></p>
    <p>Teal roofs mark added housing and shops. Drag to orbit the station.</p>
    <a href="stations.html?station=${encodeURIComponent(z.id)}&amp;view=3d">Explore this station ↗</a>`;
    function update(){
      const g=growth(z.year,z.mix,z.protect.has(z.id));
      const preserved=z.protect.has(z.id);
      $('intensity').disabled=preserved||z.year<0;
      $('growth-note').textContent=preserved?'Turn off preservation to adjust development.':z.year<0?'Select Opening or a later year to adjust development.':'';
      $('growth-note').hidden=!$('intensity').disabled;
      s.growth={...g,id:z.id,point:station.proposed};
      side.innerHTML=`<span class="small-cap">New homes · ${z.year<0?'Today':z.year===0?'Opening':'Year '+z.year}</span><strong class="lead-num">${g.homes}</strong>
      ${stat('Added shops',g.shops)}${stat('Parking spaces',g.parking)}${stat('Trees planted',g.trees)}
      ${stat('New paths',fmt(g.paths,1)+' km')}${stat('Bike lanes',fmt(g.cycleKm,1)+' km')}
      ${stat('Property index',g.price+' / 100')}${stat('Displacement pressure',g.risk)}
      <p>Site assumptions are in Data &amp; model. The property index is a scenario input.</p>`;
      render();
    }
    listen('district',v=>{z.id=v;rebuild(growthPanel)});
    bindGroup('years',v=>{z.year=+v;update()});
    control('intensity',z,'mix',update,'%');
    listen('protect',()=>{if($('protect').checked)z.protect.add(z.id);else z.protect.delete(z.id);update()});
    toggle('island-canvas',!!world);toggle('flat',!world);toggle('scrub',false);
    if(world){world.fly(station.proposed,.57,true);world.aerial(station.proposed,.57,.35,.67)}
    else{map.frame(xy(station.proposed),20);note('3D development needs WebGL.');}
    update();
  }
  function emergency(){
    const e=pressure;
    options.innerHTML=`<h2>Access to downtown</h2>${select('case','Island event',Object.fromEntries(Object.entries(scenarios).map(([k,v])=>[k,v.name])),e.id)}
      ${inputTime('start-day','Event begins',s.startAt)}
      ${switches('relief',{road:'Road only',all:'With transit'},e.transit?'all':'road')}
      ${slider('length','Duration',15,180,15,e.duration,' min')}
      ${scenarios[e.id].road?'':slider('pressure','Demand shock',25,200,25,e.level,'%')}
      <button class="action" id="run-risk">Run event</button>
      <p>Compare access to town from the same communities. This is a travel stress test. For evacuation instructions, follow local authorities.</p>`;
    graph??=driveGraph(data.roads);
    const calculate=()=>{
      const roads=data.snapshot({...s,now:s.startAt}).design.roads;
      const lines=new Map(s.result.lineResults.filter(l=>l.valid&&l.enabled!==false&&!l.serviceBlocked).map(l=>[l.id,l]));
      test=resilience(graph,roads,s.result.markets,e.id,e.level,s.startAt,data.roads,lines);
      last='';render();
    };
    const resetTime=()=>timed(s.startAt,(e.duration+30)*60,'Event time',[[0,'Start'],[e.duration*60,'Reopen'],[(e.duration+30)*60,'Recovered']]);
    listen('case',v=>{e.id=v;rebuild(emergency)});
    listen('start-day',v=>{if(v){s.startAt=seconds(v);rebuild(emergency)}});
    bindGroup('relief',v=>{e.transit=v==='all';last='';render()});
    control('length',e,'duration',resetTime,' min');
    if($('pressure')){listen('pressure',v=>{e.level=+v;$('pressure-value').textContent=v+'%'},'input');listen('pressure',calculate)}
    $('run-risk').onclick=()=>{move(0);clockwork.play()};
    toggle('trip-scene',true);resetTime();calculate();
    key([['Within 90 min','#7fe3c7'],['+10 min','#ffca75'],['Over 90 min','#ff7863']]);
  }
  function drawEmergency(t){
    if(!test)return;
    const rows=disruptionScene(scene,test,base.base,s.startAt,pressure.duration,t,pressure.transit);
    if(!rows||last===Math.floor(t/10))return;last=Math.floor(t/10);
    side.innerHTML=`<span class="small-cap">${t<pressure.duration*60?'Event active':t<s.localLimit?'Recovery':'Service restored'}</span>
      <strong class="lead-num">${rows.filter(r=>r.time>5400).length} of ${rows.length}</strong>
      <p>Sample communities over 90 minutes from town</p>
      ${test.closed.size?stat('Closed road links',test.closed.size):''}
      ${rows.slice(0,6).map(r=>stat(esc(r.origin.name),Number.isFinite(r.time)?mins(r.time)+' (+'+Math.round(Math.max(0,r.extra)/60)+')':'No route')).join('')}`;
  }


  const scenes=[
    ['First light','The west coast','Mākaha wakes up as the first trips cross the island.'],
    ['On the platform','A morning departure',''],
    ['Through the window','The passenger view',''],
    ['Over H-1','At the merge','H-1 and H-2 meet near Pearl City. Each traffic dot represents a group of cars.'],
    ['By water','Across the harbor',''],
    ['Compare','The same morning',''],
    ['Results','Time back','']
  ];
  function tourPanel(){
    const rail=s.rideRoutes.find(r=>r.l.id==='eastWest'&&!r.reverse)||s.rideRoutes[0];
    const ferry=s.routes.find(r=>r.l.id==='ewaHonoluluFerry')||s.routes.find(r=>r.l.mode==='ferry');
    const choose=r=>{
      if(!r)return null;
      const times=departures(r),start=times.find(t=>t>=7*3600)??times[0];
      return start==null?null:{route:scheduleTrip(r,start),start};
    };
    const result=gains(s.reference,s.result,'all',s.result.config.demandDays||250,s.result.config.drivingCostPerKm);
    tour={rail:choose(rail),ferry:choose(ferry),result};
    options.innerHTML=`<h2>Oʻahu in 70 seconds</h2><button id="present" class="action">Play full screen</button>
      <div class="chapters">${scenes.map(([name],i)=>`<button type="button" data-part="${i}"><span>${String(i+1).padStart(2,'0')}</span>${name}</button>`).join('')}</div>
      <p>Choose a chapter, or press Play to watch the whole trip. Escape exits the full-screen view.</p>`;
    side.innerHTML=stat('Network',esc($('plan').selectedOptions[0].textContent))+stat('Service day',esc(s.date));
    $('present').onclick=()=>{expand(true);if(clockwork.seconds>=70)move(0);clockwork.play()};
    for(const b of options.querySelectorAll('[data-part]'))b.onclick=()=>{
      move(Number(b.dataset.part)*10);
      const theater=$('theater'),box=theater.getBoundingClientRect();
      if(box.bottom<innerHeight*.5||box.top>innerHeight*.5)theater.scrollIntoView({block:'center',behavior:'instant'});
      clockwork.play();
    };
    timed(0,70,'Tour',[[0,'0:00'],[30,'0:30'],[70,'1:10']]);
    toggle('director',true);
  }
  function tourFrame(t){
    const part=Math.min(6,Math.floor(t/10)),f=(t-part*10)/10;
    const {rail,ferry,result:r}=tour;
    const video={...s,labels:false,view:'island',now:27000,weather:'clear',lens:'follow',calm:true};
    const point=(id)=>data.stationData.get(id)?.proposed||data.stationData.get('makaha').proposed;
    let target=point('makaha'),distance=4-f*3.5,angle=-1.2+f*.65,tilt=.36;
    let [prefix,title,desc]=scenes[part];
    if(part===0)video.now=21780+f*1080;
    if(part===1||part===2){
      if(rail){
        const c=rail.route.calls;
        const j=part===1?0:Math.min(c.length-2,Math.floor(c.length*.22));
        video.view='ride';video.journey=rail;
        video.lens=part===1?'follow':'window';
        video.now=rail.start+c[j].depart+(c[j+1].arrive-c[j].depart)*(part===1?.2*f:.15+.75*f);
        desc=nice(c[j])+' → '+nice(c[j+1])+'  ·  '+clock(video.now);
      }else{title='Service paused';desc='No trains on this network.'}
    }
    if(part===3){
      video.view='merge';video.now=26820+180*f;
      map.frame(xy({lat:21.396,lon:-157.989}),13);
      desc='Traffic at the H-1 and H-2 merge at '+clock(video.now)+'. Each dot represents about '+s.weight+' cars.';
    }
    if(part===4){
      if(ferry){
        video.view='ferry';video.journey=ferry;video.now=ferry.start+ferry.route.span*(.52+f*.36);video.lens='follow';
        desc=ferry.route.l.name;
      }else{target=point('sky10032');title='At the airport';desc='No ferry service in this network.';distance=3}
    }
    if(part===5){
      video.view='compare';video.now=27000+120*f;video.split=.08+.85*f;map.frame(xy(point('sky10053')),3.7);
      desc=(s.proposalsOnly?'Roads':'Current service')+' on the left. '+$('plan').selectedOptions[0].textContent+' on the right.';
    }
    if(part===6){
      target={lat:21.44,lon:-157.95};distance=56+f*19;angle=0;tilt=1.13;video.now=63700;
      title=fmt(Math.abs(r.hours))+' hours '+(r.hours>=0?'saved':'added')+' a year';
      desc=fmt(Math.abs(r.vehicles))+' '+(r.vehicles>=0?'fewer':'more')+' daily car trips · '+money(Math.abs(r.cost))+' in annual driving '+(r.cost>=0?'savings':'cost increases')+'.';
    }
    video.pair=data.snapshot(video);
    const flatShot=part===3||part===5;
    const use3d=world&&!flatShot;
    toggle('island-canvas',!!use3d);toggle('flat',!use3d);toggle('labels',false);
    if(use3d){
      if(video.view==='island'){
        if(last!==part)world.draw(video,true);
        world.aerial(target,distance,angle,tilt);
      }
      world.draw(video,true);
    }else{if(!flatShot)map.frame(xy(target),1.4);map.draw(video)}
    const panel=$('director');
    if(part===5)panel.style.setProperty('--boundary',video.split*100+'%');
    if(last!==part){
      panel.classList.toggle('divided',part===5);
      panel.classList.toggle('end',part===6);last=part;
      for(const b of options.querySelectorAll('[data-part]'))b.setAttribute('aria-pressed',+b.dataset.part===part);
      panel.innerHTML=`<small>0${part+1} / 07   ·   ${prefix}</small><h2>${esc(title)}</h2><p></p>`;
    }
    if(panel.lastChild.textContent!==desc)panel.lastChild.textContent=desc;
  }
  const panels={board,platform,commute,resilience:emergency,growth:growthPanel,tour:tourPanel};
  function draw(t){
    if(s.view==='commute'&&trip)renderTrip(scene,trip,t,base.base,s.startAt);
    else if(s.view==='resilience')drawEmergency(t);
    else if(s.view==='platform')drawPlatform(t);
    else if(s.view==='board')drawBoard();
    else if(s.view==='growth'){if(world)world.draw(s,true);else map.draw(s)}
    else if(s.view==='tour')tourFrame(t);
  }
  return {reset,panels,draw};
}
