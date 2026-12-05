'use strict';
/* Depot geometry is 3D in both renderers. WebGL uses a depth buffer; the 2D fallback projects the same meshes. */
(function(root){
  const tones=new Map();
  const rgba=h=>{
    if(!tones.has(h)){const n=parseInt(h,16);tones.set(h,[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]);}
    return tones.get(h);
  };
  const materials=new Map();
  const gain=(h,n,a=1)=>{
    const key=h+':'+n+':'+a;if(materials.has(key))return materials.get(key);
    const c=[...rgba(h).map((v,i)=>Math.min(1,v*n+(i===0?.012:0))),a];
    c.hex=h;c.css='rgb('+c.slice(0,3).map(v=>Math.floor(v*255)).join(',')+')';materials.set(key,c);return c;
  };
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const m=Math.hypot(...a);return a.map(v=>v/m)};
  const lerp=(a,b,t)=>a+(b-a)*t;
  const FLOOR='444944', NORTH='b57848', RIVER='548e86', TRACK='303b3b';
  const clamp=(n,l=0,h=1)=>Math.max(l,Math.min(h,n));
  function halo(m,x,y,z,w,d,c){
    const pts=[[1,0],[.81,.55],[.15,.91],[-.68,.70],[-1,.02],[-.72,-.61],[.12,-.9],[.78,-.52]];
    m.face(pts.map(([lx,lz])=>[x+lx*w,y,z+lz*d]),gain(c,1));
  }
  // A side-on beam admitted as one face (three faces in space would look speckled at phone size).
  function stroke3(m,a,b,width,tone){
    const dx=b[0]-a[0],dy=b[1]-a[1],r=Math.hypot(dx,dy)||1;
    const ox=-dy*width/(2*r),oy=dx*width/(2*r);m.quad([a[0]+ox,a[1]+oy,a[2]],[a[0]-ox,a[1]-oy,a[2]],[b[0]-ox,b[1]-oy,b[2]],[b[0]+ox,b[1]+oy,b[2]],gain(tone,1));
  }
  // Baked practical lighting, shared by the WebGL and painter renderers.
  // Cool skylight across the empty floor; amber apron lamps warm the work
  // itself. Light space belongs to the depot, so rotating the view moves it.
  const lenses=new Set(['ffdf86','f6cd85','ffe1a2','f0c47b','f3dca2','d7a36b','76c7a6','e6ba7a','cf965a','fa8463','e5bd80']);
  function illuminate(col,x,z){
    if(lenses.has(col.hex))return col;
    const dx=x-4.14,near=Math.min((z+2.05)**2,(z-1.94)**2);
    const apron=1-dx*dx*.105-near*.31, window=1-((x+3.5)*.23)**2-((z+3.7)*.55)**2;
    const light=clamp(Math.max(apron,window*.73,0));
    const i=Math.round(light*10),cache=col.lighting||(col.lighting=[]);
    if(cache[i])return cache[i];
    const n=i/10,c=[clamp(col[0]*(.83+.41*n)+.004),clamp(col[1]*(.88+.28*n)+.009),clamp(col[2]*(.95+.05*n)+.018),col[3]];
    c.css='rgb('+c.slice(0,3).map(v=>Math.floor(v*255)).join(',')+')';return cache[i]=c;
  }
  const palettes=new Map();
  class Mesh{
    constructor(){this.faces=[];}
    face(vertices,col,nx=0,ny=0,nz=0){
      let x=0,y=0,z=0;for(const p of vertices){x+=p[0];y+=p[1];z+=p[2];}
      const k=1/vertices.length;x*=k;y*=k;z*=k;
      this.faces.push({vertices,color:illuminate(col,x,z),x,y,z,nx,ny,nz,depth:0});
    }
    quad(a,b,c,d,color,nx=0,ny=0,nz=0){this.face([a,b,c,d],color,nx,ny,nz);}
    box(x,y,z,w,h,d,hex,spin=0){
      const co=Math.cos(spin),si=Math.sin(spin),p=(dx,dy,dz)=>[x+dx*co+dz*si,y+dy,z+dz*co-dx*si];
      const [a,b,c,dn,e,f,g,k]=[p(-w/2,0,-d/2),p(w/2,0,-d/2),p(w/2,0,d/2),p(-w/2,0,d/2),p(-w/2,h,-d/2),p(w/2,h,-d/2),p(w/2,h,d/2),p(-w/2,h,d/2)];
      let styles=palettes.get(hex);if(!styles){styles=[1.13,.85,.67,.75,.58,.60].map(n=>gain(hex,n));palettes.set(hex,styles);}
      this.quad(e,f,g,k,styles[0],0,1,0);this.quad(dn,k,g,c,styles[1],si,0,co);
      this.quad(b,c,g,f,styles[2],co,0,-si);this.quad(a,e,k,dn,styles[3],-co,0,si);
      this.quad(a,b,f,e,styles[4],-si,0,-co);this.quad(a,dn,c,b,styles[5],0,-1,0);
    }
    tile(x,y,z,w,d,c){this.quad([x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],gain(c,1));}
    vertices(){
      const buffer=[];
      for(const {vertices:v,color} of this.faces){
        for(let i=1;i<v.length-1;i++)for(const point of [v[0],v[i],v[i+1]])buffer.push(...point,...color);
      }
      return new Float32Array(buffer);
    }
  }
  function strip(mesh,ax,az,bx,bz,y,width,hex){
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz)||1, wx=-dz/len*width*.5,wz=dx/len*width*.5;
    mesh.quad([ax-wx,y,az-wz],[bx-wx,y,bz-wz],[bx+wx,y,bz+wz],[ax+wx,y,az+wz],gain(hex,1.03));
  }
  function packageAt(m,x,y,z,i,spin=0,iron=false){
    if(iron){
      // Low I-section castings; the silhouette reads even without the blue-grey tint.
      m.box(x,y,z,.58,.068,.34,'839799',spin);
      m.box(x,y+.068,z,.54,.12,.11,'4b6268',spin);
      m.box(x,y+.188,z,.58,.068,.34,'9baaaa',spin);
      return;
    }
    const size=[.41,.51,.46,.58][i%4],tone=['b17d4d','915c49','c08c51','a4663e'][i%4];
    m.box(x,y,z,size,size*.78,size*.8,tone,spin);
    m.box(x,y+size*.78+.002,z,size*.19,.012,size*.794,'dfb87c',spin);
  }
  function fixture(m,x,z){
    m.box(x,0,z,.105,2.64,.105,'535957');
    m.box(x-.21,2.55,z,.53,.085,.08,'747771');
    m.box(x-.47,2.38,z,.52,.18,.39,'42534d');
    m.box(x-.47,2.345,z,.46,.04,.33,'f6cd85');
    m.box(x-.47,2.352,z+.198,.40,.055,.019,'ffe1a2');
  }
  function wheel(m,x,z,roll){
    const cyl=(radius,zFace,color)=>{
      const pts=Array.from({length:10},(_,k)=>{const h=Math.PI*2*k/10;return [x+Math.sin(h)*radius,.31+Math.cos(h)*radius,zFace]});
      m.face(pts,gain(color,1));
    };
    cyl(.272,z,'1f292b');cyl(.137,z+.007,'7d8376');cyl(.068,z+.014,'394546');
    const axle=x+Math.sin(roll)*.07,top=.31+Math.cos(roll)*.07;
    m.quad([axle-.022,top-.022,z+.022],[axle+.022,top-.022,z+.022],[axle+.022,top+.022,z+.022],[axle-.022,top+.022,z+.022],gain('c9c6a5',1));
  }
  // Local livery of a short-nose parcel van. Roof, belt line and the sloping
  // glass are deliberately readable at thumbnail scale. Lamps reflect only on wet tarmac.
  function truck(m,x,z,c,roll=0,braking=false){
    halo(m,x,.033,z,1.66,.88,'263030');
    m.box(x,.29,z,2.76,.19,1.36,'3d4542');
    m.box(x-.49,.50,z,1.82,.248,1.38,c);
    m.box(x-.49,.748,z,1.82,.094,1.38,'ccb994');
    m.box(x-.49,.842,z,1.82,.66,1.38,c);
    m.box(x-.49,1.49,z,1.88,.12,1.43,'b7b7a1');
    for(const dx of [-1.12,-.60,-.08])m.tile(x+dx,1.612,z,.028,1.19,'8d988a');
    for(const dx of [-1.24,-1.11,-.98])m.box(x+dx,.98,z+.701,.032,.39,.012,'a5a48e');
    m.box(x+.90,.50,z,1.09,.55,1.26,c);
    m.box(x+.73,1.03,z,.72,.42,1.21,'3d555a');
    m.box(x+.75,1.45,z,.83,.085,1.27,'babba5');
    const wind=(dz,y,dx)=>[x+dx,y,z+dz];
    m.quad(wind(-.604,1.431,1.085),wind(.604,1.431,1.085),wind(.604,1.052,1.31),wind(-.604,1.052,1.31),gain('8eaaa5',.89));
    m.quad(wind(.608,1.425,1.080),wind(.608,1.052,1.306),wind(.608,1.052,1.082),wind(.608,1.424,1.079),gain('527073',1));
    m.box(x+.50,1.045,z+.613,.062,.408,.022,'c8bb98');
    m.box(x+.75,.919,z+.641,.14,.03,.021,'c4bba4');
    m.box(x+1.455,.62,z,.023,.25,.71,'454e4b');
    for(const dz of [-.51,.51]){
      m.box(x+1.459,.75,z+dz,.028,.114,.196,'f3dca2');
      m.box(x-1.415,.50,z+dz,.033,braking?.19:.105,.155,braking?'fa8463':'a54636');
    }
    m.box(x+1.48,.421,z,.10,.08,1.37,'b1b4a1');
    m.box(x-1.43,.43,z,.08,.07,1.43,'9a9a87');
    for(const dx of [-.995,.968])for(const dz of [-.69,.711])wheel(m,x+dx,z+dz,roll);
  }
  // A short monorail is bolted to each loading apron. Only the trolley and rig
  // move; the frame stays in the static mesh (and in the canvas backing layer).
  function loadingRail(m,z){
    const steel='535851',shoe='81745b';
    for(const x of [3.96,5.12]){
      m.box(x,.01,z-.91,.31,.10,.29,shoe);
      m.box(x,.11,z-.91,.14,1.89,.14,steel);
      m.box(x-.01,1.91,z-.47,.17,.12,1.02,steel);
    }
    m.box(4.62,1.94,z,1.77,.15,.15,'82745b');
    m.box(4.62,1.92,z,1.79,.045,.24,shoe);
    for(const x of [3.78,5.46])m.box(x,1.89,z,.08,.22,.26,'ad714c');
    m.box(4.67,2.06,z-.06,.10,.33,.10,'5b655f');
    m.box(4.67,2.35,z+.13,.1,.08,.46,'657069');
    m.box(4.67,2.22,z+.34,.47,.15,.31,'68746b');
    m.box(4.67,2.194,z+.34,.44,.036,.286,'ffe1a2');
  }
  const easeUnit=n=>{const x=Math.min(1,Math.max(0,n));return x*x*(3-2*x);};
  function transferRig(m,z,i,phase,active,quiet,iron){
    // Inbound travel is empty. Pick up from the belt, lift, cross to the
    // truck, then pay out the cable. A wrap is a real dispatch, not a timer.
    const p=quiet?.30:phase, home=3.98,door=5.24;
    let x=home,sling=1.38,loaded=false;
    const deck=.61, thickness=iron?.256:.58*.78;
    if(active){
      if(p<.20){
        x=lerp(door,home,easeUnit(p/.20));
        sling=lerp(deck+thickness+.06,1.38,easeUnit(p/.12));
      }
      else if(p<.32)sling=lerp(1.38,deck+thickness,easeUnit((p-.20)/.12));
      else{
        loaded=true;
        const lift=easeUnit((p-.32)/.15),crossing=easeUnit((p-.47)/.36),setDown=easeUnit((p-.83)/.17);
        x=lerp(home,door,crossing);
        sling=deck+thickness+.35*lift-.29*setDown;
      }
    }
    m.box(x,1.77,z,.32,.22,.30,i?'748c78':'ab8153');
    m.box(x,1.74,z,.20,.05,.35,'3c413c');
    // Paired wire falls and a lifting yoke read even with a small projection.
    for(const dz of [-.105,.105])m.box(x,sling,z+dz,.032,1.75-sling,.032,'c3ac7d');
    m.box(x,sling-.024,z,.15,.055,.32,'bc935b');
    if(active){
      const cargoX=loaded?x:home,cargoY=loaded?sling-thickness:deck;
      packageAt(m,cargoX,cargoY,z,3,0,iron);
    }
  }
  function buildDepot(){
    const m=new Mesh();
    // The low-cost 2D painter caches permanent scenery. It cannot sort a
    // 16-metre floor by its midpoint against a tiny parcel: isolate the civil
    // works so the floor/wall faces never paint over the working miniature.
    const layers=[];
    function layer(){layers.push(m.faces.length);}
    m.box(-.32,-.35,0,16.85,.35,9.85,'3a403e');
    m.box(0,-.20,-5.74,20.2,.20,1.72,'222b2c');
    m.box(8.98,-.19,.10,2.38,.19,9.96,'232b2b');
    m.box(-9.15,-.22,0,1.31,.22,9.96,'222a29');
    layer();
    for(let x=-8;x<=7;x++)for(let z=-4;z<=4;z++){
      const h=[FLOOR,'414640','474a43','444741'][(x*23+z*11+232)%4];
      m.tile(x-.23,.012,z,.998,.998,h);
    }
    // Window-light and still water sit underneath the machinery, not on the screen.
    for(const [x,z,wx,wz] of [[-2.45,-3.58,2.22,.63],[6.75,3.87,1.19,.22],[8.50,1.21,.43,.62]]){
      halo(m,x,.017,z,wx,wz,'3a4c4b');
      strip(m,x-wx*.44,z+.037,x+wx*.42,z-.04,.019,.044,'6b7971');
    }
    for(const [x,z] of [[-6.7,-.9],[-1.10,-.52],[3.43,-3.87]]){
      halo(m,x-.47,.020,z,1.23,.81,'595342');halo(m,x-.47,.021,z,.73,.42,'6b614b');
    }
    for(let i=0;i<9;i++)m.tile(-6.94+i*1.8,.015,4.61,.75,.065,'7f6b4e');
    for(let i=0;i<5;i++)m.tile(8.7,.015,-3.4+1.47*i,.49,.07,'515747');
    layer();
    m.box(-.28,0,-4.73,16.43,3.65,.22,'675447');
    m.box(-8.39,0,-2.34,.25,3.65,4.95,'524a40');
    m.box(-.30,3.63,-4.73,16.5,.15,.32,'756652');
    m.box(-8.39,3.63,-2.34,.34,.15,4.95,'6e5d4a');
    layer();
    for(let k=0;k<8;k++)for(let j=0;j<20;j++){
      const x=-8.06+j*.81+(k%2?.23:0);
      if(x>7.82||((x>-6.30&&x<.35)&&(k>1&&k<7)))continue;
      const h=['70594b','6b5548','6e5547','795d48'][(k*7+j*3)%4];
      m.box(x,k*.43+.023,-4.607,.74,.37,.029,h);
    }
    layer();
    for(let i=0;i<4;i++){
      const x=-5.55+i*1.50;
      m.box(x,.86,-4.565,1.43,2,.105,'343e3e');
      m.box(x,.94,-4.495,1.29,1.78,.052,['b88151','e6ba7a','cf965a','8c8269'][i]);
      m.box(x,1.81,-4.459,1.28,.055,.018,'6d5d4a');
      m.box(x,.95,-4.459,.048,1.75,.018,'5a6055');
      for(let j=0;j<5;j++) {
        const dx=(j*11%19/19-.5)*1.18;
        m.box(x+dx,1.05+(j*7%13/13)*1.5,-4.421,.017,.19+j*.024,.013,'678084');
      }
    }
    // Original 2-branch routing diagram in a bolted frame above the clock-in shelf.
    m.box(2.99,1.87,-4.57,2.12,1.20,.09,'494f48');layer();
    m.box(2.99,1.94,-4.515,1.97,1.06,.045,'c7b994');layer();
    for(const [y,d] of [[2.75,'876745'],[2.18,'54847d']]){
      stroke3(m,[2.33,2.47,-4.48],[2.67,2.47,-4.48],.07,'746553');
      stroke3(m,[2.67,2.47,-4.48],[2.97,y,-4.48],.07,d);
      stroke3(m,[2.97,y,-4.48],[3.68,y,-4.48],.07,d);
      m.box(3.69,y-.073,-4.479,.138,.145,.027,d);
    }
    for(const x of [2.1,3.88])m.box(x,2.87,-4.47,.055,.055,.02,'6e6c5b');
    layer();
    for(const z of [-2.05,1.94]){
      const color=z<0?NORTH:RIVER;
      m.box(-.69,.29,z,11.45,.25,1.22,TRACK);
      layer();
      m.box(-.69,.54,z-.65,11.58,.14,.10,color);
      m.box(-.69,.54,z+.65,11.58,.14,.10,color);
      for(let j=0;j<31;j++)m.box(-6.10+j*.355,.54,z,.23,.056,1.21,j%4?'454740':'555548');
      for(const x of [-5.5,-2.6,.66,3.65,4.87]){
        m.box(x,0,z-.44,.12,.33,.13,'514d41');m.box(x,0,z+.44,.12,.33,.13,'514d41');
        m.tile(x,.025,z+.85,.35,.27,color);
      }
      m.box(4.16,0,z,1.5,.45,1.62,color);
      m.box(4.15,.45,z-.74,1.48,.18,.14,'626051');
      m.box(4.15,.45,z+.74,1.48,.18,.14,'626051');
      // Loading wheel chocks and paint remain in place when the van takes off.
      for(const x of [6.21,7.59])m.tile(x,.028,z,.077,1.78,'a69b76');
      m.box(5.23,.034,z+.82,.21,.10,.20,'ae8a52');
      loadingRail(m,z);
      for(const xx of [5.5,5.96,6.42])m.tile(xx,.026,z+.98,.28,.09,'837047');
    }
    m.box(-6.73,.10,-.03,1.15,.25,5.34,'3c413a');
    for(let i=0;i<15;i++)m.box(-6.73,.35,-2.49+i*.35,1.11,.037,.20,'515345');
    for(const d of [-.64,.64])m.box(-6.73+d,.371,-.03,.13,.12,5.35,'8b6b4e');
    m.box(-6.80,.49,.02,1.35,.30,.55,'827055');
    m.box(-6.80,.79,.02,.30,.06,.37,'c2a56b');
    for(const x of [-6.7,-1.10,3.43])fixture(m,x,x===-6.7?-.9:x===-1.10?-.52:-3.87);
    for(const x of [.86,2.72]){
      m.box(x,0,-3.76,1.32,.10,.85,'645142');
      for(let i=0;i<3;i++)packageAt(m,x+(i-1)*.33,.10+(i%2)*.30,-3.72,i);
    }
    for(const dx of [-.74,.74])m.box(-4.10+dx,0,-3.99,.09,2.10,.12,'54483e');
    for(const y of [.25,1.02,1.75]){
      m.box(-4.10,y,-4.02,1.63,.09,.72,'78624c');
      for(let i=0;i<3;i++)packageAt(m,-4.54+i*.46,y+.09,-3.98,i+1);
    }
    for(let i=0;i<5;i++){
      const x=-6.97+(i%3)*.65,z=3.7+Math.floor(i/3)*.47;
      m.box(x,0,z,.61,.52,.49,i%2?'775743':'916544');
    }
    // A scuffed two-wheel hand truck under the windows, an oil drum, and a
    // drain make this specific to one yard. Leave the apron in front open.
    m.box(-3.63,.10,3.65,.50,.075,.40,'6b7060');
    for(const x of [-3.84,-3.42]){
      stroke3(m,[x,.10,3.59],[x-.17,1.03,3.59],.055,'af7552');
      m.box(x-.15,1.01,3.59,.09,.085,.12,'393f39');
      m.box(x,.025,3.73,.18,.19,.12,'313834');
    }
    m.box(-3.74,.68,3.59,.44,.046,.046,'af7552');
    m.box(-3.64,.19,3.49,.42,.34,.34,'ba8a5b');
    m.tile(2.21,.023,3.58,1.10,.29,'303b3a');
    for(let i=0;i<7;i++)m.tile(1.77+i*.145,.025,3.58,.042,.24,'697069');
    for(const z of [-3.35,.0,3.39])m.box(8.62,0,z,.13,.44,.13,'775d41');
    layer();m.layerEnds=layers;
    return m;
  }
  // A dockhand leans into the grab, swings the near arm to steady the yoke
  // and walks it off. No marching when there is no work; no number-cloud feedback.
  function person(m,x,z,i,cycle=0,working=false){
    const body=['697f7e','b67a55','8d9278','6e898d','927b59'][i%5];
    const p=clamp(cycle),brace=working?Math.sin(Math.PI*clamp((p-.20)/.57)):0;
    const stride=working?Math.sin(2*Math.PI*p)*.102:0,lean=brace*.10;
    const part=(xx,yy,ww,hh,dd,cc)=>m.box(x+xx,yy,z,ww,hh,dd,cc);
    halo(m,x,.028,z,.37,.18,'343b36');
    for(const d of [-1,1]){
      m.box(x+d*(.093+stride),.015,z+d*.045,.16,.09,.18,'383a35');
      m.box(x+d*(.072+stride*.61),.095,z+d*.045,.13,.237,.13,'46514f');
    }
    part(lean+.016,.307,.325,.384,.23,body);
    part(lean+.016,.495,.323,.047,.235,'d8b37a');
    part(lean+.035,.686,.206,.207,.198,i%2?'b28568':'be9976');
    part(lean+.035,.866,.24,.086,.234,'404e4c');
    m.box(x+lean+.125,.853,z-.01,.19,.035,.22,'52645e');
    const shoulder=[x+lean+.105,.619,z+.102],elbow=[x+.20+brace*.137,.461+brace*.083,z+.14],hand=[x+.197+brace*.292,.322+brace*.366,z+.162];
    stroke3(m,shoulder,elbow,.10,body);stroke3(m,elbow,hand,.075,'bd9973');
    m.box(hand[0],hand[1]-.035,hand[2],.086,.083,.11,'c5a278');
  }
  function motionClock(){
    let prior=null,launched=[-Infinity,-Infinity,-Infinity],oldT=-1,oldState=null;
    return (s,t)=>{
      const n=[...(s.dockTotal||[0,0]),s.reliefLoad||0];
      if(!prior||oldState!==s||t<oldT||n.some((count,i)=>count<prior[i])){
        launched.fill(-Infinity);
      }else if(t>0){
        for(let i=0;i<3;i++){
          const batch=i===2?3:3+Math.min(4,s.upgrades.trucks||0);
          if(n[i]>prior[i]&&(prior[i]===0||Math.floor(n[i]/batch)>Math.floor(prior[i]/batch))&&t-launched[i]>2.15)launched[i]=t;
        }
      }
      prior=n;oldState=s;oldT=t;
      return launched.map(start=>{
        const age=t-start;
        // Pull away from the apron, hold down the lane, then reverse to
        // the chock. Each excursion is keyed to an earned freight group.
        if(!t||age>=2.15||age<0)return {off:0,brake:false};
        let off=age<.14?0:age<1.04?easeUnit((age-.14)/.90):age<1.29?1:1-easeUnit((age-1.29)/.86);
        return {off:off*2.28,brake:age<.10||age>1.8};
      });
    };
  }
  function mailBag(m,x,y,z,n){
    const tone=n%2?'a79a76':'b2a47b',w=.39,h=.25,d=.29;
    m.box(x,y,z,w,h,d,tone);
    m.face([[x-w*.5,y+h,z+d*.5],[x+w*.5,y+h,z+d*.5],[x+.045,y+h+.11,z],[x-.047,y+h+.11,z]],gain(tone,.98));
    m.box(x,y+h+.095,z,.105,.048,.12,'6a634f');
  }
  function mailBay(m,svc,fraction,t){
    if(!svc||!svc.stops||!svc.vans)return;
    const z=3.85,age=svc.cycleTick*.25+fraction;
    // Pickup rounds put physical sacks in the cage. The van does not roll
    // off the apron until the schedule actually delivered bags and paid out.
    const travel=!t||!svc.departures?0:age<.19?0:age<1.35?easeUnit((age-.19)/1.16):
      age<2.6?1:age<4.1?1-easeUnit((age-2.6)/1.5):0;
    const x=1.35+3.82*travel,stock=clamp(svc.stock||0,0,9);
    m.box(-1.13,.025,z,1.62,.18,1.09,'695f50');
    for(const xx of [-1.88,-.38])m.box(xx,.20,z-.49,.075,.73,.07,'697b72');
    m.box(-1.13,.79,z-.49,1.59,.057,.08,'869587');
    for(let k=0;k<stock;k++)mailBag(m,-1.63+(k%3)*.47,.21+Math.floor(k/6)*.36,z-.24+(Math.floor(k/3)%2)*.46,k);
    truck(m,x,z,'a8584b',travel*14,age>3.65&&age<4.1);
    // Cream envelope hand-painted on the mail van's wall and roof:
    // a silhouette/ink mark, not floating interface or a colour-only cue.
    const top=1.616;
    m.tile(x-.44,top,z,.66,.43,'e7d4a5');
    strip(m,x-.76,z-.20,x-.44,z+.035,top+.004,.042,'8d5546');
    strip(m,x-.44,z+.035,x-.13,z-.20,top+.004,.042,'8d5546');
    m.box(x-.42,.94,z+.707,.57,.30,.013,'e7d4a5');
    stroke3(m,[x-.68,1.212,z+.72],[x-.42,1.06,z+.72],.034,'8d5546');
    stroke3(m,[x-.42,1.06,z+.72],[x-.17,1.212,z+.72],.034,'8d5546');
  }
  function dynamic(s,t,fraction,moves){
    const m=new Mesh();
    // The yard clock is a physical object, not another HUD meter.
    const clockFace=(r,z,tone)=>m.face(Array.from({length:16},(_,i)=>[5.25+r*Math.cos(i*Math.PI/8),2.70+r*Math.sin(i*Math.PI/8),z]),gain(tone,1));
    clockFace(.56,-4.45,'434b47');clockFace(.49,-4.435,'d8c7a0');
    const minute=t===0?.92:s.tick/485+.92;
    for(let k=0;k<4;k++){const cs=Math.cos(k*Math.PI/2),sn=Math.sin(k*Math.PI/2);
      stroke3(m,[5.25+.37*cs,2.70+.37*sn,-4.39],[5.25+.425*cs,2.70+.425*sn,-4.39],.043,'6c6452');}
    stroke3(m,[5.25,2.70,-4.385],[5.25+Math.sin(minute)*.34,2.70+Math.cos(minute)*.34,-4.385],.052,'4b544c');
    stroke3(m,[5.25,2.70,-4.37],[5.25-.20,2.86,-4.37],.066,'9b5b45');
    for(let j=0;j<Math.min(3,s.upgrades.rollers);j++)for(const z of [-2.05,1.94])m.box(-3.2+j*1.26,.58,z,.18,.045,1.23,'bd9858');

    if(globalThis.DepotSim.hasRelief(s)){
      const z=-.04,x=8.33+moves[2].off*.59,beat=t===0?.30:clamp(s.reliefBeat);
      m.tile(8.88,.014,z,3.18,2.10,'3d4841');
      m.tile(7.68,.030,z+.87,.58,.048,'c3a668');
      truck(m,x,z,'778b65',moves[2].off*3,moves[2].brake);
      m.box(x+.25,1.48,z+.68,.30,.19,.033,'d5bc7e');
      person(m,5.18+beat*.49,z-.85,2,beat,s.q.some(Boolean));
      if(s.q.some(Boolean)){const i=s.q[0]>=s.q[1]?0:1;packageAt(m,5.07+beat*2.14,.54,lerp(i===0?-.89:.74,z,beat),2,0,s.foundryJob);}
      if(s.fleet.radio)m.box(x+.93,1.43,z,.041,.31,.041,'b59464');
    }
    mailBay(m,s.service,fraction,t);
    const dyes=['dfb87c','80b6aa','d99275','9e9fc6'];
    const sim=globalThis.DepotSim,priority=sim.priorityDock(s),auto=s.route==='foreman';
    const route=priority!==null?[priority]:s.route==='north'?[0]:s.route==='river'?[1]:[0,1];
    if(sim.hasForeman(s)){
      person(m,-5.06,.89,4,t===0?.30:clamp(s.feed),s.inbound>0);
      m.box(-4.9,.92,.91,.27,.065,.28,'bc9a57');
      m.box(-5.58,.63,.8,.48,.64,.31,'4d5040');
      m.box(-5.57,1.19,.81,.26,.12,.20,auto?(priority===0?'d7a36b':priority===1?'76c7a6':'f5d090'):'5e6155');
    }
    const speeds=sim.shipping(s);
    for(const i of [0,1]){
      const z=i===0?-2.05:1.94,c=i===0?'b78550':'69a39a',q=s.q[i];
      const phase=t===0?.30:clamp(s.dispatch[i]+speeds[i]*fraction),v=moves[i];
      const tx=6.62+v.off,active=q>0;
      truck(m,tx,z,i===0?'b8774d':'537f80',v.off*3.67,v.brake);
      if(s.upgrades.trucks){
        // The larger crew rigs carry strapped canvas bundles on the roof.
        for(let j=0;j<Math.min(3,s.upgrades.trucks);j++){
          m.box(tx-.95+j*.39,1.616,z,.33,.19,.59,'8b8d70');
          m.box(tx-.95+j*.39,1.805,z,.064,.014,.59,'665b48');
        }
      }
      if(active){
        // An actual worklight built into the trolley: hot lens, warm
        // receiving lip, three tread markers travelling with the freight.
        m.box(4.82,1.91,z+.131,.52,.075,.033,'f0c47b');
        m.box(4.21,.595,z+.736,.71,.046,.045,'bbaa74');
        for(let j=0;j<5;j++){
          const x=-4.9+j*1.72+phase*.63;
          m.tile(x,.604,z+.435,.18,.103,'8b9686');
        }
      }
      if(route.includes(i))strip(m,-6.28,.08,-5.99,z,.680,.075,c);
      const renderQ=Math.min(Math.max(0,q-1),11);
      for(let j=0;j<renderQ;j++){
        const mod=j%9,x=3.20-mod*.83+.61*easeUnit(phase),yy=j>=9?1.01:.60,
          side=j>=9?.19:(mod%2?.15:-.15),idx=(j+i+s.dockTotal[i])%4;
        packageAt(m,x,yy,z+side,idx,((j%3)-1)*.055,s.foundryJob);
        if(s.district&&!s.foundryJob)m.box(x,yy+.385,z+side,.10,.05,.35,dyes[s.district%4]);
      }
      if(q>9){
        m.box(3.55,.93,z-.68,.22,.08,.24,'873f32');
        m.box(3.55,1.01,z-.68,.12,.13,.13,Math.sin(t*3)>-.2?'ef8860':'ab533b');
      }else if(q>0){
        m.box(3.55,.94,z-.68,.16,.13,.17,i===0?'d7a36b':'76c7a6');
      }
      transferRig(m,z,i,phase,q>0,t===0,s.foundryJob);
      const walk=active?easeUnit((phase-.40)/.37)-easeUnit((phase-.83)/.17):0;
      person(m,3.55+walk*.83,z+(i===0?.91:.87),i,phase,active);
      if(s.upgrades.crew)person(m,2.6+(active?.29*walk:0),z-.95,i+1,phase,active);
    }
    for(let j=0;j<Math.min(s.inbound,10);j++){
      const i=j%4,stack=Math.floor(j/4),x=-7.18-(i%2)*.52,z=.54+Math.floor(i/2)*.54;
      packageAt(m,x,stack*(s.foundryJob?.256:.39),z,j,-.06+i*.05,s.foundryJob);
    }
    const blend=t===0?.30:clamp(s.feed+sim.lanes(s).belt*fraction);
    if(s.inbound){
      const i=sim.intakeDock(s);
      packageAt(m,-6.58+.77*blend,.55,lerp(.08,i===0?-2.05:1.94,blend),i+1,0,s.foundryJob);
    }
    return m;
  }
  function rain(t){
    const r=[];
    for(let i=0;i<30;i++){
      const f=(i*113%997)/997,p=(i*73%631)/631,g=(i*71%233)/233;
      const x=f*20-9.8,z=i%3===0?4.78+(i%9)*.13:i%3===1?-5.15-p*1.50:8.43+p*1.17,y=5.5-((g+t*(.54+(i%5)*.024))%1)*5.5;
      const pt=i%3===2?[z,y,f*11-5.7]:[x,y,z];
      r.push(...pt,.47,.61,.61,.25,pt[0]+.035,pt[1]-.27,pt[2]-.025,.54,.65,.64,.05);
    }
    return new Float32Array(r);
  }
  function basis(canvas,turn){
    const aspect=canvas.width/canvas.height,portrait=1-easeUnit((aspect-.79)/.92);
    const az=lerp(turn?-.50:.46,turn?-1.24:1.29,portrait),elev=lerp(.56,.94,portrait);
    const back=[Math.sin(az)*Math.cos(elev),Math.sin(elev),Math.cos(az)*Math.cos(elev)],right=unit(cross([0,1,0],back)),up=cross(back,right);
    const center=[turn?-.08:.23,lerp(1.01,.76,portrait),-.29];
    const scaleX=Math.max(lerp(10.20,7.82,portrait),lerp(5.20,9.65,portrait)*aspect),scaleY=scaleX/aspect;
    return {back,right,up,center,scaleX,scaleY};
  }
  function webgl(canvas){
    const gl=canvas.getContext('webgl',{alpha:false,antialias:true});
    if(!gl)return null;
    const compile=(type,source)=>{
      const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const prog=gl.createProgram();
    gl.attachShader(prog,compile(gl.VERTEX_SHADER,`
      attribute vec3 pos;attribute vec4 color; varying vec4 dye;
      uniform vec3 uR,uU,uB,uC; uniform vec2 uScale;
      void main(){vec3 p=pos-uC;gl_Position=vec4(dot(p,uR)/uScale.x,dot(p,uU)/uScale.y,-dot(p,uB)/40.0,1.0);dye=color;}`));
    gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,`
      precision mediump float;varying vec4 dye;void main(){gl_FragColor=dye;}`));
    gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const a=gl.getAttribLocation(prog,'pos'),b=gl.getAttribLocation(prog,'color'),uniforms={};
    for(const u of ['uR','uU','uB','uC','uScale'])uniforms[u]=gl.getUniformLocation(prog,u);
    gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(b);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(32/255,35/255,41/255,1);
    const staticBuffer=gl.createBuffer(),moving=gl.createBuffer();
    const staticVerts=buildDepot().vertices();
    gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,staticVerts,gl.STATIC_DRAW);
    function draw(buffer,count,mode){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(a,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(b,4,gl.FLOAT,false,28,12);
      gl.drawArrays(mode,0,count/7);
    }
    function upload(data,mode){
      gl.bindBuffer(gl.ARRAY_BUFFER,moving);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);
      draw(moving,data.length,mode);
    }
    return (s,t,turn,fraction,moves)=>{
      const v=basis(canvas,turn);
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(uniforms.uR,v.right);gl.uniform3fv(uniforms.uU,v.up);gl.uniform3fv(uniforms.uB,v.back);gl.uniform3fv(uniforms.uC,v.center);gl.uniform2f(uniforms.uScale,v.scaleX,v.scaleY);
      draw(staticBuffer,staticVerts.length,gl.TRIANGLES);upload(dynamic(s,t,fraction,moves).vertices(),gl.TRIANGLES);upload(rain(t),gl.LINES);
    };
  }
  function fallback(canvas){
    const ctx=canvas.getContext('2d'),depot=buildDepot();
    let cache=null,staticLayer=document.createElement('canvas');
    function projection(v){
      const sx=canvas.width*.5/v.scaleX,sy=-canvas.height*.5/v.scaleY,cx=canvas.width*.5-dot(v.center,v.right)*sx,cy=canvas.height*.5-dot(v.center,v.up)*sy;
      return p=>[cx+dot(p,v.right)*sx,cy+dot(p,v.up)*sy];
    }
    function paint(c,faces,v,proj){
      // Don't paint hidden faces of closed boxes. Their visible faces still
      // sort against loose rails and parcels. Quantised materials are cached
      // so late yards do not reallocate a CSS string per face per frame.
      const a=v.back[0],b=v.back[1],d=v.back[2],list=[];
      for(const f of faces){
        if(f.nx*a+f.ny*b+f.nz*d<0)continue;
        f.depth=f.x*a+f.y*b+f.z*d;list.push(f);
      }
      list.sort((a,b)=>a.depth-b.depth);
      for(const f of list){
        c.fillStyle=f.color.css;c.beginPath();let q=proj(f.vertices[0]);c.moveTo(q[0],q[1]);
        for(let i=1;i<f.vertices.length;i++){q=proj(f.vertices[i]);c.lineTo(q[0],q[1]);}
        c.closePath();c.fill();
      }
    }
    return (s,t,turn,fraction,moves)=>{
      const v=basis(canvas,turn),proj=projection(v),key=canvas.width+':'+canvas.height+':'+turn;
      if(cache!==key){
        staticLayer.width=canvas.width;staticLayer.height=canvas.height;
        const a=staticLayer.getContext('2d',{alpha:false});
        a.fillStyle='#202329';a.fillRect(0,0,canvas.width,canvas.height);
        let start=0;for(const end of depot.layerEnds){paint(a,depot.faces.slice(start,end),v,proj);start=end;}
        cache=key;
      }
      ctx.drawImage(staticLayer,0,0);paint(ctx,dynamic(s,t,fraction,moves).faces,v,proj);
      const a=rain(t);ctx.strokeStyle='#68898655';ctx.lineWidth=.8;ctx.beginPath();
      for(let i=0;i<a.length;i+=14){ctx.moveTo(...proj([a[i],a[i+1],a[i+2]]));ctx.lineTo(...proj([a[i+7],a[i+8],a[i+9]]));}ctx.stroke();
    };
  }
  function make(canvas){
    let draw=null,type='3D fallback';
    try{draw=webgl(canvas);if(draw)type='WebGL 3D';}catch(e){console.warn('Depot WebGL unavailable',e);}
    if(!draw){
      let c=canvas;
      if(!canvas.getContext('2d')){
        c=canvas.cloneNode(false);canvas.replaceWith(c);
      }
      draw=fallback(c);canvas=c;
    }
    function resize(){
      const r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,1.65);
      const width=Math.round(r.width*dpr),height=Math.round(r.height*dpr);
      if(width>0&&height>0&&(canvas.width!==width||canvas.height!==height)){canvas.width=width;canvas.height=height;}
    }
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize',resize);
    // Simulation advances in quarter-second beats. In between them only the
    // rendering interpolates; game rates, cash, queues and saved state stay untouched.
    const renderer=draw,truckMotion=motionClock();
    let previousTick=-1,beatTime=0;
    draw=(s,t,turn)=>{
      if(s.tick!==previousTick||t<beatTime){previousTick=s.tick;beatTime=t;}
      renderer(s,t,turn,t>0?Math.max(0,Math.min(t-beatTime,root.DepotSim.DT)):0,truckMotion(s,t));
    };
    resize();return {draw,type,canvas};
  }
  root.DepotView={make};
})(globalThis);
