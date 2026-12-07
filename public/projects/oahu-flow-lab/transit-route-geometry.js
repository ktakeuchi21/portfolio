// Optional route geometry for concept services. Preserve road-following paths
// only while their endpoints still match the editable stops.
const valid = point => point && Number.isFinite(point.lat) && Number.isFinite(point.lon);
const matches = (a,b) => valid(a) && valid(b) && Math.abs(a.lat-b.lat)<1e-6 && Math.abs(a.lon-b.lon)<1e-6;
export function lineLegPaths(line){
  return (line.stations||[]).slice(1).map((to,index)=>{
    const from=line.stations[index],path=line.legPaths?.[index];
    return Array.isArray(path)&&path.length>=2&&path.every(valid)&&matches(path[0],from)&&matches(path.at(-1),to)?path:[from,to];
  });
}
export function pointDistanceKm(a,b){
  const radians=Math.PI/180,lat=(b.lat-a.lat)*radians,lon=(b.lon-a.lon)*radians;
  const h=Math.sin(lat/2)**2+Math.cos(a.lat*radians)*Math.cos(b.lat*radians)*Math.sin(lon/2)**2;
  return 12742.0176*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)));
}
export function pathLengthKm(points){return points.slice(1).reduce((sum,point,index)=>sum+pointDistanceKm(points[index],point),0);}
export function preparePath(points){
  const distances=[0];for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+pointDistanceKm(points[i-1],points[i]));
  return {points,distances,length:distances.at(-1)};
}
export function pointAlongPath(path,fraction){
  const target=Math.max(0,Math.min(1,fraction))*path.length;
  let i=1;while(i<path.distances.length-1&&path.distances[i]<target)i++;
  const a=path.points[i-1],b=path.points[i],span=path.distances[i]-path.distances[i-1],t=span?(target-path.distances[i-1])/span:0;
  return {lat:a.lat+(b.lat-a.lat)*t,lon:a.lon+(b.lon-a.lon)*t};
}
