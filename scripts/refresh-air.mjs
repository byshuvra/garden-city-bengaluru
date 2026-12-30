/* Server-only. Never include an API key in an output file or log. */
import fs from 'node:fs/promises';
import path from 'node:path';
const site=path.resolve('public'),target=path.join(site,'air-data.json');
const key=(process.env.OPENAQ_API_KEY||'').trim();
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const currentDate=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).reduce((o,x)=>(o[x.type]=x.value,o),{});
const current=()=>{const n=currentDate();return +n.year*12+(+n.month-1)};
const index=x=>x.y*12+months.indexOf(x.m);
const month=i=>({m:months[i%12],y:Math.floor(i/12)});
const valid=x=>x&&months.includes(x.m)&&Number.isInteger(x.y)&&x.y>=2000&&index(x)<=current()&&Number.isFinite(x.v)&&x.v>=0&&Number.isInteger(x.n)&&x.n>=3;
const median=a=>{a.sort((a,b)=>a-b);let m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2};
async function req(url){
 const r=await fetch('https://api.openaq.org/v3'+url,{headers:{'X-API-Key':key},signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw new Error('OpenAQ HTTP '+r.status);
 const j=await r.json();if(!Array.isArray(j.results))throw new Error('Invalid response');return j.results;
}
async function main(){
 if(!key){console.log('OpenAQ secret missing; preserving published archive.');return}
 const old=JSON.parse(await fs.readFile(target,'utf8'));const prior=new Map((old.months||[]).filter(valid).map(x=>[index(x),x]));
 const loc=await req('/locations?coordinates=12.9716%2C77.5946&radius=25000&parameters_id=2&limit=100');
 const sensors=[...new Map(loc.filter(l=>l.isMonitor===true&&!l.isMobile&&Array.isArray(l.sensors)).map(l=>[l.id,l])).values()]
  .map(l=>({location:l.id,name:l.name,provider:l.provider?.name??'OpenAQ provider',sensor:l.sensors.find(s=>s.parameter?.id===2||s.parameter?.name==='pm25')?.id}))
  .filter(l=>Number.isInteger(l.sensor)).sort((a,b)=>a.location-b.location).slice(0,21);
 console.log('Reference monitors available:',sensors.length);
 if(sensors.length<3)throw new Error('Insufficient reference stations');
 const start=month(current()-11),today=currentDate(),from=start.y+'-'+String(months.indexOf(start.m)+1).padStart(2,'0')+'-01',to=today.year+'-'+today.month+'-'+today.day;
 const bins=new Map();let success=0;
 for(let i=0;i<sensors.length;i+=4){
  const batch=await Promise.allSettled(sensors.slice(i,i+4).map(async l=>({l,rows:await req('/sensors/'+l.sensor+'/days/monthly?date_from='+from+'&date_to='+to+'&limit=50')})));
  for(const item of batch)if(item.status==='fulfilled'){
   success++;for(const row of item.value.rows){
    const date=row.period?.datetimeFrom?.local||row.period?.datetimeFrom?.utc;
    const mo=typeof date==='string'&&date.match(/^(\d{4})-(\d{2})/);
    const unit=String(row.parameter?.units||'').replace(/μ/g,'µ').replace(/³/g,'3').replace(/ /g,'').toLowerCase();
    const days=row.coverage?.observedCount;
    if(!mo||!Number.isFinite(row.value)||row.value<0||!Number.isInteger(days)||days<15||!['µg/m3','ug/m3'].includes(unit))continue;
    const ix=+mo[1]*12+(+mo[2]-1);if(ix<current()-11||ix>current())continue;
    if(!bins.has(ix))bins.set(ix,new Map());bins.get(ix).set(item.value.l.location,{v:row.value,station:item.value.l.location,provider:item.value.l.provider,days});
   }
  }
 }
 const rows=[...bins.entries()].filter(([ix,b])=>b.size>=3).map(([ix,b])=>{
  const stations=[...b.values()].sort((a,b)=>a.station-b.station);
  return {...month(ix),v:Math.round(median(stations.map(x=>x.v))*10)/10,n:stations.length,archive:false,stations:stations.map(x=>({id:x.station,provider:x.provider,reportedDays:x.days}))}
 });
 console.log('Stations retrieved:',success,'qualifying months:',rows.length);
 if(success<3||!rows.length)throw new Error('No qualifying observations; preserving prior readings');
 rows.forEach(x=>prior.set(index(x),x));
 const combined=[...prior.values()].filter(valid).sort((a,b)=>index(a)-index(b)).slice(-36);
 const changed=JSON.stringify(combined)!==JSON.stringify(old.months||[]);
 if(!changed){console.log('No changed qualifying readings; archive unchanged.');return}
 await fs.writeFile(target,JSON.stringify({schema:1,updatedAt:new Date().toISOString(),months:combined,source:'OpenAQ',method:'Median across distinct reference-monitor monthly means. At least 15 reported days and at least 3 stations; current month may be partial.',area:'25km around Bengaluru (12.9716, 77.5946)'},null,2)+'\n');
 console.log('Wrote verified public month aggregates; no credentials included.');
}
main().catch(e=>{console.error('Refresh unavailable: '+e.message+'. Keeping previous data.');process.exitCode=2});
