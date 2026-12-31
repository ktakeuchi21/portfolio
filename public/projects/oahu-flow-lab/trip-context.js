import {DAY_RATES} from './playback-clock.js?v=5.11.1';
// Only the shared map context belongs in links. Route edits remain in this tab.
const validDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+'T12:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === value;
};
export function serviceDay(date) {
  return ['sunday','weekday','weekday','weekday','weekday','weekday','saturday'][new Date(date+'T12:00:00Z').getUTCDay()] || 'weekday';
}
export function dateForDay(date,day) {
  if (serviceDay(date)===day) return date;
  const d=new Date('2026-12-07T12:00:00Z');
  d.setUTCDate(d.getUTCDate()+({saturday:5,sunday:6}[day] || 0));
  return d.toISOString().slice(0,10);
}
export function readTrip(search) {
  const q=new URLSearchParams(search);
  const time=q.get('time'), date=q.get('date'), corridor=q.get('corridor');
  const fromList=(name,allowed)=>allowed.includes(+q.get(name))?+q.get(name):null;
  return {
    time:time && Number.isFinite(+time) ? Math.max(0,Math.min(86399,Math.floor(+time))) : null,
    date:validDate(date)?date:null,
    corridor:['west','ewa','windward','central','coast','all'].includes(corridor)?corridor:null,
    weight:fromList('weight',[1,5,20,50]),
    rate:fromList('rate',DAY_RATES)
  };
}
export function tripURL(path,hash,settings) {
  const url=new URL(path,location.href);
  for(const [key,value] of Object.entries(readTrip(new URLSearchParams(settings)))) {
    if(value!=null)url.searchParams.set(key,value);
  }
  url.hash=hash;
  return url.href;
}
