'use strict';
(function(){
  const S=globalThis.DepotSim,$=id=>document.getElementById(id),KEY='night-dispatch-v1';
  const dollars=n=>'$'+(n<1e7?Math.floor(n).toLocaleString():Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2}).format(n)),qty=n=>Math.floor(n).toLocaleString();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const routeButtons=[...document.querySelectorAll('[data-route]')];
  const labels={'north':'North dock','split':'both docks','river':'River dock'};
  function load(){
    try{return JSON.parse(localStorage.getItem(KEY));}catch{return null;}
  }
  const saved=load(),initial=S.resume(saved,Date.now());let state=initial.state,last=performance.now(),accum=0,saveAfter=0,
    pausedAt=0,shownUntil=0,runtime=0,lastFrame=-1000,visualTick=-1,turn=false,scene=null,paintCost=0;
  function save(now=Date.now()){
    state.last=now;try{localStorage.setItem(KEY,JSON.stringify(state));}catch{/* storage disabled */}
  }
  try{
    scene=globalThis.DepotView.make($('depot'));
    $('viewport').dataset.renderer=scene.type;
    scene.canvas.addEventListener('webglcontextlost',()=>{
      $('renderWarning').hidden=false;scene=null;
    });
  }catch(e){$('renderWarning').hidden=false;}
  const copy=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
  const changes=[];let reliefSeen=S.hasRelief(S.restore(saved,state.last));
  for(const [id,u] of Object.entries(S.PARTS)){
    const b=document.createElement('button');
    b.type='button';b.className='upgrade';b.dataset.upgrade=id;
    const details=document.createElement('span'),name=document.createElement('b'),d=document.createElement('small'),price=document.createElement('span');
    const badge=document.createElement('span');badge.className='badge';badge.setAttribute('aria-hidden','true');
    const paths={crew:'M3 13h18M5 12c0-5 3-8 7-8s7 3 7 8M10 5v5m4-5v5M6 17h12',rollers:'M3 17l14-10 4 4L7 21zM6 16l3 3m1-6 3 3m1-6 3 3',trucks:'M3 6h11v10H3zm11 4h4l3 4v2h-7m-6 2a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0'};
    paths.motor='M13 3L5 13h6l-1 8 9-11h-6l1-7z';paths.radio='M6 7h12v14H6zm3 0V3m3 8h3m-3 3h3m-5 3h5';
    badge.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
    price.className='upgrade-price';details.append(name,d);b.append(badge,details,price);$('upgradeList').append(b);
    copy(d,u.description);b.title=u.description;
    b.addEventListener('click',()=>{
      if(!S.buy(state,id))return;
      flash(u.name+' upgraded to level '+S.partLevel(state,id)+'.');save();update();
    });
    changes.push({id,u,b,name,price});
  }
  const shedButton=$('shedOffer');
  shedButton?.addEventListener('click',()=>{
    if(!S.buyShed(state))return;
    flash('Loading bay '+qty(state.shed)+' open. More freight can move on every line.');
    save();update();
  });
  const mailShop=$('growthShop');
  const mail={offers:new Map()};
  if(mailShop){
    mailShop.classList.add('mail-shop');
    const make=(tag,cls,into=mailShop)=>{
      const e=document.createElement(tag);e.className=cls;into.append(e);return e;
    };
    const head=make('div','mail-shop-head');
    const title=make('h2','mail-shop-title',head);
    title.id='nightMailTitle';title.textContent='Night Mail';
    mailShop.setAttribute('role','region');mailShop.setAttribute('aria-labelledby',title.id);
    mail.status=make('p','mail-shop-status');
    mail.note=make('p','mail-shop-note');
    mail.contract=make('p','mail-shop-note mail-contract');
    const shop=make('div','mail-shop-offers');
    for(const id of ['start','stops','vans']){
      const b=make('button','mail-offer',shop);b.type='button';b.dataset.service=id;
      const caption=make('span','mail-offer-text',b);
      const name=make('b','mail-offer-name',caption);
      const desc=make('small','mail-offer-detail',caption);
      const price=make('span','mail-offer-price',b);
      b.addEventListener('click',()=>{
        const hadFocus=document.activeElement===b;
        if(!S.buyService?.(state,id))return;
        flash(id==='start'?'Night Mail is running. Your first van leaves when the clock reaches zero.':id==='stops'?'Pickup round added. Bags reach the cage faster.':'Van capacity added. Each run can carry more bags.');
        save();update();
        if(id==='start'&&hadFocus){
          const stop=mail.offers.get('stops')?.b;
          if(stop&&!stop.disabled)stop.focus({preventScroll:true});
          else{title.tabIndex=-1;title.focus({preventScroll:true});}
        }
      });
      mail.offers.set(id,{b,name,desc,price});
    }
  }
  function updateMail(){
    if(!mailShop||!S.serviceBoard)return;
    const v=S.serviceBoard(state);
    mailShop.hidden=!v.unlocked;
    if(!v.unlocked)return;
    const departed=v.departures>0;
    copy(mail.status,v.started?qty(v.stock)+(v.stock===1?' bag':' bags')+' in the cage · van leaves in '+Math.ceil(v.departIn)+'s':'Run a postal van alongside the freight line.');
    if(v.started){
      const rate=qty(v.pickupPerMinute)+' in / '+qty(v.vanPerMinute)+' out per min';
      const recent=departed?' Last load: '+qty(v.lastLoad)+' '+(v.lastLoad===1?'bag':'bags')+', '+dollars(v.lastPayout)+'.':'';
      copy(mail.note,rate+'.'+recent);
    }else copy(mail.note,'Pickups fill the cage. The van pays for what it carries, even while you’re away.');
    mail.contract.hidden=!v.started||typeof v.client!=='string'||!(v.goal>0);
    if(!mail.contract.hidden){
      const next=typeof v.nextClient==='string'?v.nextClient:'the next customer';
      copy(mail.contract,v.client+' · '+dollars(v.bagValue)+'/bag. For '+next+': '+qty(v.goal)+' bags per trip, '+v.tripsNeeded+' trips in a row ('+v.qualifyingTrips+'/'+v.tripsNeeded+').');
    }
    mailShop.dataset.mail=v.started?'running':'unsigned';
    mailShop.dataset.bottleneck=v.bottleneck||'';
    const offers=new Map(v.offers.map(o=>[o.id,o]));
    for(const [id,row] of mail.offers){
      const offer=offers.get(id);
      row.b.hidden=!offer;
      if(!offer)continue;
      row.b.disabled=!offer.affordable;
      copy(row.name,offer.label);
      copy(row.desc,offer.detail);
      copy(row.price,dollars(offer.cost));
    }
    return v;
  }
  function presence(){
    if(document.visibilityState==='hidden')pause();
    else if(pausedAt){
      const now=Date.now(),res=S.resume(state,now);
      state=res.state;pausedAt=0;last=performance.now();accum=0;
      returning(res);update();
    }
  }
  function pause(){
    if(!pausedAt){pausedAt=Date.now();save(pausedAt);}
  }
  function flash(s,ms=5500){
    copy($('notice'),s);$('notice').hidden=false;shownUntil=Date.now()+ms;
  }
  function returning(res){
    if(!res.elapsed||(!res.delivered&&!res.mailDelivered&&!res.annexDelivered))return;
    const lines=['While you were away: '+dollars(res.gain)+(res.limited?' (30 min cap)':'')];
    if(res.delivered)lines.push(qty(res.delivered)+(res.delivered===1?' freight parcel':' freight parcels'));
    if(res.mailDelivered)lines.push('Night Mail: '+qty(res.mailDelivered)+(res.mailDelivered===1?' bag':' bags')+', '+dollars(res.mailGain));
    if(res.annexDelivered)lines.push('Annex: '+qty(res.annexDelivered)+(res.annexDelivered===1?' case':' cases')+', '+dollars(res.annexGain));
    if(res.workBuys)lines.push('Night crew bought '+qty(res.workBuys)+' equipment '+(res.workBuys===1?'upgrade':'upgrades')+' for '+dollars(res.workSpend));
    if(res.waybills)lines.push(qty(res.waybills)+' waybill'+(res.waybills===1?'':'s')+' complete');
    if(res.newForeman)lines.push('Foreman unlocked');
    if(S.hasRelief(state)&&!reliefSeen)lines.push('Relief truck arrived');
    reliefSeen=S.hasRelief(state);
    // Any waybill event from the catch-up is already included in this receipt.
    state.lastEvent='';
    flash(lines.join(' · '),9000);
  }
  const annex=globalThis.DepotNetworkPanel?.make({
    sim:S,read:()=>state,commit:()=>{save();update();},announce:flash,money:dollars,number:qty
  });
  function update(){
    annex?.update();
    const info=S.diagnose(state),contract=S.contract(state),n=state.total-state.shiftStart;
    const foreman=S.hasForeman(state),auto=state.route==='foreman',priority=S.priorityDock(state);
    $('foreman').hidden=!foreman;
    $('foremanStatus').hidden=!foreman;
    copy($('foremanStatus'),auto?(priority===null?'Foreman: splitting the load.':'Foreman: adding freight to '+(priority===0?'North':'River')+'.'):'Foreman available. Sends extra freight to the dock that needs it, then splits again.');
    copy($('cash'),dollars(state.cash));copy($('total'),qty(state.total));copy($('incoming'),String(state.inbound));
    copy($('northCount'),String(state.q[0]));copy($('riverCount'),String(state.q[1]));
    copy($('district'),'LINE '+String(state.district+1).padStart(2,'0')+'  /  '+S.lineName(state.district));
    copy($('fare'),dollars(S.fare(state)));
    const postal=updateMail();
    const relief=S.hasRelief(state);
    const milestone=S.fleetMilestone(state), ways=n=>n+' more waybill'+(n===1?'':'s');
    let next;
    switch(milestone.step){
      case 'opening': next='Finish '+ways(milestone.remaining)+' to unlock new lines.';break;
      case 'waybills': next='Finish '+ways(milestone.remaining)+' before leasing '+milestone.line+' for '+dollars(milestone.price)+'.';break;
      case 'saving': next='Save '+dollars(milestone.short)+' more for the '+milestone.line+' lease.';break;
      case 'lease': next=milestone.line+' lease ready · '+dollars(milestone.price)+'.';break;
      case 'cinder': next='Finish 2 Cinder Vale waybills · '+milestone.complete+'/'+milestone.goal+' done.';break;
      case 'hauling': next='In service · '+qty(milestone.hauled)+(milestone.hauled===1?' parcel':' parcels')+' carried. Build loading bays or open the Freight annex at the counter.';break;
    }
    copy($('fleetNext'),next);$('fleetLease').hidden=milestone.step!=='lease';
    $('fleetLabel').dataset.step=milestone.step;
    if(!reliefSeen&&relief){flash('Relief truck arrived. It shares the dock queues and stays on every line.');state.lastEvent='';}
    reliefSeen=relief;
    copy($('shiftNumber'),'WAYBILL '+String(state.won?state.cycles+4:state.shift+1).padStart(3,'0'));
    const offer=S.expansion(state),remaining=offer.remaining??Math.max(0,2-state.localOrders);$('franchise').hidden=!state.won;
    copy($('offerTitle'),'Next line: '+offer.name);
    // Catch a nearly paid waybill before the dispatcher signs the lease.
    const closeCall=offer.eligible&&state.cash>=offer.price&&n>=contract.quota*.75;
    const leaseNote=closeCall
      ?contract.name+': '+Math.min(n,contract.quota)+'/'+contract.quota+' shipped. Finish it for '+dollars(contract.bonus)+', or move now and leave that bonus behind. Unspent cash and fleet stay; dock parts reset. Next fare: '+dollars(offer.nextFare)+'.'
      :(remaining>0?'Finish '+ways(remaining)+'. ':'')+'Pay the lease; keep remaining cash, route and shipping record. Dock parts reset and a new waybill starts at '+dollars(offer.nextFare)+' per parcel.'+(relief?' Fleet parts stay.':'')+(state.district===0?' First job: matched loads for the foundry.':'');
    copy($('offerNote'),leaseNote+(state.service?.stops?' Night Mail moves with you.':''));
    copy($('expand'),'Open line · '+dollars(offer.price));$('expand').disabled=!offer.eligible||state.cash<offer.price;
    const pair=$('pairGoal');pair.hidden=!contract.pairGoal;
    if(contract.pairGoal){const counts=state.dockTotal.map((n,i)=>Math.min(n-state.shiftDock[i],contract.pairGoal));copy(pair,'Optional match bonus +'+dollars(contract.pairBonus)+' · send '+contract.pairGoal+' to each dock before the waybill closes. North '+counts[0]+'/'+contract.pairGoal+' · River '+counts[1]+'/'+contract.pairGoal+'.');}
    copy($('bonus'),'+'+dollars(contract.bonus));copy($('objective'),contract.copy);copy($('contractTitle'),contract.name);
    $('meter').max=contract.quota;$('meter').value=Math.min(n,contract.quota);
    copy($('progress'),Math.min(n,contract.quota)+'/'+contract.quota);
    const dockGoal=$('dockGoal'), dock=S.dockProgress(state,contract);dockGoal.hidden=!dock;
    if(dock){const {goal,delivered}=dock;copy(dockGoal,'North '+delivered[0]+'/'+goal+' · River '+delivered[1]+'/'+goal);}
    const needsFirstPart=contract.upgrade&&n>=contract.quota&&
      (!dock||dock.delivered.every(sent=>sent>=dock.goal))&&!Object.values(state.upgrades).some(Boolean);
    const reading=needsFirstPart
      ?{id:'maintenance',title:'Freight delivered. One step left.',tip:'Fit any depot part at the counter to stamp this waybill and unlock the Foreman.'}
      :info.id==='steady'&&postal?.unlocked
        ?{...info,tip:postal.started?'Keep freight rolling. Balance mail pickups and van space, or save for the next line.':'Freight is keeping pace. Open Night Mail at the parts counter for another way to earn.'}
        :info;
    copy($('reading'),reading.title);copy($('tip'),reading.tip);$('reading').closest('.dispatch').dataset.reading=reading.id;
    copy($('onlineRate'),'UP TO '+Math.round(S.lineRate(state)*60)+' / MIN');
    if(shedButton){
      const bay=S.shedOffer(state);
      shedButton.hidden=!bay;
      if(bay){
        shedButton.disabled=!bay.affordable;
        copy($('shedName'),'Build loading bay '+qty(bay.level+1));
        copy($('shedDetail'),qty(bay.currentRate)+' → '+qty(bay.nextRate)+' freight/min. Keeps across new lines.');
        copy($('shedPrice'),dollars(bay.price));
      }
    }

    for(const b of routeButtons){
      b.setAttribute('aria-pressed',String(b.dataset.route===state.route));
      b.dataset.suggested=String(info.id==='route'&&b.dataset.route==='split');
    }
    for(const {id,u,b,name,price} of changes){
      const cost=S.cost(state,id),lv=S.partLevel(state,id),locked=S.partLocked(state,id);
      b.hidden=Boolean(S.FLEET[id]&&!relief);
      copy(name,u.name+(lv?' '+['','Ⅰ','Ⅱ','Ⅲ'][lv]:''));copy(price,locked|| (cost===null?'MAX':dollars(cost)));
      b.disabled=cost===null||state.cash<cost;
      b.dataset.suggested=String((needsFirstPart?id==='crew':info.id===id)&&cost!==null);
    }
    if(state.lastEvent){
      flash(state.won&&state.lastEvent==='Last truck out'?'Shift complete! Foreman unlocked at the switch. '+dollars(state.lastEarned)+' bonus.':state.lastEvent+' complete. '+dollars(state.lastEarned)+' added.'+(state.lastEvent==='Open the depot'&&S.serviceBoard?' Night Mail is available at the counter.':''));
      state.lastEvent='';
    }else if(shownUntil&&Date.now()>shownUntil){$('notice').hidden=true;shownUntil=0;}
  }
  function changeRoute(route){
    if(!S.setRoute(state,route))return;
    if(turn){turn=false;visualTick=-1;$('camera').setAttribute('aria-pressed','false');}
    flash(route==='foreman'?'Foreman is on the switch. Choose another route to take over.':'New parcels are going to '+labels[route]+'.');save();update();
  }
  for(const button of routeButtons)button.addEventListener('click',()=>changeRoute(button.dataset.route));
  function camera(){
    turn=!turn;visualTick=-1;$('camera').setAttribute('aria-pressed',String(turn));
  }
  $('camera').addEventListener('click',camera);
  const restartButton=$('restart'),restartDialog=$('restartDialog');
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||document.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.matches?.('input,textarea,select,[contenteditable]'))return;
    const map={1:'north',2:'split',3:'river',4:'foreman'};
    if(Object.hasOwn(map,e.key)){e.preventDefault();changeRoute(map[e.key]);}
    else if(e.key.toLowerCase()==='v'){e.preventDefault();camera();}
  });
  $('expand').addEventListener('click',()=>{if(!S.expand(state))return; flash(S.lineName(state.district)+' is open. '+dollars(S.fare(state))+' per parcel.');save();update();});
  restartButton.addEventListener('click',()=>restartDialog.showModal());
  restartDialog.addEventListener('close',()=>restartButton.focus());
  $('confirmRestart').addEventListener('click',()=>{
    if(!restartDialog.open)return;
    const now=Date.now();
    state=S.fresh(now);last=performance.now();accum=0;saveAfter=0;runtime=0;visualTick=-1;
    if(turn)camera();
    save(now);restartDialog.close();flash('Back at the beginning of the night shift.');update();
  });
  document.addEventListener('visibilitychange',presence);
  window.addEventListener('pagehide',pause);window.addEventListener('pageshow',presence);
  returning(initial);update();
  function frame(ms){
    if(!pausedAt){
      const dt=Math.min(.45,Math.max(0,(ms-last)/1000));
      accum+=dt;runtime+=dt;saveAfter+=dt;
      if(accum>=S.DT){
        while(accum>=S.DT){S.step(state);accum-=S.DT;}
        update();
      }
      if(saveAfter>=4){saveAfter=0;save();}
      const frameBudget=paintCost>9?30:15;
      if(scene&&(reduced.matches?visualTick!==state.tick:ms-lastFrame>=frameBudget)){
        const beforePaint=performance.now();
        scene.draw(state,reduced.matches?0:runtime,turn);
        paintCost=.88*paintCost+.12*(performance.now()-beforePaint);
        lastFrame=ms;visualTick=state.tick;
      }
    }
    last=ms;requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
