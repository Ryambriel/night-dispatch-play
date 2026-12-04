'use strict';
/* The depot runs in fixed quarter-second beats, independent of the renderer. */
(function(root){
  const DT=.25, VERSION=1, OFFLINE_CAP=60*30, MAX_QUEUE=14, MAX_INBOUND=20;
  const SHIFTS=[
    {name:'Open the depot',copy:'Send 14 parcels and use both docks.',quota:14,rate:.95,bonus:14,useBoth:true},
    {name:'Rain rush',copy:'A bigger delivery just arrived. Send 42 parcels.',quota:42,rate:1.55,bonus:25},
    {name:'Last truck out',copy:'Send 96 parcels, with at least 20 from each dock. Buy any maintenance upgrade.',quota:96,dockMin:20,rate:2.05,bonus:42,upgrade:true},
    {name:'Late shift',copy:'The depot can run on its own. Send 80 parcels for a bonus.',quota:80,rate:2.50,bonus:55}
  ];
  const UPGRADES={
    crew:{name:'Dock crew',description:'Load parcels onto both trucks faster.',costs:[26,65,120]},
    rollers:{name:'New rollers',description:'Put waiting parcels onto the belts faster.',costs:[34,70,128]},
    trucks:{name:'Bigger trucks',description:'Raise both docks’ shipping capacity.',costs:[44,86,148]}
  };
  function fresh(now=Date.now()){
    return {version:VERSION,cash:0,total:0,dockTotal:[0,0],q:[8,0],inbound:3,route:'north',alt:0,
      upgrades:{crew:0,rollers:0,trucks:0},tick:0,arrive:0,feed:0,dispatch:[0,0],shift:0,shiftStart:0,shiftDock:[0,0],cycles:0,
      won:false,last:now,mutation:0,lastEvent:'',lastEarned:0};
  }
  function finite(v,min,max,fallback=0){return Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback}
  function restore(raw,now=Date.now()){
    const d=fresh(now);
    if(!raw||raw.version!==VERSION)return d;
    for(const [k,max] of Object.entries({cash:1e12,total:1e10,inbound:MAX_INBOUND,tick:1e12,arrive:1,feed:1,
      shift:SHIFTS.length-1,shiftStart:1e10,cycles:1e6,mutation:1e10,lastEarned:250})){
      d[k]=finite(raw[k],0,max,d[k]);
    }
    for(const k of ['shift','cycles','inbound','tick'])d[k]=Math.floor(d[k]);
    for(const [k,max] of Object.entries({q:MAX_QUEUE,dockTotal:1e10,shiftDock:1e10,dispatch:1})){
      if(Array.isArray(raw[k])&&raw[k].length===2)d[k]=raw[k].map(v=>k==='dispatch'?finite(v,0,max):Math.floor(finite(v,0,max)));
    }
    d.alt=raw.alt===1?1:0; d.won=Boolean(raw.won);
    d.last=finite(raw.last,0,now,now);
    d.route=['north','split','river'].includes(raw.route)?raw.route:d.route;
    for(const k of Object.keys(UPGRADES))d.upgrades[k]=Math.floor(finite(raw.upgrades?.[k],0,UPGRADES[k].costs.length));
    return d;
  }
  function lanes(s){
    const crew=s.upgrades.crew,trucks=s.upgrades.trucks,rollers=s.upgrades.rollers;
    return {
      demand:SHIFTS[s.shift].rate+(s.cycles>0?Math.min(.65,s.cycles*.12):0),
      belt:1.43+rollers*.47,
      load:[.57+crew*.29,.70+crew*.36],
      ship:[.97+trucks*.54,1.07+trucks*.56]
    };
  }
  function shipping(s){
    const rates=lanes(s);
    return rates.load.map((v,i)=>Math.min(v,rates.ship[i]));
  }
  function nextShift(s){
    const c=SHIFTS[s.shift], progress=s.total-s.shiftStart;
    if(progress<c.quota||(c.useBoth&&s.dockTotal.some(x=>x===0))||(c.upgrade&&!Object.values(s.upgrades).some(Boolean))||(c.dockMin&&s.dockTotal.some((n,i)=>n-s.shiftDock[i]<c.dockMin)))return;
    s.cash+=c.bonus;
    s.lastEarned=c.bonus;
    s.lastEvent=c.name;
    s.shiftStart=s.total;s.shiftDock=[...s.dockTotal];
    if(s.shift===2)s.won=true;
    if(s.shift===SHIFTS.length-1)s.cycles++;
    else s.shift++;
    s.mutation++;
  }
  function setRoute(s,route){
    if(!['north','split','river'].includes(route)||s.route===route)return false;
    s.route=route;s.mutation++;return true;
  }
  function cost(s,id){return UPGRADES[id]?.costs[s.upgrades[id]]??null}
  function buy(s,id){
    const price=cost(s,id);
    if(price===null||s.cash<price)return false;
    s.cash-=price;s.upgrades[id]++;s.mutation++;nextShift(s);return true;
  }
  function step(s){
    s.tick++;
    const rates=lanes(s);
    s.arrive+=rates.demand*DT;
    while(s.arrive>=1){
      if(s.inbound===MAX_INBOUND){s.arrive=1;break;}
      s.arrive--;s.inbound++;
    }
    s.feed=Math.min(s.inbound>0?1.8:1,s.feed+rates.belt*DT);
    while(s.feed>=1&&s.inbound>0){
      let i=s.route==='north'?0:s.route==='river'?1:s.alt;
      if(s.route==='split'&&(s.q[i]>=MAX_QUEUE||s.q[1-i]+3<s.q[i]))i=1-i;
      if(s.q[i]>=MAX_QUEUE){s.feed=1;break;}
      s.q[i]++;s.inbound--;s.feed--;
      if(s.route==='split')s.alt=1-i;
    }
    for(let i=0;i<2;i++){
      s.dispatch[i]=Math.min(s.q[i]===0?1:2,s.dispatch[i]+Math.min(rates.load[i],rates.ship[i])*DT);
      while(s.dispatch[i]>=1&&s.q[i]>0){
        s.dispatch[i]--;s.q[i]--;s.dockTotal[i]++;s.total++;s.cash+=2;
      }
    }
    nextShift(s);
  }
  function advance(s,seconds){
    const count=Math.floor(finite(seconds,0,OFFLINE_CAP)/DT);
    for(let i=0;i<count;i++)step(s);
    return count;
  }
  function resume(raw,now=Date.now()){
    const s=restore(raw,now), elapsed=Math.min(OFFLINE_CAP,Math.floor((now-s.last)/1000));
    const before={cash:s.cash,total:s.total};
    if(elapsed>=15)advance(s,elapsed);
    s.last=now;
    return {state:s,gain:s.cash-before.cash,delivered:s.total-before.total,elapsed:elapsed>=15?elapsed:0,limited:now-(raw?.last??now)>OFFLINE_CAP*1000};
  }
  function diagnose(s){
    const r=lanes(s), active=s.route==='split'?[0,1]:s.route==='north'?[0]:[1], capacity=active.reduce((n,i)=>n+Math.min(r.load[i],r.ship[i]),0);
    if(s.route!=='split'&&(s.q[active[0]]>=5||s.inbound>=4)&&r.demand>capacity+.08)return {id:'route',title:'One dock is doing all the work.',tip:'Split the load to send new parcels to both trucks.'};
    if(r.belt<Math.min(r.demand,capacity)-.06)return {id:'rollers',title:'Parcels are waiting at intake.',tip:'New rollers speed up the belts.'};
    if(capacity<Math.min(r.demand,r.belt)-.09){
      const loading=active.some(i=>r.load[i]<r.ship[i]-.04);
      return loading?{id:'crew',title:'The docks are backing up.',tip:'Hire more dock crew to load parcels faster.'}:{id:'trucks',title:'Truck space is limiting dispatch.',tip:'Bigger trucks can carry more parcels each minute.'};
    }
    return {id:'steady',title:'The line is flowing.',tip:'The depot earns automatically while you watch or step away.'};
  }
  const API={DT,VERSION,OFFLINE_CAP,MAX_QUEUE,MAX_INBOUND,SHIFTS,UPGRADES,fresh,restore,lanes,shipping,setRoute,cost,buy,step,advance,resume,diagnose};
  if(typeof module==='object'&&module.exports)module.exports=API;else root.DepotSim=API;
})(globalThis);
