function modernView(art, prefs) {
  'use strict';
  const $ = id => document.getElementById(id);
  const wood=$('wood'), board=$('board'), ctx=board.getContext('2d');
  const tray=$('forecast'), bonus=$('float');
  const {step, pad, center, colors, names, ball, box, disc} = art;
  const R=40.5, TAU=2*Math.PI;
  let field, forecast, chosen=-1, hover=-1, keyboard=-1, routes=[];
  let request, pickedAt, invalid=-1, invalidAt=-1000, busy=false;
  let paused=false, floatMotion;
  const instant=()=>prefs.pace==='none';
  const speed=()=>prefs.pace==='fast' ? .59 : 1;
  const canGuide=()=>chosen!==-1 && hover!==-1 && prefs.guide && !busy;

  art.emblem($('emblem'));
  function size() {
    const w = board.getBoundingClientRect().width;
    const pixels = Math.min(2400,Math.max(1,Math.round(w*devicePixelRatio)));
    if (wood.width===pixels && wood.height===pixels) return;
    const scale=pixels/1000;
    wood.width=wood.height=board.width=board.height=pixels;
    const base=wood.getContext('2d',{alpha:true});
    base.setTransform(scale,0,0,scale,0,0);
    base.imageSmoothingQuality='high';
    art.board(base);
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.imageSmoothingQuality='high';
    if (!busy && field) draw();
  }
  new ResizeObserver(size).observe(wood);
  window.addEventListener('resize', size);
  size();

  function drawForecast(slot=-1) {
    art.rack(tray,forecast,prefs.marks,slot);
    const values=forecast.filter(n=>n);
    tray.setAttribute('aria-label',values.length?'下一组，'+values.map(i=>names[i]).join('、'):'没有下一组');
  }
  function tile(i,fill,stroke,width=3,offset=6) {
    const [x,y]=center(i), s=step-2*offset;
    box(ctx,x-s/2,y-s/2,s,s,7,fill,stroke,width);
  }
  function route(list,t=1) {
    ctx.save();
    ctx.lineJoin=ctx.lineCap='round';
    ctx.beginPath();
    list.forEach((i,n)=>{
      const p=center(i);
      if (n) ctx.lineTo(...p); else ctx.moveTo(...p);
    });
    ctx.globalAlpha=t;
    ctx.strokeStyle='#6f32064d';
    ctx.lineWidth=8;
    ctx.stroke();
    ctx.strokeStyle='#fff6c6ed';
    ctx.lineWidth=5;
    ctx.setLineDash([2,13]); ctx.stroke();
    ctx.restore();
  }
  function draw(now=performance.now(), effect=null) {
    if (!field) return;
    ctx.clearRect(0,0,1000,1000);
    const shaking=now-invalidAt < 330;
    if (chosen>=0 && !busy) {
      const value=field[chosen];
      tile(chosen,'#fff6b255','#fff6af',4);
      if (canGuide() && routes[hover]) {
        const [x,y]=center(hover);
        route(routes[hover]);
        tile(hover,'#fff7ca40','#ffffcd',3);
        ball(ctx,value,x,y,36,{alpha:.46,marks:prefs.marks});
      } else if (canGuide() && !field[hover]) {
        tile(hover,'#ac2f1f38','#b74732b3',3);
      }
      if (shaking && invalid>=0) tile(invalid,'#b31f114f','#ffe7a4',3.5);
    } else if (!busy && hover>=0 && field[hover]) {
      tile(hover,'#fff0c12e',null);
    }
    if (keyboard>=0 && !busy) {
      tile(keyboard,null,'#462b1c',6);
      tile(keyboard,null,'#fff8c6',3);
    }
    const phase=instant()?0:((now-pickedAt)/(720*speed()))%1;
    for(let i=0;i<81;i++) {
      if(!field[i]) continue;
      let [x,y]=center(i);
      const jump=chosen===i && !instant();
      if (shaking && jump) {
        const age=Math.max(0,(now-invalidAt)/330);
        x+=Math.sin(age*TAU*3)*9*(1-age);
      }
      ball(ctx,field[i],x,y,R,{
        lift:jump?38*phase*(1-phase):0,
        squash:jump?1-.09*Math.pow(Math.abs(2*phase-1),8):1,marks:prefs.marks
      });
    }
    if (effect) effect(ctx);
  }
  function animateSelected(now) {
    request=null;
    if (busy || paused || chosen<0) return;
    draw(now);
    if (!instant() || now-invalidAt < 350) request=requestAnimationFrame(animateSelected);
  }
  function update() {
    if (busy) return;
    draw();
    if (!paused && !request && chosen>=0 && (!instant() || performance.now()-invalidAt < 350)) {
      request=requestAnimationFrame(animateSelected);
    }
  }
  function pause(value) {
    paused=value;
    if (paused && request) {
      cancelAnimationFrame(request);
      request=null;
    }
    if (!paused) update();
  }
  function choose(i,paths=[]) {
    chosen=i; routes=paths;
    pickedAt=performance.now();
    invalid=-1;
    invalidAt=-1000;
    update();
  }
  function target(i,key=false) {
    if (hover===i && keyboard===(key?i:-1)) return;
    hover=i;
    keyboard=key?i:-1;
    if (!key) board.style.cursor=i>=0 && (field[i] || chosen>=0)?'pointer':'';
    update();
  }
  function blocked(i) {
    invalid=i; invalidAt=performance.now(); update();
  }
  function show(state) {
    field=state.board.slice(); forecast=state.next.slice();
    chosen=keyboard=hover=-1; routes=[];
    busy=false; board.style.cursor='';
    board.setAttribute('aria-busy','false');
    drawForecast();
    update();
  }
  function transition(ms,paint) {
    if (instant()) return Promise.resolve();
    const duration=ms*speed(), start=performance.now();
    return new Promise(resolve=>{
      function next(now) {
        const t=Math.min(1,Math.max(0,(now-start)/duration));
        draw(now,c=>paint(t,c));
        if (t===1) resolve(); else requestAnimationFrame(next);
      }
      next(start);
    });
  }
  function scoreFloat(e) {
    if (!e.points || instant()) return;
    floatMotion?.cancel();
    const [x,y]=center(e.index);
    const low=y<180;
    bonus.hidden=false;
    bonus.textContent='+'+e.points;
    bonus.style.left=Math.max(11,Math.min(89,x/10))+'%';
    bonus.style.top=(y/10+(low?6:-3))+'%';
    floatMotion=bonus.animate([
      {opacity:0,transform:'translate(-50%,-35%) scale(.58)'},
      {opacity:1,transform:'translate(-50%,-64%) scale(1.06)',offset:.22},
      {opacity:1,transform:'translate(-50%,-110%) scale(1)',offset:.68},
      {opacity:0,transform:'translate(-50%,-150%) scale(.96)'}
    ],{duration:820*speed(),easing:'ease-out'});
    floatMotion.onfinish=()=>{bonus.hidden=true;};
  }
  async function play(result, sound, scored) {
    busy=true; chosen=-1; hover=-1;
    board.style.cursor='';
    board.setAttribute('aria-busy','true');
    for(const e of result.events) {
      if(e.kind==='move') {
        const path=e.path, steps=path.length-1;
        field[path[0]]=0;
        await transition(Math.min(920,92*steps+58),(t,c)=>{
          const p=steps*(t-.095*Math.sin(TAU*t));
          const i=Math.min(steps-1,Math.max(0,Math.floor(p))), f=p-i;
          const [x0,y0]=center(path[i]), [x1,y1]=center(path[i+1]);
          if (prefs.guide && steps-i>1) route(path.slice(i),.66*(1-t));
          ball(c,e.color,x0+(x1-x0)*f,y0+(y1-y0)*f,R,
            {lift:Math.sin(f*Math.PI)*5,marks:prefs.marks});
        });
        field[path[steps]]=e.color;
        sound('move');
      } else if(e.kind==='add') {
        drawForecast(e.slot);
        sound('add',e.slot);
        await transition(176,(t,c)=>{
          const [x,y]=center(e.index);
          const scale=t<.7?Math.sin(t/.7*Math.PI/2):1;
          ball(c,e.color,x,y,Math.max(.01,R*scale),{lift:26*(1-t)*(1-t),
            squash:1-.2*Math.sin(Math.PI*Math.max(0,t-.63)/.37),marks:prefs.marks});
        });
        field[e.index]=e.color;
        forecast[e.slot]=0;
      } else if(e.kind==='clear') {
        for(const i of e.cells) field[i]=0;
        sound('clear',e.points);
        scoreFloat(e);
        await transition(371,(t,c)=>{
          for(const i of e.cells) {
            const [x,y]=center(i);
            if (t<.79) {
              const size=R*(t<.25?1+.1*Math.sin(t*2*Math.PI):1.1*Math.sqrt(1-(t-.25)/.54));
              ball(c,e.color,x,y,size,{alpha:Math.min(1,(.8-t)*2.6),marks:prefs.marks});
            }
            disc(c,x,y,R*(1+.23*t),'rgba(255,248,213,'+.73*Math.sin(t*Math.PI)*(1-t)+')');
            for(let n=0;n<8;n++) {
              const a=(n/8+i*.331)*TAU, d=(21+t*43)*(1+.16*Math.sin(i+n));
              const xx=x+Math.cos(a)*d, yy=y+Math.sin(a)*d+t*t*10;
              disc(c,xx,yy,4.6*Math.sin(t*Math.PI),n%2?'#fff6bc':colors[e.color][1]);
            }
          }
        });
        if (e.points) scored();
      }
    }
    const key=keyboard;
    show(result.state);
    if(key>=0) target(key,true);
  }
  function index(x,y) {
    const bounds=board.getBoundingClientRect();
    const col=Math.floor(((x-bounds.left)/bounds.width*1000-pad)/step);
    const row=Math.floor(((y-bounds.top)/bounds.height*1000-pad)/step);
    return col>=0 && col<9 && row>=0 && row<9 ? row*9+col : -1;
  }
  return {board,index,show,choose,target,blocked,play,pause,
    repaint:()=>{drawForecast();update();},
    get selected(){return chosen;},get busy(){return busy;}
  };
}
