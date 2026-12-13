// 原窗体的两个 DirectDraw 表面和两侧 GDI 分数栏。
// 棋盘是独立的 432×432 画布。每步只改原程序重画的格子。
function createView(client, assets, art) {
  'use strict';
  const {form, labels} = assets;
  const {bounds} = form;
  const TILE = 48;
  const colors = ['空', '红', '紫', '青', '橙', '绿', '黑', '蓝'];

  function surface(id, rect) {
    const [left, top, w, h] = rect;
    const el = document.createElement('canvas');
    el.id = id;
    el.width = w;
    el.height = h;
    if (id) {
      el.style.left = left + 'px';
      el.style.top = top + 'px';
      client.append(el);
    }
    const ctx = el.getContext('2d', {alpha: false, willReadFrequently: !id});
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  const background = surface('surface', [0, 0, form.width, form.height]);
  const preview = surface('preview', bounds.DXDraw2);
  const board = surface('board', bounds.DXDraw1);
  const reserve = surface('', bounds.Image3);
  const status = document.createElement('output');
  status.className = 'reader-only';
  client.append(status);
  background.canvas.setAttribute('aria-hidden', 'true');
  preview.canvas.setAttribute('role', 'img');
  board.canvas.tabIndex = 0;
  board.canvas.setAttribute('aria-label', '七色彩珠棋盘，点选彩珠后再点空格移动。也可用方向键和回车操作。');

  function stamp(ctx, index, row, frame = 0) {
    ctx.drawImage(art.tiles, frame * TILE, row * TILE, TILE, TILE,
      (index % 9) * TILE, Math.floor(index / 9) * TILE, TILE, TILE);
  }

  function cell(index, color, frame = 0) {
    stamp(board, index, color ? color - 1 : 8, frame);
  }

  function next(values) {
    values.forEach((color, i) => stamp(preview, i, color - 1));
    preview.canvas.setAttribute('aria-label', form.captions.Label1 + '，' + values.map(c => colors[c]).join('、'));
  }

  function title(key, x, y, value) {
    const [v] = labels[key];
    // 数字循环单独绘制。避免原生 TLabel 的测量宽度比绘制宽度少 8 像素。
    const digits = String(value);
    const right = key === 'best' ? bounds.DXDraw1[0] : form.width;
    const dx = Math.min(x, right - 48 - digits.length * 9);
    background.drawImage(art.labels, 0, v, 48, 20, dx, y, 48, 20);
    for (let i = 0; i < digits.length; i++) {
      background.drawImage(art.labels, 48 + digits[i] * 9, v, 9, 20, dx + 48 + i * 9, y, 9, 20);
    }
  }

  // Image3 → PaintBox1 的 GDI CopyRect 把 498 行压成 481 行。
  // 同一目标行对应多个来源行时，默认 BLACKONWHITE 模式按位与。
  const [rightX, rightY, width, height] = bounds.PaintBox1;
  const sourceHeight = bounds.Image3[3];
  const compressed = background.createImageData(width, height);
  const dst = new Uint32Array(compressed.data.buffer);
  function stretch() {
    const src = new Uint32Array(reserve.getImageData(0, 0, width, sourceHeight).data.buffer);
    dst.fill(0xffffffff);
    for (let y = 0; y < sourceHeight; y++) {
      const out = Math.round(y * height / sourceHeight) * width;
      for (let x = 0; x < width; x++) dst[out + x] &= src[y * width + x];
    }
    background.putImageData(compressed, rightX, rightY);
  }

  let champion = 0;
  function score(total, wins) {
    const h = bounds.Image1[3];
    // 分数和领奖台到达计分栏顶部后不再上移，始终给读数留出完整一行。
    wins = Math.min(wins, h - 51 - rightY);
    reserve.drawImage(art.podiums, 80, 0, 80, 32, 9, h - 18 - wins, 80, 32);
    stretch();
    // 初始绘制后 00466D77 先减 1。首次得分的标签向上移动两行，此后每次一行。
    title('current', bounds.Label2[0], h - 50 - (wins ? wins + 1 : 0), total);
    status.value = '总分 ' + champion + '，得分 ' + total;
  }

  function reset(game, record) {
    champion = record;
    const [x, y, w, h] = bounds.Image1;
    background.fillStyle = '#800000';
    background.fillRect(0, 0, form.width, form.height);
    background.fillStyle = '#000';
    background.fillRect(x, y, w, h);
    const [v, tw, th] = labels.next;
    background.drawImage(art.labels, 0, v, tw, th, ...bounds.Label1);
    const layers = Math.min(Math.floor(record / 10), h - 56);
    for (let i = 0; i <= layers; i++) {
      background.drawImage(art.podiums, 0, 0, 80, 32, 8, h - 35 - i, 80, 32);
    }
    title('best', bounds.Label3[0], h - layers - 56, record);
    reserve.fillStyle = '#000';
    reserve.fillRect(0, 0, width, sourceHeight);
    score(0, 0);
    next(game.next);
    game.board.forEach((color, i) => cell(i, color));
  }

  // 在原 Windows 进程里逐帧测得约 46.9 / 31.2 / 15.6 ms。
  // Sleep(40 / 20 / 10) 的实测间隔对应三个、两个、一个 1/64 秒时钟周期。
  const clock = 1000 / 64;
  function* animate(events) {
    for (const e of events) {
      switch (e.kind) {
        case 'move':
          for (let i = 1; i < e.path.length; i++) {
            cell(e.path[i - 1], 0);
            cell(e.path[i], e.color);
            yield 3 * clock;
          }
          break;
        case 'clear':
          for (let frame = 0; frame <= 10; frame++) {
            for (const i of e.cells) stamp(board, i, 7, frame);
            yield 2 * clock;
          }
          // 第 10 帧的木纹与空格略有区别。像原版一样留在表面上。
          break;
        case 'add':
          for (let frame = 0; frame <= 10; frame++) {
            cell(e.index, e.color, frame);
            yield clock;
          }
          break;
        case 'preview': next(e.colors); break;
        case 'score': score(e.score, e.wins); break;
      }
    }
  }

  return {board: board.canvas, cell, reset, animate, colors, status};
}
