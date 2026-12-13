// 所有尺寸用 1000×1000 的棋盘坐标。木板只在尺寸变化时重新生成。
function createArt(source) {
  'use strict';
  const pad = 32, step = 104;
  const center = i => [pad + (i%9 + .5)*step, pad + (Math.floor(i/9) + .5)*step];
  const names = ['空格','红','紫','青','橙','绿','黑','蓝'];
  const colors = [
    [],
    ['#ff8270','#ff3931','#da0916','#6b0611','#ff8759'],
    ['#ff93f3','#fa3adc','#c211a1','#6b155d','#ff86f1'],
    ['#92ffff','#12e0df','#04a8be','#025266','#85fff7'],
    ['#fff28b','#ffbc35','#e96b0b','#913206','#ffde66'],
    ['#b0ff75','#59df38','#16962b','#08431d','#baff82'],
    ['#6e5962','#48303a','#1b1018','#090609','#a65c49'],
    ['#8dbaff','#3573fe','#173cd7','#07166c','#71caff']
  ];
  function rng(seed) {
    return () => {
      seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
      return seed/4294967296;
    };
  }
  function surface(w,h=w) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c.getContext('2d');
  }
  function shape(c, x,y,w,h,r) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x,y,w,h,r);
    else {
      c.moveTo(x+r,y);
      c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r);
      c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath();
    }
  }
  function box(c,x,y,w,h,r,fill,stroke,line=1) {
    shape(c,x,y,w,h,r);
    if (fill) { c.fillStyle=fill; c.fill(); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=line; c.stroke(); }
  }
  function disc(c,x,y,r,fill,stroke,line=1) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2);
    if (fill) { c.fillStyle=fill; c.fill(); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=line; c.stroke(); }
  }
  function ramp(g, colors) {
    colors.forEach((v,i) => {
      if (Array.isArray(v)) g.addColorStop(v[0],v[1]);
      else g.addColorStop(i/(colors.length-1),v);
    });
    return g;
  }
  const linear = (c,x,y,x2,y2,...colors) => ramp(c.createLinearGradient(x,y,x2,y2), colors);
  const radial = (c,x,y,r,...colors) => ramp(c.createRadialGradient(x,y,0,x,y,r), colors);

  // 多层纤维和原版空白木纹叠加。深色外框按四条边的方向排木纹。
  const random = rng(6917);
  const lookup = Float32Array.from({length:65536},()=>random()-.5);
  function noise(x,y) {
    const ix=Math.floor(x), iy=Math.floor(y);
    const a=x-ix, b=y-iy, p=ix+(iy<<8);
    return ((1-a)*lookup[p&65535]+a*lookup[(p+1)&65535])*(1-b)
      + ((1-a)*lookup[(p+256)&65535]+a*lookup[(p+257)&65535])*b;
  }
  function grain(size, dark) {
    const rnd = rng(dark?1120:937);
    const c = surface(size);
    const image = c.createImageData(size,size), data=image.data;
    const base = dark ? [114,53,24] : [218,158,88];
    const k=1000/size;
    for (let y=0, i=0; y<size; y++) {
      for (let x=0; x<size; x++, i+=4) {
        const vertical = dark && Math.min(x,size-1-x)<Math.min(y,size-1-y);
        const u = k*(vertical?y:x), v = k*(vertical?x:y);
        const warp = 11*noise(u*.004,v*.008) + 2.3*noise(u*.015,v*.027);
        const t = v + warp + 1.2*Math.sin(u*.019+v*.008);
        const fiber = noise(u*.006,t*.5)*9 + noise(u*.027,t*1.5)*6;
        const ring = Math.sin(.49*t + 6*noise(u*.002,t*.08));
        const soft = noise(u*.003,t*.1)*13 + noise(u*.009,t*.031)*8;
        const difference = (rnd()-.5)*7 + (fiber + soft + ring*3 - (ring>.9?4:0))*(dark?1.6:1);
        data[i] = base[0]+difference;
        data[i+1] = base[1]+difference*.92;
        data[i+2] = base[2]+difference*.67;
        data[i+3] = 255;
      }
    }
    c.putImageData(image,0,0);
    return c.canvas;
  }
  function cloth() {
    const c = surface(196), rnd=rng(413), im=c.createImageData(196,196);
    for(let i=0; i<196*196; i++) {
      const t = rnd()*200 + (((i%196)+Math.floor(i/196))%2)*48;
      im.data.set([t,t,t,255],4*i);
    }
    c.putImageData(im,0,0);
    document.documentElement.style.setProperty('--cloth','url('+c.canvas.toDataURL()+')');
  }
  const maple = grain(1120,false), walnut = grain(768,true);
  const brass = (c, w, h) => linear(c,0,0,w,h,'#fbe3a3','#b37233','#ffe8a6','#99622f','#e4b665');
  function frame(c) {
    const engraved = brass(c,947,1100);
    box(c,0,0,1000,1000,35,'#331607');
    box(c,1.8,1,996.4,990,33,linear(c,0,0,0,990,'#ecae68','#8d461e','#391605'));
    c.save();
    shape(c,4,3,992,985,31);
    c.clip();
    c.drawImage(walnut,0,0,1000,1000);
    c.fillStyle = linear(c,0,0,0,990,'#ffbf6a48','#df7c3007','#39120031');
    c.fillRect(0,0,1000,1000);
    c.restore();
    box(c,6,5,988,980,28,null,'#fbca8844',3);
    box(c,12,11,976,969,24,null,'#301706a6',4.5);
    box(c,12,11,976,969,24,null,engraved,2.4);
    box(c,25,24,950,950,13,'#5c2b11','#300f02',6);
    box(c,27,26,946,946,11,'#4f250f',linear(c,0,0,0,960,'#321000','#602707','#da9552'),3);
    // 四角的黄铜折线、榫钉和斜边。
    for(let n=0;n<4;n++) {
      c.save(); c.translate(500,496); c.rotate(n*Math.PI/2); c.translate(-500,-496);
      c.strokeStyle='#efc987'; c.lineWidth=2.6; c.lineJoin='round';
      c.beginPath(); c.moveTo(11,69); c.lineTo(11,51); c.lineTo(19,43);
      c.lineTo(19,27); c.lineTo(31,15); c.lineTo(47,15); c.lineTo(55,7); c.lineTo(72,7); c.stroke();
      disc(c,28,24,6.6,'#492106','#c2894f',1.1);
      disc(c,28,23,4.8,radial(c,26,21,7,'#fff8d7','#dfad62','#895326'));
      c.restore();
    }
  }
  function square(c,x,y,tint) {
    const size=step-4;
    c.save();
    c.translate(x,y);
    box(c,1.4,2,size+1.7,size+1.5,7,'#371502','#36140060',2);
    box(c,1.2,.8,size+1.6,size+1.6,7,linear(c,0,0,24,102,'#ffe5ac','#e6b260','#8b4e1e','#763610'));
    c.save();
    shape(c,2.5,2.6,size-1,size-2.8,5);
    c.clip();
    c.drawImage(maple,x+15,y+22,100,100,2,2,100,99);
    c.globalAlpha=.22;
    c.drawImage(source,4,388,40,40,2,2,100,99);
    c.globalAlpha=1;
    c.fillStyle=tint>0?'rgba(255,217,141,'+tint+')':'rgba(116,47,0,'+(-tint)+')';
    c.fillRect(0,0,104,104);
    c.fillStyle=linear(c,0,0,15,102,'#ffecbf48','#fff2ca08','#86410b0c');
    c.fillRect(0,0,104,104);
    c.restore();
    box(c,3.2,3.2,size-2,size-4,5,null,'#ffd8984f',1.25);
    c.restore();
  }
  function board(c) {
    const rnd = rng(712);
    frame(c);
    for (let i=0; i<81; i++) {
      const [x,y]=center(i);
      square(c,x-52,y-52,(rnd()-.49)*.18);
    }
    c.save();
    shape(c,29,29,942,942,10);
    c.clip();
    c.fillStyle=radial(c,434,369,700,'#ffe3a514','#c97d2200','#52210130');
    c.fillRect(28,28,944,944);
    c.restore();
  }
  const balls = colors.map((palette,n) => {
    if (!n) return null;
    const c=surface(196), [shine, light, main, deep, glow]=palette;
    c.translate(98,98);
    disc(c,0,0,96,radial(c,-26,-34,143,shine,[.24,light],[.57,main],[.9,deep],deep));
    c.save();
    c.clip();
    // 低强度的原图保留每种彩珠的固有色和环境反光。
    c.globalAlpha=.22;
    c.drawImage(source,5,(n-1)*48+5,38,38,-96,-96,192,192);
    c.globalAlpha=1;
    disc(c,0,0,96,radial(c,0,0,96,'#160d0a00',[.73,'#15050000'],[.94,'#23080935'],'#1a070789'));
    c.globalCompositeOperation='screen';
    disc(c,0,0,96,radial(c,24,86,87,glow+'e3',glow+'55',glow+'00'));
    disc(c,0,0,96,radial(c,-41,-48,67,'#ffffffb4','#fff7cf17','#ffffff00'));
    c.rotate(-.54);
    c.beginPath();
    c.ellipse(-1,-48,68,37,0,0,2*Math.PI);
    c.fillStyle=linear(c,0,-88,0,-19,'#fffffff0','#fffafa44','#ffffff00');
    c.fill();
    c.beginPath(); c.ellipse(-12,-68,19,7.5,.04,0,2*Math.PI);
    c.fillStyle='#fffffff1'; c.fill();
    disc(c,14,-67,4.8,'#ffffffbc');
    c.beginPath(); c.arc(0,-3,88,Math.PI*.24,Math.PI*.74);
    c.lineCap='round'; c.lineWidth=3.5;
    c.strokeStyle=linear(c,-66,60,55,57,'#ffe5a800','#fffde163','#ffedd200'); c.stroke();
    c.restore();
    return c.canvas;
  });

  const shade=surface(230);
  disc(shade,115,115,115,radial(shade,115,115,115,'#3e1201b4','#431501a6',[.74,'#4616017a'],'#46160100'));
  function mark(c,n,r) {
    c.save();
    c.lineWidth=2.1; c.shadowColor='#0009'; c.shadowBlur=2;
    c.strokeStyle='#fffaec'; c.fillStyle='#fffaec'; c.lineJoin=c.lineCap='round';
    c.scale(r/32,r/32);
    c.beginPath();
    switch (n) {
      case 1: c.arc(0,0,8,0,2*Math.PI); break;
      case 2: c.moveTo(0,-11);c.lineTo(10,0);c.lineTo(0,11);c.lineTo(-10,0);c.closePath(); break;
      case 3: c.moveTo(-10,7); c.lineTo(0,-10); c.lineTo(10,7); c.closePath(); break;
      case 4: c.moveTo(0,-9); c.lineTo(0,9); c.moveTo(-9,0); c.lineTo(9,0); break;
      case 5: c.rect(-7,-7,14,14); break;
      case 6: c.moveTo(-8,-4); c.lineTo(8,-4); c.moveTo(-8,4);c.lineTo(8,4); break;
      case 7:
        for(let i=0;i<10;i++) {
          const a=i*Math.PI/5-Math.PI/2, w=i%2?5.5:11;
          c.lineTo(Math.cos(a)*w,Math.sin(a)*w);
        }
        c.closePath();
    }
    c.stroke(); c.restore();
  }
  function ball(c,n,x,y,r,{lift=0, squash=1, alpha=1, marks=false}={}) {
    if (!n || r<=0) return;
    c.save();
    c.translate(x,y);
    c.globalAlpha*=alpha;
    const opacity=c.globalAlpha;
    c.globalAlpha*=Math.max(.24,1-lift/r*.61);
    const wide=r*(1.29+lift/r*.12);
    c.drawImage(shade.canvas, -wide+r*.085, r*.32-wide*.82, wide*2, wide*1.64);
    c.globalAlpha=opacity;
    c.translate(0,-lift);
    c.scale(1/Math.sqrt(squash),squash);
    c.drawImage(balls[n],-r,-r,2*r,2*r);
    if (marks) mark(c,n,r);
    c.restore();
  }
  function rack(el, values, markers, focus=-1, num=3) {
    const c=el.getContext('2d');
    c.save();
    c.clearRect(0,0,el.width,el.height);
    c.scale(el.width/(num*100),el.height/100);
    const w=num*100;
    box(c,0,0,w,100,23,'#5e301c');
    c.save();
    shape(c,1,1,w-2,94,21);
    c.clip();
    c.drawImage(walnut,90,0,540,94,1,1,w-2,94);
    c.fillStyle=linear(c,0,0,0,94,'#ffc27464','#ffd28400','#3a130559');
    c.fillRect(0,0,w,94);
    c.restore();
    box(c,1,1,w-2,94,21,null,brass(c,w,100),2.7);
    box(c,6,6,w-12,84,17,null,'#efbd757d',1.2);
    for(let i=0;i<num;i++) {
      const x=55+i*(w-110)/(num-1);
      disc(c,x,49,36,linear(c,0,10,0,84,'#44200d','#87502b','#f9be6f'));
      disc(c,x,47,34,radial(c,x+4,68,57,'#8b4f2b','#502612','#1b0d06'));
      if (values[i]) ball(c,values[i],x,45,32,{marks:markers,alpha:i===focus ? .4 : 1});
    }
    c.restore();
  }
  function emblem(el) {
    const c=el.getContext('2d');
    c.save();
    c.translate(el.width/2,el.height/2);
    for (let n=0;n<6;n++) {
      const a=n*Math.PI/3;
      const x=Math.cos(a)*55,y=Math.sin(a)*55;
      disc(c,x,y,25,'#dda457','#583115',2);
      ball(c,[3,7,2,1,4,5][n],x,y,23);
    }
    disc(c,0,0,28,'#e6af59');
    ball(c,6,0,0,26);
    c.restore();
  }
  cloth();
  return {pad,step,center,names,colors,board,box,disc,ball,rack,emblem};
}
