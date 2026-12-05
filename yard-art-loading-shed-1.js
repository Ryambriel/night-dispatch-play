'use strict';
/*
 * GOODS IN / north elevation.
 * Original, stationary plates for the Loading Shed. All dimensions are in
 * the 480-unit yard coordinate system. The working plant (people, freight,
 * hoist and trucks) is a separate layer and is deliberately absent here.
 */
(function (root) {
  const C = {
    sky: '#667d79', distance: '#526865', far: '#415855',
    deep: '#1b2929', darkest: '#162322', iron: '#2a3d3b',
    steel: '#405750', seam: '#52675d', leaf: '#687c69',
    mint: '#a7b298', sage: '#8f9d83', wall: '#d9cfaa',
    stone: '#b5b49a', cream: '#f2e3b8', light: '#ffe8a9',
    soot: '#374640', road: '#405652', roadNear: '#384b48',
    rust: '#955943', ox: '#a86143', sign: '#a84e37', red: '#b95f41',
    tar: '#2a3b38', edge: '#baaa85'
  };

  // A narrow set of brush-built letters, only for the two painted markings
  // on the building. Works without font files or browser-dependent metrics.
  const glyph = {
    'G': [[3.6,.7,2.9,0,.8,0,0,.8,0,4.7,.8,5.5,3.5,5.5,3.5,3.2,2.1,3.2]],
    'O': [[.8,0,2.7,0,3.5,.9,3.5,4.6,2.7,5.5,.8,5.5,0,4.6,0,.9,.8,0]],
    'D': [[0,0,1.9,0,3.5,1.4,3.5,4.1,2,5.5,0,5.5,0,0]],
    'S': [[3.3,.3,.9,0,.1,.8,.2,2,3.0,3.4,3.5,4.1,3.3,5,2.5,5.5,.1,5.2]],
    'I': [[1.6,0,1.6,5.5]],
    'N': [[0,5.5,0,0,3.5,5.5,3.5,0]],
    '0': [[.9,0,2.4,0,3.4,1,3.4,4.5,2.5,5.5,.9,5.5,0,4.5,0,1,.9,0]],
    '2': [[0,1,.8,0,2.6,0,3.5,.8,3.5,1.8,0,5.5,3.5,5.5]]
  };

  function paint(ctx, wide) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, 480, 480); ctx.clip();
    ctx.lineCap = 'butt'; ctx.lineJoin = 'bevel';
    const rect = (x,y,w,h,ink) => {ctx.fillStyle=ink; ctx.fillRect(x,y,w,h);};
    const poly = (p,ink) => {
      ctx.beginPath(); ctx.moveTo(p[0],p[1]);
      for(let i=2;i<p.length;i+=2) ctx.lineTo(p[i],p[i+1]);
      ctx.closePath(); ctx.fillStyle=ink; ctx.fill();
    };
    const line = (p,ink,width=1) => {
      ctx.beginPath(); ctx.moveTo(p[0],p[1]);
      for(let i=2;i<p.length;i+=2) ctx.lineTo(p[i],p[i+1]);
      ctx.strokeStyle=ink; ctx.lineWidth=width; ctx.stroke();
    };
    const circle = (x,y,r,ink) => {
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=ink; ctx.fill();
    };
    const oval = (x,y,rx,ry,ink) => {
      ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2); ctx.fillStyle=ink; ctx.fill();
    };
    const words = (x,y,str,k,ink) => {
      let pen=x;
      for(const letter of str) {
        const d=glyph[letter]; if (d) {
          for(const part of d) {
            const path=[];
            for(let i=0;i<part.length;i+=2) path.push(pen+part[i]*k,y+part[i+1]*k);
            line(path,ink,.83*k);
          }
        }
        pen+=(letter===' '?2.7:letter==='I'?3.5:5.1)*k;
      }
    };

    // The distant water tower and close shed are drawn in different inks.
    // No landscape photo, mist, stars, gradients, rain filter or lit outlines.
    rect(0,0,480,480,C.sky);
    poly([0,103,17,103,17,96,41,96,41,102,99,102,112,94,145,94,145,105,
      202,105,221,97,263,97,263,111,320,111,320,99,345,99,345,91,
      364,91,364,101,395,101,421,95,445,95,445,104,480,104,480,155,0,155],C.distance);
    // A low riveted tank: the ring, braces and overflow pipe describe its
    // construction. Keep the skyline quiet rather than scattering chimneys.
    line([388,53,381,103],C.far,3.2); line([420,53,428,103],C.far,3.2);
    line([387,64,423,86,384,86,421,64],C.far,1.3);
    line([390,49,423,49,427,54,427,83],C.distance,1.2);
    poly([380,32,385,28,402,23,419,27,426,31,426,35,380,35],C.far);
    poly([382,35,425,35,424,52,418,56,390,56,383,53],C.far);
    rect(380,34,47,2,C.distance); rect(385,51,37,1,C.distance);
    line([396,36,396,50],C.distance,.9);
    line([414,35,414,52],C.distance,.9);

    // North-light roof: three saw teeth with narrow glazed returns. One
    // gable was re-sheeted; the other two still carry tar-paper seams.
    const roof=[0,109,73,65,84,65,84,103,171,47,184,47,184,93,
      260,48,274,48,274,97,310,86,326,98,326,155,0,155];
    poly(roof,C.iron);
    poly([0,109,73,65,73,117,0,135],C.steel);
    poly([84,103,171,47,171,118,84,124],'#41534c');
    poly([184,93,260,48,260,119,184,119],C.steel);
    poly([274,97,310,86,320,97,320,118,274,119],C.soot);
    // The steep faces form real, narrow panes. The pitch on the middle
    // light remains legible even when the roof is partially cropped.
    for(const [x,y,w,h] of [[74,69,7,34],[172,51,9,42],[261,52,10,45]]) {
      rect(x,y,w,h,C.deep);
      rect(x+1.5,y+1,w-3,h-3,'#84978a');
      poly([x+1.5,y+h*.55,x+w-1.5,y+h*.43,x+w-1.5,y+h-2,x+1.5,y+h-2],C.leaf);
      rect(x,y+h*.58,w,1.7,C.iron);
    }
    line([0,107,73,63,84,63],C.edge,1.7);
    line([84,101,170,45,184,45],C.edge,2.0);
    line([185,91,260,46,274,46],C.edge,1.5);
    line([275,95,310,84,326,96],C.seam,1.8);
    poly([126,76,138,69,137,88,125,94],'#627062');
    line([126,77,137,70],C.sage,.9);
    line([23,103,70,75],C.seam,.9); line([25,109,70,82],C.seam,.7);
    line([207,96,257,67],C.seam,.9); line([226,92,255,75],C.seam,.7);

    // Behind the last tooth the old masonry bay continues out of frame.
    // Damp coursing is all large, selective cuts, not a procedural brick fill.
    rect(309,101,171,226,'#354843');
    rect(310,101,170,5,C.sage); rect(310,106,170,6,C.deep);
    poly([310,111,480,111,480,118,318,118,318,135,310,135],'#596c60');
    rect(316,118,164,3,C.iron);
    rect(321,124,159,2,C.steel);
    line([352,131,366,131,366,125],C.seam,.8);
    line([367,134,396,134,396,132],C.seam,.85);
    line([430,129,455,129,455,124],C.seam,.8);
    line([452,143,471,143],C.seam,.9);

    // There is a shallow arched relieving header above the loading shutter.
    // The arch is masonry rather than a label/card over the operator's head.
    ctx.beginPath(); ctx.moveTo(342,185);
    ctx.quadraticCurveTo(401,133,467,184);
    ctx.lineTo(467,194); ctx.quadraticCurveTo(405,145,342,195);
    ctx.closePath(); ctx.fillStyle=C.seam; ctx.fill();
    ctx.beginPath(); ctx.moveTo(347,188);
    ctx.quadraticCurveTo(404,144,462,187); ctx.lineTo(462,194);
    ctx.quadraticCurveTo(404,157,347,195); ctx.closePath(); ctx.fillStyle=C.iron; ctx.fill();
    // Joints lie *inside* the arch ring. One central dressed keystone sits
    // between the smaller end bricks rather than sprouting from the roofline.
    const archPoint=(t,inside)=>{
      const u=1-t;
      const pts=inside?[342,195,405,145,467,194]:[342,185,401,133,467,184];
      return [u*u*pts[0]+2*u*t*pts[2]+t*t*pts[4],
        u*u*pts[1]+2*u*t*pts[3]+t*t*pts[5]];
    };
    for(const t of [.10,.24,.39,.60,.76,.90]){
      const o=archPoint(t,false),i=archPoint(t,true);
      line([o[0],o[1]+.45,i[0],i[1]-.6],C.iron,1.15);
    }
    const keyA=archPoint(.466,false),keyB=archPoint(.544,false),
      keyC=archPoint(.529,true),keyD=archPoint(.482,true);
    poly([...keyA,...keyB,...keyC,...keyD],'#6c7d6d');
    rect(344,188,120,132,C.darkest);
    rect(349,195,110,117,C.iron);
    // A few broad, offset courses describe the corrugated door; a hundred
    // uniform horizontal stripes would only vibrate on a small display.
    for(const [y,w] of [[200,106],[210,110],[221,108],[233,110],
                        [246,110],[260,105],[276,108],[294,109]]) {
      rect(349,y,w,1.7,C.steel);
      rect(349,y+2,w,.85,C.darkest);
    }
    rect(351,306,105,4,C.deep); rect(344,316,121,5,C.soot);
    // Brush-painted, slightly incomplete bay number. No brand/title.
    words(389,230,'02',3.1,'#869485');
    rect(386,236.4,37,.9,C.iron);
    rect(468,182,3.4,127,C.deep); rect(469,183,.8,122,C.seam);
    poly([466,306,474,306,474,324,465,324],C.iron);
    // The counterweight wire, spring clip and patch of replaced lintel are
    // confined to the jamb opposite the character animation.
    line([476,142,476,176,473,181],C.darkest,1.5);
    rect(474,157,4,2.4,C.sage);

    // Foreground canopy and the sectional cut. The unequal wall, roof and
    // doorway widths are deliberate; this is an elevation, not a dollhouse
    // on a decorative plinth.
    poly([0,118,312,117,327,130,327,166,0,166],C.iron);
    poly([0,121,308,120,322,131,0,131],C.seam);
    rect(0,129,323,6,C.deep); rect(0,135,325,25,C.steel);
    rect(0,136,322,1.2,'#728372');
    poly([206,137,302,137,302,158,212,158],C.soot);
    rect(304,136,4,23,C.iron);
    line([0,153,20,153,22,150,25,150],C.seam,1.1);
    rect(0,159,331,7,C.darkest);
    rect(0,166,328,3,C.edge);
    // Goods-in plate fixed to the beam, not floating UI. Its four holes
    // are the only pinpoints on the broad enamel field.
    poly([25,137,105,137,105,156,24,156,24,140],C.iron);
    poly([25,136,104,136,104,153.5,25,153.5],C.sign);
    rect(26,137,76,1,'#cf9170');
    words(34.5,140.0,'GOODS IN',1.55,C.cream);
    circle(28.8,145,.85,C.deep); circle(100,145,.85,C.deep);
    // The old overhead door slides into an exposed pocket, hence the
    // visible hollow section at the open end of the hall.
    poly([310,135,322,135,329,140,329,163,316,163],C.deep);
    line([318,141,325,145,325,158],C.seam,1.2);

    // Packing room. High glass, painted render and linoleum are distinct,
    // untextured values. Moving parcels must read from the road.
    rect(0,169,308,131,C.stone);
    rect(16,173,281,115,C.wall);
    poly([16,173,297,173,297,180,101,180,20,199,16,199],C.stone);
    poly([132,180,198,180,138,217,91,217],'#e5d9b3');
    rect(16,228,285,60,C.sage);
    rect(16,227,285,2.2,C.leaf);
    poly([16,230,62,230,58,251,49,252,46,276,16,276],'#86977f');
    poly([262,230,297,230,297,288,258,288,258,258,262,258],'#9fa78c');
    // Industrial sash window, with a single tilted ventilating pane.
    rect(32,182,74,35,C.stone);
    rect(31,180,74,35,C.iron);
    rect(34,183,68,29,'#82988b');
    rect(35,183,21,13,'#a0ae97');
    poly([59,183,79,183,79,196,59,194],'#9db09e');
    rect(82,183,19,13,C.sage);
    poly([34,200,54,200,37,211,34,211],C.mint);
    poly([59,200,79,200,70,203,59,207],C.mint);
    rect(55.5,182,2.5,31,C.steel); rect(78.5,182,2.5,31,C.steel);
    rect(32,196,71,2.5,C.iron);
    line([56,185,76,185,79,195,58,193,56,185],C.iron,1);
    rect(29,214,78,2,C.soot);
    rect(30,216,75,1.6,'#b5a985');
    // Old paper slips hung between the window and the hanging lamp. Only
    // three shapes: the player's eye should come back to actual work.
    line([124,197,164,197],C.leaf,1.5);
    poly([126,199,137,198,137,210,128,211],C.cream);
    poly([141,199,152,199,152,209,140,208],C.edge);
    rect(126,198,26,1.5,C.seam);
    // A distinct enamel shade lights the transfer; the light is represented
    // by the actual lamp and colour of the room rather than a fake halo.
    line([224,169,224,181],C.iron,1.5);
    rect(220,181,8,3,C.soot);
    poly([220,183,228,183,235,189,237,190.5,211,190.5,213,188.5],C.iron);
    rect(212,190,24,1.5,C.light);
    oval(224,191.3,3.6,1.4,C.light);
    // An aged conduit has one offset at the footing; no arbitrary wall
    // noise behind the low contrast parcel shapes.
    line([296,173,296,206,292,209,292,224],C.stone,1.6);
    rect(289.5,214,4.5,6,C.leaf); rect(290.5,215,2.5,2,C.stone);
    rect(0,169,17,130,C.deep);
    rect(11,171,4,127,C.seam);
    rect(15,171,2,127,C.mint);
    poly([0,171,11,171,9,200,0,203],C.iron);
    // Nonstructural post behind the hoist: it ends above the lift opening.
    rect(301,168,9,77,C.deep); rect(301,168,2.4,77,C.edge);
    poly([309,169,330,169,330,177,316,177,309,187],C.iron);
    line([309,191,328,172],C.steel,2.3);
    rect(309,237,4,7,C.seam);
    // Floor level and the shallow exposed underside of the depot slab.
    poly([0,286,279,286,289,292,286,300,0,301],C.stone);
    poly([0,290,285,290,289,292,288,294,0,294],C.edge);
    poly([0,294,288,294,287,302,0,305],C.iron);
    line([0,295,286,295],C.mint,1.5);
    // A protected back-stock platform. Actual freight is dynamic.
    rect(29,277,68,4,C.iron); rect(29,276,67,1.8,C.edge);
    rect(34,281,5,8,C.steel); rect(83,281,5,8,C.steel);
    // Conveyor: fixed roller bodies and cast footings. Its top edge is
    // 280. The driven belt marks and travelling freight are animated later.
    line([118,284,119,294],C.iron,4.2);
    line([148,285,143,294],C.steel,3.2);
    line([224,285,226,294],C.iron,4.2);
    line([260,285,259,294],C.iron,3.4);
    rect(115,292.6,9,2,C.soot); rect(221,292.6,10,2,C.soot);
    poly([106,278,273,278,280,280,279,286,110,286,105,283],C.deep);
    rect(109,279.5,165,2,C.stone);
    for(let x=114;x<277;x+=12){
      poly([x,280.2,x+3.5,280.2,x+4.4,283.5,x+.7,283.5],C.leaf);
    }
    rect(111,284,162,2.5,C.steel);
    circle(109.3,282.4,2.2,C.seam); circle(276.5,282.3,2.3,C.sage);
    line([127,287,144,291,162,287],C.seam,1.4);
    // The lower apron is parged concrete, patched once in a different mix.
    // No false belt, fake truck, arbitrary supply bars or unattached crates.
    poly([0,304,288,301,292,306,288,338,275,344,0,352],C.steel);
    poly([0,307,80,305,78,343,0,347],C.seam);
    poly([155,307,246,306,247,336,227,340,155,342],C.soot);
    line([188,309,188,331,182,337],C.steel,.9);
    // Recessed maintenance hatch; not a second competing loading bay.
    rect(96,314,34,25,C.iron); rect(98,316,29,23,C.soot);
    for(let y=319;y<=329;y+=4) rect(101,y,23,1.2,C.steel);
    rect(119,333,5,1.5,C.seam);
    // Two worn timber rubbing blocks on the edge of the original slab.
    poly([170,301,176,301,177,317,174,321,171,319],C.deep);
    rect(171,302,1.2,14,C.leaf);
    poly([260,300,266,300,267,317,264,320,261,318],C.deep);
    rect(261,302,1.2,12,C.leaf);
    poly([0,348,277,339,288,336,289,342,277,346,0,355],C.deep);
    // Two courses of steps at the quiet end, never over the animated lift.
    poly([0,332,22,332,22,339,36,339,36,345,49,345,49,352,0,355],C.iron);
    line([0,332,21,332],C.sage,1.4); line([6,339,35,339],C.leaf,1.4);
    line([17,345,48,345],C.seam,1.25);
    // Finish the dock-right floor before laying the road underneath.
    poly([290,317,480,317,480,342,286,350],C.soot);
    rect(346,320,117,3,C.steel);
    line([425,324,480,323],C.seam,.9);

    // Cambered service road, not a striped racing lane. One long puddle,
    // slightly below the lorry, catches wedges of lit wall from across it.
    poly([0,354,287,342,480,337,480,439,0,439],C.road);
    poly([0,355,285,342,480,337,480,345,272,348,0,361],C.roadNear);
    poly([0,407,85,402,152,402,166,404,106,404,0,413],C.roadNear);
    poly([0,423,86,421,221,421,300,418,480,417,480,443,0,443],C.roadNear);
    // Distinctive paint wear: one inset survey line and a repaired seam.
    line([7,367,82,364,126,364],C.steel,1);
    line([429,362,449,365,470,364,480,366],C.roadNear,1.2);
    poly([167,406,216,402,257,401.5,273,400,354,397.5,349,396.5,393,395.5,
      423,396,395,398,393,399,366,400.5,342,401,348,402,294,403,284,404.6,
      239,405,218,407,180,407], '#536961');
    poly([201,404.4,217,402.7,251,401.9,247,403.1,233,403.8,229,404.7,
      210,405.3], '#a2a18a');
    poly([236,404,278,402,309,402,298,403.2,266,404.5], '#819182');
    poly([306,400.8,341,399,369,398.6,364,399.5,333,400.8], '#87907a');
    line([307,403.6,342,402.9,361,402.7],C.roadNear,1);
    // The opposite pavement is close to the viewer. Uneven stone joints
    // and a low wet curb anchor the plate without framing it like a card.
    poly([0,428,480,423,480,480,0,480],C.tar);
    poly([0,428,480,423,480,428,0,434],C.seam);
    line([0,428,193,426.5,217,427,480,423],C.sage,1.2);
    poly([0,435,86,433,84,444,0,448],C.iron);
    poly([145,432,231,430,226,438,143,440],C.iron);
    line([85,429,82,434],C.deep,1.5); line([230,426.3,227,431],C.deep,1.5);
    line([372,424.5,369,429],C.deep,1.5);
    // One bicycle belongs to the one person on the shift. A readable,
    // cropped foreground silhouette; not another uniformly spaced prop.
    const wheel=(x,y,r)=>{
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2);
      ctx.strokeStyle=C.darkest; ctx.lineWidth=2.1; ctx.stroke();
      ctx.beginPath(); ctx.arc(x,y,r-1.3,Math.PI*1.06,Math.PI*1.89);
      ctx.strokeStyle=C.leaf; ctx.lineWidth=.65; ctx.stroke();
      line([x-r+.9,y-1,x+r-.9,y+1],C.steel,.65);
      line([x+1,y-r+.9,x-1,y+r-.9],C.steel,.65);
    };
    wheel(27,430,10.2); wheel(57,430,10.2);
    line([27,430,36,415.7,42,429.5,27,430,47.7,417.2,53,416,57,430],C.darkest,2);
    line([37,417,48,418,41.5,429],C.rust,1.8);
    line([36.5,417,34,411.7,30.8,411.7],C.darkest,1.6);
    line([30,411.4,38,411.4],C.deep,2.6);
    line([52.5,416,51,411.5,54.5,409.4,57,410],C.darkest,1.8);
    line([42,429.5,45,431,47,431],C.darkest,1.4);
    // Rear stand and a single oilcloth pannier make a specific commuter bike.
    line([18,418.8,30.5,419,26,428],C.darkest,1.3);
    poly([22,420,30,420.3,28.2,426.2,20.5,425.5],C.soot);
    if(wide) line([22.5,421,29,421.4],C.leaf,.7);
    ctx.restore();
  }

  // Most drawings are static while parcels, carriers and lines move. Bake
  // just this plate once per scale; on older Canvas implementations, direct
  // drawing is an equivalent fallback. Cache is weak per canvas context.
  const cache = new WeakMap();
  function draw(ctx,wide,view) { // view framing is the renderer's responsibility.
    if(!ctx) return;
    const transform=ctx.getTransform && ctx.getTransform();
    const scale=transform ? Math.max(Math.hypot(transform.a,transform.b),Math.hypot(transform.c,transform.d)) : 1;
    const pixel=Math.ceil(Math.max(1,Math.min(4,scale))*2)/2;
    const side=Math.round(480*pixel);
    const key=side+'-'+(wide?1:0);
    let item=cache.get(ctx);
    if(!item||item.key!==key) {
      let surface;
      try {
        if(typeof OffscreenCanvas!=='undefined') surface=new OffscreenCanvas(side,side);
        else if(ctx.canvas && ctx.canvas.ownerDocument) {
          surface=ctx.canvas.ownerDocument.createElement('canvas');
          surface.width=side; surface.height=side;
        }
        const layer=surface && surface.getContext('2d');
        if(layer) {
          layer.setTransform(pixel,0,0,pixel,0,0);
          paint(layer,!!wide); item={key,surface}; cache.set(ctx,item);
        }
      } catch(_) { /* Direct drawing works even where a second surface is denied. */ }
    }
    if(item && item.key===key) ctx.drawImage(item.surface,0,0,480,480);
    else paint(ctx,!!wide);
  }
  root.LoadingShedArt={draw};
})(globalThis);
