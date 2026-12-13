'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/src/lines.js');
require('../web/src/modern/game.js');
const {start,valid,routes,play,ranking}=ModernGame;

test('五珠开局覆盖所有位置，每个初盘都可玩',()=>{
  const pos=new Set();
  for(let seed=0;seed<4096;seed++){
    const g=start(seed);
    assert.ok(valid(g));
    assert.equal(g.board.filter(Boolean).length,5);
    assert.equal(g.next.length,3);
    for(const [i,color] of g.board.entries())if(color){
      pos.add(i);
      assert.equal(sevenBallLines(g.board,i).length,0);
    }
  }
  assert.equal(pos.size,81);
});

test('折返和误拒绝样例都使用真正的最短路',()=>{
  for(const [from,to,occupied,distance] of [
    [0,28,[19],4],
    [74,17,[3,12,20,25,30,34,40,44,56,66,76],15],
    [59,0,[4,13,22,28,32,36,40,49,57,68,76],13],
    [0,10,[1,9],null],
    [8,9,[7,17],null],
    [0,80,[],16]
  ]){
    const b=Array(81).fill(0);
    for (const i of [from,...occupied])b[i]=1;
    const path=routes(b,from)[to];
    if(distance==null)assert.equal(path,null);
    else {
      assert.equal(path.length-1,distance);
      assert.equal(new Set(path).size,path.length);
    }
  }
});

test('随机棋盘上的所有目标格都满足最短距离和最少转角',()=>{
  let seed=0x715879;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let k=0;k<1024;k++){
    const start=Math.floor(81*rnd()), density=rnd()*.8;
    const board=Array.from({length:81},()=>Number(rnd()<density));
    board[start]=1;
    const result=routes(board,start);
    // Independent weighted search: one cell costs 1000, one turn costs 1.
    const costs=Array(4*81).fill(Infinity);
    const agenda=[[0,start,0]];
    while(agenda.length){
      const [cost,p,dir]=agenda.pop();
      for (const [j,d] of [9,-9,-1,1].entries()){
        const t=p+d;
        if(board[t]!==0 || Math.abs(p%9-t%9)>1)continue;
        const price=cost+1000+Number(dir!==0 && dir!==d);
        if(price>=costs[t*4+j])continue;
        costs[t*4+j]=price;
        agenda.push([price,t,d]);
      }
    }
    for(let t=0;t<81;t++){
      const path=result[t], value=Math.min(...costs.slice(t*4,t*4+4));
      if(!Number.isFinite(value)){assert.equal(path,null); continue;}
      assert.equal(path[0],start);
      assert.equal(path.at(-1),t);
      let last, price=0;
      for(let j=1;j<path.length;j++){
        const d=path[j]-path[j-1];
        assert.ok([1,9].includes(Math.abs(d)));
        assert.ok(Math.abs(path[j]%9-path[j-1]%9)<=1);
        assert.equal(board[path[j]],0);
        price+=1000+Number(j>1 && d!==last); last=d;
      }
      assert.equal(price,value);
    }
  }
});

test('交叉线只算一次，玩家得分后保留预告',()=>{
  const g=start(127);
  g.board.fill(0);
  for(const i of [31,38,39,41,42,20,30,50,60,24,32,48,56])g.board[i]=3;
  g.board[80]=7;
  const before=JSON.stringify(g);
  const move=play(g,31,40);
  assert.equal(move.points,26);
  assert.equal(move.state.longest,13);
  assert.equal(move.state.board.filter(Boolean).length,1);
  assert.deepEqual(move.state.next,g.next);
  assert.equal(move.state.seed,g.seed);
  assert.equal(JSON.stringify(g),before);
  assert.ok(valid(move.state));
});

test('最后一颗自动补珠造成连线，空盘与剩余预告正确',()=>{
  const g=start(9);
  g.board=Array.from({length:81},(_,i)=>(i%9+2*Math.floor(i/9))%7+1);
  g.board.fill(1,0,5);g.board[1]=0;
  g.next=[1];
  const m=play(g,0,1);
  assert.equal(m.over,false);
  assert.equal(m.points,0);
  assert.equal(m.state.next.length,3);
  assert.equal(m.state.board.filter(v=>!v).length,5);
  assert.ok(valid(m.state));
  const h=start(70);
  h.board.fill(0);h.board.fill(1,0,4);h.board[13]=1;
  const win=play(h,13,4);
  assert.equal(win.points,10);
  assert.equal(win.state.board.filter(Boolean).length,3);
  assert.equal(win.over,false);
  assert.ok(valid(win.state));
});

test('临近满盘时只出现能放下的珠子，满盘冻结',()=>{
  for(const n of [1,2,3]){
    const g=start(9);
    g.board=Array.from({length:81},(_,i)=>(i%9+2*Math.floor(i/9))%7+1);
    for(let i=1;i<=n;i++)g.board[i]=0;
    g.next=[1,4,7].slice(0,n);
    const m=play(g,0,1);
    assert.equal(m.events.filter(e=>e.kind==='add').length,n);
    assert.equal(m.over,true);
    assert.equal(m.state.next.length,0);
    assert.ok(valid(m.state));
    assert.equal(play(m.state,0,1),null);
  }
});

test('整局不修改历史对象，存档后原样重走不会更换落子',()=>{
  let moves=0;
  for(let seed=1;seed<=50;seed++){
    let g=start(seed);
    for(let turn=0;turn<200;turn++){
      const from=g.board.findIndex((v,i)=>v && routes(g.board,i).some(Boolean));
      const to=routes(g.board,from).findIndex(Boolean);
      const saved=JSON.stringify(g);
      const m=play(g,from,to);
      assert.ok(valid(m.state));moves++;
      assert.equal(JSON.stringify(g),saved);
      assert.deepEqual(m,play(JSON.parse(saved),from,to));
      g=m.state;
      if(m.over)break;
    }
    assert.deepEqual(g.next,[]);
  }
  assert.ok(moves>=1300);
});

test('排行只保留本地最高的十局，分数相同按步数排序',()=>{
  let top=[];
  for(let i=0;i<11;i++)top=ranking(top,{score:i*10,turns:50+i,date:i});
  assert.equal(top.length,10);
  assert.equal(top[9].score,10);
  const row={score:100,turns:39,date:90};
  assert.equal(ranking(top,row)[0],row);
  assert.equal(top[0].turns,60);
  assert.equal(valid(null),false);
  assert.equal(valid({...start(1),seed:-1}),false);
  assert.equal(valid({...start(2),board:Array(81).fill(0)}),false);
});
