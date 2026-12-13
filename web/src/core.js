// 棋盘坐标与原版相同。左上角是 0，向右加 1，向下加 9。
globalThis.SevenBall = (() => {
  'use strict';

  const SIDE = 9, SIZE = SIDE * SIDE;
  const lines = globalThis.sevenBallLines;

  class Game {
    constructor(seed = Date.now() % 86400000) {
      // Delphi Randomize (0040291C) 使用从 UTC 零点起算的毫秒数。
      this.seed = seed >>> 0;
      this.restart();
    }

    random(limit) {
      // 00402E64 先取低 32 位，再以无符号乘法的高 32 位做区间映射。
      this.seed = (Math.imul(this.seed, 0x08088405) + 1) >>> 0;
      return Math.floor(this.seed * limit / 0x100000000);
    }

    restart() {
      this.board = Array(SIZE).fill(0);
      this.score = this.wins = 0;
      this.selected = -1;
      this.over = false;
      // start_new 首次布珠用 Random(8) 而非 Random(9)，碰撞时连颜色一起重抽。
      for (let n = 0; n < 5;) {
        const color = 1 + this.random(7);
        const y = this.random(8), x = this.random(8);
        const index = y * SIDE + x;
        if (!this.board[index]) {
          this.board[index] = color;
          n++;
        }
      }
      this.next = Array.from({length: 3}, () => 1 + this.random(7));
    }

    clear(index, events) {
      const cells = lines(this.board, index);
      if (cells.length) {
        for (const cell of cells) this.board[cell] = 0;
        events.push({kind: 'clear', cells});
      }
      return cells.length;
    }

    addBalls(events) {
      // addball 在进入时确定数量。逐颗检查消除，后面的珠子能落在刚消出的空位。
      const count = Math.min(3, this.board.filter(cell => !cell).length);
      for (let n = 0; n < count; n++) {
        let index;
        do {
          const x = this.random(SIDE), y = this.random(SIDE);
          index = y * SIDE + x;
        } while (this.board[index]);
        const color = this.next[n];
        this.board[index] = color;
        events.push({kind: 'add', index, color});
        this.clear(index, events);
      }
      for (let n = 0; n < count; n++) this.next[n] = 1 + this.random(7);
      events.push({kind: 'preview', colors: this.next.slice()});
      if (!this.board.includes(0)) {
        this.over = true;
        events.push({kind: 'end'});
      }
    }

    // 逻辑同步落定，显示层按事件顺序播放各帧。动画期间由显示层阻止再次落子。
    press(index) {
      // 满盘提示关掉以后，原版仍允许选中棋盘上的珠子。
      if (!Number.isInteger(index) || index < 0 || index >= SIZE) return [];
      if (this.board[index]) {
        this.selected = index;
        return [{kind: 'select', index, color: this.board[index]}];
      }
      const from = this.selected;
      if (from < 0) return [];
      this.selected = -1;
      const path = SevenPath.find(this.board, from, index);
      if (!path) return [{kind: 'blocked'}];
      const color = this.board[from];
      this.board[from] = 0;
      this.board[index] = color;
      const events = [{kind: 'move', color, path}];
      const removed = this.clear(index, events);
      if (removed) {
        this.score += removed * 2;
        this.wins++;
        events.push({kind: 'score', score: this.score, wins: this.wins});
      } else {
        this.addBalls(events);
      }
      return events;
    }
  }

  function initialRecords() {
    return [100, 50, 10].map(score => ({name: '杨春林', score}));
  }

  function rank(records, score) {
    return records.findIndex(record => score > record.score);
  }

  function recordScore(records, score, name) {
    const i = rank(records, score);
    if (i < 0) return records;
    const result = records.slice();
    result.splice(i, 0, {name, score});
    return result.slice(0, 3);
  }

  return {Game, lines, rank, recordScore, initialRecords};
})();
