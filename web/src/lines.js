// 两份单文件共用同一条连线判定。
// checkball (00467CD0) 只看经过当前落点的直线，交点最后计一次。
globalThis.sevenBallLines = function lines(board, center) {
  const SIDE = 9;
  const axes = [[1, 0], [0, 1], [-1, 1], [1, 1]];
  const inside = (x, y) => x >= 0 && x < SIDE && y >= 0 && y < SIDE;
  const color = board[center], cleared = [];
  if (!color) return cleared;
  for (const [dx, dy] of axes) {
    let x = center % SIDE, y = Math.floor(center / SIDE);
    while (inside(x - dx, y - dy) && board[(y - dy) * SIDE + x - dx] === color) {
      x -= dx;
      y -= dy;
    }
    const start = cleared.length;
    while (inside(x, y) && board[y * SIDE + x] === color) {
      const point = y * SIDE + x;
      if (point !== center) cleared.push(point);
      x += dx;
      y += dy;
    }
    if (cleared.length - start < 4) cleared.length = start;
  }
  if (cleared.length) cleared.push(center);
  return cleared;
};
