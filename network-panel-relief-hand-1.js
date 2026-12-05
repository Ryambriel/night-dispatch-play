'use strict';
/* The annex control sheet only reads the simulation until a button is pressed. */
(function(root){
  // Long idle sessions often clear the freight quota before the rooms are ready.
  function progressCopy(view,number,money){
    const sent=view.delivered>=view.goal ? 'Case target met: '+number(view.delivered)+' shipped' : number(view.delivered)+' / '+number(view.goal)+' cases';
    const short=view.rooms.filter(r=>r.level<view.minRank);
    const pending=short.length ? 'For '+view.nextName+': '+short.map(r=>r.name).join(', ')+' to Lv '+number(view.minRank)+'.' : '';
    return {cases:sent+' · '+money(view.earned)+' earned',
      move:view.eligible?'Ready for '+view.nextName+'.':pending||view.moveReason};
  }
  function make({sim,read,commit,announce,money,number}){
    const pane=document.getElementById('freightAnnex');
    if(!pane||!sim.networkBoard)return null;
    const at=id=>document.getElementById(id);
    const say=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
    const rows=new Map(),list=at('annexRooms'),meters=at('annexBuffers');
    const dialog=at('annexMoveDialog'),move=at('annexMove'),stay=at('annexStay'),sign=at('annexSign');
    const create=(tag,cls,text='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;};
    let anchor=null;
    const rateText=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
    const unit=val=>rateText.format(val)+' cases/min';
    function row(room){
      const item=create('div','annex-room'), copy=create('div','annex-room-copy'), label=create('b','annex-room-name'), detail=create('small','annex-room-detail');
      copy.append(label,detail);
      const button=create('button','annex-buy');button.type='button';button.dataset.room=room.id;
      button.addEventListener('click',()=>{
        const offer=sim.networkBoard(read()).rooms.find(r=>r.id===room.id);
        if(!offer?.affordable||!sim.buyRoom(read(),room.id))return;
        announce(offer.level?offer.name+' upgraded.':offer.name+' is open.');
        commit();
        if(!offer.level){
          const next=[...rows.values()].slice([...rows.keys()].indexOf(room.id)+1).find(r=>!r.button.disabled);
          if(next&&document.activeElement===button)next.button.focus({preventScroll:true});
        }
      });
      item.append(copy,button);list.append(item);const elements={item,label,detail,button};rows.set(room.id,elements);return elements;
    }
    const modes={off:'Manual',flow:'Grow shipments',charter:'Prepare the move'};
    const orderInputs=Array.from(pane.querySelectorAll('input[name="nightOrder"]'));
    orderInputs.forEach(input=>input.addEventListener('change',()=>{
      if(!input.checked||!sim.setWorkOrder(read(),input.value))return;
      announce(input.value==='off'?'Standing order cancelled. Your cash stays in the till.':input.value==='flow'?'Signed. The crew will improve the slowest machines.':'Signed. The crew will outfit this hall for a move. Only you can sign the move.');
      commit();
    }));
    const handInputs=Array.from(pane.querySelectorAll('input[name="nightHand"]'));
    const handRates=new Map(Array.from(pane.querySelectorAll('[data-hand-rate]')).map(el=>[el.dataset.handRate,el]));
    handInputs.forEach(input=>input.addEventListener('change',()=>{
      if(!input.checked||!sim.postReliefHand(read(),input.value))return;
      const view=sim.networkBoard(read());
      announce('Relief hand posted to '+view.reliefHand.posts.find(r=>r.id===input.value).name+'. Line capacity: '+unit(view.rate)+'.');
      commit();
    }));
    const bufferRows=[];
    function update(){
      const view=sim.networkBoard(read());pane.hidden=!view.unlocked;
      if(!view.unlocked)return;
      say(at('annexName'),view.name);
      say(at('annexTier'),'Depot '+number(view.tier));
      say(at('annexOutput'),view.started?unit(view.rate)+' · '+money(view.fee)+'/case':'Open Receiving to start. Upgrade Sorting and Loading to ship faster.');
      say(at('annexBottleneck'),view.rate>0?'Slowest station: '+view.bottleneck+'.':'Receiving → Sorting → Loading');
      const hand=view.reliefHand, handSlip=at('handSlip');handSlip.hidden=!hand;
      if(hand){
        say(at('handStamp'),hand.posts.find(post=>post.id===hand.posted)?.name||'Unassigned');
        handInputs.forEach(el=>{if(el.checked!==(el.value===hand.posted))el.checked=el.value===hand.posted;});
        hand.posts.forEach(post=>say(handRates.get(post.id),unit(post.rate)));
      }
      const o=view.order,u=at('orderUnlock'),slip=at('workSlip');
      u.hidden=!view.started||o.unlocked;slip.hidden=!o.unlocked;
      if(!u.hidden)say(u,'Ship '+number(o.remaining)+' more '+(o.remaining===1?'case':'cases')+' to leave standing orders for the night crew.');
      if(o.unlocked){
        say(at('orderStamp'),modes[o.plan]);orderInputs.forEach(el=>{if(el.checked!==(el.value===o.plan))el.checked=el.value===o.plan;});
        const n=o.next,shortfall=n?Math.max(0,n.price-Math.min(read().cash,o.credit)):0;
        // An estimate, not a timer: queues, manual purchases and line changes can move it.
        const minutes=shortfall&&view.fee&&view.rate?Math.ceil(2*shortfall/(view.fee*view.rate)):0;
        say(at('orderNext'),o.plan==='off'?'No automatic purchases. Pick Grow shipments to improve the slowest machines, or Prepare the move to fit out this depot.':
          (o.plan==='flow'?'Work the bottleneck. ':'Fit stations to Lv '+number(view.minRank)+', then stop buying. ')+
          (n?'Next: '+n.name+' Lv '+number(n.level)+'. '+money(Math.min(n.price,o.credit))+' of '+money(n.price)+' authorized.'+(minutes?' About '+number(minutes)+' min at this rate.':''):
          (o.plan==='charter'?'Equipment ready. You sign the move when you want.':'No more machines available.')));
        const last=at('orderLast');last.hidden=!o.bought;
        if(o.bought)say(last,'Crew ledger: '+number(o.bought)+' '+(o.bought===1?'purchase':'purchases')+' · '+money(o.spent)+' spent. Last: '+o.last+'.');
      }
      const progress=progressCopy(view,number,money);
      say(at('annexProgress'),progress.cases);
      const goal=at('annexGoal');goal.max=Math.max(1,view.goal);goal.value=Math.min(view.goal,view.delivered);
      say(at('annexMoveReason'),progress.move);
      say(at('annexBonus'),view.permanentPct?'Charter bonus: +'+number(view.permanentPct)+'% station speed.':'First move: unlock a relief hand and +20% station speed.');
      move.disabled=!view.eligible;
      for(const room of view.rooms){
        const r=rows.get(room.id)||row(room);
        r.item.dataset.open=String(room.level>0);
        r.item.dataset.bottleneck=String(view.rate>0&&room.name===view.bottleneck);
        say(r.label,room.name+(room.level?' · Lv '+number(room.level):''));
        say(r.detail,!room.available?(room.reason||'Open the previous station first.'):room.level
          ?unit(room.rate)+' → '+unit(room.nextRate)+(room.nextThroughput>view.rate?' · Raises shipments':'')
          :(room.rate?'Hand work: '+rateText.format(room.rate)+' → '+unit(room.nextRate)+'.':'Opens with '+unit(room.nextRate)+'.'));
        r.button.disabled=!room.available||!room.affordable;
        if(!room.available)say(r.button,'Locked');
        else{say(r.button,(room.level?'Upgrade':'Open')+' '+money(room.price));r.button.setAttribute('aria-label',(room.level?'Upgrade ':'Open ')+room.name+' for '+money(room.price));}
        if(!room.available)r.button.setAttribute('aria-label',room.name+' locked');
      }
      meters.hidden=!view.started;
      for(const [i,b] of (view.buffers||[]).entries()){
        if(!bufferRows[i]){bufferRows[i]=create('span','annex-buffer');meters.append(bufferRows[i]);}
        say(bufferRows[i],b.label+' '+number(b.count)+'/'+number(b.capacity));
      }
    }
    move.addEventListener('click',()=>{
      const view=sim.networkBoard(read());if(!view.eligible)return;
      say(at('annexMoveName'),'Move to '+view.nextName+'?');
      say(at('annexMoveTerms'),'The new hall opens with Receiving at level 1. Sorting and Loading return to hand work. Your cash, depot, mail, loading bays and cases in transit stay. Your permanent station speed bonus becomes +'+number(view.nextPermanentPct)+'%.'+(view.tier===1?' Your first charter also unlocks a relief hand to post at one station.':''));
      anchor=move;dialog.showModal();stay.focus();
    });
    stay.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('cancel',e=>{e.preventDefault();dialog.close();});
    dialog.addEventListener('close',()=>{const first=[...rows.values()].find(x=>!x.button.disabled);if(anchor&&!anchor.disabled)anchor.focus({preventScroll:true});else if(first)first.button.focus({preventScroll:true});});
    sign.addEventListener('click',()=>{
      if(!dialog.open||!sim.moveDepot(read()))return;
      const view=sim.networkBoard(read());
      announce(view.name+' is yours. Permanent station speed: +'+number(view.permanentPct)+'%.');
      commit();dialog.close();
    });
    return {update};
  }
  root.DepotNetworkPanel={make,progressCopy};
})(globalThis);
