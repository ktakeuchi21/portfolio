import {clamp,clock,fmt} from './motion-model.js?v=5.7.0';
import {nice,loadAt,exits,servicesAt,findRun,queueAt} from './voyage-model.js?v=5.7.0';
const palette=['#8764cb','#c98a20','#238fc1','#c96342','#198579','#b3518c'];
const esc=x=>String(x).replace(/[<>&"']/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[ch]));
const lineColor=(l,i)=>/^#[a-f\d]{6}$/i.test(l.color)?l.color:palette[i%6];
const crowd=q=>q>.85?'#e57054':q>.5?'#e7aa40':'#258474';
export function boardDiagram(host,routes,board,selectStop){
  const columns=routes.filter(r=>!r.reverse);
  const dup=new Map();
  for(const r of columns)for(const c of r.calls)dup.set(c.id,1+(dup.get(c.id)||0));
  const width=Math.max(1000,...columns.map(r=>r.calls.length*42+120)),height=Math.max(305,columns.length*162+76);
  const y=i=>125+162*i;
  const xs=columns.map(r=>r.calls.map((_,i)=>64+(width-128)*i/(r.calls.length-1)));
  const paths=[],nodes=[];
  columns.forEach((r,i)=>{
    const c=lineColor(r.l,i);
    paths.push(`<text x="48" y="${y(i)-88}" fill="${c}" font-size="16" font-weight="750">${esc(r.l.name)}</text><line x1="64" x2="${width-64}" y1="${y(i)}" y2="${y(i)}" stroke="${c}" stroke-width="8" stroke-linecap="round"/>`);
    r.calls.forEach((stop,j)=>{
      const x=xs[i][j],hub=dup.get(stop.id)>1;
      nodes.push(`<g data-line="${i}" data-call="${j}" role="button" tabindex="0" transform="translate(${x} ${y(i)})" aria-label="${esc(nice(stop))} departures"><circle r="${hub?10:7}" fill="#fff" stroke="${hub?'#203e41':c}" stroke-width="3"/><text transform="translate(-3 20) rotate(39)" font-size="12" font-weight="${hub?750:550}" fill="#163e41">${esc(nice(stop))}</text>${hub?'<circle r="4" fill="#173641"/>':''}</g>`);
    });
  });
  host.innerHTML=`<div class="departure-head"></div><div class="route-scroll"><svg aria-label="Railway diagram. Select a train to board it or a stop for departures." viewBox="0 0 ${width} ${height}" style="min-width:${Math.round(width*.82)}px"><g>${paths.join('')}${nodes.join('')}</g><g class="run-icons"></g></svg></div><div class="board-key"><span>◉ Interchange</span><span>● Seats available</span><span>● Busy</span><span>● Near capacity</span></div>`;
  const icons=host.querySelector('.run-icons'),index=new Map(),ns='http://www.w3.org/2000/svg';
  const activate=e=>{
    const el=e.target.closest('[data-line]');if(!el)return;
    const r=columns[+el.dataset.line];
    selectStop(r,r.calls[+el.dataset.call]);
  };
  host.querySelectorAll('[data-call]').forEach(g=>{
    g.onclick=activate;
    g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(e)}};
  });
  let last='';
  return (now,station)=>{
    const current=new Set(),active=servicesAt(routes,now);
    for(const trip of active){
      const {service:r,route,start,p,progress}=trip;
      const i=columns.findIndex(c=>c.l.id===r.l.id);if(i<0)continue;
      const u=(r.reverse?r.calls.length-1-progress:progress)/(r.calls.length-1);
      const x=64+u*(width-128),key=i+'/'+Number(r.reverse)+'/'+start;
      current.add(key);
      if(!index.has(key)){
        const g=document.createElementNS(ns,'g');icons.append(g);
        g.setAttribute('role','button');g.setAttribute('tabindex',0);
        g.setAttribute('aria-label','Board '+r.l.name+' to '+nice(r.calls.at(-1))+' · '+clock(start));
        g.innerHTML='<title></title><circle r="18" fill="transparent"/><rect x="-11" y="-12" width="22" height="23" rx="7" stroke="white" stroke-width="2"/><path d="M-6 -7H6V-1H-6Z M-6 4H-3V6H-6Z M3 4H6V6H3Z" fill="white"/><path d="M12 -5L18 0 12 5Z" fill="#284d49"/>';
        g.onclick=()=>board(r,start);
        g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();board(r,start)}};
        index.set(key,g);
      }
      const g=index.get(key),load=loadAt(route,route.calls[p.i],now/3600).load;
      g.setAttribute('transform',`translate(${x} ${y(i)-(r.reverse?57:23)}) scale(${r.reverse?-1:1} 1)`);
      g.children[2].setAttribute('fill',crowd(load));
      g.firstChild.textContent='Board for '+nice(route.calls.at(-1))+' · '+fmt(100*load)+'% full';
    }
    for(const [k,g] of index)if(!current.has(k)){g.remove();index.delete(k)}
    const sig=station+'-'+Math.floor(now/5);
    if(last!==sig){
      last=sig;
      const deps=routes.map(r=>findRun(r,station,now)).filter(d=>d&&d.call!==d.route.calls.at(-1)).sort((a,b)=>a.departure-b.departure);
      host.querySelector('.departure-head').innerHTML=`<div><small>Next departures</small><strong>${esc(nice(deps[0]?.call||routes.flatMap(r=>r.calls).find(c=>c.id===station)))}</strong></div>${deps.map(d=>`<div><small>${esc(nice(d.route.calls.at(-1)))}</small><strong>${Math.ceil((d.departure-now)/60)} min</strong></div>`).join('')||'<b>Service has ended</b>'}`;
      host.querySelectorAll('[data-call]').forEach(g=>g.classList.toggle('picked',columns[g.dataset.line].calls[g.dataset.call].id===station));
    }
    return active.length;
  };
}
export function coachStrip(el,route,p,t,start,others,enabled){
  if(!enabled){el.hidden=true;return}
  el.hidden=false;
  const i=t>=route.span?route.calls.length-1:p.i+(p.stopped?0:1);
  const call=route.calls[i],eta=Math.max(0,Math.ceil((call.arrive-t)/60));
  const ahead=route.calls.slice(Math.max(0,i-1),i+3),q=loadAt(route,route.calls[p.i],(start+t)/3600).load;
  const stamp=[i,eta,p.stopped,route.l.id,route.reverse,start,route.express,Math.round(q*100),call.id].join();
  if(el.dataset.stamp===stamp)return;
  el.dataset.stamp=stamp;
  const transfer=exits(others,call.id,route.l.id,start+call.arrive);
  const ride=route.l.mode==='ferry'?'On deck':route.express?'Express':'Local';
  el.innerHTML=`<div class="coach-info"><span class="chip">${ride}</span><b>${esc(nice(call))}</b><span>${eta?eta+' min':t>=route.span?'Arrived':p.stopped?'At stop':'Arriving'}</span><small style="--load:${crowd(q)}">${q<.05?'Light':fmt(q*100)+'% full'}</small></div><div class="stop-strip">${ahead.map(c=>`<span class="${c===call?'next':c.arrive<t?'past':''}">${esc(nice(c))}</span>`).join('')}</div>${transfer.length?`<div class="coach-change">Change for ${transfer.slice(0,2).map(v=>esc(v.to)+' · '+(v.missed?'tight connection, ':'')+(v.next?clock(v.next.departure):'service ended')).join('  /  ')}</div>`:''}`;
}

export function platformScene(canvas,params,headway,t,name){
  const q=queueAt(params,headway,t),W=canvas.clientWidth,H=canvas.clientHeight;
  if(!W||!H)return q;
  const ratio=Math.min(2,devicePixelRatio);
  if(canvas.width!==Math.floor(W*ratio)||canvas.height!==Math.floor(H*ratio)){canvas.width=W*ratio;canvas.height=H*ratio}
  const g=canvas.getContext('2d'),scale=W/960;
  const h=H/scale;g.setTransform(ratio*scale,0,0,ratio*scale,0,0);
  const y=h*.48,stretch=clamp(h/570,.82,1.75);
  g.fillStyle='#103a46';g.fillRect(0,0,960,h);
  const rect=(x,y,w,h,fill,r=0)=>{g.fillStyle=fill;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};
  const label=(text,x,y,c='#fff',size=16)=>{g.fillStyle=c;g.font='600 '+size+'px system-ui';g.fillText(text,x,y)};
  g.save();g.translate(0,y);g.scale(1,stretch);
  rect(0,-160,960,310,'#52767a');
  for(let i=0;i<960;i+=18)rect(i,-128,6,68,'#34515a');
  for(const h of [-117,-80])rect(0,h,960,4,'#afc6bf');
  rect(0,-51,960,146,'#e3dfca');rect(0,-47,960,6,'#e5b542');
  for(let i=0;i<960;i+=40)rect(i,-38,1,132,'#d2cebb');
  rect(0,93,960,117,'#22434b');
  rect(0,102,960,96,'#18353f');rect(0,150,960,2,'#f2ead0');
  const dt=t%q.gap,arrival=q.until<14,leaving=q.trains&&dt<31;
  if(arrival||leaving){
    const offset=arrival?-960*(q.until/14)**2:960*(Math.max(0,dt-18)/13)**2;
    g.save();g.translate(offset,0);
    for(let i=0;i<4;i++){
      const x=14+i*235;
      rect(x,-131,226,72,'#f9f8ee',11);rect(x,-123,226,11,'#158f8a');
      rect(x+9,-104,208,34,'#38576a',6);
      for(let j=0;j<3;j++){
        const u=x+23+j*73;rect(u,-69,24,11,'#ccd4cb');
        if(!arrival&&dt<18)rect(u,-73,24,15,'#37b798');
      }
      for(let j=0;j<7;j++)rect(x+14+j*29,-101,23,23,'#91bbbf',3);
    }
    g.restore();
  }
  for(let j=0;j<3;j++){
    const x=148+j*303;
    rect(x-70,40,140,52,'#45616a',5);
    for(let k=0;k<8;k++)rect(x-66+k*17,42,4,46,'#a2bbb1');
    for(let k=0;k<5;k++)rect(x-68+k*31,82,15,20,'#80caba',3);
    for(let k=0;k<9;k++)rect(x-68+((k*16+t*8)%133),46,3,32,'#e9eadb');
    rect(x+80,41,50,51,'#53646b',5);
    rect(x+84,45,42,8+33*(.5+.5*Math.sin(t/5)),'#b0cbbf',3);
  }
  function person(x,y,c){
    rect(x-5,y-2,15,10,'#13273640',5);rect(x-5,y-5,10,10,c,4);rect(x-3,y-6,6,6,'#734e3a',3);
  }
  const unit=Math.max(1,Math.ceil(Math.max(q.queue,q.lastBatch)/360));
  for(let j=0;j<Math.ceil(q.queue/unit);j++){
    const spawn=(q.arrivals-j*unit)*3600/(params.demand||1),age=t-spawn;
    const x=48+(j%12)*77+(Math.floor(j/12)%4-2)*12;
    const gate=148+(j%3)*303,step=clamp(age/25,0,1);
    person(gate+(x-gate)*step,102-(128-9*Math.floor(j/48))*step,['#157b78','#1468a4','#ae532e','#583d87'][j%4]);
  }
  if(leaving&&dt<18){
    for(let i=0;i<Math.min(q.alight,100);i++)person(48+(i%12)*77,-58+145*clamp((dt-i%6)/9,0,1),'#cc6a35');
    for(let i=0;i<Math.ceil(q.lastBatch/unit);i++){
      const a=clamp((dt-4-i%8)/6,0,1);if(a<1)person(48+(i%12)*77,-25+Math.floor(i/12)%4*9-a*70,'#167b70');
    }
  }
  const bx=((t%180)<20?clamp(t%180/11,0,1)*348:(t%180)<50?348:348+(t%180-50)*24)-180;
  rect(bx,113,155,31,'#f5deb2',6);rect(bx+6,119,141,16,'#327a86',3);
  if(t%180>=20&&t%180<50)for(let i=0;i<10;i++)person(bx+18+i*11,119-(t%180-20)*2,'#b76028');
  label('BUS BAYS',20,183,'#b4c8c9');label('GATES   /   ESCALATORS   /   LIFT',630,183,'#bad3c4');
  g.restore();
  const f=W<550?29:19;
  label(name,28,Math.max(f+9,y-173*stretch),'#fff',f);
  label((leaving&&dt<18?'Boarding':`Train in ${Math.floor(q.until/60)}:${String(Math.floor(q.until%60)).padStart(2,'0')}`),615,Math.max(f+9,y-173*stretch),'#c5ec96',f);
  label('1 figure ≈ '+unit+' waiting rider'+(unit>1?'s':''),28,Math.min(h-10,y+241*stretch),'#b8d9d1',Math.max(16,f-4));
  q.unit=unit;
  return q;
}
