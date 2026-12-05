'use strict';
/* Looking into a railway parcels shed, rather than down on a diagram.
   All ledgers below are renderer-local; saved games contain no animation clocks. */
(function(root) {
  const HALF=Math.PI*2, DT=.25, BATCH=4, DECK=347, STAND=354;
  const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
  const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
  const blend=(a,b,t)=>a+(b-a)*t;
  const between=(n,a,b)=>ease((n-a)/(b-a));
  const slot=n=>({x:323+(n%2)*20,y:DECK-(n>1?12:0)});
  const centered=(c,x,y,fn)=>{c.save();c.translate(x,y);fn();c.restore()};
  function shape(c,color,...v) {
    c.fillStyle=color;c.beginPath();c.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);c.closePath();c.fill();
  }
  function ink(c,color,w,...v) {
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1]);c.stroke();
  }
  function rect(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h);}
  function oval(c,x,y,rx,ry,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,HALF);c.fill();}
  function curve(c,col,w,pt,ctl,end) {
    c.beginPath();c.moveTo(...pt);c.quadraticCurveTo(...ctl,...end);c.lineWidth=w;c.strokeStyle=col;c.stroke();
  }
  const BOARDS=[
    ['#b06e40','#d9a368','#87523b','#e8c48a'],
    ['#a35d47','#ce8861','#73473d','#d0b486'],
    ['#b4814f','#dcb17d','#866346','#ead4a1'],
    ['#88784e','#baaa75','#665f45','#d6c99c']
  ];
  // Crates have a destination slip or binding, not a logo on every single face.
  function parcel(c,x,y,id,sc=1,angle=0,iron=false) {
    c.save();c.translate(x,y);c.rotate(angle);c.scale(sc,sc);
    if(iron) {
      shape(c,'#94a09a',-8,-8,5,-8,9,-10,-4,-10);
      shape(c,'#687777',-8,-8,5,-8,5,-5,-8,-5);
      shape(c,'#3d5054',-5,-5,4,-5,4,-2,-5,-2);
      shape(c,'#798887',-8,-2,5,-2,9,-4,-4,-4);
      shape(c,'#465c5c',-8,-2,5,-2,5,0,-8,0);
      shape(c,'#4f6062',5,-8,9,-10,9,-7,6,-5,6,-3,9,-4,9,-2,5,0);
    }else{
      const p=BOARDS[id&3];
      shape(c,p[1],-8,-11,5,-11,9,-14,-4,-14);
      shape(c,p[0],-8,-11,5,-11,5,0,-8,0);
      shape(c,p[2],5,-11,9,-14,9,-3,5,0);
      ink(c,p[2],.7,-7,-6,4,-6);
      if((id&1)===0) {
        shape(c,p[3],-3.5,-11,-1.9,-11,2,-14,.5,-14);
        rect(c,-3.5,-10.8,1.6,10.4,p[3]);
        rect(c,1,-4.2,2.2,1.3,'#6d513f');
      }else{
        shape(c,p[3],-6.4,-8.8,-2.4,-8.5,-2.7,-5,-6.7,-5.1);
        ink(c,'#554e40',.55,-5.7,-7,-3.4,-6.9);
      }
    }
    c.restore();
  }
  function rim(c,x,y,r,angle){
    oval(c,x,y,r+1.1,r+.8,'#161e21');oval(c,x,y,r,r,'#2c3030');
    oval(c,x-.3,y-.4,r*.70,r*.70,'#454540');oval(c,x,y,r*.50,r*.50,'#927e61');
    oval(c,x,y,r*.29,r*.29,'#59534a');
    ink(c,'#b49e78',1,x+Math.cos(angle)*r*.26,y+Math.sin(angle)*r*.26,x+Math.cos(angle)*r*.55,y+Math.sin(angle)*r*.55);
    oval(c,x,y,1,1,'#aaa087');
  }
  function wheels(c,scale,roll){for(const x of [-26,25])rim(c,x,11,8*scale,roll+x);}
  function mark(c,s,x,y,size,color) {
    c.save();c.translate(x,y);c.fillStyle=color;c.font='bold '+size+'px monospace';c.textBaseline='alphabetic';c.fillText(s,0,0);c.restore();
  }
  const NORTH={panel:'#a05746',shade:'#773f35',light:'#c48c6a',bar:'#d1ae7c',n:'N'},RIVER={panel:'#577c72',shade:'#385c58',light:'#83a394',bar:'#c5b389',n:'R'};
  // Cab faces right. Springs, axle and tyres are on different planes from the cab.
  function lorry(c,center,garage,load,serial,sink,roll,brake,iron){
    const p=garage?RIVER:NORTH;
    centered(c,center,359,()=>{
      oval(c,-2,19,49,4.4,'rgba(17,25,26,.40)');
      wheels(c,1,roll);
      centered(c,0,sink,()=>{
        // Far side lip, then the cargo, then the battered near stake and sill.
        shape(c,'#655945',-46,-12,2,-12,7,-15,-40,-15);
        shape(c,'#362f29',-43,-12,2,-12,2,-8,-43,-8);
        for(let i=0;i<load;i++){const k=slot(i);parcel(c,k.x-STAND,k.y-359,serial+i,1,0,iron);}
        shape(c,'#76644b',-46,-11,3,-11,3,-7,-45,-7);
        ink(c,'#b3a384',1,-45,-11,1,-11);
        shape(c,p.shade,-43,-7,2,-7,2,-2,-42,-2);
        for(const x of [-44,-23,-3]){rect(c,x,-14,2.4,9.5,'#746654');rect(c,x,-14,.85,8,'#aea286');}
        shape(c,'#343a37',-44,-2,39,-2,40,3,35,5,-42,5);
        shape(c,'#514d41',-17,4,16,4,14,7,-17,7);
        shape(c,'#2c3434',0,-13,6,-33,21,-35,30,-29,37,-16,44,-13,47,-4,45,4,37,5,1,5);
        // Slight roof return and bevels, left edge of the flat-faced cab, shallow wraparound windscreen.
        shape(c,p.panel,2,-15,7,-31,22,-31,30,-26,36,-15,43,-12,45,-4,43,3,2,3);
        shape(c,p.light,6,-32,11,-36,23,-36,28,-32,30,-29,23,-31);
        shape(c,'#333f42',8,-28,20,-28,20,-15,5,-15);
        shape(c,'#648183',9,-26,18,-26,17,-17,7,-17);
        shape(c,'#35484c',22,-28,27,-25,33,-16,22,-16);
        shape(c,'#79938e',23,-27,26,-25,31,-18,23,-18);
        shape(c,'#acb5a0',23,-27,25,-26,28,-22,24,-23);
        shape(c,'#48463e',2,-15,19,-15,18,1,3,1);
        shape(c,p.panel,3,-14,18,-14,17,0,4,0);
        shape(c,p.bar,2,-11,44,-10,44,-8,2,-9);
        rect(c,5,-12.7,3,1.1,'#d1c2a1');
        mark(c,p.n,9,-3.4,5,'#dfcca3');
        shape(c,p.shade,33,-14,43,-12,45,-7,35,-7);
        rect(c,43,-8.1,2.8,3,'#e5cb93');
        rect(c,23,-15.2,10.5,.8,'#bdab8a');
        shape(c,'#292f2e',39,-3,46,-3,46,0,39,1);
        ink(c,'#898879',1,40,-2,45,-2);
        shape(c,'#9a9a85',38,2,47,1,48,3,45,5,38,5);
        shape(c,p.shade,-35,4,-31,0,-21,0,-16,3,-15,7,-19,7,-22,4,-30,4,-33,6);
        shape(c,p.panel,14,6,17,0,22,-2,30,-2,34,1,37,6,34,7,30,2,22,2,18,7);
        ink(c,p.light,1,16,2,20,-.7,29,-.7,32,.7);
        rect(c,-46,-5,3,2.4,brake?'#f0a27b':'#9b5144');
        rect(c,-46,-1.8,2.4,3,'#3b4644');rect(c,3,4,10,1.8,'#939180');
        // Hand-patched step, guard, rivets, mirror arm.
        ink(c,'#737568',1.2,7,-28,4,-24,1,-24);rect(c,-.2,-25,2.2,3.4,'#a39e88');
        rect(c,-39,-6.8,6,.85,'#bd9a78');rect(c,-16,-6.5,4,.7,'#ad9677');
      });
    });
  }
  // Letter vans at the sorting-room door have a different wheelbase, roofline and job.
  function postVan(c,x,load,roll,brake) {
    centered(c,x,332,()=>{
      c.scale(.86,.86);
      oval(c,0,14.5,31,3,'rgba(10,24,25,.35)');
      for(const xx of [-16,15])rim(c,xx,9,5.2,roll+xx);
      shape(c,'#534c40',-29,0,27,0,28,6,21,7,-29,6);
      shape(c,'#796452',-30,-19,-23,-23,5,-23,11,-20,17,-17,24,-7,30,-3,30,3,-30,4);
      shape(c,'#a5a18a',-30,-18,-25,-22,5,-22,10,-19,16,-16,22,-7,29,-3,29,2,-30,3);
      shape(c,'#efdcac',-31,-19,-24,-23.6,4,-23.6,10,-20,5,-20.5,-23,-20.5);
      shape(c,'#5f786f',-30,-8,28,-8,29,-4,-30,-3);
      shape(c,'#384e51',7,-17,14,-15,19,-8,7,-8);
      shape(c,'#849d95',8,-16,13,-14,16,-10,8,-10);
      ink(c,'#796d55',.85,-3,-17,-3,1);ink(c,'#796d55',.85,5,-17,5,1);
      // Painted envelope on the sealed postal van. No invented sacks on the road.
      rect(c,-22,-16,9,5.8,'#d7c89e');ink(c,'#827458',.8,-22,-15,-17.5,-12.3,-13,-15);
      rect(c,27,-3,2.5,2,'#efdcab');rect(c,-30,-2,2,2,brake?'#eeac82':'#a3614c');
      if(load>0)rect(c,-5,-4,1.7,1.5,'#9f4b3a');
    });
  }
  function postSack(c,x,y,id) {
    shape(c,id%2?'#a58c67':'#9c8a62',x-2.2,y-9,x-1,y-7,x-4.6,y-5,x-5.4,y-1,x-3.7,y+.2,x+1.9,y+.6,x+4.6,y-1,x+3.2,y-5,x+.6,y-7,x+2,y-9);
    ink(c,'#665a47',.9,x-1.2,y-7,x+1,y-7);
    ink(c,'#c1ab7f',.65,x-1.5,y-5.8,x-3,y-2.1);
  }
  // Four poses and a definite point of contact. One planted heel, one knee with give;
  // the near arm catches the sling; the second arm works the pendant on the return.
  function operator(c,phase,working) {
    const reach=working?between(phase,.10,.31)*(1-between(phase,.33,.53)):0;
    const lead=working?between(phase,.37,.61)*(1-between(phase,.65,.90)):0;
    const down=working?between(phase,.58,.78)*(1-between(phase,.91,1)):0;
    const cx=284-reach*3.7+lead*2,hip=274+reach*1.2,sy=260+reach*2.0+down*.6;
    oval(c,285,291,9.7,1.25,'rgba(17,27,28,.43)');
    const boot=(x,y)=>shape(c,'#393e38',x-2,y-3,x+2,y-3,x+2,y-.3,x+4,y+.3,x+4,y+1.4,x-3,y+1.4);
    ink(c,'#464c43',4.8,284.3,hip,288.4+lead*.9,281.6,290.0,288.8);
    boot(290,289.4);ink(c,'#616d60',5.2,282.6,hip,280.0-reach*1.9,281.4+reach,279.2,289.6);
    ink(c,'#879080',.9,280.6,279.5,278.8,283.5);boot(279.2,289.7);
    // Torso, tucked work shirt, old overalls. A face in side profile and a low cap peak.
    shape(c,'#894c3a',cx-3.8,sy-2,cx+3.4,sy-1,cx+5,sy+5,cx+2.8,hip+1,281,hip+1,cx-3.2,sy+7);
    shape(c,'#ae7652',cx-3.8,sy-2,cx-.8,sy-3,cx+4,sy-1,cx+5,sy+3,cx+1,sy+4,cx-3,sy+1);
    shape(c,'#536c65',cx-2,sy+3,cx+2,sy+4,cx+2.2,hip+1,281,hip+1,cx-3,sy+8);
    ink(c,'#a59a78',1.15,cx-2.2,sy-.5,cx-1.4,sy+4);
    ink(c,'#6c483b',1.8,cx-1,sy-2,cx-1,sy-5);
    const fx=cx-.7,fy=sy-6;
    shape(c,'#c9a47d',fx-3.7,fy-3.6,fx+.5,fy-4,fx+2.4,fy-2.6,fx+2.2,fy+.6,fx+.2,fy+3.2,fx-2.4,fy+2.6,fx-2.6,fy+1,fx-4.3,fy+.4,fx-3.6,fy-.7);
    shape(c,'#666653',fx-3.8,fy-4,fx-2.2,fy-6.1,fx+1.4,fy-6.2,fx+3.2,fy-4.9,fx+3.3,fy-3.1,fx-3.5,fy-2.9);
    shape(c,'#b8aa83',fx-5.5,fy-3.2,fx-3.3,fy-4.2,fx+2,fy-4,fx+2.8,fy-3.2,fx-2,fy-2.6);
    const ex=cx-5-reach*2+lead*2,ey=sy+6+reach*2;
    const hx=cx-7.2-reach*4+lead*7+down*2.7,hy=sy+9-reach*1.6-lead*3+down*1.7;
    ink(c,'#915f45',3.25,cx-1.7,sy+1,ex,ey);
    ink(c,'#c8a17c',2.35,ex,ey,hx,hy);oval(c,hx-.4,hy,.95,1.2,'#d6b58b');
    const bx=cx+4.6+lead*2,by=sy+6;
    ink(c,'#ac7552',3.2,cx+2.2,sy+.8,bx,by);
    ink(c,'#c49c72',2.2,bx,by,287+lead*3.2,269+down*1.4);
    rect(c,285.9+lead*3.2,268.3+down*1.4,2,3.8,'#464740');
  }
  function fixedRail(c){
    // Back-bracket is cantilevered from the shed, not a gantry floating on two invisible legs.
    shape(c,'#515650',295,286,300,285,300,231,296,231);
    shape(c,'#a08c6d',295,233,296.7,233,296.7,285.6,295,286);
    ink(c,'#63665a',3.3,299,257,319,230);
    ink(c,'#756f5e',1.4,296.3,254,276,231);
    shape(c,'#545951',256,229,347,229,352,226,262,226);
    shape(c,'#827b62',256,229,347,229,347,232.5,256,232.5);
    ink(c,'#b39d79',1.05,256,229.3,346.7,229.3);
    shape(c,'#3b4743',347,229,352,226,352,229.4,347,232.5);
    for(const x of [258.5,274.5,296,318,343]){oval(c,x,231.5,.7,.55,'#56584b');}
  }
  function rig(c,x,bottom,sling) {
    const top=234,hook=bottom-15;
    rect(c,x-5.4,230.4,11,3.8,'#494e47');
    for(const xx of [-3.5,3.5]){oval(c,x+xx,233.1,2.1,2.25,'#363d39');oval(c,x+xx,233.1,1.05,1.1,'#a39b7e');}
    shape(c,'#99876a',x-4.2,234,x+4.3,234,x+3,239,x-3.1,239);
    ink(c,'#5e665c',.90,x-1.35,238,x-1.15,hook-2.0);
    ink(c,'#b2ad92',.82,x+1.25,238,x+1.0,hook-2.0);
    oval(c,x,hook-1.1,2.2,2.0,'#686a59');oval(c,x-.4,hook-1.3,.8,.9,'#b5ac8b');
    if(sling){
      ink(c,'#6c6953',.9,x,hook,x-7,bottom-8,x-7.2,bottom-.8);
      ink(c,'#b5ab89',.8,x+.2,hook,x+6.4,bottom-9,x+6.4,bottom-3.5);
    }else{
      curve(c,'#aaa58b',1.15,[x,hook],[x-.6,hook+5],[x+2.4,hook+2.2]);
    }
  }
  // A render can start in the middle of an established save. Never replay earlier
  // departures: only changes *observed* on this clock create moving vehicles.
  function tracker(){
    let old=null,ref=null,tBeat=0,lastT=-1,prevTick=-1,open=[null,null],mail=null,latest=[-Infinity,-Infinity],admitted=[new Map(),new Map()],rates=[.57,.7],stamp='';
    return function(s,t){
      const d=s.dockTotal,q=s.q,m=s.service||{},stampNow=[s.district,s.lineEdition,s.upgrades?.crew,s.upgrades?.trucks,s.shed,s.mutation].join(':');
      if(stamp!==stampNow){stamp=stampNow;rates=root.DepotSim?.shipping?root.DepotSim.shipping(s):[.57,.7];}
      const reset=!old||s!==ref||t<lastT||s.tick<prevTick||s.tick-prevTick>5||t-lastT>1.5||d[0]<old.d[0]||d[1]<old.d[1]||t===0;
      if(reset){
        open=[null,null];mail=null;admitted=[new Map(),new Map()];latest=[-Infinity,-Infinity];tBeat=t;
      }else if(s.tick!==prevTick){
        tBeat=t;
        for(let i=0;i<2;i++){
          const total=d[i],prior=old.d[i],batch=Math.floor(total/BATCH);
          if(total>prior){latest[i]=t;if(batch>Math.floor(prior/BATCH))open[i]={at:t,serial:(batch-1)*BATCH,duration:clamp(.91/rates[i],.75,1.85)};}
          let end=total+q[i],begin=old.q[i]+prior;
          for(let n=Math.max(begin,end-16);n<end;n++)admitted[i].set(n,t);
          for(const [n,at] of admitted[i])if(n<total||t-at>1)admitted[i].delete(n);
        }
        if((m.departures||0)>old.m&&(m.lastLoad||0)>0&&(m.lastPayout||0)>0)mail={at:t,load:m.lastLoad};
      }
      if(reset||s.tick!==prevTick){
        old={d:[d[0],d[1]],q:[q[0],q[1]],m:m.departures||0};ref=s;prevTick=s.tick;
      }
      lastT=t;return {open,mail,latest,admitted,rates,fraction:clamp(t-tBeat,0,DT)};
    };
  }
  function inlet(c,s,i,t,tr,quiet,iron){
    const count=Math.min(s.inbound||0,7),ledger=Math.floor((s.dockTotal[0]+s.q[0]+s.dockTotal[1]+s.q[1])/2);
    for(let j=count-1;j>=0;j--){
      const rank=j%3,row=Math.floor(j/3);
      parcel(c,79-rank*12+row*1.4,269-row*10,ledger+j,.80,0,iron);
    }
    if(!quiet&&count>0&&s.q[i]<14&&(s.route==='split'||s.route==='foreman'||s.route===(i?'river':'north'))){
      const f=clamp(s.feed+tr.fraction*(root.DepotSim?1.43:1.4)),p=between(f,.22,.99);
      // The next loose parcel comes off the receiving bench onto the rollers.
      if(p>.01&&p<.99)parcel(c,blend(82,101,p),blend(267,277,p)-Math.sin(Math.PI*p)*2,ledger+1,.82,Math.sin(Math.PI*p)*.026,iron);
    }
  }
  function foreground(c,s,t,flip,tr) {
    const quiet=t===0,dock=(s.route==='river'?1:0)^(flip?1:0),q=s.q[dock],d=s.dockTotal[dock],load=d%BATCH,serial=d-load,
      req=s.foundryJob===true,rate=tr.rates[dock],phase=quiet?0:clamp(s.dispatch[dock]+(q?tr.fraction*rate:0),0,.9998),
      p=q>0?phase:0,prev=slot((d+3)%4),next=slot(load),stop=tr.open[dock],age=t-tr.latest[dock];
    const impact=quiet||age>0.48?0:Math.exp(-age*8)*Math.cos(age*21)*1.18;
    // A real dock receipt seats the springs; the last crate causes a short hold,
    // then a loaded vehicle leaves while the next empty one brakes into its place.
    let tx=STAND,roll=0,brake=false;
    inlet(c,s,dock,t,tr,quiet,req);
    const bags=s.service;
    if(bags&&bags.stops>0&&bags.vans>0){
      const n=Math.min(bags.stock||0,7);
      for(let j=0;j<n;j++)postSack(c,75+5*(j%4)+1.5*Math.floor(j/4),324-6*Math.floor(j/4),j);
      const m=tr.mail,a=m?t-m.at:1e6;
      // A paid postal pickup leaves via the lower lane to the left. On a long-running
      // save the van stays parked until an actual new departure is observed.
      c.save();c.translate(111,0);c.scale(-1,1);
      if(!quiet&&m&&a<3.35){
        const away=clamp((a-.18)/1.25);
        if(away<1)postVan(c,pullAway(away,140),m.load,away*15,away<.03);
        if(a>1.8){const f=clamp((a-1.8)/1.55),dx=-95*(1-ease(f));postVan(c,dx,0,dx/4.7,f>.6);}
      }else postVan(c,0,0,0,false);
      c.restore();
    }
    // Cast the working queue, from tail to nose so the nearer carton masks its neighbour.
    const shown=Math.min(7,q);
    for(let j=shown-1;j>=0;j--){
      // The nose is carried by the hook after the sling has closed.
      if(j===0&&q>0&&p>=.34&&!quiet)continue;
      const k=d+j,v=quiet?0:(j===0?between(p,0,.34):between(p,0,.96));
      const target=249-25*j+25*v;
      let x=target,y=279;
      const admittedAt=tr.admitted[dock].get(k);
      if(!quiet&&admittedAt!==undefined) {
        const f=between(t-admittedAt,0,clamp((target-100)/230,.12,.63));x=blend(100,target,f);y=blend(277,279,f);
      }
      parcel(c,x,y,k,1,0,req);
    }
    operator(c,p,q>0&&!quiet);
    if(stop&&!quiet&&(t-stop.at)/stop.duration<1){
      const a=clamp((t-stop.at)/stop.duration);
      const go=clamp((a-.09)/.67);
      const out=pullAway(go,192);
      if(out<190)lorry(c,STAND+out,dock,BATCH,stop.serial,1.0+impact+Math.sin(go*Math.PI)*.6,out/8,a<.15,req);
      // The waiting vehicle moves off the stop line, in the same travel direction.
      const f=clamp((a-.025)/.975),dist=-158*(1-ease(f));
      tx=STAND+dist;roll=dist/8;brake=f>.66;
      lorry(c,tx,dock,load,serial,load*.25+(f>.6?Math.sin((f-.6)*Math.PI*5)*(.96-f)*2:0),roll,brake,req);
    }else{
      if(load===BATCH-1){
        // The third proven receipt calls up an empty wagon. It slows at the
        // stop line instead of teleporting in or reversing the departing wagon.
        const f=quiet||!Number.isFinite(age)?1:clamp(age*rate);
        const approach=STAND-158-245*(1-ease(f));
        lorry(c,approach,dock,0,serial+BATCH,0,approach/8,f>.74,req);
      }
      lorry(c,tx,dock,load,serial,load*.25+impact,roll,false,req);
    }
    let hx=274,hy=267,slung=false,cx=274,cy=279,angle=0;
    if(!quiet&&q>0){
      if(p<.26){
        const carry=d>0;
        hx=carry?blend(prev.x,274,between(p,.09,.26)):274;
        hy=carry?blend(prev.y,254,between(p,0,.18)):266;
      }else if(p<.34){hx=274;hy=blend(d?254:266,279,between(p,.26,.34));}
      else if(p<.48){slung=true;hx=274;hy=blend(279,256,between(p,.34,.48));}
      else if(p<.69){
        const f=between(p,.48,.69);
        slung=true;hx=blend(274,next.x,f);hy=256-Math.sin(f*Math.PI)*2.25;
        angle=Math.sin(f*HALF)*-.037;
      }else{
        slung=true;hx=next.x;hy=blend(256,next.y+(load+.6)*.25,between(p,.69,.965));
      }
      if(slung){cx=hx;cy=hy;parcel(c,cx,cy,d,1,angle,req);}
    }else if(!quiet&&q===0&&age<.52&&d>0){
      hx=blend(prev.x,274,between(age,.09,.52));hy=blend(prev.y,267,between(age,0,.37));
    }
    rig(c,hx,hy,slung);
  }
  // From a standing start: the lorry finds first gear; no sinusoidal boomerang.
  function pullAway(p,distance){return p*p*(1.46-.46*p)*distance;}
  function buffer(canvas,w,h){
    if(typeof OffscreenCanvas!=='undefined')return new OffscreenCanvas(w,h);
    if(root.document?.createElement){const b=root.document.createElement('canvas');b.width=w;b.height=h;return b;}
    try{return new canvas.constructor(w,h);}catch{return null;}
  }
  function frameBox(w,h){
    // Crop expendable sky/forecourt before introducing wings. Never distort a wheel to fit.
    const k=Math.min(w/480,h/359),xh=w/k,hh=h/k;
    return {k,x:(w-480*k)/2,y:(h-hh*k)/2+(hh<480?-(480-hh)*.52:(hh-480)*.58)*k,
      wide:xh>495||w/h>1.14,span:xh};
  }
  function backdrop(c,b,turn,W,H){
    // Match the elevation for unusually tall phone facets as well as wide screens.
    rect(c,0,0,W,H,'#667d79');c.save();c.translate(b.x,b.y);c.scale(b.k,b.k);
    rect(c,-2000,364,4480,3000,'#2a3b38');
    if(root.LoadingShedArt)root.LoadingShedArt.draw(c,b.wide,turn);
    fixedRail(c);c.restore();
    if(b.x>1){
      // Continue only static peripheral colour bands. Do not mirror trucks or figures.
      const edge=Math.max(0,Math.floor(b.x)),r=Math.floor(b.x+480*b.k);
      if(edge>0)c.drawImage(c.canvas,edge+1,0,1,H,0,0,edge+1,H);
      if(r<W-1)c.drawImage(c.canvas,r-2,0,1,H,r-1,0,W-r+1,H);
    }
  }
  function make(canvas){
    const c=canvas.getContext('2d',{alpha:false});if(!c)throw new Error('Canvas unavailable');
    const monitor=tracker();let key='',cache=null,geometry=null,cssW=0,cssH=0;
    function resize(){
      const r=canvas.getBoundingClientRect?.();
      if(!r||!(r.width>0&&r.height>0))return;
      if(cssW===r.width&&cssH===r.height)return;cssW=r.width;cssH=r.height;
      const k=Math.min(root.devicePixelRatio||1,1.8,1650/r.width,1400/r.height);
      const w=Math.max(1,Math.round(r.width*k)),h=Math.max(1,Math.round(r.height*k));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;key='';}
    }
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);
    else root.addEventListener?.('resize',resize);
    resize();
    return {canvas,type:'Loading Shed cutaway',draw(s,t,view){
      const W=canvas.width,H=canvas.height;if(W<1||H<1)return;
      const dock=(s.route==='river'?1:0)^(view?1:0),k=W+','+H+','+dock+','+(root.LoadingShedArt?1:0);
      if(k!==key){
        key=k;geometry=frameBox(W,H);
        if(!cache||cache.width!==W||cache.height!==H)cache=buffer(canvas,W,H);
        if(cache){const bg=cache.getContext('2d');bg.setTransform(1,0,0,1,0,0);backdrop(bg,geometry,!!dock,W,H);}
      }
      c.setTransform(1,0,0,1,0,0);
      if(cache)c.drawImage(cache,0,0);else backdrop(c,geometry,!!dock,W,H);
      c.save();c.translate(geometry.x,geometry.y);c.scale(geometry.k,geometry.k);
      c.lineJoin='round';c.lineCap='round';foreground(c,s,t,view,monitor(s,t));c.restore();
    }};
  }
  root.DepotView={make};
})(globalThis);
