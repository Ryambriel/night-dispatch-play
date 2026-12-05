'use strict';
/* The depot runs in fixed quarter-second beats, independent of the renderer. */
(function(root){
  const DT=.25, VERSION=2, OFFLINE_CAP=60*30, MAX_QUEUE=14, MAX_INBOUND=20;
  const SHIFTS=[
    {name:'Open the depot',copy:'Send 14 parcels, including at least one to each dock.',quota:14,rate:.95,bonus:14,useBoth:true},
    {name:'Rain rush',copy:'A bigger delivery just arrived. Send 42 parcels.',quota:42,rate:1.55,bonus:25},
    {name:'Last truck out',copy:'Send 96 parcels, with at least 20 from each dock. Buy any maintenance upgrade.',quota:96,dockMin:20,rate:2.05,bonus:42,upgrade:true},
    {name:'Late shift',copy:'The depot can run on its own. Send 80 parcels for a bonus.',quota:80,rate:2.50,bonus:55}
  ];
  const UPGRADES={
    crew:{name:'Dock crew',description:'Load parcels onto both trucks faster.',costs:[26,65,120]},
    rollers:{name:'New rollers',description:'Put waiting parcels onto the belts faster.',costs:[34,70,128]},
    trucks:{name:'Bigger trucks',description:'Raise both docks’ shipping capacity.',costs:[44,86,148]}
  };
  const FLEET={
    motor:{name:'Intake motor',description:'Feed both belts faster. Keeps on every line.',costs:[48,105],levelTwoDistrict:2},
    radio:{name:'Fleet radio',description:'Load the relief truck faster. Keeps on every line.',costs:[58,130],levelTwoDistrict:3}
  };
  const PARTS={...UPGRADES,...FLEET};
  function hasRelief(s){return s.won&&(s.district>=2||(s.district===1&&s.localOrders>=2));}
  function fresh(now=Date.now()){
    return {version:VERSION,cash:0,total:0,dockTotal:[0,0],q:[8,0],inbound:3,route:'north',alt:0,
      upgrades:{crew:0,rollers:0,trucks:0},fleet:{motor:0,radio:0},reliefBeat:0,reliefLoad:0,tick:0,arrive:0,feed:0,dispatch:[0,0],shift:0,shiftStart:0,shiftDock:[0,0],cycles:0,
      district:0,localOrders:0,foundryJob:false,won:false,last:now,mutation:0,lastEvent:'',lastEarned:0};
  }
  function finite(v,min,max,fallback=0){return Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback}
  function restore(raw,now=Date.now()){
    const d=fresh(now);
    if(!raw||![1,VERSION].includes(raw.version))return d;
    for(const [k,max] of Object.entries({district:1e6,localOrders:1e12,cash:Number.MAX_SAFE_INTEGER,total:Number.MAX_SAFE_INTEGER,inbound:MAX_INBOUND,tick:1e12,arrive:1,feed:1,reliefBeat:1,reliefLoad:Number.MAX_SAFE_INTEGER,
      shift:SHIFTS.length-1,shiftStart:1e10,cycles:1e6,mutation:1e10,lastEarned:Number.MAX_SAFE_INTEGER})){
      d[k]=finite(raw[k],0,max,d[k]);
    }
    for(const k of ['shift','cycles','district','localOrders','inbound','tick'])d[k]=Math.floor(d[k]);
    for(const [k,max] of Object.entries({q:MAX_QUEUE,dockTotal:1e10,shiftDock:1e10,dispatch:1})){
      if(Array.isArray(raw[k])&&raw[k].length===2)d[k]=raw[k].map(v=>k==='dispatch'?finite(v,0,max):Math.floor(finite(v,0,max)));
    }
    if(raw.version===1)d.localOrders=d.cycles;
    // Never replace a waybill already in progress on a pre-commission save.
    d.foundryJob=raw.foundryJob===true&&d.district===1&&d.localOrders===0&&d.shift===3;
    d.alt=raw.alt===1?1:0; d.won=Boolean(raw.won);
    d.last=finite(raw.last,0,now,now);
    d.route=['north','split','river'].includes(raw.route)?raw.route:d.route;
    if(raw.route==='foreman'&&hasForeman(d))d.route='foreman';
    for(const k of Object.keys(UPGRADES))d.upgrades[k]=Math.floor(finite(raw.upgrades?.[k],0,UPGRADES[k].costs.length));
    if(hasRelief(d))for(const k of Object.keys(FLEET))d.fleet[k]=Math.floor(finite(raw.fleet?.[k],0,FLEET[k].costs.length));
    else{d.reliefBeat=0;d.reliefLoad=0;}
    return d;
  }
  const LINES=['Canal Road','Cinder Vale','Orchard Row','Harbour End','Old Foundry','Lantern Hill','Juniper Yard','Paper Mill'];
  const FREIGHT=[
    {name:'Morning edition',goods:'newspapers',quota:64,dockMin:12,rate:2.65,bonus:30},
    {name:'Glasshouse pickup',goods:'flower crates',quota:78,dockMin:18,rate:2.95,bonus:40},
    {name:'Last collection',goods:'letter sacks',quota:54,dockMin:10,rate:2.35,bonus:27},
    {name:'Machine shop',goods:'spare parts',quota:88,dockMin:16,rate:3.05,bonus:46}
  ];
  // Two, six, twelve, twenty... Fare growth is unbounded without exponential overflow.
  function fare(s){return (s.district+1)*(s.district+2);}
  function lineName(d){return LINES[d%LINES.length];}
  function contract(s){
    if(s.shift<3)return SHIFTS[s.shift];
    if(s.foundryJob)return {name:'Foundry pairs',goods:'iron castings',quota:78,dockMin:18,rate:2.95,bonus:40*fare(s),pairGoal:32,pairBonus:12*fare(s),copy:'Ship 78 iron castings. Each dock needs at least 18.'};
    const f=FREIGHT[(s.localOrders+s.district)%FREIGHT.length];
    return {...f,bonus:f.bonus*fare(s),copy:'Ship '+f.quota+' '+f.goods+'. At least '+f.dockMin+' from each dock.'};
  }
  function expansion(s){
    const price=170*fare(s),eligible=s.won&&s.localOrders>=2;
    return {price,eligible,nextFare:fare({district:s.district+1}),name:lineName(s.district+1)};
  }
  // A read-only next step, sharing the exact same gates as the lease and truck.
  function fleetMilestone(s){
    if(hasRelief(s))return {step:'hauling',hauled:s.reliefLoad};
    if(!s.won)return {step:'opening',remaining:Math.max(1,3-s.shift)};
    if(s.district===1)return {step:'cinder',complete:Math.min(2,s.localOrders),goal:2};
    const offer=expansion(s), short=Math.max(0,offer.price-s.cash);
    return {step:offer.eligible?(short?'saving':'lease'):'waybills',line:offer.name,
      price:offer.price,short,remaining:Math.max(0,2-s.localOrders)};
  }
  function dockProgress(s,c=contract(s)){
    const goal=c.dockMin||(c.useBoth?1:0);
    if(!goal)return null;
    return {goal,delivered:s.dockTotal.map((n,i)=>Math.max(0,Math.min(n-s.shiftDock[i],goal)))};
  }
  function expand(s){
    const offer=expansion(s);
    if(!offer.eligible||s.cash<offer.price)return false;
    s.cash-=offer.price;s.district++;s.localOrders=0;s.foundryJob=s.district===1;s.shiftStart=s.total;s.shiftDock=[...s.dockTotal];
    s.upgrades={crew:0,rollers:0,trucks:0};s.mutation++;return true;
  }
  function lanes(s){
    const crew=s.upgrades.crew,trucks=s.upgrades.trucks,rollers=s.upgrades.rollers;
    return {
      demand:s.shift<3?SHIFTS[s.shift].rate:FREIGHT[(s.localOrders+s.district)%FREIGHT.length].rate,
      belt:1.43+rollers*.47+(hasRelief(s)? .22+(s.fleet?.motor||0)*.30:0),
      relief:hasRelief(s)? .43+(s.fleet?.radio||0)*.23:0,
      load:[.57+crew*.29,.70+crew*.36],
      ship:[.97+trucks*.54,1.07+trucks*.56]
    };
  }
  function shipping(s){
    const rates=lanes(s);
    return rates.load.map((v,i)=>Math.min(v,rates.ship[i]));
  }
  function nextShift(s){
    const c=s.shift<3?SHIFTS[s.shift]:contract(s), progress=s.total-s.shiftStart;
    if(progress<c.quota||(c.useBoth&&s.dockTotal.some(x=>x===0))||(c.upgrade&&!Object.values(s.upgrades).some(Boolean))||(c.dockMin&&s.dockTotal.some((n,i)=>n-s.shiftDock[i]<c.dockMin)))return;
    const paired=c.pairGoal&&s.dockTotal.every((n,i)=>n-s.shiftDock[i]>=c.pairGoal);
    s.lastEarned=c.bonus+(paired?c.pairBonus:0);s.cash+=s.lastEarned;
    s.lastEvent=c.name+(paired?' + matched loads':'');
    s.foundryJob=false;
    s.shiftStart=s.total;s.shiftDock=[...s.dockTotal];
    if(s.shift===2)s.won=true;
    if(s.shift===SHIFTS.length-1){s.cycles++;s.localOrders++;}
    else s.shift++;
    s.mutation++;
  }
  function hasForeman(s){return s.won&&s.shift>=3;}
  // Count what is already queued, so the foreman can resume splitting before
  // the last owed parcel leaves the truck. No new speed or dock capacity.
  function priorityDock(s,need=contract(s).dockMin||0){
    if(s.route!=='foreman'||!need)return null;
    const missing=s.dockTotal.map((sent,i)=>need-(sent-s.shiftDock[i])-s.q[i]);
    if(missing[0]>0&&missing[1]<=0)return 0;
    if(missing[1]>0&&missing[0]<=0)return 1;
    return null;
  }
  function intakeDock(s,need){
    if(s.route==='north')return 0;
    if(s.route==='river')return 1;
    const priority=priorityDock(s,need);
    if(priority!==null&&s.q[priority]<MAX_QUEUE)return priority;
    const i=s.alt;
    return s.q[i]>=MAX_QUEUE||s.q[1-i]+3<s.q[i]?1-i:i;
  }
  function setRoute(s,route){
    if(s.route===route||(!['north','split','river'].includes(route)&&!(route==='foreman'&&hasForeman(s))))return false;
    s.route=route;s.mutation++;return true;
  }
  function partLevel(s,id){return FLEET[id]?s.fleet[id]:s.upgrades[id];}
  function partLocked(s,id){
    const part=FLEET[id];if(!part)return false;
    if(!hasRelief(s))return 'Relief truck';
    if(partLevel(s,id)===1&&s.district<part.levelTwoDistrict)return 'Line 0'+(part.levelTwoDistrict+1);
    return false;
  }
  function cost(s,id){
    if(partLocked(s,id))return null;
    const base=PARTS[id]?.costs[partLevel(s,id)];return base===undefined?null:base*fare(s)/2;
  }
  function buy(s,id){
    const price=cost(s,id);
    if(price===null||s.cash<price)return false;
    s.cash-=price;(FLEET[id]?s.fleet:s.upgrades)[id]++;s.mutation++;nextShift(s);return true;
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
    const need=s.route==='foreman'?(contract(s).dockMin||0):0;
    while(s.feed>=1&&s.inbound>0){
      const i=intakeDock(s,need);
      if(s.q[i]>=MAX_QUEUE){s.feed=1;break;}
      s.q[i]++;s.inbound--;s.feed--;
      if(s.route==='split'||s.route==='foreman')s.alt=1-i;
    }
    for(let i=0;i<2;i++){
      s.dispatch[i]=Math.min(s.q[i]===0?1:2,s.dispatch[i]+Math.min(rates.load[i],rates.ship[i])*DT);
      while(s.dispatch[i]>=1&&s.q[i]>0){
        s.dispatch[i]--;s.q[i]--;s.dockTotal[i]++;s.total++;s.cash+=fare(s);
      }
    }
    if(rates.relief){
      s.reliefBeat=Math.min(1.8,s.reliefBeat+rates.relief*DT);
      while(s.reliefBeat>=1&&(s.q[0]>0||s.q[1]>0)){
        const i=s.q[0]>=s.q[1]?0:1;
        s.reliefBeat--;s.reliefLoad++;s.q[i]--;s.dockTotal[i]++;s.total++;s.cash+=fare(s);
      }
      s.reliefBeat=Math.min(1,s.reliefBeat);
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
    const before={cash:s.cash,total:s.total,waybills:s.shift+s.cycles,foreman:hasForeman(s)};
    if(elapsed>=15)advance(s,elapsed);
    s.last=now;
    return {state:s,gain:s.cash-before.cash,delivered:s.total-before.total,waybills:s.shift+s.cycles-before.waybills,newForeman:!before.foreman&&hasForeman(s),elapsed:elapsed>=15?elapsed:0,limited:now-(raw?.last??now)>OFFLINE_CAP*1000};
  }
  // The timetable ceiling, not a forecast: queues can briefly drain faster.
  function lineRate(s){
    const r=lanes(s),cap=shipping(s),dock=s.route==='split'||s.route==='foreman'?cap[0]+cap[1]:cap[s.route==='north'?0:1];
    return Math.min(r.demand,r.belt,dock+r.relief);
  }
  function diagnose(s){
    const rate=lineRate(s),c=contract(s);
    const manual=s.route==='north'||s.route==='river';
    const split=manual&&lineRate({...s,route:'split'})>rate+.001;
    const other=s.route==='north'?1:0;
    const needsDock=manual&&((c.useBoth&&!s.dockTotal[other])||
       (c.dockMin&&s.dockTotal[other]-s.shiftDock[other]<c.dockMin));
    if(c.useBoth&&needsDock)return {id:'route',title:'Set the switch to Split load.',tip:(other?'River':'North')+' still needs its first delivery. Split sends new parcels to both docks.'};
    if(split||needsDock)return {id:'route',title:needsDock?(other?'River':'North')+' still owes this waybill a delivery.':'One dock is limiting dispatch.',tip:'Split load sends new parcels to both docks. Parcels already queued stay put.'};
    let best=null;
    for(const id of Object.keys(PARTS)){
      const price=cost(s,id);if(price===null)continue;
      const key=FLEET[id]?'fleet':'upgrades';
      const next=lineRate({...s,[key]:{...s[key],[id]:partLevel(s,id)+1}}),gain=next-rate;
      if(gain>.001&&(!best||gain/price>best.value))best={id,price,next,value:gain/price};
    }
    if(best){
      const {id,price,next}=best,titles={crew:'Crew can’t load fast enough.',rollers:'The intake belt is the slow part.',trucks:'Truck space is holding up dispatch.',radio:'The relief truck can take more.',motor:'The intake needs more power.'};
      return {id,title:titles[id],tip:PARTS[id].name+' ($'+price.toLocaleString('en-CA')+'): up to '+Math.round(rate*60)+' → '+Math.round(next*60)+' parcels/min.'};
    }
    return {id:'steady',title:rate+.001>=lanes(s).demand?'Both ends are keeping pace.':'This setup is at capacity.',tip:'Keep your cash. No single part will raise this waybill’s dispatch rate.'};
  }
  const API={DT,VERSION,OFFLINE_CAP,MAX_QUEUE,MAX_INBOUND,SHIFTS,UPGRADES,FLEET,PARTS,hasRelief,hasForeman,priorityDock,intakeDock,partLevel,partLocked,lineName,contract,dockProgress,expansion,fleetMilestone,expand,fare,fresh,restore,lanes,shipping,lineRate,setRoute,cost,buy,step,advance,resume,diagnose};
  if(typeof module==='object'&&module.exports)module.exports=API;else root.DepotSim=API;
})(globalThis);
