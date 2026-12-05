'use strict';
/* Depot geometry is 3D in both renderers. WebGL uses a depth buffer; the 2D fallback projects the same meshes. */
(function(root){
  const tones=new Map();
  const rgba=h=>{
    if(!tones.has(h)){const n=parseInt(h,16);tones.set(h,[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]);}
    return tones.get(h);
  };
  const gain=(h,n,a=1)=>[...rgba(h).map((v,i)=>Math.min(1,v*n+(i===0?.012:0))),a];
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const m=Math.hypot(...a);return a.map(v=>v/m)};
  const lerp=(a,b,t)=>a+(b-a)*t;
  const FLOOR='413c37', NORTH='a97141', RIVER='437971', TRACK='353735';
  class Mesh{
    constructor(){this.faces=[];}
    face(vertices,color){this.faces.push({vertices,color});}
    quad(a,b,c,d,color){this.face([a,b,c,d],color);}
    box(x,y,z,w,h,d,hex,spin=0){
      const co=Math.cos(spin),si=Math.sin(spin),p=(dx,dy,dz)=>[x+dx*co+dz*si,y+dy,z+dz*co-dx*si];
      const [a,b,c,dn,e,f,g,k]=[p(-w/2,0,-d/2),p(w/2,0,-d/2),p(w/2,0,d/2),p(-w/2,0,d/2),p(-w/2,h,-d/2),p(w/2,h,-d/2),p(w/2,h,d/2),p(-w/2,h,d/2)];
      const styles=[1.13,.85,.67,.75,.58,.60].map(n=>gain(hex,n));
      this.quad(e,f,g,k,styles[0]);this.quad(dn,k,g,c,styles[1]);
      this.quad(b,c,g,f,styles[2]);this.quad(a,e,k,dn,styles[3]);
      this.quad(a,b,f,e,styles[4]);this.quad(a,dn,c,b,styles[5]);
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
    m.tile(x,.026,z,2.8,2.32,'4c4235');
    for(let i=0;i<7;i++){
      const dx=(i-3)*.34;
      m.tile(x+dx,.032,z+.97,.19,.13,i%2?'544332':'6a5840');
    }
    m.box(x,0,z,.10,2.82,.10,'515044');
    m.box(x,2.72,z,.52,.24,.50,'5b5142');
    m.box(x,2.68,z,.38,.04,.35,'ffdf86');
    for(let j=0;j<5;j++)m.tile(x-.64+j*.29,.048,z+.37-j*.085,.27,.043,'99805a');
  }
  function truck(m,x,z,c){
    m.tile(x,.02,z,2.85,1.9,'1e2525');
    for(const dx of [-.80,.95])for(const dz of [-.61,.61]){
      m.box(x+dx,.08,z+dz,.45,.48,.21,'202723');
      m.box(x+dx,.21,z+1.11*dz,.22,.18,.07,'646257');
    }
    m.box(x,.42,z,2.62,.18,1.42,'4a4942');
    m.box(x+.88,.58,z,.88,.86,1.33,c);
    m.box(x+.99,1.07,z+.68,.61,.29,.025,'53665e');
    m.box(x+1.33,1.07,z,.028,.29,1.24,'687d70');
    m.box(x-.47,.57,z,1.70,.08,1.46,'5b493a');
    m.box(x-.47,1.58,z,1.70,.11,1.46,c);
    m.box(x+.38,.64,z,.08,.95,1.46,c);
    m.box(x-.48,.64,z-.70,1.64,.95,.08,c);
    m.box(x-.50,.64,z+.72,1.62,.94,.07,c);
    m.box(x-1.34,.64,z-.67,.024,.96,.12,'806b51');
    m.box(x-1.34,.64,z+.67,.024,.96,.12,'806b51');
    for(const dz of [-.53,.53])m.box(x-1.35,.54,z+dz,.026,.13,.20,'db6144');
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
    m.box(-.32,-.35,0,16.85,.35,9.85,'383633');
    m.box(0,-.20,-5.74,20.2,.20,1.72,'222b2c');
    m.box(8.98,-.19,.10,2.38,.19,9.96,'232b2b');
    m.box(-9.15,-.22,0,1.31,.22,9.96,'222a29');
    layer();
    for(let x=-8;x<=7;x++)for(let z=-4;z<=4;z++){
      const h=[FLOOR,'3c3b37','454039','494137'][(x*23+z*11+232)%4];
      m.tile(x-.23,.012,z,.989,.989,h);
    }
    for(let i=0;i<9;i++)m.tile(-6.94+i*1.8,.015,4.61,.75,.065,'7f6b4e');
    for(let i=0;i<5;i++)m.tile(8.7,.015,-3.4+1.47*i,.49,.07,'515747');
    layer();
    m.box(-.28,0,-4.73,16.43,3.65,.22,'745442');
    m.box(-8.39,0,-2.34,.25,3.65,4.95,'664d3e');
    m.box(-.30,3.63,-4.73,16.5,.15,.32,'756652');
    m.box(-8.39,3.63,-2.34,.34,.15,4.95,'6e5d4a');
    layer();
    for(let k=0;k<8;k++)for(let j=0;j<20;j++){
      const x=-8.06+j*.81+(k%2?.23:0);
      if(x>7.82||((x>-6.30&&x<.35)&&(k>1&&k<7)))continue;
      const h=['7c5945','755341','7f5843','8c6147'][(k*7+j*3)%4];
      m.box(x,k*.43+.023,-4.607,.74,.37,.029,h);
    }
    layer();
    for(let i=0;i<4;i++){
      const x=-5.55+i*1.50;
      m.box(x,.86,-4.565,1.43,2,.105,'343e3e');
      m.box(x,.94,-4.495,1.29,1.78,.052,['c58952','e2af71','b87a4f','ad7556'][i]);
      m.box(x,1.81,-4.459,1.28,.055,.018,'6d5d4a');
      m.box(x,.95,-4.459,.048,1.75,.018,'5a6055');
      for(let j=0;j<5;j++) {
        const dx=(j*11%19/19-.5)*1.18;
        m.box(x+dx,1.05+(j*7%13/13)*1.5,-4.421,.017,.19+j*.024,.013,'678084');
      }
    }
    m.box(3.05,1.89,-4.57,2.05,1.19,.09,'af8554');
    for(let row=0;row<3;row++)for(let i=0;i<5-row;i++)m.box(2.42+i*.31,2.82-row*.24,-4.516,.19,.065,.012,'654e3a');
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
      truck(m,6.61,z,z<0?'927248':'567875');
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
    for(let i=0;i<10;i++)m.tile(-3.7+.33*i,.025,3.76,.13,.075,'665843');
    for(const z of [-3.35,.0,3.39])m.box(8.62,0,z,.13,.44,.13,'775d41');
    layer();m.layerEnds=layers;
    return m;
  }
  function person(m,x,z,i,t){
    const body=i%2?'6e8571':'8e7048',step=Math.sin(t*5+i)*.042;
    m.box(x,.01,z,.18,.24,.17,'302c27');
    m.box(x+.16,.01,z+step,.13,.22,.16,'38332a');
    m.box(x+.08,.24,z+.014,.36,.43,.25,body);
    m.box(x+.08,.68,z+.02,.26,.24,.24,'ba9065');
    m.box(x+.08,.88,z+.02,.32,.10,.30,'a28150');
    m.box(x-.10,.29,z-.015,.10,.28,.13,'c09367');
    m.box(x+.28,.31,z-.015,.10,.22,.13,'c09367');
  }
  function dynamic(s,t,fraction){
    const m=new Mesh();
    // The yard clock is a physical object, not another HUD meter.
    m.box(5.25,2.12,-4.49,1.07,1.07,.08,'ead3a2');
    m.box(5.25,2.68,-4.40,.07,.35,.05,'453f36');
    m.box(5.25+Math.sin(s.tick/190)*.13,2.67,-4.35,.28,.06,.05,'9f583d');
    for(let j=0;j<Math.min(3,s.upgrades.rollers);j++)for(const z of [-2.05,1.94])m.box(-3.2+j*1.26,.58,z,.18,.045,1.23,'bd9858');
    if(s.upgrades.trucks)for(const z of [-2.05,1.94])for(let j=0;j<s.upgrades.trucks;j++)m.box(6.29+j*.28,1.72,z,.18,.24,.61,'b47d45');
    if(globalThis.DepotSim.hasRelief(s)){
      const z=-.04,x=8.80,beat=s.reliefBeat;
      m.tile(8.88,.014,z,3.18,2.10,'3d4841');
      m.tile(7.68,.030,z+.87,.58,.048,'c3a668');
      truck(m,x,z,'93a779');
      m.box(x+.25,1.48,z+.68,.30,.19,.033,'d5bc7e');
      person(m,5.18+Math.min(1,beat)*.53,z-.85,2,t);
      if(s.q.some(Boolean)){const i=s.q[0]>=s.q[1]?0:1;packageAt(m,5.07+beat*2.14,.54,lerp(i===0?-.89:.74,z,beat),2,0,s.foundryJob);}
      if(s.fleet.radio)m.box(x+.93,1.43,z,.041,.31,.041,'b59464');
    }
    const dyes=['dfb87c','80b6aa','d99275','9e9fc6'];
    const sim=globalThis.DepotSim,priority=sim.priorityDock(s),auto=s.route==='foreman';
    const route=priority!==null?[priority]:s.route==='north'?[0]:s.route==='river'?[1]:[0,1];
    if(sim.hasForeman(s)){
      person(m,-5.06,.89,4,t);
      m.box(-4.9,.92,.91,.27,.065,.28,'bc9a57');
      m.box(-5.58,.63,.8,.48,.64,.31,'4d5040');
      m.box(-5.57,1.19,.81,.26,.12,.20,auto?(priority===0?'d7a36b':priority===1?'76c7a6':'f5d090'):'5e6155');
    }
    const speeds=sim.shipping(s);
    for(const i of [0,1]){
      const z=i===0?-2.05:1.94,c=i===0?'b78550':'69a39a',q=s.q[i];
      if(route.includes(i)){
        strip(m,-6.28,.08,-5.99,z,.680,.054,c);
        for(let j=0;j<3;j++){
          const x=2.56-.1*Math.sin(t*3+j)+j*.48;
          m.tile(x,.692,z+.66,.16,.075,c);
        }
      }
      const renderQ=Math.min(Math.max(0,q-1),11);
      for(let j=0;j<renderQ;j++){
        const mod=j%9,movement=t===0?0:Math.min(1,s.dispatch[i]+speeds[i]*fraction),
          x=3.24-mod*.81+((mod%3+.2)*movement*.07),yy=j>=9?1.01:.60,
          side=j>=9?.19:(mod%2?.15:-.15);
        packageAt(m,x,yy,z+side,(j+i+s.shift)%4,((j%3)-1)*.08,s.foundryJob);
        if(s.district&&!s.foundryJob)m.box(x,yy+.385,z+side,.10,.05,.35,dyes[s.district%4]);
      }
      if(q>9){
        m.box(3.55,.93,z-.68,.22,.08,.24,'873f32');
        m.box(3.55,1.01,z-.68,.12,.13,.13,Math.sin(t*3)>-.2?'ef8860':'ab533b');
      }else if(q>0){
        m.box(3.55,.94,z-.68,.16,.13,.17,i===0?'d7a36b':'76c7a6');
      }
      const phase=Math.min(1,s.dispatch[i]+speeds[i]*fraction);
      transferRig(m,z,i,phase,q>0,t===0,s.foundryJob);
      // Dispatch uses the nearest queued parcel; keep the receiving end clear
      // of a second crate. The attendant watches the transfer from the aisle.
      person(m,3.54+(q>0?.23*Math.sin(t*.96+i):0),z+.98,i,q>0?t:0);
      if(s.upgrades.crew){person(m,2.50+.37*Math.sin(t*1.21+i),z-.96,i+1,t);}
    }
    for(let j=0;j<Math.min(s.inbound,10);j++){
      const i=j%4,stack=Math.floor(j/4),x=-7.18-(i%2)*.52,z=.54+Math.floor(i/2)*.54;
      packageAt(m,x,stack*(s.foundryJob?.256:.39),z,j,-.06+i*.05,s.foundryJob);
    }
    const blend=(s.feed+t*.28)%1;
    if(s.inbound||s.q[0]+s.q[1]){
      const i=sim.intakeDock(s);
      packageAt(m,-6.58+.77*blend,.55,lerp(.08,i===0?-2.05:1.94,blend),i+1,0,s.foundryJob);
    }
    return m;
  }
  function rain(t){
    const r=[];
    for(let i=0;i<75;i++){
      const f=(i*113%997)/997,p=(i*73%631)/631,g=(i*71%233)/233;
      const x=f*20-9.8,z=i%3===0?4.78+(i%9)*.13:i%3===1?-5.15-p*1.50:8.43+p*1.17,y=5.5-((g+t*(.54+(i%5)*.024))%1)*5.5;
      const pt=i%3===2?[z,y,f*11-5.7]:[x,y,z];
      r.push(...pt,.47,.61,.61,.25,pt[0]+.035,pt[1]-.27,pt[2]-.025,.54,.65,.64,.05);
    }
    return new Float32Array(r);
  }
  function basis(canvas,turn){
    const back=unit(turn?[-.59,.73,.94]:[.53,.80,1.13]),right=unit(cross([0,1,0],back)),up=cross(back,right),center=[-.19,.92,-.38];
    const aspect=canvas.width/canvas.height,scaleX=Math.max(10.25,5.25*aspect),scaleY=scaleX/aspect;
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
    return (s,t,turn,fraction)=>{
      const v=basis(canvas,turn);
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(uniforms.uR,v.right);gl.uniform3fv(uniforms.uU,v.up);gl.uniform3fv(uniforms.uB,v.back);gl.uniform3fv(uniforms.uC,v.center);gl.uniform2f(uniforms.uScale,v.scaleX,v.scaleY);
      draw(staticBuffer,staticVerts.length,gl.TRIANGLES);upload(dynamic(s,t,fraction).vertices(),gl.TRIANGLES);upload(rain(t),gl.LINES);
    };
  }
  function fallback(canvas){
    const ctx=canvas.getContext('2d'),depot=buildDepot();
    let cache=null,staticLayer=document.createElement('canvas');
    function projection(v){return p=>{const b=sub(p,v.center);return[(.5+.5*dot(b,v.right)/v.scaleX)*canvas.width,(.5-.5*dot(b,v.up)/v.scaleY)*canvas.height]};}
    function paint(c,faces,v,proj){
      const list=faces.map(f=>({...f,z:f.vertices.reduce((n,p)=>n+dot(p,v.back),0)/f.vertices.length})).sort((a,b)=>a.z-b.z);
      for(const {vertices:points,color} of list){
        c.fillStyle='rgb('+color.slice(0,3).map(n=>Math.floor(255*n)).join(',')+')';
        c.beginPath();points.forEach((p,i)=>{const q=proj(p);if(i)c.lineTo(...q);else c.moveTo(...q);});c.closePath();c.fill();
      }
    }
    return (s,t,turn,fraction)=>{
      const v=basis(canvas,turn),proj=projection(v),key=canvas.width+':'+canvas.height+':'+turn;
      if(cache!==key){
        staticLayer.width=canvas.width;staticLayer.height=canvas.height;
        const a=staticLayer.getContext('2d',{alpha:false});
        a.fillStyle='#202329';a.fillRect(0,0,canvas.width,canvas.height);
        let start=0;for(const end of depot.layerEnds){paint(a,depot.faces.slice(start,end),v,proj);start=end;}
        cache=key;
      }
      ctx.drawImage(staticLayer,0,0);paint(ctx,dynamic(s,t,fraction).faces,v,proj);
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
    const renderer=draw;
    let previousTick=-1,beatTime=0;
    draw=(s,t,turn)=>{
      if(s.tick!==previousTick||t<beatTime){previousTick=s.tick;beatTime=t;}
      renderer(s,t,turn,t>0?Math.max(0,Math.min(t-beatTime,root.DepotSim.DT)):0);
    };
    resize();return {draw,type,canvas};
  }
  root.DepotView={make};
})(globalThis);
