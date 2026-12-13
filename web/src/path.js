// 七色彩珠的四种试走。顺序、绕障后的下一轴和失败条件见 docs/寻路.md。
globalThis.SevenPath = (() => {
  'use strict';

  // 下标按障碍相对珠子的位置排列（左上到右下），值是下一格的行优先偏移。
  const clockwise = [
    -9,  1,  1,
    -9,  0,  9,
    -1, -1,  9
  ];
  const counterclockwise = [
    -1, -1, -9,
     9,  0, -9,
     9,  1,  1
  ];

  // 传入 trials 数组时，依原程序的调用顺序记录每组试走步数，供指令对照测试使用。
  function find(board, from, to, trials) {
    if (!board || board.length !== 81 || !Number.isInteger(from) || !Number.isInteger(to) ||
        from < 0 || from >= 81 || to < 0 || to >= 81 || !board[from] || board[to] !== 0) return null;

    const tx = to % 9, ty = Math.floor(to / 9);
    const sx = from % 9, sy = Math.floor(from / 9);
    // 走过的格子可以折返，起点也可以。整个试走阶段不改实盘。
    function free(x, y) {
      const i = y * 9 + x;
      return x >= 0 && x < 9 && y >= 0 && y < 9 && (i === from || board[i] === 0);
    }

    if (!free(sx + 1, sy) && !free(sx - 1, sy) && !free(sx, sy + 1) && !free(sx, sy - 1)) {
      if (trials) trials.push(...Array(20).fill(100));
      return null;
    }

    function trial(firstX, turn, limit) {
      let x = sx, y = sy, horizontal = firstX;
      const path = [from];
      while (path.length <= 81) {
        const dx = horizontal ? Math.sign(tx - x) : 0;
        const dy = horizontal ? 0 : Math.sign(ty - y);
        horizontal = !horizontal;
        if (dx === 0 && dy === 0) continue;
        if (free(x + dx, y + dy)) {
          x += dx;
          y += dy;
          path.push(y * 9 + x);
          if (x === tx && y === ty) return path;
          continue;
        }

        // 以撞到的格子为中心绕行。若又遇到珠子或棋盘边界，换中心并重新计步。
        let ox = x + dx, oy = y + dy, steps = 0;
        while (steps < limit && path.length <= 81) {
          const delta = turn[(oy - y + 1) * 3 + (ox - x + 1)];
          const nx = x + delta % 9, ny = y + Math.trunc(delta / 9);
          if (!free(nx, ny)) {
            ox = nx;
            oy = ny;
            steps = 0;
            continue;
          }
          x = nx;
          y = ny;
          path.push(y * 9 + x);
          if (x === tx && y === ty) return path;
          steps++;
        }
        // nd_check / nf_check 两处绕行共用一段收尾代码，总是接着尝试次轴。
        if (turn === clockwise) horizontal = !firstX;
      }
      return null;
    }

    let best = null, allowed = false;
    for (const firstX of [false, true]) {
      for (const turn of [clockwise, counterclockwise]) {
        for (let limit = 1; limit <= 5; limit++) {
          const path = trial(firstX, turn, limit);
          if (trials) trials.push(path ? path.length - 1 : 82);
          if (path && (!best || path.length < best.length)) best = path;
        }
      }
      // 0x4679e8 只检查纵向起步的两组，两组都没有少于 81 步的走法则拒绝移动。
      if (!firstX) allowed = !!best && best.length <= 81;
    }
    return allowed ? best : null;
  }

  return { find };
})();
