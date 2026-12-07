import {STATION_LOCATIONS} from './station-locations.js?v=3.9.2';
import {DESIGN_PRESETS,DEFAULT_RAIL_CONFIG,VEHICLE_PRESETS,MODE_COST_DEFAULTS} from './rail-model.js?v=3.17.0';
import {IROQUOIS_TERMINAL,HICKAM_RAIL_STATION,MAKALAPA_INTERCHANGE,HICKAM_RAIL_LEGS} from './transit-connection.js?v=3.7.2';
import {EWA_FERRY_STATIONS,EWA_FERRY_LEGS,EWA_FERRY_BUS_STATIONS,EWA_FERRY_BUS_LEGS,HONOLULU_FERRY_BUS_STATIONS,HONOLULU_FERRY_BUS_LEGS} from './ewa-ferry.js?v=3.11.3';
import {NORTH_SHORE_EXPRESS_STATIONS,NORTH_SHORE_EXPRESS_LEGS,KOOLAULOA_EXPRESS_STATIONS,KOOLAULOA_EXPRESS_LEGS} from './north-express.js?v=3.12.1';

// User-proposed corridors. These are editable station concepts, not approved
// projects or engineered alignments. Shared IDs define planned interchanges.
export const LINE_CONFIG_KEYS=Object.freeze(['speedKmh','headwayMinutes','capacity','usableLoadFactor','dwellSeconds','accelerationMps2','serviceHours','terminalRecoveryMinutes','spareFleetFraction']);
export const reviewedStation=point=>({...point,...STATION_LOCATIONS[point.id]});
const station=(id,name,lat,lon)=>({id,name,lat,lon});
const south=DESIGN_PRESETS.find(p=>p.id==='southShore').stations;
const reference=DESIGN_PRESETS.find(p=>p.id==='skylineReference').stations;
const pearlHighlands=reference.find(s=>s.id==='sky10053');
const kalihi=south.find(s=>s.id==='sky10030');
const downtown=south.find(s=>s.id==='downtown');
const main=south.flatMap(s=>s.id==='sky10043'?[s,pearlHighlands]:s.id==='sky10055'?[s,MAKALAPA_INTERCHANGE]:[s]);
const defaultVehicle=VEHICLE_PRESETS.find(v=>v.id==='hitachi-honolulu');
const service=Object.fromEntries(LINE_CONFIG_KEYS.map(k=>[k,defaultVehicle.defaults[k]??DEFAULT_RAIL_CONFIG[k]]));
const line=(id,name,shortName,color,description,stations)=>({id,name,shortName,color,description,mode:'rail',enabled:true,vehicleId:defaultVehicle.id,config:{...service},stations:stations.map(s=>({...s}))});
const connection=(id,name,shortName,color,mode,description,stations,legPaths)=>{
  const vehicle=VEHICLE_PRESETS.find(v=>v.id===`concept-${mode}`);
  return {id,name,shortName,color,mode,description,enabled:true,vehicleId:vehicle.id,config:{...vehicle.defaults},costConfig:{...MODE_COST_DEFAULTS[mode]},stations:stations.map(s=>({...s})),...(legPaths?{legPaths}:{}),alignmentFactor:1};
};

export const PROPOSED_NETWORK=Object.freeze([
  line('eastWest','East–West','E','#7650a8',
    'One continuous Mākaha–Hawaiʻi Kai line via Waiʻanae, Māʻili, Nānākuli, Ko Olina, Kapolei, Pearl Highlands, the airport, town and UH Mānoa, then Kāhala and ʻĀina Haina. Trains continue through Kapolei without a transfer. The Mākaha terminal is near Farrington Highway / Moua Street.',
    // Mākaha location reference: TheBus GTFS stop 553, Farrington Hwy / Moua St.
    [station('makaha','Mākaha',21.468823,-158.215380),station('waianae','Waiʻanae',21.4470,-158.1840),station('maili','Māʻili',21.4210,-158.1760),station('nanakuli','Nānākuli',21.3900,-158.1540),station('kahe','Kahe',21.3540,-158.1290),station('koolina','Ko Olina',21.3370,-158.1240),...main,station('kaimuki','Kaimukī',21.2820,-157.7980),station('kahala','Kāhala',21.2777,-157.7850),station('ainahaina','ʻĀina Haina',21.2790,-157.7550),station('niu','Niu Valley',21.2800,-157.7350),station('hawaiikai','Hawaiʻi Kai',21.2830,-157.7110)]),
  line('northShore','Haleʻiwa–Pearl Highlands','N','#b46d13',
    'Haleʻiwa via Dole Plantation, Whitmore, Wahiawā, Mililani and Waipiʻo to a planned interchange at Pearl Highlands.',
    [station('haleiwa','Haleʻiwa',21.5920,-158.1030),station('dole-plantation','Dole Plantation',21.527126,-158.039146),station('whitmore','Whitmore',21.5145,-158.0275),station('wahiawa','Wahiawā',21.5010,-158.0270),station('mililani','Mililani',21.4520,-158.0160),station('waipio','Waipiʻo',21.4170,-158.0000),pearlHighlands]),
  line('windward','Town–Kalihi Valley–Kailua','K','#286ca5',
    'Downtown and Kalihi Transit Center connect through Kalihi Valley to Kāneʻohe and Kailua. The Koʻolau crossing needs a separate rail alignment from the existing road tunnels.',
    [downtown,kalihi,station('kalihivalley','Kalihi Valley',21.3486,-157.8638),station('upperkalihi','Upper Kalihi Valley',21.3670,-157.8490),station('kaneohe','Kāneʻohe',21.4020,-157.7990),station('kailua','Kailua',21.3940,-157.7430)]),
  connection('iroquoisFerry','Iroquois Point–Hickam ferry','F','#087e91','ferry',
    'Proposed passenger ferry across the Pearl Harbor entrance, connecting Iroquois Point with Hickam / Bishop Point. The Hickam transfer anchor is landside; berth and walking-link locations remain to be resolved. Public access and harbor operations require Navy coordination.',
    [IROQUOIS_TERMINAL,HICKAM_RAIL_STATION]),
  {...line('hickamRail','Makalapa–Hickam rail','H','#bc6033',
    'A short rail branch from Makalapa / Pearl Harbor–Hickam, the nearest East–West hub in this network, to the Hickam / Bishop Point ferry landing. Transfer to East–West at Makalapa and the Iroquois Point ferry at Hickam. Public access through the base requires Navy coordination.',
    [MAKALAPA_INTERCHANGE,HICKAM_RAIL_STATION]),legPaths:HICKAM_RAIL_LEGS},
  {...connection('ewaHonoluluFerry','ʻEwa–Honolulu express ferry','FX','#087fbd','ferry',
    'Proposed Iroquois Point–Aloha Tower passenger ferry serving the ʻEwa peninsula. The ocean sketch passes south of the airport reef runway and enters Honolulu Harbor south of Sand Island. Both landings need berth and marine-access arrangements. Aloha Tower has separate walking links to its bus curb and the proposed Downtown rail hub.',
    EWA_FERRY_STATIONS,EWA_FERRY_LEGS),vehicleId:'concept-express-ferry',config:{...VEHICLE_PRESETS.find(v=>v.id==='concept-express-ferry').defaults},costConfig:{...MODE_COST_DEFAULTS.ferry,trainCost:10000000}},
  {...connection('ewaFerryBus','ʻEwa ferry feeder','FE','#b77718','bus',
    'Proposed connecting bus from Hoʻopili rail through ʻEwa Gentry and ʻEwa Beach Transit Center to the Iroquois ferry transfer area. Existing Routes 41, 42, 47, E and 421 remain in service in the baseline. Route 421 currently has limited peak-direction service and does not reach the proposed landing. The feeder follows GTFS and mapped road corridors. Terminal approaches and access through Kapilina require review.',
    EWA_FERRY_BUS_STATIONS,EWA_FERRY_BUS_LEGS),config:{...VEHICLE_PRESETS.find(v=>v.id==='concept-bus').defaults,headwayMinutes:10,serviceHours:18}},
  {...connection('honoluluFerryBus','Honolulu ferry connector','FH','#ca8b20','bus',
    'Proposed Aloha Tower–Downtown–Kakaʻako–Ala Moana–Waikīkī bus connection, supplementing existing buses. The ferry dock and bus curb are separate stops linked by a modeled walk. Transfers to East–West and Windward trains use the proposed Downtown hub; Downtown/Kuloloia rail is not operational today. Existing Route W and waterfront Routes 60, 65 and 67 remain available in the baseline.',
    HONOLULU_FERRY_BUS_STATIONS,HONOLULU_FERRY_BUS_LEGS),config:{...VEHICLE_PRESETS.find(v=>v.id==='concept-bus').defaults,headwayMinutes:10,serviceHours:18}},
  {...connection('northShoreExpress','North Shore–Town express','NX','#21827d','bus',
    'Proposed direct bus from Kahuku through Sunset Beach, Pūpūkea, Waimea, Haleʻiwa and Wahiawā, then H-2/H-1 with a Pearl Highlands connection, Downtown and Ala Moana. Stay aboard to town or transfer to the proposed rail network at shared hubs. Limited stops and 20-minute service over an 18-hour day can be adjusted. The 45 km/h cruise setting does not provide priority lanes or exemption from road congestion. Existing Routes 52, 60 and 88A remain unchanged; this adds bus service without new northern rail infrastructure.',
    NORTH_SHORE_EXPRESS_STATIONS,NORTH_SHORE_EXPRESS_LEGS),vehicleId:'concept-express-bus',config:{...VEHICLE_PRESETS.find(v=>v.id==='concept-express-bus').defaults}},
  {...connection('koolauloaExpress','Koʻolauloa–Town express','KX','#4c71a4','bus',
    'Proposed direct bus from Kahuku through Lāʻie, Hauʻula, Kaʻaʻawa and Kahaluʻu to Kāneʻohe, then Likelike Highway to Downtown and Ala Moana. Rail transfers at Kāneʻohe and Downtown are optional; riders can remain on the bus. Coastal and town geometry follows Route 60/88A reference corridors, with limited community stops. Service defaults to a 20-minute interval, an 18-hour day and a 40 km/h cruise setting. Existing local buses and Route 88A are preserved, with no new northern rail infrastructure.',
    KOOLAULOA_EXPRESS_STATIONS,KOOLAULOA_EXPRESS_LEGS),vehicleId:'concept-express-bus',config:{...VEHICLE_PRESETS.find(v=>v.id==='concept-express-bus').defaults,speedKmh:40}},
].map(line=>({...line,stations:line.stations.map(reviewedStation),...(line.legPaths?{legPaths:line.legPaths.map(leg=>leg.map(reviewedStation))}:{})})));

export const NETWORK_SOURCES=Object.freeze([
  {label:'HART · Skyline four-car trains, up to 800 passengers',url:'https://honolulutransit.org/the-honolulu-rail-systems-20th-train-delivered-20240424/'},
  {label:'Hitachi · Honolulu train specifications, 78.2 m',url:'https://www.hitachirail.com/products-and-solutions/rolling-stock/driverless-trains/honolulu/'},
  {label:'DTS · Rail safety plan, four-car station and train configuration (§4.2.2–4.2.3)',url:'https://hnldoc.ehawaii.gov/hnldoc/document-download?id=21184'},
  {label:'Station atlas · aerials, station locations and 3D views',url:'stations.html',note:'35 rail stations reviewed October 11, 2026.'},
  {label:'TheBus GTFS · Mākaha location reference at Farrington Highway / Moua Street (stop 553)',url:'https://www.thebus.org/transitdata/production/google_transit.zip',note:'October 10, 2026 stop coordinates locate the proposed rail terminal.'},
  {label:'TheBus GTFS · Dole Plantation location reference at Kamehameha Highway (stop 2188)',url:'https://www.thebus.org/transitdata/production/google_transit.zip',note:'October 10, 2026 coordinates locate the proposed station near the plantation entrance.'},
  {label:'Dole Plantation · address and directions',url:'https://www.doleplantation.com/contact/'},
  {label:'TheBus 51/52 · reference corridor through Haleʻiwa, Wahiawā, Mililani and Pearl Highlands',url:'https://www.thebus.org/route/Timetables/Rt51-52.pdf'},
  {label:'HDOT · Kalihi Valley / Likelike reference geography',url:'https://hidot.hawaii.gov/highways/files/2023/10/1_HDOT-Oahu-TS-Inventory.pdf'},
  {label:'TheBus · Route 331 Hickam–Makalapa geography reference',url:'https://www.thebus.org/Route/RouteDescription/RT331%202026-07-06.htm',note:'Reference corridor between Hickam and Makalapa.'},
  {label:'NOAA · Bishop Point waterfront geography',url:'https://tidesandcurrents.noaa.gov/benchmarks/1612366.html'},
  {label:'National Park Service · Pearl Harbor controlled-water access',url:'https://www.nps.gov/perl/learn/management/perl-superintendent-s-compendium-2025.htm'},
  {label:'Honolulu · ʻEwa Development Plan, §4.1.4.3 commuter ferry',url:'https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-25776',note:'Records the former Kalaeloa–Aloha Tower service and the potential for an ʻEwa Beach terminus.'},
  {label:'TheBus · Route 421 Kapilina timetable',url:'https://www.thebus.org/route/Timetables/Rt421.pdf',note:'Current sparse peak-direction service connects Iroquois Drive/Gannett Avenue and ʻEwa Beach Transit Center. The frequent ferry feeder shown here is a new scenario.'},
  {label:'TheBus · current route and timetable directory',url:'https://www.thebus.org/Route/Routes.asp?l=eng',note:'References Routes 41, 42, 47, E and 421 at ʻEwa Beach, and W/60/65/67 around Aloha Tower. Existing services are preserved.'},
  {label:'HART · Kuloloia / Downtown station',url:'https://honolulutransit.org/kuloloia/',note:'Planned Nimitz Highway/Bishop Street rail connection serving Aloha Tower. Not operational today; the designer models a future interchange.'},
  {label:'HART · operational and planned rail stations',url:'https://honolulutransit.org/route-map/',note:'The operational system currently ends at Kahauiki / Kalihi Transit Center.'},
  {label:'NOAA · harbor approach observation locations',url:'https://tidesandcurrents.noaa.gov/ioos-dif-sos/ClientGetter?p=5',note:'Pearl Harbor and Honolulu Harbor approach coordinates inform the route geometry.'},
  {label:'US Army Corps of Engineers · Honolulu Harbor',url:'https://www.poh.usace.army.mil/Missions/Civil-Works/Civil-Works-Projects/Honolulu-Harbor/',note:'Fort Armstrong entrance-channel geography.'},
  {label:'TheBus · Route 60 Honolulu–Kāneʻohe–Haleʻiwa timetable',url:'https://www.thebus.org/route/Timetables/Rt60.pdf',note:'Existing coastal service. NX/KX use selected community stops and retain Route 60.'},
  {label:'TheBus · Routes 51/52 routing description',url:'https://www.thebus.org/route/RouteDescription/RT51-52%202026-03-01%20v2.htm',note:'References the Haleʻiwa–Wahiawā corridor, Pearl Highlands access and existing H-2/H-1 bus routing. The proposed NX itinerary is a new combination of these corridors.'},
  {label:'TheBus · Route 88A North Shore Express timetable',url:'https://www.thebus.org/Route/Timetables/Rt88Afor%2052%2660cover.pdf',note:'Existing limited weekday/state-holiday trips link the North Shore and Honolulu via Kahekili/Likelike.'},
  {label:'TheBus GTFS · northern bus geometry and pickup locations',url:'https://www.thebus.org/transitdata/production/google_transit.zip',note:'October 10, 2026 snapshot of Routes 52, 60 and 88A. Added express routes use clipped road shapes and shared-hub approaches.'},
  {label:'Honolulu HOLIS · road inventory',url:'https://gis.hicentral.com/',note:'Mapped road geometry informs NX coastal and freeway segments.'},
]);
