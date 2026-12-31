import {residents} from './town-residents.js?v=5.7.0';

const palette=[
 ['f5cf9d','b66b43','302521','117a76'],['bfd5c9','995d3f','2c2425','3b6185'],['d4cced','edb477','40332b','784867'],
 ['acd9df','cd8860','3b2a27','ca623c'],['f1dbac','ab6942','372824','386957'],['bfdadc','efbd85','30323b','53668c'],
 ['f4cdbc','c9855a','45291e','853948'],['d1dbbd','875339','342621','4d6640'],['eeeecc','edb382','57392b','b65240'],
 ['c7d4ef','a0613d','2c2626','0f6875'],['bbded1','edb38a','302624','605397'],['f1cc9d','b67950','4c4242','216a80'],
 ['f7d9c0','e9ae79','352d27','99586b'],['cfddd3','c28256','eae5d7','38648c'],['d2d1be','a96942','2e2222','ae4b26'],['dacaeb','d39566','342728','3f6268']
];
export function portrait(r){
 const i=residents.findIndex(person=>person.id===r.id),[bg,skin,hair,shirt]=palette[i].map(h=>'#'+h);
 const long=[0,2,6,9,10,12,15].includes(i),bun=[0,8,12].includes(i),spec=[2,5,8,10,13].includes(i);
 const style=[
  'M16 30Q14 11 31 12Q48 12 48 30Q36 28 28 19Q24 26 16 30',
  'M16 27Q15 10 31 12C40 7 51 16 48 30L43 23Q36 26 22 22L17 30',
  'M16 30C11 9 32 7 39 13Q54 18 47 32L43 19Q32 28 16 28',
  'M16 30Q12 11 32 11Q51 10 48 31L42 21Q32 16 21 22L17 31'
 ][i%4];
 return `<svg class="th-portrait" viewBox="0 0 64 64" aria-hidden="true">
 <rect width="64" height="64" fill="${bg}"/><g fill="${hair}">${bun?'<circle cx="40" cy="12" r="10"/>':''}
 ${long?'<path d="M15 31Q11 9 32 11Q50 10 49 32L53 56H10Z"/>':''}</g>
 <path fill="${shirt}" d="M4 68Q5 50 27 48H37Q59 50 60 68"/><g fill="${skin}">
 <path d="M26 41H38V50Q32 57 26 50Z"/><ellipse cx="32" cy="31" rx="15" ry="18"/>
 <circle cx="17" cy="33" r="3"/><circle cx="47" cy="33" r="3"/></g>
 <path d="${style}" fill="${hair}"/>
 <g stroke="#342922" fill="none" stroke-linecap="round"><path d="M22 29l5 -1m10 0 5 1" stroke-width="1.4"/>
 <path stroke-width="2.7" d="M25 33v.4M39 33v.4"/><path d="M32 34l-1 3h2" opacity=".4"/>
 <path d="${[1,3,4,7,11].includes(i)?'M29 41Q32 40 35 41':'M28 40Q32 43 36 40'}" stroke-width="1.4"/>
 ${spec?'<g stroke-width="1.55"><circle cx="25" cy="33" r="5.3"/><circle cx="39" cy="33" r="5.3"/><path d="M30 33h4"/></g>':''}</g>
 ${[1,7,11].includes(i)?`<path fill="${hair}" d="M18 34Q23 45 27 42Q32 45 37 42Q41 44 46 34Q45 50 32 50Q20 50 18 34" opacity=".8"/>`:''}
 <path d="M22 51Q32 60 42 51" stroke="#fff" stroke-width="2.4" opacity=".7" fill="none"/></svg>`;
}
