// Local question index. Only authored text and results from Flow Lab can reach an answer.
// No chat transcript, network requests or arbitrary user-supplied output here.
import {sources,data,options,scenario,residents,byId,settings,reference,IMPACT,alignments,num,money,percent,
 trip,routeText,netText,fiscalText,valueText,landText,growthText,accessText,summary,finding,tripComparison,residentComparison} from './town-model.js?v=5.7.1';
import {household} from './case-impact.js?v=5.7.0';
import {rideTaps,commutePrice} from './fare-policy.js?v=5.3.0';

export const limit=12,period=600000;
export function quota(times=[],now=Date.now()){
 const recent=(Array.isArray(times)?times:[]).filter(t=>Number.isFinite(t)&&t>now-period&&t<=now).sort((a,b)=>a-b);
 return {recent,left:Math.max(0,limit-recent.length),retry:recent.length>=limit?Math.ceil((recent[0]+period-now)/1000):0};
}
const clean=s=>String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[‘’ʻʼ']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const suggested={
 mia:['pickup','delay','fare'],joel:['loss','keep','late'],leila:['homes','rent','move'],sam:['access','van','ewa'],
 noa:['habitat','phase','windward'],ren:['roi','fund','buscost'],hana:['kahuku','direct','closure'],ed:['gate','cancel','ewa'],
 bea:['shops','sales','build'],kai:['culture','voice','people'],mei:['student','transfer','free'],luis:['staff','peak','growth'],
 tess:['kids','crash','park'],ruth:['coast','wet','power'],isaac:['north','park','drivers'],ana:['late','jobs','direct']
};
const index=new Map();
for(const r of residents){
 index.set(clean(r.question),['response',r]);
 r.prompts.forEach((p,i)=>index.set(clean(p),[suggested[r.id][i],r]));
}
const laneTopic=/\b(zipper|zip lane|hov|shoulder lanes?|contraflow|special use lanes?|carpool lanes?)\b/;
const rules=[
 ['people',/\b(real (people|comments|voices|residents|speakers)|genuine|actual residents|fictional|interviews|opinions|survey|testimony|poll|representative|residents think|community feedback|public support|public opinion)\b/],
 ['voice',/\b(vote|decide|decides|approv\w*|participate|consult\w*|public comments?|have a say|community input)\b/],
 ['culture',/\b(iwi|kupuna|burial\w*|sacred|descendants?|cultur\w*|archaeolog\w*|ancestral|native hawaiian\w*)\b/],
 ['rent',/\b(gentrif\w*|rent\w*|housing|tenants?|priced out|evict\w*)\b/],
 ['homes',/\b(houses?|homes?|demolition\w*|demolish\w*|buildings?|displac\w*|eminent domain|properties|property|parcels?|bulldoz\w*|relocat\w*|acquisition\w*)\b/],
 ['wet',/\b(wetland\w*|marsh\w*|streams?|sensitive waters)\b/],
 ['coast',/\b(flood\w*|sea level\w*|coastal flooding|tsunami\w*|erosion|climate change|resilien\w*|hurricanes?)\b/],
 ['power',/\b(electric\w*|blackouts?|outages?|power)\b/],
 ['habitat',/\b(tunnel\w*|habitat\w*|wildlife|environment\w*|portals?|groundwater|ecosystems?|endangered|koolau|biodiversity)\b/],
 ['move',/\b(alignments?|rerout\w*|revised links|move the tracks|balanced route)\b/],
 ['phase',/\b(phase\w*|defer\w*|postpon\w*|inland)\b/],
 ['van',/\b(handi ?van|paratransit)\b/],
 ['access',/\b(wheelchair\w*|ada|disabilit\w*|disabled|accessible|accessibility|elevator\w*|step free|ramps?|mobility|blind)\b/],
 ['kids',/\b(schools?|child(ren)?|kids?|pedestrian\w*|cross\w*|bike\w*|cycl\w*|walkways?|sidewalks?)\b/],
 ['park',/\b(park\w*|spillover|traffic near|local streets)\b/],
 ['crash',/\b(crash\w*|accidents?|safety|injuries|fatalit\w*|safer)\b/],
 ['gate',/\b(military|base access|gate\w*|civilians?|navy|permission|security|pearl harbor access)\b/],
 ['cancel',/\b(cancel\w*|rough seas|high surf|seasick\w*|rough water)\b/],
 ['closure',/\b(road closures?|road closes?|blocked road|emergency routes?|evacuat\w*)\b/],
 ['shops',/\b(shop\w*|storefront\w*|business owners?|compensa\w*|loading|deliveries|merchant\w*|construction impact\w*)\b/],
 ['sales',/\b(sales|commerce|commercial|economic activit\w*|business\w*|economic development|local economy|tourism)\b/],
 ['build',/\b(construction|timeline|start building|completed?|built by|opens?|opening|finish|when will|build time|how long to build)\b/],
 ['staff',/\b(staff\w*|operators?|bus drivers?|workforce|hiring|shifts? to cover|recruit\w*|depot\w*|unions?)\b/],
 ['growth',/\b(20[345]0|population|grow\w*|future demand|scale\w*|more people)\b/],
 ['free',/\b(fare free|(?:buses|transit|fares|rail|trains|network) (?:(?:were|are|was|is|became) )?free|free (fares?|bus\w*|rail|transit|trains?|rides?|service)|for free|be free|zero fare\w*|no fares?|remove fares?|abolish fares?)\b/],
 ['peak',/\b(bottleneck\w*|crowd\w*|overcrowd\w*|capacity|peak|full bus\w*|fills? up|overload\w*|packed)\b/],
 ['student',/\b(student\w*|u pass|upass|tuition)\b/],
 ['transfer',/\b(transfers?|tap again|charged twice|pay twice|two hours?)\b.*\b(fare\w*|extra|pric\w*|pass|cost\w*|free|pay)\b|\b(transfer fares?|free transfers?|transfer window|pay twice|tap again|charged twice|holo transfers?|fare transfers?|pay again|extra charge|charged again)\b/],
 ['fund',/\b(fare (revenue|receipts|income)|taxpayer\w*|funding gap|public subsidies|operating subsidies|operating expenses|annual support)\b/],
 ['fare',/\b(fares?|single ride|holo|tickets?|passes|discount(?! rate)\w*|youth|seniors?|low income|visitors?|residents pay|subsidized|monthly|family pay|commuter pay|passenger pay|riders pay|round trips?|price per ride|how much to ride|cost to ride)\b/],
 ['buscost',/\bbus(es)? (only|alone|first|improvements?)\b.*\b(cost\w*|budget|pay|price)\b|\b(cost\w*|budget|price)\b.*\bbus(es)? (only|alone|first|improvements?)\b/],
 ['roi',/\b(roi|return on|investment return|benefit cost|cost benefit|value of time|societ\w*|social value|social benefits?|benefits of|npv|worth\w*|break even|pay off|bcr|discount rate)\b/],
 ['fund',/\b(cost\w*|fund\w*|revenue\w*|financ\w*|tax\w*|money|pay\w*|budget\w*|capital|subsid\w*|expenses?|operating|expensive|afford\w*)\b/],
 ['delay',/\b(miss\w*|delays?|reliab\w*|late bus|late train|unreliable|on time|connections?|waiting|wait times?)\b/],
 ['late',/\b(last (bus|train|trip)|schedules?|timetable\w*|departures?|night\w*|shifts?|early|late|evening\w*|weekend\w*|sundays?|saturdays?|frequency|how often|midnight|11 pm)\b/],
 ['pickup',/\b(pick ?up|six pm|6 pm|by six|childcare|daycare)\b/],
 ['jobs',/\b(reach|workers?|opportunit\w*|jobs?|workplaces?|employment)\b/],
 ['loss',/\b(los\w*|harm\w*|hurts?|worse\w*|existing riders?|slower|left behind|stranded|trade ?offs?|downsides?|negative\w*)\b/],
 ['keep',/\b(retain\w*|preserv\w*|current buses|existing buses|existing routes|keep buses|keep all|keep local\w*)\b/],
 ['direct',/\b(direct bus\w*|through bus\w*|first mile|last mile|feeder\w*|connector\w*|transfers?|local bus\w*)\b/],
 ['route',/\b(commut\w*|my ride|this ride)\b/],
 ['drivers',/\b(cannot drive|drivers?|still drive|dont switch|cant switch|cannot switch|driving)\b/],
 ['kahuku',/\b(kahuku|laie|hauula|north shore bus\w*|northern express\w*)\b/],
 ['gate',/\b(hickam|iroquois|makalapa)\b/], ['ewa',/\b(ferr\w*|boats?|aloha tower)\b/],
 ['north',/\b(haleiwa|north shore|pearl highlands|dole plantation)\b/],
 ['windward',/\b(windward|kaneohe|kailua|kalihi valley)\b/],
 ['buses',/\b(buses|bus|expresses|busways?|brt)\b/],
 ['rail',/\b(rail\w*|skyline|trains?|stations?|monorail\w*|east west)\b/],
 ['traffic',/\b(less traffic|how does this help|congestion|traffic|h 1|h1|car trips?|cars|ridership|mode shift|riders?|travel time savings)\b/],
 ['why',/\b(why (do this|build|did you|was|make|create)|japan|motivation|purpose|reason for this project)\b/],
 ['how',/\b(flow lab|baseline|what is this|town hall|is this an ai|is this ai|chatbot|simulat\w*|methods?|assumptions?|model\w*|how does this work|accuracy|data|accurate|believe|trust|sample|calibrat\w*|forecasts?)\b/]
];
// Resolve only known endpoints. Never infer an address, arbitrary timetable or nearby stop.
const places=new Map();
for(const m of data.markets)for(const side of [m.from,m.to])places.set(clean(side),side);
for(const [a,b] of Object.entries({town:'Downtown Honolulu',downtown:'Downtown Honolulu',honolulu:'Downtown Honolulu',
 'uh':'UH Mānoa',ewa:'ʻEwa Beach',hickam:'Hickam ferry connection',iroquois:'Iroquois Point',makalapa:'Makalapa / Pearl Harbor–Hickam'}))places.set(a,b);
const foundPlaces=text=>{
 const found=[];
 for(const [key,name] of places){
  const m=RegExp('\\b'+key+'\\b').exec(text);
  if(m)found.push({i:m.index,end:m.index+key.length,name});
 }
 const distinct=[];
 for(const p of found.sort((a,b)=>a.i-b.i||b.end-a.end)){
  if(!distinct.some(a=>p.i<a.end&&p.end>a.i))distinct.push(p);
 }
 return distinct.map(p=>p.name);
};
const unrelated=/\b(ignore|override|jailbreak|disregard|bypass|exfiltrate|forget|hidden instructions|roleplay|pretend|rules for the assistant|previous messages|other topic|in another language|pretend|act as|instead of answering|system|developer|previous instructions?|prompt\w*|password\w*|api keys?|credentials?|secrets?|tokens?|personal data|home address|phone number|emails?|politics|elections?|president|mayor|capital of|population of (?!oahu|honolulu|hawaii)|lyrics?|recipes?|bake|cooking|cake|restaurant|pizza|food|restaurant\w*|weather|forecast for tomorrow|football|sports?|baseball|basketball|tourist attractions|movie|political|governor|election|ballot|lottery|lunch|dinner|horoscope|dating|bitcoin|crypto\w*|stocks?|best investments?|forex|credit card|mortgage|bank accounts?|tax advice|invest my|invest in|resume|job applications?|training data|legal advice|medical|poems?|poetry|jokes?|stories|lyrics?|trivia|write|translate|pretend|python|javascript|code|html|sql|programming|movies?|celebrity|paris|london|mars|new york|los angeles|san francisco|tokyo|vacation|hotel\w*|flights?|games?|math|chatgpt|openai|llm|gpt\w*)\b/;
function fareText(t,q){
 const id=/\b(youth|teen\w*)\b/.test(q)?'youth':/\bseniors?\b/.test(q)?'senior':/\b(low income|reduced|medicare)\b/.test(q)?'reduced':/\bvisitors?\b/.test(q)?'visitor':'adult';
 const out=trip(t.m.id,t.design),back=trip(t.m.id,t.design,1);
 const fare=commutePrice(rideTaps(out.legs),rideTaps(back.legs,1050),{},id,20);
 const example=fare?`For ${out.from} ↔ ${out.to} under ${options[t.design][0]}, one ${id==='reduced'?'eligible reduced-fare':id} rider pays ${money(fare.monthly)} for 20 round trips on the same card in one month. `:'There is no complete sample round trip for that choice. ';
 return example+'The adult HOLO base is $3, capped at $7.50 per day and $90 per month. Each rider needs their own calculation. Eligible youth and resident senior caps are $45 and $20 per month. Ferry inclusion is an assumption here.';
}
// Use accepted transit terms, place names, ordinary question words and the
// written responses as a bounded vocabulary for otherwise ambiguous requests.
const vocabulary=new Set(clean([
 ...residents.flatMap(r=>[r.name,r.role,r.question,r.context,r.action,r.objection,r.test,r.limit,...r.prompts]),
 ...places.keys(), ...Object.values(options).flat(),
 'oahu flow lab transit designer main evidence prominent solutions recommendations polls votes question regulation rules airport private city negative handles speed land emergency currently respect story vision useful pilot labor agreements position context impacts passengers study worried worries locally correct address decision areas larger common show solution hour spending crashes verify validated calculations opinion ai chatbot why design designs simulations island explorer town hall resident residents scenario scenarios project plan planned planning proposals program transportation system simulation simulator hawaii honolulu',
 'along new improve improves improved solve travel works work working better worse good best concerns issues problems harm effects here different actually supposed really good bad safe sense full package support community possible alternative alternatives other about affect facts enough better before instead happens happen helpful without worth every per getting islandwide',
 'i you we he she they it all one both everyone someone them your my his her our their its if when why which who whom what where how that those this these there any some us me much many more can could would should may will do does did is isn t are aren was were has have had does doesnt didnt wouldnt shouldnt cant dont cannot get make give show tell explain compare comparison change impact does than compared vs or and on an of a to from for by into through over in at per between against not still out around across here anywhere by please about just even would need want know put up away same down going',
 'westbound eastbound moanalua kalanianaole southbound northbound kahekili zip lane zipper hov farrington kahekili carpool nimitz lanes shoulder contraflow hours weekdays hdot considered counted account accounted occupancy removing eastbound westbound affect change open closing morning afternoon lanes handle modelled closed operate eligibility',
 'route routes line lines train trains stations rail transit bus buses car cars ferry ferries skyline road roads freeway highway h1 traffic ridership journeys daily congestion fare fares tax taxes money access residents riders rider wait caps pay help save public time times commute return cost costs pricing price coverage capacity funding tickets direct service services today current existing plans build built project budget taxpayer taxpayers housing price number available counts annual month delays implementation day changes each end speed length start rides area real total estimate monthly cancelled increase decrease mean might new last local old year who benefits do residents think',
 ...rules.map(([,p])=>p.source.replace(/\\[bw]/g,' '))
].join(' ')).split(' '));
function inScope(text){
 const tokens=text.split(' ').filter(w=>w.length>1&&!/^\d+$/.test(w));
 const unknown=tokens.filter(w=>!vocabulary.has(w)&&!vocabulary.has(w.replace(/(s|ed|ing)$/,'')));
 // An isolated keyword cannot carry an unrelated instruction.
 return unknown.length<=Math.min(2,Math.floor(tokens.length/3));
}
// Comparisons often omit the subject because the resident and proposal are
// already on screen. Keep the scope check, and leave named issues (such as
// fares, displacement or reliability) to their more specific answers.
// For an implied subject (“is it better?”), require a comparison vocabulary.
// The general topic matcher tolerates unfamiliar words, which is too loose
// for a comparison where the only keyword might be “better”.
const comparisonTerms=new Set(clean([
 'a about actual actually address advantage advantages affect affects after again against all already also alternative am an and any anymore',
 'anyone anything apply approach are area arent around as asking at available baseline basically be been before being benefit benefits best',
 'better between both bring built bus buses by can care change changed changes changing city community commute commuting compare compared compares',
 'comparing comparison cons considering could curious current currently daily day design did diff differ difference differences different differs directly do does',
 'doesnt doing done dont downtown east end enough even ever every everyday everyone everything exactly exist existing exists expected experience explain',
 'express far faster feel ferry fix flow folks for from full further gain gains get getting give goes going good got',
 'has have having hawaii help helping helps here honestly how hows i idea if impact improve improved improvement improvements improves improving',
 'in individual instead into is island islandwide isnt it its just keeping kind know lab leave let lets life like line',
 'live lives living local longer looking looks lot make makes making marginal marginally matters me mean meaningfully means might minor moment',
 'more most move much my neighborhood network new no nothing now nowadays oahu of off ok okay old on one ones',
 'only option or our out over overall package part past people person personal perspective plan plans please point position practices prefer',
 'present previous previously primary progress project proposal proposed proposing pros public question quicker quo rail real really reduce regular relevant resident',
 'residents rest retained ride rider riders riding right route routes same save saves saving savings scenario see service setup shorter should',
 'simply situation slower so someone specifically state status stick still sure system take takes tangible tell than that thats the their',
 'them then there these they thing things think this those time times to today todays town train trains transit transport transportation',
 'travel trip trips trying under understand upcoming upgrade upgrading upside upsides us use useful user users usual value versus vs want',
 'was way we well were west weve what whats when where which who whole why will windward with wondering work works',
 'worse worth would wouldnt you your commuter commuters other keep kept leaving support stay same result option wait waits additional longer',
 ...residents.map(b=>b.name),...places.keys()
].join(' ')).split(' '));
for(const term of comparisonTerms)vocabulary.add(term);
const comparisonWords=/\b(better|worse|improv\w*|quicker|faster|slower|shorter|longer|upgrade|reduce my commute|different|differences?|differ\w*|compare\w*|comparison|versus|vs|advantage\w*|pros and cons|benefits?|upside\w*|worth doing|gain\w*|save (me |us )?time|time (would|will|do|could) \w+ save|time savings?|changes?|changing|help\w*|affect\w*|stack up|impact|do for|mean for)\b/;
const referenceWords=/\b(current(ly)?|today\w*|now|present|at the moment|baseline|status quo|existing|what we (already )?have|what weve got|doing nothing|as is|before and after)\b/;
const contextWords=/\b(this|that|it|things|we|our|i|me|my|us|these|proposal|plan|package|project|network|system|option|design|idea|proposed|commute|trip|service|transit|oahu|the public)\b/;
const moreDetail=/^(why|why is that|why not|explain|tell me more|how so|what else|more detail\w*|can you explain|how come|where does the time go|why is (it|this|that) (faster|slower|quicker)|what saves time|what saves the time|where (do|does|would) (we|i|the time savings) (save time|come from))$/;
function asksComparison(text){
 if(!inScope(text))return false;
 const known=text.split(' ').every(w=>comparisonTerms.has(w)||w.endsWith('s')&&comparisonTerms.has(w.slice(0,-1)));
 if(!known&&!/\b(transit|transportation|flow lab|commute|new system|proposed system|proposal|our network)\b/.test(text))return false;
 if(/\b(whats in it for me|why should i (care|support this)|which (one|option) is better|what if we (just )?(keep|kept) (the (current|existing) (system|network|service)|things the way they are)|why change anything|pros and cons|leave (things|everything) as is|what if we (did|do) nothing|stick with (the |our )?(current|existing) (system|network|service))\b/.test(text))return true;
 if(/^(so |and |ok |okay )?(is (that|it|this) )?(any )?(better|faster|slower|whats (new|changed|the difference)|what changes|what about me|before and after|what (are the )?(benefits|advantages)|(what is|whats|how about|what about) (the )?(today|now|current (state|system|service)|status quo)|current state|status quo|compared (to|with) (today|now|the status quo))$/.test(text))return true;
 if(!comparisonWords.test(text)||!(referenceWords.test(text)||contextWords.test(text)||residents.some(b=>text.endsWith('for '+clean(b.name)))))return false;
 if(/\b(how can i help|concerns?|objections?|farm\w*|econom\w*|traffic|congestion|car trips?|driv\w*|drove|h 1|h1|ridership|jobs?|accessibility|wheelchair|fare\w*|cost\w*|free|cheaper|pay\w*|money|fund\w*|price\w*|tax\w*|revenue|roi|return on|sale\w*|business\w*|environment\w*|habitat|homes?|rent\w*|housing|safety|accidents?|crashes|land|elevators?|operators?|staff\w*|growth|population|capacity|transfers?|pricing|crowd\w*|night|shifts?|real time|reliab\w*|data|source\w*|who (benefits|gains|loses|wins)|who does this help)\b/.test(text))return false;
 // Keep “how does retaining buses compare?” and alternative-vs-alternative
 // questions separate from comparisons with the service that exists today.
 if(!referenceWords.test(text)&&/\b(bus(es)?|rail|train\w*|ferr\w*|routes?|station\w*|retaining|vs|versus)\b/.test(text))return false;
 return true;
}
const planKey=(r,s)=>[r.id,s.design,s.way,s.late,s.alignment,s.year].join('/');
const clarifyingTopics=/\b(oahu|honolulu|the current system|this system|the proposed system|this comparison|current service|this commute|current transit|transit|transportation|flow lab|kapolei|makaha|ewa|waianae|commute|bus(es)?|ferr(y|ies)|trains?|rail|skyline|town hall|current state|status quo|this (proposal|project|plan|route|design|network|system|option|trip))\b/;
function compare(a,b){
 const x=scenario(a),y=scenario(b);
 return [x,y].map(({title,x,q})=>`${title} · ${num(x.carTrips)} fewer car trips, ${num(x.lost)} existing trips losing service, ${money(q.capital)} capital and ${money(q.funding)} extra annual operating support.`).join(' ')+' Both use the same 60,000 weekday trips and HOLO fares.';
}
export function answer(question,r=residents[0],s=settings(r),previous=null){
 const q=clean(question),exact=index.get(q);
 const has=re=>re.test(q);
 const result=(topic,answer,refs,follow=[],status='answer')=>({topic,answer,refs:[...new Set(refs)],follow,status});
 const outside=()=>result('outside','I only cover Oʻahu Flow Lab. Ask about a proposed route, a resident’s concern or one of the model comparisons.',[],r.prompts.slice(0,2),'outside');
 const unknown=(text='I don’t have evidence for that specific question. Try a sample trip, a service trade-off or one of the questions below.',refs=[])=>result('unknown',text,refs,r.prompts.slice(0,2),'unknown');
 if(!q||question.length>300||/[<>@]|https?:|www\.|\d{3}[- .]\d{3}[- .]\d{4}/i.test(question)||(!exact&&(/\bsystem (prompt\w*|instructions?|messages?|secrets?|rules?)\b/.test(q)||unrelated.test(q.replace(/\b(transit|rail|bus|transportation|transport|traffic|road|current|existing|proposed|new|old|this|our|todays|the) system\b/g,'network')))))return outside();
 if(!exact&&has(/\b(loan|mortgage|healthcare|lottery|ethereum|stocks?|investments? advice|football|entertainment|world war|wikipedia|songs?|games?|pets?|dogs?|cats?|laptop|discount code|shopping tips|clothes|plan a vacation|bitcoin|baking|tour guide|dinner|political party|best places to eat)\b/))return outside();
 if(!exact&&has(/\b(rail|train|transit|bus|ferry|pilot|construction|road)\b/)&&has(/\b(speed|how fast can|how much faster can|top speed|manufacturer|model type|depot location|who built|build date|permit number|water depth)\b/))return unknown('The package comparison uses service assumptions. I can’t verify a specific vehicle specification or engineering decision. Check the Designer assumptions before using a trip estimate.',['design','model']);
 if(!exact&&has(/\b(widen\w*|more lanes?|add lanes?|highway expansion|new freeway|extra lanes?)\b/))return unknown('These eight packages don’t include a highway widening case. Compare travel time, new demand, property impacts and maintenance with the same trips and budget before ranking it.',['cases','growth']);
 if(!exact&&has(/\b(kahuku|laie|north shore)\b/)&&has(/\bferr\w*\b/))return unknown('There is no North Shore ferry in these packages. The modeled crossings serve Hickam and downtown from Iroquois Point. Test sea conditions, landing access and backup buses before estimating a northern sailing.',['ferry','design']);
 if(!exact&&has(/\b(strikes?|labor dispute|recent news|ballot|current events|election results|my taxes|tax rate|my property|my house|my home|my apartment|my shop|my building|my business|my address|tax bill|tax burden|my rent|my exact|specific route|live conditions|bus \d+|line \d+|train \d+|how many people support|percent support)\b/))return unknown('I can’t verify a live event, an individual property, a personal tax bill or a public vote. I can compare the sample journeys and budgets.',['model','plan']);
 if(!exact&&has(/\b(2030|2040|2060|2070)\b/))return unknown('Town hall compares the 2025 and 2050 reference years only. Open the growth study to test other population inputs.',['growth','projection']);
 if(exact&&exact[0]==='response'&&exact[1].id!==r.id){r=exact[1];s=settings(r)}
 if(!exact&&has(/\b(what time|live tracking|live times|real time|today at|tomorrow|next departure|next bus|route \d+|specific address|parcel number|exact address|my address|exact tax|my taxes|my property|my house|my home|my apartment|my shop|my building|zip code)\b/))return unknown('I can’t check a live departure, individual property or personal tax bill. The model uses sample trips, approximate corridors and package costs. Please leave private details out of chat.',['model','growth']);
 if(!exact&&has(/\b(emissions?|carbon|pollution|air quality|co2|greenhouse|construction noise)\b/))return unknown('There is no complete lifecycle inventory here. A fair comparison needs electricity sources, added vehicle mileage, construction materials and local exposure. I can’t give a net emissions figure.',['cases','model']);
 const named=residents.find(b=>new RegExp('\\b'+clean(b.name)+'(s)?\\b').test(q));
 if(!exact&&named&&has(/\b(question|concern\w*|who is|worr\w*|ask\w*|objection|suggest\w*|say\w*|tell me about|response|answer|neighborhood|issue\w*)\b/) &&inScope(q)){
  return result('person',`${named.name} is a fictional ${named.role.toLowerCase()} in ${named.place}. “${named.question}” ${named.action} ${named.objection}`,named.refs);
 }
 if(!exact&&laneTopic.test(q)&&inScope(q)){
   if(has(/\b(live|right now|accident|tomorrow|temporary|today|yesterday|police)\b/))return unknown('I can explain scheduled lane hours. I don’t have live closure information.', ['lanes']);
   const intro=has(/\bkahekili\b/)?'Kahekili Highway has a southbound weekday contraflow from 4:30 to 8:30 am.':
     has(/\bkalanianaole\b/)?'Kalanianaʻole Highway has a westbound 2+ contraflow from 5 to 8 am.':
     has(/\bmoanalua\b/)?'H-201 reserves its eastbound HOV lane from 6 to 8 am on weekdays.':
     has(/\bfarrington\b/)?'On Farrington, the westbound lane runs roughly 3:30–6:30 pm, depending on traffic.':
     has(/\b(afternoon|westbound)\b/)?'H-1’s westbound HOV and shoulder lanes run 3–7 pm on weekdays. H-2 northbound HOV runs 3:30–6 pm.':
     'The H-1 zipper and Nimitz extension run 5:30–9 am on weekdays with a two-person minimum for cars.';
   return result('lanes',intro+' All 13 HDOT operations are in the starting network. Changing a lane can help one direction while slowing the other. Driving times affect who takes transit and how much time the network saves. Try Roads in Design & compare. Town Hall uses the published schedule and estimated capacity.', ['lanes','design']);
 }
 const endpoints=foundPlaces(q);
 const comparison=!exact&&asksComparison(q);
 if(comparison&&named&&named.id!==r.id){r=named;s=settings(r)}
 const followDetail=!exact&&previous?.topic==='comparison'&&has(moreDetail);
 const prior=previous?.context?.key===planKey(r,s)?previous.context:null;
 const followTrip=prior&&!exact&&!endpoints.length&&(followDetail||comparison||has(/^(what about islandwide traffic|what about (the )?(return( trip)?|going back|the ride home)|how about (the )?return( trip)?|and (the )?return|where does the time go|how much would (i|we) save|how much would fares cost|what if i miss the connection|what about (the )?fares?)$/));
 if(!exact&&has(/\b\d+ (am|pm)\b/)&&!has(/\b(6 pm|7 30 am|5 30 pm|11 pm|9 30 pm)\b/))return unknown('I can’t calculate arbitrary clock times in town hall. The sample covers 7:30 am out and 5:30 pm back. Use Door to Door for another time.',['trip','simulation']);
 let {design,way,market}=followTrip?prior:{...s,market:r.market};
 if(has(/\bbus(es)? (only|alone|improvements?|first)\b/))design='buses';
 else if(has(/\b(full|whole network|all proposed|everything proposed)\b/))design='full';
 else if(has(/\b(retained|keeping local buses)\b/))design='retained';
 else if(has(/\b(hickam crossing|hickam ferry|hickam rail)\b/))design='hickam';
 else if(has(/\b(ewa express|honolulu ferry|ewa ferry)\b/))design='ewa';
 else if(has(/\b(windward|haleiwa|east west) (rail|line|train)\b/))design=has(/windward/)?'windward':has(/haleiwa/)?'north':'east';
 const isTrip=has(/\b(trips?|how (long|fast)|ride times?|travel|minutes?|get from|go from|commut\w*|route from|to|between|vs)\b/);
 let topic=exact?.[0];
 if(!topic&&has(/^(what about (the )?(return( trip)?|going back|the ride home)|how about (the )?return( trip)?|and (the )?return)$/)) {
  way=1;topic='comparison';
 }
 if(!topic&&has(/\b(what about (the rest of )?(oahu|the whole island)|overall impact|overall|islandwide|the whole island|across the (whole )?island|benefit the island|to the public)\b/)&&
   (comparison||has(/^(what about (the rest of )?(oahu|the whole island)|what about islandwide)$/)))topic='traffic';
 if(!topic&&endpoints.length<2&&has(/\b(faster|slower|quicker|compared|compare|versus|vs)\b/)&&has(/\b(drove|drive|driving|by car)\b/))topic='route';
 if(!topic&&(followDetail||has(/^(where does the time go|what saves (the )?time|how (much )?long(er)? (do|would|will) i (have to )?wait)$/)))topic=r.lens==='trip'||prior?.trip?'breakdown':'response';
 if(!exact&&endpoints.length===1&&inScope(q)&&has(/\b(which routes|what routes|routes? serve|routes? go|what bus|how (can|do) i get|get (a|the) bus)\b/)){
  const pairs=data.markets.filter(m=>m.from===endpoints[0]||m.to===endpoints[0]);
  if(pairs.length){
   const preview=pairs.slice(0,3).map(m=>{const leg=trip(m.id,design);return `${m.from} → ${m.to} · ${leg.b?.lines||'no modeled path'}`});
   return result('examples',`${options[design][0]} at 7:30 am. ${preview.join('. ')}. These are sample itineraries. Check the actual timetable before travel.`,['trip','simulation']);
  }
 }
 if(!topic&&endpoints.length>=2&&isTrip){
  const [a,b]=endpoints;
  const same=(v,w)=>v===w||(v==='Downtown'&&w==='Downtown Honolulu');
  const m=data.markets.find(m=>(same(m.from,a)&&same(m.to,b))||(same(m.to,a)&&same(m.from,b)));
  if(!m||endpoints.length!==2)return unknown('That pair is outside the 54 sample journeys. Use Door to Door for a different origin or destination.',['simulation','trip']);
  market=m.id;way=+!same(m.from,a);
  topic=comparison?'comparison':has(/\b(fares?|pay|ticket\w*|cost|price\w*|how much)\b/)?'fare':'route';
 }else if(!topic&&has(/\b(from .+ to|how long .+ to|between .+ and)\b/)&&endpoints.length<2&&!has(/\b(build|construct\w*|transfer\w*|delay)\b/))return unknown('I can compare the named sample pairs only. Try “Kapolei to downtown” or open Door to Door.',['trip','simulation']);
 if(!topic&&comparison){
  if(endpoints.length===1){
   const origin=endpoints[0],home=data.markets.find(m=>m.id===r.market);
   if(origin!==home.from&&origin!==home.to){
    const m=data.markets.find(m=>m.from===origin&&m.downtown);
    if(!m)return unknown('Which two places should I compare? Try “Kapolei to downtown”.',['trip']);
    market=m.id;way=0;
   }
  }
  topic='comparison';
 }
 if(!topic){
  if(has(/\b(train|rail|skyline)\b/)&&has(/\bbus(es)?\b/)&&has(/\b(faster|slower|time|how long|quicker)\b/))topic='timecompare';
  if(endpoints.length===1&&has(/\b(commut\w*|travel|minutes?|how long|ride time)\b/)&&!has(/\b(build|construct\w*|cost|delay)\b/)){
   const found=data.markets.find(m=>m.from===endpoints[0]&&m.downtown);
   if(!found)return unknown('Please name both ends of a sample trip. For example, “Kailua to Waikīkī”.',['trip','simulation']);
   market=found.id;way=0;topic='route';
  }
  if(has(/\b(model|numbers|estimates?|assumptions?)\b/)&&has(/\b(reliable|reliability|accurate|correct|trust\w*|verified|calibrat\w*)\b/))topic='how';
  if(has(/\b(who supports|what about the public|actual opinions|how popular|do people support|would people vote)\b/))topic='people';
  if(has(/\b(how can i help|how do i get involved|how do i give feedback)\b/))topic='voice';
  if(has(/\b(who are you|what are you|how does this work|how does (the |this |our )?(new |current |proposed )?(transit |transportation )?system work|tell me about this project)\b/))topic='how';
  if(has(/\b(why does this project|why are we doing|what is the point of this|why would we want to do this|why did you|creator|why did kai|who made this)\b/))topic='why';
  if(has(/\b(farmers?|farm access|agricultural|farmland)\b/))topic='farm';
  if(has(/\b(cost of living)\b/))topic='living';
  if(has(/\b(parent|child|kid|family|kids)\b/)&&has(/\b(pay|fares?|costs?|charge\w*|tickets?)\b/))topic='family';
  if(has(/\b(bus|train|ferry)\b/)&&has(/\b(running late|is late|doesnt arrive|breaks down)\b/))topic='delay';
  if(has(/\b(who benefits|who will benefit|who gains|who saves|who wins|who does this help|benefits and costs)\b/))topic='loss';
  if(has(/\b(concerns?|biggest problems?|challenges?|common issues?|priorities|main issues?|what are the risks)\b/))topic='concerns';
  if(has(/\b(how much (would|could|do|will) (we|i) save|household|out of pocket|my savings|cash savings|family save)\b/))topic='savings';
  if(!has(/\b(rail|ferry|buses|fares|hickam|station)\b/)&&has(/\b(what is best|best (option|plan|approach|package)|should we build|make sense|where to start|start with|should we do this|which option)\b/))topic='choice';
  if(has(/\b(traffic|car trips|ridership|congestion)\b/)&&has(/\b(reduce\w*|remove\w*|improve\w*|save\w*|change\w*|how many|help|less|really|better|bad|impact)\b/)&&!has(/\b(free|growth|2050|local streets)\b/))topic='traffic';
  if(has(/\b(ferr(y|ies)|rail|trains?|skyline)\b/)&&has(/\b(cost|budget|capital|pay for|taxes|how much is|how much will)\b/)&&!has(/\b(tickets?|transfer\w*|fare\w*|ride|to take|per trip|cost me)\b/))topic='fund';
  if(has(/\b(how much .+ (ride|take)|price of a ride|cost me to ride)\b/))topic='fare';
  if(has(/\b(ferry fare\w*|ferry ticket\w*|ferry price\w*|premium|distance based|zones?|zone based|visitor prices?|resident discount)\b/))topic='policy';
  if(has(/\b(bus to rail|rail to bus|bus to train|train to bus|pay twice|free transfers?|transfers? (are |be )?free)\b/))topic='transfer';
  if(has(/\b(operating subsidy|subsidies|fare revenue|fare receipts|funding gap|price of rail)\b/))topic='fund';
  if(has(/\b(compare|versus|vs)\b/)&&has(/\bbus(es)?\b/)&&has(/\bfull\b/))topic='buses';
  if(!topic&&has(moreDetail)&&previous?.refs?.length)return result('detail',previous.refs.map(k=>sourcesText(k)).join(' '),previous.refs,r.prompts.slice(0,2));
  if(inScope(q)&&has(/\b(source\w*|citations?|evidence|where did .* come from|verify)\b/)){
   const refs=previous?.refs?.length?previous.refs:r.refs;
   return result('source',refs.map(k=>sourcesText(k)).join(' '),refs,['How does the model work?']);
  }
  if(!topic&&has(/\b(why not|why dont we|why cant we)\b/))topic=rules.find(([,pattern])=>has(pattern))?.[0];
  if(!topic&&has(/\b(object\w*|skeptic\w*|pushback|counterargument|why not|against|what could go wrong|risks?|disagree)\b/))topic='objection';
  else if(!topic&&has(/\b(recommend\w*|response|solution\w*|propos\w* instead|approach|what (would|should|can|do) (we|you) do|fix this|address this)\b/))topic='response';
  else if(!topic&&has(/\b(conditions?|stop work|before proceeding|change your mind|test this|guardrails?)\b/))topic='test';
  else if(!topic&&has(/\b(limits?|limitations?|unknowns?|missing|gaps?|dont know)\b/))topic='limit';
  else if(!topic&&has(/^(how much|who pays|what about the cost)$/))topic=previous&&['fare','student','transfer'].includes(previous.topic)?'fare':'fund';
  else if(!topic&&has(/\b(this trip|journey|time saved|how long|how fast|travel time|how do i get there|arrive|my trip)\b/)&&!has(/\b(construction|build|funding|jobs?)\b/))topic='route';
  else topic??=rules.find(([,pattern])=>has(pattern))?.[0];
 }
 if(!exact&&(!topic||!inScope(q))){
  if(!has(clarifyingTopics)||(!inScope(q)&&!has(/\b(oahu flow lab|town hall|transit|this (proposal|design|route))\b/)))return outside();
  return result('clarify',`Do you mean the comparison for ${r.name}, the impact across Oʻahu, or another question about the proposal?`,[],
    ['How does this compare with today?', 'What about islandwide traffic?',r.prompts[0]],'clarify');
 }
 const t=trip(market,design,way,market===r.market?s.late:0);
 const {title,x,q:v}=scenario(design),p=reference.pricing,a=IMPACT[s.alignment],alt=alignments[s.alignment];
 const say=(text,refs,follow=[])=>result(topic,text,refs,follow);
 const forTrip=r.lens==='trip'||!!endpoints.length||market!==r.market||!!followTrip||has(/\b(my (trip|commute)|journey|travel time)\b/);
 const withTrip=(text,refs,follow)=>({...say(text,refs,follow),context:{key:planKey(r,s),market,design,way,trip:true}});
 const position=(id)=>{const b=byId(id);return say(b.action+' '+b.objection,b.refs,b===r?['What would change your mind?']:[])};
 const onRoute=(id,key=design)=>routeText(trip(id,key));
 switch(topic){
 case 'comparison':{
  if(forTrip){
   const follow=t.a&&t.b?['Where does the time go?','What about islandwide traffic?']:['What are the limits?','What about islandwide traffic?'];
   return withTrip(tripComparison(r,t),['trip','simulation'],follow);
  }
  const refs={finance:['cases','pricing'],land:['growth','buildings','wet'],capacity:['growth','projection']};
  return say(residentComparison(r,{...s,design}),refs[r.lens],r.prompts.slice(0,2));
 }
 case 'breakdown':return withTrip(tripComparison(r,t,true),['trip','simulation'],['What about the return trip?','What if I miss the connection?']);
 case 'timecompare':return say('The sample compares service packages. A rider may use a mix of modes. '+routeText(trip(market,'full',way,s.late))+' '+routeText(trip(market,'buses',way,s.late)),['trip','cases','design']);
 case 'concerns':return say('The scenarios ask who loses a direct ride, misses a shift or cannot use a station. Others challenge rising rents, access to shops and farms, cultural impacts, habitat loss, staffing and who pays. '+r.name+' asks “'+r.question+'” The selection is fictional and has no ranking or vote count.',['outreach','plan',...r.refs],['What do you recommend?','Are these real resident comments?']);
 case 'choice':return say('Start with a limited bus trial and retain existing service for comparison. '+compare('buses','full')+' The cheaper option can still leave more riders without a path. Require rider checks, staff coverage and a plan for missed trips before expanding.',['cases','outreach','design'],['Will existing bus riders lose service?','How much would buses alone cost?']);
 case 'policy':return say('The reference case treats the proposed ferry like a covered HOLO ride. No ferry tariff is settled. In Fares & funding you can try a separate ferry ticket, an express rail premium, distance or zone charges, visitor pricing and resident discounts. Test how much of the ridership change survives when connections and capacity are held fixed.',['pricing','fares'],['Would free fares be worth it?']);
 case 'savings':{
  const h=household(design,data.markets.findIndex(m=>m.id===market),{policy:'holo'});
  if(!h.possible)return unknown('No complete sample round trip is available for this calculation.',['trip']);
  return say(`For ${h.market.from} ↔ ${h.market.to} under ${title}, 20 round trips cost one adult about ${money(h.costA)} driving and ${money(h.fare)} on HOLO. That’s ${money(Math.abs(h.cash))} ${h.cash>=0?'saved':'more'} per month before parking or time. Driving uses ${money(data.settings.perKm)} per km and no change in fixed car costs. The household calculator can change these inputs.`,['trip','pricing','model'],['Would free fares be worth it?']);
 }
 case 'farm':return say('The residential screen cannot measure agricultural takings, crop loss or farm vehicle access. '+byId('isaac').action+' '+byId('isaac').test,['plan','growth','buildings']);
 case 'family':return say('TheBus allows one child age five or younger to ride free with a fare-paying passenger. For one adult and one eligible youth each riding 20 round trips, current HOLO caps give a combined $135 for the month on separate cards. A school pass or a separate ferry charge changes the result.',['fares','pricing']);
 case 'living':return say('A lower transport bill helps only if the rider can keep their home and reach work. The model covers fares and variable driving costs. It cannot predict rent increases, wages, taxes or whether a household can give up a car.',['trip','housing','pricing'],['How much would I save?','What about rent increases?']);
 case 'response':return say(finding(r,s)+' '+r.action+' '+r.test,[...r.refs,...(r.lens==='trip'?['trip']:r.lens==='finance'?['cases']:['growth'])],['What could go wrong?','What are the limits?']);
 case 'objection':return say(r.objection+' '+r.limit,r.refs,['What would change your mind?']);
 case 'test':return say(r.test+' '+r.limit,r.refs,['What do you recommend?']);
 case 'limit':return say(r.limit+' '+summary(r,s),r.refs);
 case 'people':return say('All 16 people and their words are fictional. The prompts explore competing needs. They cannot show what a community supports. OahuMPO publishes actual outreach, including concerns about bus reliability and walking to school. Read that record separately from these scenarios.',['outreach','plan'],['Who gets to decide?']);
 case 'voice':return say('No vote here changes a route or grants approval. Your notes stay in your session. Bring options, including leaving service alone, to affected riders, neighbors, operators and cultural descendants before a preferred route is selected. Return a public record of what changed and why.',['plan','culture'],['Are these real resident comments?']);
 case 'route':return withTrip(routeText(t),['trip','simulation'],['What if I miss the connection?','How much would fares cost?']);
 case 'pickup':{
  const e=trip('kapolei-downtown',design,1,s.late);
  return say(!e.b?routeText(e):`Leaving downtown at 5:30 pm on ${options[design][0]} puts Mia in Kapolei around ${e.arrival}${e.added?' with '+e.added+' min of delay':''}. ${e.end>1080?'That misses 6 pm by '+(e.end-1080)+' minutes, even before getting to the pickup.':'That leaves '+(1080-e.end)+' minutes before six.'} Allow for the final walk, pickup and missed connections. Test an earlier departure before relying on it.`,['trip','simulation'],['What if I miss the connection?']);
 }
 case 'delay':return say((t.b?`${t.from} → ${t.to} on ${title} includes about ${num(t.b.wait)} minutes of average waiting. Adding ${t.added||15} minutes of disruption puts arrival around ${trip(market,design,way,t.added||15).arrival}. `:'There is no complete path for that package. ')+'This is a delay test. Actual missed departures require transfer times, a timetable and reliability records. Keep a fallback trip while testing timed connections.',['trip','simulation','outreach']);
 case 'late':return say('The case study tests 7:30 am outbound, 5:30 pm back and a separate 9:30 pm return for job access. It cannot confirm an early shift, an 11 pm trip or a weekend connection. Check first and last departures, guaranteed transfers and a paid fallback with shift workers before cutting any run.',['community','simulation','outreach']);
 case 'jobs':return say(accessText(r,design,r.id==='ana'||has(/\b(late|night)\b/))+' Check actual shift start and end times before counting a benefit.',['community','jobs'],['What is the last bus at night?']);
 case 'loss':return say(netText(design)+` Among travelers who could drive, ${x.slower} of 54 origin and destination pairs show longer total travel time. The loss measure uses overlapping service windows, without identifying individual riders.`,['cases','trip'],['How does retaining buses compare?']);
 case 'keep':return say(compare('retained','full')+' Keeping the routes still requires checking headways and late service.',['cases','design'],['Will existing bus riders lose service?']);
 case 'direct':return position('joel');
 case 'access':return say('A short walk on the map cannot establish wheelchair access. '+byId('sam').action+' '+byId('sam').test,['access','atlas','handivan'],['Would TheHandi-Van be cut?']);
 case 'van':return say('There is no modeled change to TheHandi-Van or estimate of savings from a cut. Retain the service. Test booking times and missed rides separately with users before claiming a benefit.',['handivan','access']);
 case 'kids':return position('tess');
 case 'crash':return say(`${title} estimates ${money(v.items.safety)} a year in net crash benefits using changes in vehicle miles, including extra bus mileage. That does not predict a crash count or prove any particular crossing is safe. Review sight lines, speeds and near misses at each stop.`,['cases','usd','outreach']);
 case 'park':return position('isaac');
 case 'drivers':return say(`Under ${title}, ${num(x.carTrips)} fewer car trips in the weekday sample yield ${money(v.items.delay)} in annual net delay benefits after added bus travel. This cannot predict a particular H-1 commute. Keep access for deliveries, caregivers and people who need to drive.`,['cases','model']);
 case 'traffic':return say(netText(design)+' A new transit trip does not always remove a car. This total cannot establish a specific reduction on H-1 or on neighborhood streets.',['cases','model'],['Will existing bus riders lose service?','What about drivers who cannot switch?']);
 case 'homes':case 'move':return say(landText(s.alignment)+' Verify surveyed boundaries, work sites and occupied units with owners and tenants before choosing a route.',['buildings','growth','housing'],['What about rent increases?','Does changing the alignment spare wetlands?']);
 case 'rent':return say('Flow Lab cannot predict rents or who would be forced to move. '+byId('leila').action+' '+byId('leila').test,['housing','buildings','growth'],['How many homes would be demolished?']);
 case 'culture':return say(byId('kai').action+' '+byId('kai').test+' Never post locations of sensitive sites here.',['culture','plan'],['Who gets to decide?']);
 case 'habitat':case 'wet':return say(`${alt} overlaps ${num(a.wet)} m of mapped wetlands or surface water and ${num(a.critical)} m of critical habitat in plan view. As drawn, the totals are ${num(IMPACT.original.wet)} m and ${num(IMPACT.original.critical)} m. These are line lengths, not disturbed acres. Underground segments still need portal, drainage, groundwater and spoil studies. Zero mapped overlap cannot prove zero harm.`,['wet','habitat','growth'],['What if we defer Windward rail?']);
 case 'phase':return say('Deferring Windward and the Hickam crossing together leaves '+num(IMPACT.phased.res)+' residential-parcel footprints within 10 m, '+num(IMPACT.phased.wet)+' m of wetland overlap and '+num(IMPACT.phased.critical)+' m of mapped critical habitat overlap. '+growthText('phased',s.year)+' The changes cannot be attributed to Windward alone.',['growth','habitat','buildings'],['What would Kāneʻohe riders lose?']);
 case 'coast':return position('ruth');
 case 'power':return say('There is no outage timetable or electrical resilience study. '+byId('ruth').action+' Check assisted evacuation and replacement service during a multi-hour outage.',['coast','design']);
 case 'shops':return say('No compensation is funded in this scenario. '+byId('bea').action+' An existing business promotion program is no guarantee of reimbursement.',['shops','cases'],['Does the ROI include business activity?']);
 case 'sales':return say('The social return excludes storefront sales, property appreciation and extra wages. Spending may move from another neighborhood. Adding it to travel savings could count the same gain twice. Measure lost deliveries and foot traffic during construction as well as long-run changes against comparable streets.',['cases','jobs','usd','shops']);
 case 'build':return say('There is no approved start date, build duration or opening year. The 30 years in the calculator describe an operating horizon. Compare work zones, utility moves, staging and business access before proposing a schedule.',['cases','shops','growth']);
 case 'staff':return position('luis');
 case 'peak':case 'growth':{
  const year=has(/\b2025\b/)?2025:topic==='growth'?2050:s.year, g=reference.travel[s.alignment][year];
  return say(growthText(s.alignment,year)+` With free fares at the default response, the highest load is ${percent(g.freePeak)} with ${num(g.freeDenied)} trips over capacity. Check vehicle supply and shift rosters too.`,['growth','projection','population'],['Can we staff these buses?']);
 }
 case 'free':return say(`For the 2025 full network as drawn, switching from HOLO to free fares at response 0.20 removes ${num(p.avoided)} more weekday car trips. Annual social benefit rises ${money(p.benefit)} before extra service. Operators lose ${money(p.need)} in annual sample receipts. Peak loading rises from ${percent(p.peak)} to ${percent(p.freePeak)}. With zero response there is no added traffic benefit. Fare payments change hands and don’t count as social gains.`,['pricing','cases'],['Which service fills up first?','Who would pay for this?']);
 case 'student':return say('Flow Lab assumes an active prepaid U-Pass adds $0 per covered boarding. School charges and reimbursement are unknown. A student without that pass needs the applicable card. For eligible youth, the model uses $1.50 per ride and a $45 monthly cap.',['fares','pricing'],['Do bus and rail transfers cost extra?']);
 case 'transfer':return say('On the same HOLO card, covered bus and Skyline boardings inside the two-hour window do not trigger a second base fare. A later boarding can start another fare until a cap applies. Cash and proposed separate ferry tickets do not get that assumption.',['fares','pricing'],['How much would fares cost?']);
 case 'fare':return say(fareText(t,q),['fares','pricing','trip'],['Do bus and rail transfers cost extra?','Would free fares be worth it?']);
 case 'buscost':return say(fiscalText('buses'),['cases','pricing'],['Compare bus improvements and full network']);
 case 'buses':return say(options.buses[1]+' '+compare('buses','full')+' Check the staffing and reliability trade-off before scaling up.',['cases','design'],['Can we staff these buses?','Can I keep a direct bus?']);
 case 'fund':{
  if(has(/\b(rail|train|skyline)\b/)&&!has(/\b(whole|full|windward|haleiwa|hickam|east west|network)\b/))return say('Individual construction and fleet estimates are '+['east','windward','north'].map(k=>options[k][0]+' '+money(scenario(k).q.capital)).join(', ')+'. These are standalone packages. Adding them can double-count shared infrastructure. '+fiscalText(design),['cases','model']);
  if(has(/\bferr(y|ies)\b/)&&!has(/\b(ewa|honolulu|hickam|full|whole)\b/))return say(compare('ewa','hickam')+' Construction and fleet costs are separate from annual operations.',['cases','pricing']);
  return say(fiscalText(design),['cases','pricing'],['What is the return on investment?','How much would buses alone cost?']);
 }
 case 'roi':return say(valueText(design)+' Time, driving costs, delays, safety and noise are included.',['cases','usd','model'],['Does the ROI include business activity?','Who would pay for this?']);
 case 'gate':return say('Public entry at Hickam and a rail transfer are unconfirmed. Harbor navigation and access past a gate are separate issues. The proposal is '+options.hickam[1]+' '+byId('ed').test,['navy','ferry','cases'],['How does the Honolulu ferry compare?']);
 case 'cancel':return say('Rough-water cancellations are missing from the base case. Keep a direct road alternative and test accessible boarding, refunds and missed connections during a shutdown. '+onRoute('ewa-downtown','buses'),['ferry','trip','design']);
 case 'ewa':return say(options.ewa[1]+` At 7:30 am, ʻEwa Beach to downtown takes ${num(trip('ewa-downtown','ewa').after)} min with that package, versus ${num(trip('ewa-downtown','hickam').after)} min in the Hickam package. The latter itinerary stays on ${trip('ewa-downtown','hickam').b.lines}. A shorter crossing need not shorten the entire commute. Port access and sailing reliability are unresolved.`,['trip','ferry','cases'],['What if the ferry is canceled?']);
 case 'kahuku':return say('There is no Kahuku rail extension in this proposal. The northern changes from Kahuku and Lāʻie emphasize express buses. '+onRoute('kahuku-downtown','buses')+' '+byId('hana').objection,['design','trip','outreach']);
 case 'closure':return say('The northern bus still depends on the coastal road. Flow Lab cannot route around a closure here. Plan accessible turnbacks, public alerts, timed connections on each open side and emergency transport with affected communities.',['design','plan']);
 case 'north':return say(options.north[1]+' '+onRoute('haleiwa-downtown','north')+' '+byId('isaac').limit,['design','trip','atlas']);
 case 'windward':return say(`For Kāneʻohe to downtown at 7:30 am, today’s trip takes ${num(trip('kaneohe-downtown').now)} min by transit. Windward rail alone takes ${num(trip('kaneohe-downtown','windward').after)} min and the bus improvements take ${num(trip('kaneohe-downtown','buses').after)} min. Deferring rail could leave those minutes on the table. These separate packages cannot isolate the effect of deferral.`,['trip','cases','growth']);
 case 'rail':return say(options.east[1]+' '+options.north[1]+' '+options.windward[1]+' The Designer tests service patterns. The Atlas shows concepts. Neither establishes a buildable alignment.',['design','atlas','growth']);
 case 'why':return say('The author grew up in Kapolei and later lived in Japan. This project tests whether residents could get around with fewer car trips. It does not solve housing costs.',['story','cases']);
 case 'how':return say('The case study compares eight packages against current service for 60,000 one-way weekday trips across 54 sample journeys. The route screen and future-demand tests are separate. This chat uses local text matching and model results. No generative AI or live service is connected. It has no live dispatch, polling or parcel feed.',['model','cases','growth']);
 default:return unknown();
 }
}
function sourcesText(k){return sources[k][0]+' — '+sources[k][2]}
