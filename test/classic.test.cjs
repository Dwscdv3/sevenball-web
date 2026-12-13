'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/src/path.js');
require('../web/src/lines.js');
require('../web/src/core.js');

test('忠实版开局五珠只落在左上八行八列', () => {
  for(let seed=0;seed<500;seed++){
    const game = new SevenBall.Game(seed);
    assert.equal(game.board.filter(Boolean).length,5);
    assert.ok(game.board.every((v,i)=>!v || (i<72 && i%9!==8)));
    assert.equal(game.next.length,3);
  }
});

test('移动凑齐五颗得十分，保留下一组', () => {
  const game = new SevenBall.Game(2026);
  game.board.fill(0);
  for(const i of [0,1,2,3,13]) game.board[i]=2;
  const next = game.next.slice();
  game.press(13);
  assert.deepEqual(game.press(4).map(e=>e.kind),['move','clear','score']);
  assert.equal(game.score,10);
  assert.deepEqual(game.next,next);
  assert.ok(game.board.every(v=>v===0));
});

test('同分不挤走已有记录，榜单保留三人', () => {
  const list=SevenBall.initialRecords();
  assert.equal(SevenBall.rank(list,10),-1);
  assert.deepEqual(SevenBall.recordScore(list,50,'新玩家').map(r=>r.score),[100,50,50]);
});
