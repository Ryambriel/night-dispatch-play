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
  // One pickup round collects two bags per twelve-second departure; one van has
  // three places. All mail money changes hands at the loading gate, never per frame.
  const SERVICE_CYCLE_TICKS=48, TRIPS_NEEDED=3;
  function unsignedMail(){return {stops:0,vans:0,stock:0,pickupBeat:0,cycleTick:0,
    departures:0,bagsDelivered:0,earned:0,lastLoad:0,lastPayout:0,grade:0,qualifyingTrips:0};}
  function hasRelief(s){return s.won&&(s.district>=2||(s.district===1&&s.localOrders>=2));}
  // Freight Works is an optional second loading line on the third truck's night.
  // Cases must physically pass receiving -> sorting -> loading before cash is paid.
  const ROOMS=[
    {id:'receiving',name:'Receiving dock',hand:0,rate:10,price:32},
    {id:'sorting',name:'Sorting room',hand:7,rate:15,price:54},
    {id:'loading',name:'Loading platform',hand:11,rate:18,price:80}
  ], WORKS_NAMES=['Parcel Shed','Exchange Hall','Wholesale Depot','Freight Terminal','Inland Port','Continental Hub'];
  const WORKS_UNIT=24000, WORKS_LIMIT=1e6, MAX_SAFE=Number.MAX_SAFE_INTEGER;
  // A standing order is permission to spend part of future annex receipts, not a
  // second wallet. Signing, pausing or changing instructions never moves cash.
  const ORDER_CASES=12, assignments=['off','flow','charter'];
  const blankOrder=()=>({plan:'off',credit:0,bought:0,spent:0,lastRoom:''});
  const emptyWorks=(edition=0,lifetime=0,revenue=0)=>({edition,space:12,levels:[0,0,0],stock:[0,0],credit:[0,0,0],delivered:0,earned:0,lifetime,revenue,order:blankOrder()});
  function worksStorage(w){return Math.max(12,w.space,6+3*Math.max(...w.levels));}
  function worksRestore(raw,s){
    const n=(v,cap=MAX_SAFE)=>Math.floor(finite(v,0,cap)), w=emptyWorks();
    if(!hasRelief(s)||!raw||typeof raw!=='object')return w;
    w.edition=n(raw.edition,WORKS_LIMIT);
    if(w.edition>0&&ROOMS.some(r=>r.id===raw.hand))w.hand=raw.hand;
    w.lifetime=n(raw.lifetime);w.revenue=n(raw.revenue);
    for(let i=0;i<3;i++)w.levels[i]=(i===0||w.levels[i-1]>0)?n(raw.levels?.[i],WORKS_LIMIT):0;
    w.space=Math.max(12,n(raw.space,6+3*WORKS_LIMIT));
    w.stock=w.stock.map((_,i)=>n(raw.stock?.[i],worksStorage(w)));
    if(w.levels[0]){
      w.credit=w.credit.map((_,i)=>n(raw.credit?.[i],WORKS_UNIT-1));
      w.delivered=n(raw.delivered);w.earned=n(raw.earned);
    }
    w.lifetime=Math.max(w.delivered,w.lifetime);w.revenue=Math.max(w.earned,w.revenue);
    if(w.lifetime>=ORDER_CASES && raw.order && typeof raw.order==='object'){
      const o=raw.order, plan=assignments.includes(o.plan)?o.plan:'off';
      w.order={plan,credit:plan==='off'?0:Math.min(n(o.credit),Math.floor(w.revenue/2)),
        bought:n(o.bought),spent:Math.min(n(o.spent),w.revenue),lastRoom:ROOMS.some(r=>r.id===o.lastRoom)?o.lastRoom:''};
    }
    return w;
  }
  function worksName(edition){return WORKS_NAMES[edition%WORKS_NAMES.length]+(edition>=WORKS_NAMES.length?' '+(Math.floor(edition/WORKS_NAMES.length)+1):'');}
  // Charter knowledge boosts the number of cases this physical line moves, not just prices.
  // Integer hundredths of a case/minute make online and resumed shifts identical.
  function worksCapacity(w,i,level=w.levels[i],hand=w.hand){
    const d=ROOMS[i], raw=level===0?d.hand:d.rate+(level-1)*(i===0?8:i===1?9:10);
    return Math.round((raw+(w.edition>0&&hand===d.id?4:0))*(100+20*w.edition));
  }
  // One returning hand can cover a single bench. Placement moves labour, never freight.
  function postReliefHand(s,id){
    const w=s.works;
    if(!hasRelief(s)||!w.edition||!w.levels[0]||!ROOMS.some(r=>r.id===id)||w.hand===id)return false;
    w.hand=id;s.mutation++;return true;
  }
  function handBoard(w){
    if(!w.edition||!w.levels[0])return null;
    return {posted:w.hand||null,posts:ROOMS.map(r=>({id:r.id,name:r.name,
      rate:Math.min(...ROOMS.map((_,i)=>worksCapacity(w,i,w.levels[i],r.id)))/100}))};
  }
  function worksFee(s){return (4+s.works.edition*2)*fare(s);}
  function worksPrice(s,i){
    const w=s.works,k=w.levels[i],p=Math.round(ROOMS[i].price*fare(s)*(1+w.edition*.50)*(1+.20*w.edition)*(1+.70*k+.22*k*k));
    return k<WORKS_LIMIT&&Number.isSafeInteger(p)?p:null;
  }
  function worksGoal(w){return 34+10*w.edition;}
  function worksMinRank(w){return 2+Math.min(3,Math.floor((w.edition+1)/2));}
  function worksEligible(w){return w.edition<WORKS_LIMIT&&w.delivered>=worksGoal(w)&&w.levels.every(l=>l>=worksMinRank(w));}
  // Keep the frontier physically buildable. Grow shipping improves the slowest
  // rate first (including ties); charter orders never buy above the required rank.
  function nextMachine(s,plan){
    const w=s.works;if(!w.levels[0]||!['flow','charter'].includes(plan))return null;
    const rates=ROOMS.map((_,i)=>worksCapacity(w,i)), target=worksMinRank(w);
    let best=null;
    for(let i=0;i<ROOMS.length;i++){
      if((i&&!w.levels[i-1])||(plan==='charter'&&w.levels[i]>=target))continue;
      const price=worksPrice(s,i);if(price===null)continue;
      // Sort the three capacities lowest first. Lexicographic gains also count
      // jobs that clear one of two tied bottlenecks without claiming a rate jump.
      const after=rates.slice();after[i]=worksCapacity(w,i,w.levels[i]+1);after.sort((a,b)=>a-b);
      let cmp=0;if(best)for(let k=0;k<3&&!cmp;k++)cmp=after[k]-best.after[k];
      if(!best||cmp>0||(cmp===0&&price<best.price))best={i,after,price};
    }
    return best;
  }
  function setWorkOrder(s,plan){
    const w=s.works,o=w.order;
    if(!assignments.includes(plan)||!hasRelief(s)||w.lifetime<ORDER_CASES||plan===o.plan)return false;
    o.plan=plan;if(plan==='off')o.credit=0;
    s.mutation++;return true;
  }
  function workOrderBoard(s){
    const w=s.works,o=w.order, job=nextMachine(s,o.plan);
    return {plan:o.plan,unlocked:w.lifetime>=ORDER_CASES,unlockAt:ORDER_CASES,
      remaining:Math.max(0,ORDER_CASES-w.lifetime),bought:o.bought,spent:o.spent,
      last:ROOMS.find(r=>r.id===o.lastRoom)?.name||'',credit:o.credit,
      next:job?{name:ROOMS[job.i].name,level:w.levels[job.i]+1,price:job.price}:null};
  }
  function runOrder(s,receipt){
    const w=s.works,o=w.order;if(o.plan==='off')return;
    const job=nextMachine(s,o.plan);
    if(!job){o.credit=0;return;}
    o.credit=Math.min(MAX_SAFE,o.credit+Math.floor(receipt/2),s.cash);
    if(job.price>o.credit||!buyRoom(s,ROOMS[job.i].id))return;
    o.credit-=job.price;o.bought=Math.min(MAX_SAFE,o.bought+1);
    o.spent=Math.min(MAX_SAFE,o.spent+job.price);o.lastRoom=ROOMS[job.i].id;
    if(o.plan==='charter'&&w.levels.every(l=>l>=worksMinRank(w)))o.credit=0;
  }
  function networkBoard(s){
    const w=s.works,open=hasRelief(s),started=w.levels[0]>0,rs=ROOMS.map((_,i)=>worksCapacity(w,i)/100),min=Math.min(...rs);
    const rooms=ROOMS.map((r,i)=>{
      const level=w.levels[i],price=worksPrice(s,i),available=open&&(i===0||w.levels[i-1]>0)&&price!==null,
        nextRate=worksCapacity(w,i,level+1)/100, nextThroughput=Math.min(...rs.map((v,j)=>j===i?nextRate:v));
      return {id:r.id,name:r.name,level,mode:level?'running':i===0?'closed':'hand work',rate:rs[i],nextRate,nextThroughput,price,available,reason:!open?"Unlock the third truck first.":i>0&&!w.levels[i-1]?"Open "+ROOMS[i-1].name+" first.":price===null?"Equipment limit reached.":"",affordable:available&&s.cash>=price};
    });
    return {unlocked:open,started,tier:w.edition+1,name:worksName(w.edition),rooms,reliefHand:handBoard(w),order:workOrderBoard(s),bottleneck:started?ROOMS[rs.indexOf(min)].name:'Receiving dock',
      rate:min,fee:worksFee(s),delivered:w.delivered,earned:w.earned,goal:worksGoal(w),minRank:worksMinRank(w),
      buffers:w.stock.map((count,i)=>({label:i?"Sorted, waiting for loading":"Received, waiting for sorting",count,capacity:worksStorage(w)})),
      moveReason:!open?"Unlock the third truck first.":w.levels.some(l=>l<worksMinRank(w))?"Raise all three stations to level "+worksMinRank(w)+".":w.delivered<worksGoal(w)?"Ship "+(worksGoal(w)-w.delivered)+" more cases here.":"",
      eligible:open&&worksEligible(w),permanentPct:20*w.edition,nextPermanentPct:20*(w.edition+1),pending:w.stock[0]+w.stock[1],
      stock:[...w.stock],capacity:worksStorage(w),nextName:worksName(w.edition+1),lifetime:w.lifetime,revenue:w.revenue};
  }
  function buyRoom(s,id){
    const i=ROOMS.findIndex(r=>r.id===id),w=s.works;
    if(i<0||!hasRelief(s)||(i>0&&w.levels[i-1]===0))return false;
    const price=worksPrice(s,i);if(price===null||s.cash<price)return false;
    s.cash-=price;w.levels[i]++;s.mutation++;return true;
  }
  function moveDepot(s){
    const w=s.works;if(!hasRelief(s)||!worksEligible(w))return false;
    // Transfer every staged case to the next hall. Unshipped goods never mint money.
    const next=emptyWorks(w.edition+1,w.lifetime,w.revenue);
    // Outstanding cases and their physical space are carried to the new charter;
    // the receiving bench comes fitted, so the new hall never stalls for cash.
    next.levels[0]=1;next.space=worksStorage(w);next.stock=[...w.stock];next.order={...w.order};if(w.hand)next.hand=w.hand;s.works=next;s.mutation++;return true;
  }
  function worksStep(s){
    const w=s.works;if(!w.levels[0])return;
    const cap=worksStorage(w);
    // Run downstream first. No case crosses two stations in a single beat.
    for(let i=2;i>=0;i--){
      const room=i<2?Math.max(0,cap-w.stock[i]):MAX_SAFE,stock=i>0?w.stock[i-1]:MAX_SAFE;
      if(!room||!stock)continue;
      const acc=w.credit[i]+worksCapacity(w,i),count=Math.min(Math.floor(acc/WORKS_UNIT),stock,room);
      w.credit[i]=acc%WORKS_UNIT;
      if(!count)continue;
      if(i>0)w.stock[i-1]-=count;
      if(i<2)w.stock[i]+=count;
      else{
        const amount=count*worksFee(s);s.cash=Math.min(MAX_SAFE,s.cash+amount);
        w.delivered=Math.min(MAX_SAFE,w.delivered+count);w.lifetime=Math.min(MAX_SAFE,w.lifetime+count);
        w.earned=Math.min(MAX_SAFE,w.earned+amount);w.revenue=Math.min(MAX_SAFE,w.revenue+amount);runOrder(s,amount);
      }
    }
  }

  function fresh(now=Date.now()){
    return {version:VERSION,cash:0,total:0,dockTotal:[0,0],q:[8,0],inbound:3,route:'north',alt:0,
      upgrades:{crew:0,rollers:0,trucks:0},fleet:{motor:0,radio:0},reliefBeat:0,reliefLoad:0,tick:0,arrive:0,feed:0,dispatch:[0,0],shift:0,shiftStart:0,shiftDock:[0,0],cycles:0,
      district:0,localOrders:0,lineEdition:0,shed:0,works:emptyWorks(),service:unsignedMail(),foundryJob:false,won:false,last:now,mutation:0,lastEvent:'',lastEarned:0};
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
    // Honour the old manifest, including the old lease terms, until its owner
    // actually signs a new one. Migrating an unsigned postal service is free.
    d.lineEdition=raw.lineEdition===1&&d.district>=2?1:0;
    // Never replace a waybill already in progress on a pre-commission save.
    d.foundryJob=raw.foundryJob===true&&d.district===1&&d.localOrders===0&&d.shift===3;
    d.alt=raw.alt===1?1:0; d.won=Boolean(raw.won);
    d.last=finite(raw.last,0,now,now);
    d.route=['north','split','river'].includes(raw.route)?raw.route:d.route;
    if(raw.route==='foreman'&&hasForeman(d))d.route='foreman';
    for(const k of Object.keys(UPGRADES))d.upgrades[k]=Math.floor(finite(raw.upgrades?.[k],0,UPGRADES[k].costs.length));
    if(hasRelief(d)){
      d.shed=Math.floor(finite(raw.shed,0,Number.MAX_SAFE_INTEGER));
      for(const k of Object.keys(FLEET))d.fleet[k]=Math.floor(finite(raw.fleet?.[k],0,FLEET[k].costs.length));
    }
    else{d.reliefBeat=0;d.reliefLoad=0;}
    if((d.shift>=1||d.won)&&raw.service?.stops>=1&&raw.service?.vans>=1){
      const m=raw.service, n=(v,max)=>Math.floor(finite(v,0,max));
      const stops=n(m.stops,1e6),vans=n(m.vans,1e6);
      if(stops&&vans){
        Object.assign(d.service,{stops,vans,stock:n(m.stock,6*vans),
          pickupBeat:n(m.pickupBeat,SERVICE_CYCLE_TICKS-1),cycleTick:n(m.cycleTick,SERVICE_CYCLE_TICKS-1),
          departures:n(m.departures,Number.MAX_SAFE_INTEGER),bagsDelivered:n(m.bagsDelivered,Number.MAX_SAFE_INTEGER),
          earned:n(m.earned,Number.MAX_SAFE_INTEGER),lastLoad:n(m.lastLoad,3*vans),
          lastPayout:n(m.lastPayout,Number.MAX_SAFE_INTEGER),grade:n(m.grade,64),
          qualifyingTrips:n(m.qualifyingTrips,TRIPS_NEEDED-1)});
      }
    }
    d.works=worksRestore(raw.works,d);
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
  // A larger catchment and multi-parcel equipment increase *actual* yard volume
  // on each new manifest. Longer orders, not just the price per parcel, earn a lease.
  function lineScale(s){return s.lineEdition===1?1+.24*Math.log2(Math.max(1,s.district)):1;}
  function extraOrders(s){return s.lineEdition===1?Math.floor(Math.log2(Math.max(1,s.district-1))):0;}
  function contract(s){
    if(s.shift<3)return SHIFTS[s.shift];
    if(s.foundryJob)return {name:'Foundry pairs',goods:'iron castings',quota:78,dockMin:18,rate:2.95,bonus:40*fare(s),pairGoal:32,pairBonus:12*fare(s),copy:'Ship 78 iron castings. Each dock needs at least 18.'};
    const f=FREIGHT[(s.localOrders+s.district)%FREIGHT.length];
    const scale=lineScale(s), volume=scale*(1+.13*extraOrders(s)),
      quota=Math.ceil(f.quota*volume),dockMin=Math.ceil(f.dockMin*volume);
    return {...f,quota,dockMin,rate:f.rate*scale,bonus:Math.round(f.bonus*volume)*fare(s),copy:'Ship '+quota+' '+f.goods+'. At least '+dockMin+' from each dock.'};
  }
  function expansion(s){
    const ordersNeeded=2+extraOrders(s),remaining=Math.max(0,ordersNeeded-s.localOrders),
      price=Math.round(170*lineScale(s)*(1+.22*extraOrders(s)))*fare(s),eligible=s.won&&remaining===0;
    return {price,eligible,ordersNeeded,remaining,nextFare:fare({district:s.district+1}),name:lineName(s.district+1)};
  }
  // A read-only next step, sharing the exact same gates as the lease and truck.
  function fleetMilestone(s){
    if(hasRelief(s))return {step:'hauling',hauled:s.reliefLoad};
    if(!s.won)return {step:'opening',remaining:Math.max(1,3-s.shift)};
    if(s.district===1)return {step:'cinder',complete:Math.min(2,s.localOrders),goal:2};
    const offer=expansion(s), short=Math.max(0,offer.price-s.cash);
    return {step:offer.eligible?(short?'saving':'lease'):'waybills',line:offer.name,
      price:offer.price,short,remaining:offer.remaining};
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
    s.lineEdition=s.district>=2?1:0;
    s.upgrades={crew:0,rollers:0,trucks:0};s.mutation++;return true;
  }
  // Each bay adds work from a new catchment and the capacity to move it.
  // Keep the price tied to earning power rather than an exponential timer.
  function shedScale(level){return 1+.40*Math.log2(1+(level||0));}
  function shedOffer(s){
    if(!hasRelief(s))return null;
    const level=s.shed||0, current=shedScale(level), growth=shedScale(level+1)/current;
    const price=Math.round((125+23*Math.log2(level+1)**1.2)*lineScale(s)*current)*fare(s);
    if(!Number.isSafeInteger(price)||level>=Number.MAX_SAFE_INTEGER)return null;
    return {level,price,affordable:s.cash>=price,growth,
      currentRate:Math.round(lineRate(s)*60),nextRate:Math.round(lineRate({...s,shed:level+1})*60)};
  }
  function buyShed(s){
    const offer=shedOffer(s);
    if(!offer?.affordable)return false;
    s.cash-=offer.price;s.shed=offer.level+1;s.mutation++;return true;
  }
  function lanes(s){
    const crew=s.upgrades.crew,trucks=s.upgrades.trucks,rollers=s.upgrades.rollers,scale=lineScale(s)*(hasRelief(s)?shedScale(s.shed):1);
    return {
      demand:(s.shift<3?SHIFTS[s.shift].rate:FREIGHT[(s.localOrders+s.district)%FREIGHT.length].rate)*scale,
      belt:(1.43+rollers*.47+(hasRelief(s)? .22+(s.fleet?.motor||0)*.30:0))*scale,
      relief:hasRelief(s)?(.43+(s.fleet?.radio||0)*.23)*scale:0,
      load:[(.57+crew*.29)*scale,(.70+crew*.36)*scale],
      ship:[(.97+trucks*.54)*scale,(1.07+trucks*.56)*scale]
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
  const POSTAL_CLIENTS=['Letter post','Evening edition','Station hotel','County records','Rail exchange','North coast post','Overnight express','Continental mail'];
  const FIRST_POSTAL_LOADS=[3,6,10,16,24];
  function postalGoal(grade){
    return FIRST_POSTAL_LOADS[grade]??Math.ceil(24*1.5**(grade-4));
  }
  function postalClient(grade){return POSTAL_CLIENTS[grade]??('Postal district '+(grade-POSTAL_CLIENTS.length+1));}
  function mailFee(s){return (4+s.service.grade)*fare(s)/2;}
  function mailOpen(s){return s.shift>=1||s.won;}
  function mailPrice(s,id){
    const m=s.service;
    if(!m||!mailOpen(s))return null;
    const unit=fare(s)/2;
    if(id==='start')return m.stops===0?36*unit:null;
    if(m.stops===0)return null;
    if(id==='stops')return (17+43*m.stops+12*m.stops*m.stops)*unit;
    if(id==='vans')return (25+63*m.vans+20*m.vans*m.vans)*unit;
    return null;
  }
  function buyService(s,id){
    const cost=mailPrice(s,id);
    if(cost===null||!Number.isSafeInteger(cost)||s.cash<cost)return false;
    if(id==='start'){s.service.stops=1;s.service.vans=1;}
    else s.service[id]++;
    s.cash-=cost;s.mutation++;return true;
  }
  // Pickup fractions use integer units: no fractional bag can earn a fare or
  // appear from rounding a wall clock. A full cage pauses unserved collections.
  function mailStep(s){
    const m=s.service;
    if(!m||m.stops===0)return;
    m.pickupBeat+=2*m.stops;
    if(m.pickupBeat>=SERVICE_CYCLE_TICKS){
      const bags=Math.floor(m.pickupBeat/SERVICE_CYCLE_TICKS);
      m.pickupBeat%=SERVICE_CYCLE_TICKS;
      m.stock=Math.min(6*m.vans,m.stock+bags);
    }
    if(++m.cycleTick<SERVICE_CYCLE_TICKS)return;
    m.cycleTick=0;
    const count=Math.min(m.stock,3*m.vans),payout=count*mailFee(s);
    m.stock-=count;m.departures++;m.lastLoad=count;m.lastPayout=payout;
    m.bagsDelivered+=count;m.earned+=payout;s.cash+=payout;
    // The better invoice requires sustained real loads. Buying hardware or
    // stockpiling one conspicuously large load does not earn a customer.
    m.qualifyingTrips=count>=postalGoal(m.grade)?m.qualifyingTrips+1:0;
    if(m.qualifyingTrips===TRIPS_NEEDED){m.grade++;m.qualifyingTrips=0;s.mutation++;}
  }
  function serviceBoard(s){
    const m=s.service,unlocked=mailOpen(s),started=m.stops>0,cycleSeconds=SERVICE_CYCLE_TICKS*DT,
      pickupPerMinute=10*m.stops,vanPerMinute=15*m.vans,bagRatePerMinute=Math.min(pickupPerMinute,vanPerMinute),
      bottleneck=!started?'closed':pickupPerMinute<vanPerMinute?'stops':pickupPerMinute>vanPerMinute?'vans':'balanced';
    const offers=[];
    function offer(id,label,detail){
      const cost=mailPrice(s,id);
      if(cost!==null)offers.push({id,label,cost,affordable:Number.isSafeInteger(cost)&&s.cash>=cost,detail});
    }
    if(unlocked&&!started)offer('start','Sign the mail run','One pickup round and a 3-bag van. First 2 bags pay $'+(8*fare(s)/2).toLocaleString('en-CA')+' in 12s.');
    if(started){
      const stopNext=Math.min(pickupPerMinute+10,vanPerMinute),vanNext=Math.min(pickupPerMinute,vanPerMinute+15);
      offer('stops','Add a pickup round',stopNext>bagRatePerMinute?'Collects 10 more/min. Ships '+bagRatePerMinute+' → '+stopNext+' bags/min.':'Collects 10 more/min. Another van is needed to ship over '+bagRatePerMinute+'/min.');
      offer('vans','Add a mail van',vanNext>bagRatePerMinute?'Three more places per trip. Ships '+bagRatePerMinute+' → '+vanNext+' bags/min.':'Three more places per trip. Another pickup is needed to ship over '+bagRatePerMinute+'/min.');
    }
    return {unlocked,started,stops:m.stops,vans:m.vans,stock:m.stock,capacity:6*m.vans,
      departIn:(SERVICE_CYCLE_TICKS-m.cycleTick)*DT,cycleSeconds,
      bagValue:mailFee(s),bagRatePerMinute,pickupPerMinute,vanPerMinute,bottleneck,
      lastLoad:m.lastLoad,lastPayout:m.lastPayout,departures:m.departures,bagsDelivered:m.bagsDelivered,earned:m.earned,
      client:postalClient(m.grade),nextClient:postalClient(m.grade+1),goal:postalGoal(m.grade),
      qualifyingTrips:m.qualifyingTrips,tripsNeeded:TRIPS_NEEDED,offers};
  }
  function step(s){
    s.tick++;
    const rates=lanes(s);
    s.arrive+=rates.demand*DT;
    while(s.arrive>=1){
      if(s.inbound===MAX_INBOUND){s.arrive=1;break;}
      s.arrive--;s.inbound++;
    }
    s.feed=Math.min(s.inbound>0?Math.max(1.8,1+rates.belt*DT):1,s.feed+rates.belt*DT);
    const need=s.route==='foreman'?(contract(s).dockMin||0):0;
    while(s.feed>=1&&s.inbound>0){
      const i=intakeDock(s,need);
      if(s.q[i]>=MAX_QUEUE){s.feed=1;break;}
      s.q[i]++;s.inbound--;s.feed--;
      if(s.route==='split'||s.route==='foreman')s.alt=1-i;
    }
    for(let i=0;i<2;i++){
      const beat=Math.min(rates.load[i],rates.ship[i])*DT;
      s.dispatch[i]=Math.min(s.q[i]===0?1:Math.max(2,1+beat),s.dispatch[i]+beat);
      while(s.dispatch[i]>=1&&s.q[i]>0){
        s.dispatch[i]--;s.q[i]--;s.dockTotal[i]++;s.total++;s.cash+=fare(s);
      }
    }
    if(rates.relief){
      s.reliefBeat=Math.min(Math.max(1.8,1+rates.relief*DT),s.reliefBeat+rates.relief*DT);
      while(s.reliefBeat>=1&&(s.q[0]>0||s.q[1]>0)){
        const i=s.q[0]>=s.q[1]?0:1;
        s.reliefBeat--;s.reliefLoad++;s.q[i]--;s.dockTotal[i]++;s.total++;s.cash+=fare(s);
      }
      s.reliefBeat=Math.min(1,s.reliefBeat);
    }
    nextShift(s);mailStep(s);worksStep(s);
  }
  function advance(s,seconds){
    const count=Math.floor(finite(seconds,0,OFFLINE_CAP)/DT);
    for(let i=0;i<count;i++)step(s);
    return count;
  }
  function resume(raw,now=Date.now()){
    const s=restore(raw,now), elapsed=Math.min(OFFLINE_CAP,Math.floor((now-s.last)/1000));
    const before={cash:s.cash,total:s.total,waybills:s.shift+s.cycles,foreman:hasForeman(s),
      mailBags:s.service.bagsDelivered,mailCash:s.service.earned,annexCases:s.works.lifetime,annexCash:s.works.revenue,equipment:s.works.order.bought,toolSpend:s.works.order.spent};
    if(elapsed>=15)advance(s,elapsed);
    s.last=now;
    return {state:s,gain:s.cash-before.cash,workBuys:s.works.order.bought-before.equipment,workSpend:s.works.order.spent-before.toolSpend,delivered:s.total-before.total,mailDelivered:s.service.bagsDelivered-before.mailBags,
      mailGain:s.service.earned-before.mailCash,annexDelivered:s.works.lifetime-before.annexCases,annexGain:s.works.revenue-before.annexCash,waybills:s.shift+s.cycles-before.waybills,newForeman:!before.foreman&&hasForeman(s),elapsed:elapsed>=15?elapsed:0,limited:now-(raw?.last??now)>OFFLINE_CAP*1000};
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
  const API={postReliefHand,setWorkOrder,networkBoard,buyRoom,moveDepot,DT,VERSION,OFFLINE_CAP,MAX_QUEUE,MAX_INBOUND,SERVICE_CYCLE_TICKS,SHIFTS,UPGRADES,FLEET,PARTS,hasRelief,hasForeman,priorityDock,intakeDock,partLevel,partLocked,lineName,lineScale,contract,dockProgress,expansion,fleetMilestone,expand,fare,fresh,restore,lanes,shipping,lineRate,setRoute,cost,buy,shedOffer,buyShed,serviceBoard,buyService,step,advance,resume,diagnose};
  if(typeof module==='object'&&module.exports)module.exports=API;else root.DepotSim=API;
})(globalThis);
