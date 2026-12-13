function createSounds(prefs) {
  let ac, master;
  const notes={select:[494], move:[330], add:[392,494,587], clear:[523,659,784,1047], blocked:[196,147], undo:[494,392], end:[392,330,262]};
  function unlock() {
    if(!prefs.sound) return;
    try {
      if (!ac) {
        ac=new (window.AudioContext||window.webkitAudioContext)();
        master=ac.createGain(); master.gain.value=.63; master.connect(ac.destination);
      }
      if (ac.state==='suspended') ac.resume().catch(()=>{});
    } catch { ac=null; }
  }
  function play(name,n=0) {
    if (!ac || !prefs.sound) return;
    let line=name==='add'?[notes.add[n]]:notes[name];
    if (name==='clear' && n===0) line=line.slice(0,2);
    const len=name==='clear'||name==='end' ? .36 : .13;
    for(const [i,pitch] of line.entries()) {
      const start=ac.currentTime+.004+i*(name==='end' ? .12 : .055);
      for(const [partial,amp] of [[1,.14],[2.01,.034],[3.02,.013]]) {
        const osc=ac.createOscillator(), env=ac.createGain();
        osc.type='sine';
        osc.frequency.value=pitch*partial;
        env.gain.setValueAtTime(.0001,start);
        env.gain.linearRampToValueAtTime(amp,start+.006);
        env.gain.exponentialRampToValueAtTime(.0001,start+len/Math.sqrt(partial));
        osc.connect(env); env.connect(master);
        osc.start(start); osc.stop(start+len+.01);
      }
    }
  }
  function toggle() {
    if(prefs.sound) unlock();
    if(master) master.gain.setTargetAtTime(prefs.sound ? .63 : 0,ac.currentTime,.005);
    if(prefs.sound) play('select');
  }
  return {unlock,play,toggle};
}

async function startModern(assets) {
  'use strict';
  const G=ModernGame, key='sevenball.modern.v1';
  const $=id=>document.getElementById(id);
  const source=new Image();
  source.src=assets.tiles;
  await source.decode();
  const art=createArt(source);
  let saved;
  try { saved=JSON.parse(localStorage.getItem(key)); } catch {}
  if(!saved || typeof saved!=='object') saved={};
  const opts=saved.options||{};
  const prefs={
    pace:['normal','fast','none'].includes(opts.pace)?opts.pace:
      (matchMedia('(prefers-reduced-motion:reduce)').matches?'none':'normal'),
    guide:opts.guide!==false, marks:opts.marks===true, sound:opts.sound!==false
  };
  const sound=createSounds(prefs);
  const view=modernView(art,prefs);
  const {board}=view;
  const modal=$('modal'), content=$('content');
  const fresh=()=>G.start(crypto.getRandomValues(new Uint32Array(1))[0]);
  const resumable=G.valid(saved.game) && saved.game.next.length>0;
  let state=resumable?saved.game:fresh();
  let history=resumable && Array.isArray(saved.history)?saved.history.slice(-100).filter(G.valid):[];
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  let records=Array.isArray(saved.records)?saved.records.filter(r=>r && natural(r.score) &&
    natural(r.turns) && natural(r.date) && typeof r.name==='string' && r.name.length<=12).slice(0,10):[];
  let high=Math.max(records[0]?.score||0,natural(saved.high)?saved.high:0,state.score);
  let lastName=typeof saved.name==='string'?saved.name.slice(0,12):'';
  let pointer=null, cursor=-1, noticeTimer, closing=null;
  let writeFailed=false;
  const ended=()=>state.next.length===0;
  const locked=()=>view.busy||modal.open;
  function save() {
    try {
      localStorage.setItem(key,JSON.stringify({game:state, history, records, high, name:lastName, options:prefs}));
      writeFailed=false;
    } catch { writeFailed=true; }
  }
  function notice(msg,kind='',duration=0) {
    clearTimeout(noticeTimer);
    $('notice').textContent=msg;
    $('notice').dataset.kind=kind;
    if (duration) noticeTimer=setTimeout(status,duration);
  }
  function status() {
    if (ended()) return notice('棋盘已满 · 本局 '+state.score+' 分');
    if(view.selected>=0) return notice('选择空格移动，再点原珠取消');
    if (writeFailed) return notice('浏览器未允许存档，本局仅临时保留','bad');
    if (!state.turns) return notice('点选一颗彩珠，再点空格移动');
    const free=state.board.reduce((n,v)=>n+Number(!v),0);
    notice('第 '+state.turns+' 手　·　还剩 '+free+' 个空格', free<=6?'bad':'');
  }
  function number(id,value) {
    const target=$(id);
    target.textContent=String(value);
    target.classList.toggle('many',value>=10000);
  }
  function updateScore() {
    number('score',state.score); number('best',high);
  }
  function audioStatus() {
    $('audio').setAttribute('aria-pressed',String(prefs.sound));
    $('audio').querySelector('use').setAttribute('href',prefs.sound?'#i-sound':'#i-muted');
    $('audio').title=prefs.sound?'静音':'开启音效';
  }
  function controls(busy=false) {
    for(const id of ['ranks','settings','help','restart']) $(id).disabled=busy;
    $('undo').disabled=busy || !history.length || ended();
  }
  function reset() {
    pointer=null;cursor=-1;
    $('float').hidden=true;
    view.show(state);
    updateScore();controls();status();
    board.classList.remove('dragging');
  }
  function start() {
    state=fresh();history=[];
    save();reset();restoreFocus();
  }
  function undo() {
    if(locked() || ended() || !history.length) return;
    state=history.pop();
    sound.play('undo');
    save();reset();restoreFocus();notice('已撤回上一步','',1100);
  }
  function restoreFocus() {
    board.focus({preventScroll:true});
  }
  function close() {
    if (!modal.open) return;
    const done=closing;closing=null;
    if(done) done();
    modal.close();view.pause(false);restoreFocus();
  }
  window.sevenBallBack=()=>{
    if(modal.open){close();return true;}
    if(view.busy)return true;
    if(view.selected<0)return false;
    select(-1);hover(-1);cursor=-1;
    return true;
  };
  function element(tag,cls,value,parent=content) {
    const item=document.createElement(tag);
    item.className=cls;
    if(value!=null)item.textContent=value;
    parent.append(item);
    return item;
  }
  function open(title,build,buttons=[['知道了']],onClose=null) {
    if(locked())return;
    release();
    view.pause(true);
    $('heading').textContent=title;
    content.replaceChildren();
    $('buttons').replaceChildren();
    closing=onClose;
    build();
    buttons.forEach(([label,act],i)=>{
      const button=element('button',i===buttons.length-1?'btn gold':'btn',label,$('buttons'));
      button.type='button';
      button.onclick=()=>{ close(); if(act) act(); };
    });
    modal.showModal();
    modal.scrollTop=0;
    const nameField=modal.querySelector('input.name');
    const focusName=nameField && !matchMedia('(pointer:coarse)').matches;
    (focusName?nameField:$('buttons').firstElementChild).focus({preventScroll:true});
  }
  modal.querySelector('.exit').onclick=close;
  modal.addEventListener('cancel',e=>{e.preventDefault(); close();});
  modal.addEventListener('click',e=>{if(e.target===modal)close();});
  function leaderboard() {
    open('本地排行',()=>{
      if(!records.length) {
        element('p','center','还没有完成的对局。');
        element('p','center','棋盘填满后，这里会留下你的成绩。');
      } else {
        const table=element('table','leaders');
        const row=element('tr','',null,element('thead','',null,table));
        for(const label of ['名次','玩家','步数','得分']) element('th','',label,row);
        const data=element('tbody','',null,table);
        for(const [i,r] of records.entries()) {
          const tr=element('tr','',null,data);
          for(const v of [i+1,r.name||'玩家',r.turns,r.score]) element('td','',v,tr);
        }
      }
      element('footer','','只记录本机前十名，同分时用步少的在前。');
    });
  }
  function finish(rank) {
    let field;
    const old=records[rank];
    open('棋盘已满',()=>{
      const info=element('div','summary');
      element('b','',state.score,info);
      element('div','','本局得分',info);
      element('small','',state.turns+' 手　·　单手最多消除 '+state.longest+' 颗',info);
      if(old) {
        element('p','center','本地排行第 '+(rank+1)+' 名');
        field=element('input','name');
        field.type='text';field.maxLength=12;
        field.setAttribute('aria-label','排行榜昵称');
        field.placeholder='留下昵称（选填）';
        field.value=lastName;
        field.autocomplete='off';
        field.onkeydown=e=>{ if(e.key==='Enter' && !e.isComposing){e.preventDefault();close();} };
      }
    }, [['查看棋盘'],['再来一局',start]],()=>{
      if(field) {
        lastName=field.value.trim().slice(0,12);
        old.name=lastName||'玩家';
        save();
      }
    });
  }
  function settings() {
    open('游戏设置',()=>{
      content.append($('options').content.cloneNode(true));
      for(const input of content.querySelectorAll('input')) {
        input.checked=input.type==='radio'?input.value===prefs.pace:prefs[input.name];
        input.onchange=()=>{
          prefs[input.name]=input.type==='radio'?input.value:input.checked;
          if(input.name==='sound'){sound.toggle();audioStatus();}
          view.repaint();save();
        };
      }
    },[['完成']]);
  }
  $('audio').onclick=()=>{prefs.sound=!prefs.sound; sound.toggle();audioStatus();save();};
  $('settings').onclick=settings;
  $('ranks').onclick=leaderboard;
  $('help').onclick=()=>open('游戏玩法',()=>{
    content.append($('rules').content.cloneNode(true));
    art.rack(content.querySelector('canvas'),[1,1,1,1,1],prefs.marks,-1,5);
  });
  $('undo').onclick=undo;
  $('restart').onclick=()=>{
    if(!state.turns||ended())return start();
    open('开始新一局',()=>element('p','center','当前棋盘将被替换，本局不会记入排行。'),
      [['继续本局'],['新一局',start]]);
  };

  function select(i) {
    view.choose(i,i<0?[]:G.routes(state.board,i));
    if (i>=0) sound.play('select');
    status();
  }
  async function act(i) {
    if(locked() || ended() || i<0)return;
    if(state.board[i])return select(view.selected===i?-1:i);
    if(view.selected<0)return;
    const result=G.play(state,view.selected,i);
    if(!result) {
      view.blocked(i);sound.play('blocked');
      notice('这格被挡住了，换个位置试试','bad',1650);
      return;
    }
    history.push(state);
    if(history.length>100)history.shift();
    state=result.state;
    high=Math.max(high,state.score);
    let rank=-1;
    if(result.over) {
      const row={score:state.score,turns:state.turns,name:lastName||'玩家',date:Date.now()};
      records=G.ranking(records,row);
      rank=records.indexOf(row);
      history=[];
    }
    // 动画期间关页也能从已落定的局面继续，不会重复补珠。
    save(); controls(true);
    notice(result.points?'连线消除　+'+result.points:'移动中…',result.points?'good':'');
    try {
      await view.play(result,sound.play,updateScore);
    } finally {
      if(view.busy)view.show(state);
      updateScore();controls();status();
    }
    if(result.over) {
      sound.play('end');finish(rank);
    } else if (result.points) {
      notice('消除 '+result.points/2+' 颗　·　+'+result.points+' 分','good',1650);
    } else if (result.events.some(e=>e.kind==='clear')) {
      notice('补珠自动消除，本手不计分','',1650);
    }
  }

  function cell(e) { return view.index(e.clientX,e.clientY); }
  function hover(i,keyboard=false) {
    view.target(i,keyboard);
    if(keyboard) {
      const value=art.names[state.board[i]];
      $('spoken').textContent='第'+(Math.floor(i/9)+1)+'行第'+(i%9+1)+'列，'+value+(i===view.selected?'，已选中':'');
    }
  }
  board.oncontextmenu=e=>e.preventDefault();
  board.onpointerdown=e=>{
    if(!e.isPrimary || locked() || ended())return;
    if(e.button===2){e.preventDefault();select(-1);return;}
    if(e.button!==0)return;
    e.preventDefault();
    sound.unlock();restoreFocus();
    const i=cell(e);
    if(i<0)return;
    cursor=i;
    const start=state.board[i]!==0, same=view.selected===i;
    if(start && !same)select(i);
    pointer={id:e.pointerId, first:i, start, same};
    board.setPointerCapture(e.pointerId);
    hover(i);
  };
  board.onpointermove=e=>{
    if(!e.isPrimary || locked() || ended())return;
    const i=cell(e);
    if(pointer && pointer.start && i!==pointer.first)board.classList.add('dragging');
    hover(i);
  };
  board.onpointerleave=()=>{if(!pointer&&!locked())hover(-1);};
  function release() {
    pointer=null;
    board.classList.remove('dragging');
    if(!locked())hover(-1);
  }
  board.onpointercancel=release;
  board.onlostpointercapture=()=>{if(pointer)release();};
  board.onpointerup=e=>{
    if(!pointer || pointer.id!==e.pointerId)return;
    const i=cell(e), last=pointer;
    release();
    if(locked() || i<0)return;
    cursor=i;
    if(i===last.first && last.start) {
      if(last.same)select(-1);
      return;
    }
    act(i);
  };
  board.onblur=()=>{if(!locked())hover(-1);};
  document.addEventListener('pointerdown',()=>sound.unlock(),true);
  document.addEventListener('keydown',e=>{
    if(locked() || e.isComposing || e.altKey)return;
    if((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='z' && !e.shiftKey) {
      e.preventDefault();sound.unlock();if(!e.repeat)undo();return;
    }
    if(e.metaKey || e.ctrlKey || e.shiftKey || ended())return;
    if(e.key==='Escape'){
      select(-1);hover(-1);cursor=-1;
      return;
    }
    const directions={ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9};
    const dir=directions[e.key];
    if(e.target.closest('input') || (!dir && e.target.closest('button')))return;
    if(!dir && ![' ','Enter'].includes(e.key))return;
    e.preventDefault();sound.unlock();restoreFocus();
    const initial=cursor<0;
    if(initial)cursor=state.board.findIndex(Boolean);
    if(dir && !initial) {
      const next=cursor+dir;
      if(next>=0 && next<81 && Math.abs(next%9-cursor%9)<=1)cursor=next;
    }
    hover(cursor,true);
    if(!dir && !e.repeat)act(cursor);
  });
  save();
  reset();
  audioStatus();
  if(resumable && state.turns && !writeFailed)notice('已续上第 '+state.turns+' 手','',1600);
  document.documentElement.dataset.ready='true';
}
