// 现代版只与忠实版共享连线规则和原始图像，走法、发珠和局面管理独立。
globalThis.ModernGame = (() => {
  'use strict';
  const count = 81, width = 9;
  const lines = globalThis.sevenBallLines;
  const inside = i => Number.isInteger(i) && i >= 0 && i < count;
  const adjacent = Array.from({length: count}, (_, p) => [
    p % width !== width-1 ? p+1 : -1, p+width < count ? p+width : -1,
    p % width ? p-1 : -1, p >= width ? p-width : -1
  ]);

  // 按距离逐层扩展，在每格分别记录从四个方向到达时的最少转弯次数。
  // 候选只从上一层进入下一层，因而既不绕远也不会来回折返。
  function routes(board, from) {
    const paths = Array(count).fill(null);
    if (!inside(from) || !board[from]) return paths;
    const distance = new Int16Array(count).fill(-1);
    const best = Array.from({length:count}, () => []);
    const queue = [from];
    distance[from] = 0;
    best[from].push({p:from, dir:-1, turns:0, prev:null});
    for (const p of queue) {
      for (let dir = 0; dir < 4; dir++) {
        const q = adjacent[p][dir];
        if (q < 0 || board[q]) continue;
        if (distance[q] < 0) {
          distance[q] = distance[p] + 1;
          queue.push(q);
        }
        if (distance[q] !== distance[p] + 1) continue;
        for (const prev of best[p]) {
          if (!prev) continue;
          const turns = prev.turns + Number(prev.dir !== -1 && prev.dir !== dir);
          if (!best[q][dir] || turns < best[q][dir].turns) best[q][dir] = {p:q, dir, turns, prev};
        }
      }
    }
    for (const p of queue) {
      if (p === from) continue;
      let end = null;
      for (const node of best[p]) {
        if (node && (!end || node.turns < end.turns)) end = node;
      }
      const path = [];
      for (let node=end; node; node=node.prev) path.push(node.p);
      paths[p] = path.reverse();
    }
    return paths;
  }

  function random(s, limit) {
    // 随机状态与棋盘一同存档，撤回后原样走同一步不会换一批珠子。
    s.seed = (Math.imul(s.seed, 0x08088405) + 1) >>> 0;
    return Math.floor(s.seed * limit / 0x100000000);
  }
  function empty(board) {
    const free = [];
    for (let i=0; i<count; i++) if (!board[i]) free.push(i);
    return free;
  }
  function fillPreview(s) {
    const n = Math.min(3, empty(s.board).length);
    while (s.next.length < n) s.next.push(1 + random(s, 7));
  }
  function start(seed) {
    const s = {board:Array(count).fill(0), next:[], seed:seed >>> 0, score:0, turns:0, longest:0};
    const free = empty(s.board);
    for (let i=0; i<5; i++) {
      const p = free.splice(random(s, free.length), 1)[0];
      s.board[p] = 1 + random(s, 7);
      // 不带着一行已经满足消除条件的珠子开局。
      if (i === 4 && lines(s.board, p).length) s.board[p] = s.board[p] % 7 + 1;
    }
    fillPreview(s);
    return s;
  }
  function valid(s) {
    const natural = n => Number.isSafeInteger(n) && n >= 0;
    const color = n => Number.isInteger(n) && n >= 1 && n <= 7;
    return !!s && natural(s.seed) && s.seed <= 0xffffffff && natural(s.score) &&
      s.score % 2 === 0 && natural(s.turns) && natural(s.longest) && s.longest <= 33 &&
      Array.isArray(s.board) && s.board.length === count && s.board.some(Boolean) &&
      s.board.every(n => n === 0 || color(n)) && Array.isArray(s.next) &&
      s.next.length === Math.min(3, empty(s.board).length) && s.next.every(color);
  }
  function play(current, from, to) {
    if (!inside(from) || !inside(to) || !current.board[from] || current.board[to]) return null;
    const path = routes(current.board, from)[to];
    if (!path) return null;
    const s = {...current, board:current.board.slice(), next:current.next.slice(), turns:current.turns+1};
    const color = s.board[from];
    const events = [{kind:'move', color, path}];
    s.board[from] = 0;
    s.board[to] = color;
    function clear(index, manual) {
      const cells = lines(s.board, index);
      if (!cells.length) return false;
      const color = s.board[index];
      const points = manual ? cells.length * 2 : 0;
      if (manual) {
        s.score += points;
        s.longest = Math.max(s.longest, cells.length);
      }
      for (const p of cells) s.board[p] = 0;
      events.push({kind:'clear', index, cells, color, points});
      return true;
    }
    function addBatch() {
      const batch = s.next.splice(0);
      for (const [slot,c] of batch.entries()) {
        const free = empty(s.board);
        if (!free.length) break;
        const p = free[random(s, free.length)];
        s.board[p] = c;
        events.push({kind:'add', index:p, color:c, slot});
        clear(p, false);
      }
    }
    if (!clear(to, true)) addBatch();
    // 清空棋盘时补入预告中的珠子，否则没有下一步可以操作。
    if (!s.board.some(Boolean)) {
      fillPreview(s);
      addBatch();
    }
    fillPreview(s);
    return {state:s, events, points:s.score-current.score, over:!s.next.length};
  }
  const compare = (a,b) => b.score - a.score || a.turns - b.turns || a.date - b.date;
  function ranking(list, row) {
    return [...list, row].sort(compare).slice(0,10);
  }
  return {start, valid, routes, play, ranking};
})();
