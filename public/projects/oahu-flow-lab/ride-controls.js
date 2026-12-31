import {clamp,clock,fmt,ridePosition,scheduleTrip} from './motion-model.js?v=5.7.0';
import {nice,departures,findRun,stoppingPattern,scenicNote,weatherNames,exits} from './voyage-model.js?v=5.7.0';
import {coachStrip} from './railway.js?v=5.7.0';
import {bar,stat} from './motion-analysis.js?v=5.7.0';
import {createStation3DViewer} from './station-3d-viewer.js?v=4.1.0';

export function rideControls(ctx){
  const {s,$,options,side,data,world,esc,select,switches,listen,bindGroup,localClock,toggle,move,clockwork,light,render,note}=ctx;
  let station,ready=false,audio,lastCue='',lastSec=-1,manualStart=null;
  const local=()=>['platform','street'].includes(s.lens);
  function dispose(){
    ready=false;manualStart=null;
    if(station){station.destroy();station=null}
    toggle('station-view',false);$('station-view').replaceChildren();
    toggle('onboard',false);$('onboard').dataset.stamp='';
    if(s.speak&&window.speechSynthesis?.speaking)speechSynthesis.cancel();
    lastCue='';lastSec=-1;
  }
  function announce(message){
    if(!s.speak)return;
    if(audio)for(const [i,f] of [659,880].entries()){
      const n=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+.19*i;
      n.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.082,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.56);
      n.connect(g);g.connect(audio.destination);n.start(t);n.stop(t+.59);
    }
    if(window.speechSynthesis&&window.SpeechSynthesisUtterance){
      speechSynthesis.cancel();
      const voice=new SpeechSynthesisUtterance(message);voice.lang='en-US';voice.rate=.98;voice.volume=.84;
      speechSynthesis.speak(voice);
    }
  }
  function panel(reset=false){
    const ferry=s.view==='ferry',runs=ferry?s.routes.filter(r=>r.l.mode==='ferry'):stoppingPattern(s.rideRoutes,s.express);
    const old=s.journey,request=reset?null:s.boardRequest;
    const id=ferry?s.ferryID:s.routeID;
    let routeID=request?.id||id,rev=request?.reverse??s.reverse;
    if(request?.stop){
      const valid=runs.filter(r=>r.calls.slice(0,-1).some(c=>c.id===request.stop));
      const chosen=valid.find(r=>r.l.id===routeID&&r.reverse===rev)||valid[0];
      if(chosen){s.stop=request.stop;routeID=chosen.l.id;rev=chosen.reverse}
    }
    const service=runs.find(r=>r.l.id===routeID&&r.reverse===rev)||runs.find(r=>r.l.id===routeID)||runs.find(r=>r.reverse===rev)||runs[0];
    if(station){station.destroy();station=null}
    toggle('station-view',false);$('station-view').replaceChildren();toggle('onboard',false);
    if(!service||!world||!departures(service).length){
      s.journey=null;options.innerHTML=`<h2>${ferry?'Ferry crossing':'Ride along'}</h2><p>${!world?'This view needs WebGL. Try another browser or device.':ferry?'No ferry is running on this network.':'No complete runs on this date.'}</p>${world&&s.plan!=='coordinated'?'<button class="action" id="use-proposal">Try the proposed network</button>':''}`;
      if($('use-proposal'))$('use-proposal').onclick=()=>{$('plan').value='coordinated';$('plan').dispatchEvent(new Event('change'))};
      toggle('flat',true);toggle('island-canvas',false);toggle('scrub',false);ctx.map.frame();return;
    }
    if(ferry)s.ferryID=service.l.id;else s.routeID=service.l.id;
    s.reverse=service.reverse;
    const times=departures(service),same=old?.service.l.id===service.l.id&&old.service.reverse===service.reverse;
    const requestedStart=request?.start??(same?old.start:null);
    const start=times.includes(requestedStart)?requestedStart:findRun(service,s.stop,s.now)?.start??times.find(t=>t>=s.now)??times[0];
    const route=scheduleTrip(service,start),calls=route.calls;
    const all=Object.fromEntries(runs.map(r=>[r.l.id,r.l.name]));
    const dest=Object.fromEntries(runs.filter(r=>r.l.id===service.l.id).map(r=>[r.reverse?'back':'out',nice(r.calls.at(-1))]));
    let i=calls.findIndex(c=>c.id===s.stop);if(i<0)i=0;
    if(request?.start!=null&&!local())i=ridePosition(route,clamp(s.now-start,0,route.span)).i;
    if(reset||!same)manualStart=null;
    const call=calls[i];s.stop=call.id;
    if(ferry&&!['follow','deck','port','starboard','pier'].includes(s.lens))s.lens='deck';
    if(!ferry&&['deck','port','starboard'].includes(s.lens))s.lens='window';
    const site=data.stationData.get(call.id),hasLocal=site&&call.id!=='upperkalihi';
    if(local()&&!hasLocal)s.lens='window';
    const begin=local()?Math.max(0,call.arrive-18):0,end=local()?Math.min(route.span,call.depart+20):route.span;
    s.journey={route,service,start,call,stationIndex:i,begin,end};
    const lens=ferry?{deck:'On deck',follow:'Follow ferry',port:'Port · left',starboard:'Starboard · right',pier:'Watch boarding'}:
      {follow:'Follow train',window:'Passenger',left:'Left seat',right:'Right seat',front:'Front',cabin:'Cabin 360°',...(hasLocal?{platform:'Platform',street:'Street'}:{})};
    options.innerHTML=`<h2>${ferry?'Choose a sailing':'Choose a train'}</h2>
      ${select('ride-line',ferry?'Ferry route':'Rail service',all,service.l.id)}
      <div class="two">${select('travel-dir','Destination',dest,s.reverse?'back':'out')}<label>Departure<select aria-label="Run departure" id="run-start"></select></label></div>
      ${select('station',ferry?'Go to a terminal':'Go to a station',Object.fromEntries(calls.map(c=>[c.id,nice(c)])),s.stop)}
      ${switches('lens',lens,s.lens,true)}
      <div class="two">${select('weather','Weather',weatherNames,s.weather)}${select('light-time','Time of day',{auto:'Selected run',dawn:'Sunrise',noon:'Noon',dusk:'Sunset',dark:'Night'},'auto')}</div>
      <div class="switch-row"><label class="sound-check"><input type="checkbox" id="audio" ${s.speak?'checked':''}>Sound</label>
      <label class="sound-check"><input type="checkbox" id="display" ${s.display?'checked':''}>Route display</label></div>
      <p>${['follow','pier'].includes(s.lens)?'':local()?'Drag to look around this stop. ':'Drag to look around. '}${route.express?'Express · '+fmt(route.saved/60,1)+' min less dwell. <a href="#board">Switch to local →</a>':route.timetable?'Scheduled Skyline service.':ferry?'Proposed sailing.':'Proposed service.'}</p>`;
    for(const t of times){
      const o=new Option(clock(t),String(t));o.selected=t===start;$('run-start').add(o);
    }
    listen('run-start',v=>{s.journey.start=+v;panel(true)});
    listen('ride-line',v=>{if(ferry)s.ferryID=v;else s.routeID=v;s.reverse=false;s.stop=null;panel(true)});
    listen('travel-dir',v=>{s.reverse=v==='back';s.stop=null;panel(true)});
    listen('station',v=>{s.stop=v;panel(true)});
    // The station camera has its own lighting and no on-board route strip.
    if(local()){
      const weather=$('weather').closest('label');
      weather.parentElement.classList.remove('two');weather.hidden=true;
      $('display').closest('label').hidden=true;
    }
    listen('weather',v=>{s.weather=v;render()});
    listen('light-time',v=>{
      manualStart??=start;
      const target=({dawn:6.3,noon:12,dusk:17.85,dark:20})[v]*3600;
      const age=clamp(s.now-start,0,route.span);
      const closest=v==='auto'?manualStart:times.reduce((a,b)=>Math.abs(a+age-target)<Math.abs(b+age-target)?a:b);
      s.boardRequest={id:service.l.id,reverse:service.reverse,start:closest};
      s.now=closest+age;panel();$('light-time').value=v;
    });
    if(route.express){
      const localLink=options.querySelector('a[href="#board"]');
      if(localLink)localLink.onclick=()=>{s.express=false};
    }
    listen('display',()=>{s.display=$('display').checked;render()});
    listen('audio',()=>{
      s.speak=$('audio').checked;
      if(s.speak){
        try{audio??=new AudioContext();audio.resume()}catch{}
        announce('Welcome aboard. Destination, '+nice(calls.at(-1)));
      }else window.speechSynthesis?.cancel();
    });
    bindGroup('lens',v=>{
      const was=local();s.lens=v;
      if(v==='pier'){
        s.stop=calls[0].id;panel(true);move(0);clockwork.play();return;
      }
      if(!local()&&!was)s.stop=$('station').value;
      if(local()&&!was){
        const near=calls.filter(c=>data.stationData.has(c.id)&&c.id!=='upperkalihi');
        s.stop=near.sort((a,b)=>Math.abs(a.arrive-(s.now-start))-Math.abs(b.arrive-(s.now-start)))[0].id;
      }
      panel(local());
    });
    toggle('station-view',local());toggle('island-canvas',!local());toggle('flat',false);toggle('labels',false);
    toggle('window-frame',['left','right','front','window'].includes(s.lens));
    let t=request?.start!=null?s.now-start:reset||!ready||!same?Math.ceil(call.arrive):clamp(s.now-start,0,route.span);
    s.boardRequest=null;
    if(local()){
      localClock('Station clock',end-begin,[[0,clock(start+begin,true)],...(call.arrive>begin&&call.arrive<end?[[call.arrive-begin,'At stop']]:[]),[end-begin,clock(start+end,true)]]);
      t=begin;
      const spot=s.lens==='platform'?'platform':site.id==='kapolei'?'bus':'opposite';
      station=createStation3DViewer($('station-view'),site,{embedded:true,spot,light:light()});
    }else{
      localClock(ferry?'Crossing':'Trip clock',end,[[0,'Departure'],[end/2,Math.round(end/120)+' min'],[end,'Arrival']]);
    }
    side.innerHTML=`<div class="live-values" id="ride-values"></div><a id="ride-atlas" hidden></a>
      ${local()?'<button type="button" class="action" id="return-stop">Replay station stop</button>':''}`;
    if($('return-stop'))$('return-stop').onclick=()=>{move(0);clockwork.play()};
    ready=true;lastCue='';lastSec=-1;
    $('onboard').dataset.stamp='';delete side.dataset.ride;
    move(t-begin);details();
  }
  function details(){
    if(!s.journey)return;
    const {route,start,call}=s.journey,t=clamp(s.now-start,0,route.span),p=ridePosition(route,t);
    const here=route.calls[t>=route.span?route.calls.length-1:p.i+(p.stopped?0:1)];
    const label=t>=route.span?'Arrived':p.stopped?'At station':'Next stop';
    if(s.lens==='pier'&&t>=18){
      s.lens='follow';
      for(const b of $('lens').children)b.setAttribute('aria-pressed',b.dataset.key==='follow');
    }
    const msg=route.l.mode==='ferry'&&(t<18||t>route.span-18)?(t<18?'Boarding · '+nice(route.calls[0]):'At dock · '+nice(route.calls.at(-1))):local()?call.name+' · '+(t<call.arrive?'Approaching':t>call.depart?'Departing':'At platform'):scenicNote(route,p);
    if($('scene-note').textContent!==msg)note(msg);
    if(local()&&station){
      const offset=t<call.arrive?t-call.arrive:Math.max(0,t-call.depart);
      station.animate(offset,light(),t-call.arrive);
    }
    const bucket=Math.floor(t/2);
    if(lastSec!==bucket||$('onboard').hidden!==(local()||!s.display)){
      coachStrip($('onboard'),route,p,t,start,s.rideRoutes,s.display&&!local());lastSec=bucket;
    }
    if(!local()&&$('station')&&document.activeElement!==$('station')){
      const focus=t>=route.span?here:route.calls[p.i];
      $('station').value=focus.id;
    }
    const cue=label+here.id;
    if(cue!==lastCue&&lastCue&&s.playing&&s.speak)announce(label+' · '+nice(here));
    lastCue=cue;
    const sig=[route.l.id,route.reverse,p.i,label,call.id,Math.floor(t/5),s.lens,start].join();
    if(side.dataset.ride===sig)return;
    side.dataset.ride=sig;
    const ferry=route.l.mode==='ferry',dest=route.calls.at(-1),arrival=start+dest.arrive;
    const links=s.result.transferLinks.filter(l=>l.available&&l.fromStationId===dest.id);
    const transfers=ferry?[...exits(s.routes,dest.id,route.l.id,arrival),...links.flatMap(l=>exits(s.routes,l.toStationId,route.l.id,arrival,(l.walkMinutes+l.bufferMinutes)*60))].filter(x=>x.next):[];
    const connections=[...new Map(transfers.sort((a,b)=>b.next.departure-a.next.departure).map(c=>[c.mode+c.to,c])).values()]
      .filter(c=>!c.to.startsWith('Aloha Tower')).sort((a,b)=>a.next.departure-b.next.departure);
    const link=local()?call:data.stationData.has(here.id)?here:call;
    $('ride-values').innerHTML=`<span class="small-cap">${label}</span><strong>${esc(nice(here))}</strong>${bar(t,route.span,'#398465')}
    ${local()?stat('Station',esc(call.name))+stat('Arrival',clock(start+call.arrive,true)):stat('Trip duration',fmt(route.span/60,1)+' min')+stat('End of run',clock(arrival))}
    ${ferry?'<span class="small-cap">Connections on arrival</span>'+(connections.map(c=>stat((c.mode==='rail'?'Rail':'Bus')+' · '+esc(c.to),clock(c.next.departure))).join('')||'<p>No more connecting runs.</p>'):''}
    `;
    const atlas=$('ride-atlas');
    atlas.hidden=!data.stationData.has(link.id);
    if(!atlas.hidden){
      const href=`stations.html?station=${encodeURIComponent(link.id)}&view=3d&spot=${s.lens==='street'?'opposite':'platform'}&light=${light()}`;
      if(atlas.getAttribute('href')!==href){
        atlas.href=href;
        atlas.textContent=`Explore ${nice(link)} in the atlas ↗`;
      }
    }
  }
  return {panel,details,dispose,local};
}
