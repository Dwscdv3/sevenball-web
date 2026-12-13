async function runSevenBall(assets) {
  'use strict';
  const {form} = assets;
  const art = {};
  await Promise.all(['tiles', 'podiums', 'labelsImage', 'check', 'icon'].map(async key => {
    const img = new Image();
    img.src = assets[key];
    await img.decode();
    art[key === 'labelsImage' ? 'labels' : key] = img;
  }));

  // 此图标缩小时色面取 2×2 均值，顶行只采第二行。掩码单独合并，
  // 四点全透明才露出标题栏，避免浏览器把半透明的轮廓混进底色。
  function captionIcon(source) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0);
    const src = ctx.getImageData(0, 0, 32, 32).data;
    const out = ctx.createImageData(16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const i = 4 * (y * 64 + 2 * x), j = i + 32 * 4;
        const dst = 4 * (y * 16 + x);
        for (let c = 0; c < 3; c++) {
          const bottom = src[j + c] + src[j + 4 + c];
          out.data[dst + c] = y ? (src[i + c] + src[i + 4 + c] + bottom) >> 2 : bottom >> 1;
        }
        out.data[dst + 3] = src[i + 3] | src[i + 7] | src[j + 3] | src[j + 7];
      }
    }
    canvas.width = canvas.height = 16;
    ctx.putImageData(out, 0, 0);
    return canvas.toDataURL();
  }

  const storageKey = 'sevenball.v1.top3';
  function readRecords() {
    try {
      const list = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(list) && list.length === 3 && list.every((row, i) =>
        row && Number.isSafeInteger(row.score) && row.score >= 0 &&
        (!i || row.score <= list[i - 1].score) &&
        typeof row.name === 'string' && row.name.length <= form.maxLength)) return list;
    } catch { /* 独立文件和隐私模式可能禁用本地存储。 */ }
    return null;
  }

  let records = readRecords() || SevenBall.initialRecords();
  function save(score, name) {
    records = SevenBall.recordScore(readRecords() || records, score, name);
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
    } catch { /* 仍可保留本次打开期间的成绩。 */ }
  }

  const sound = new Audio(assets.ding);
  function ding() {
    sound.currentTime = 0;
    sound.play().catch(() => {});
  }

  // TMainMenu 展开时由 VCL 自动生成的访问键，见原版 WM_INITMENUPOPUP 记录。
  const [start, help] = form.menu;
  let panels, focused = true;
  const shell = createShell({
    title: form.title, icon: assets.icon, smallIcon: captionIcon(art.icon),
    width: form.width, height: form.height,
    menus: [
      {label: start[0] + '(&Y)', disabled: () => panels?.locked, items: [
        {label: start[1] + '(&X)', action: () => newGame(false)},
        {label: start[2] + '(&Y)', action: () => panels.ranks()},
        null,
        {label: start[4] + '(&Z)', action: () => shell.close()}
      ]},
      {label: help[0] + '(&Z)', items: [
        {label: help[1] + '(&Y)', action: () => panels.rules()},
        {label: help[2] + '(&Z)', action: () => panels.about()}
      ]}
    ],
    onKey: keydown,
    onDing: ding,
    onFocus: active => { focused = active; if (active) requestTick(); },
    onVisibility: hidden => { if (!hidden) requestTick(); },
    onClose: () => { cancelMotion(); panels.reset(); },
    onReopen: () => newGame(true)
  });
  const view = createView(shell.client, assets, art);
  panels = createPanels(shell, assets, () => records, save);
  const board = view.board;
  const cursor = document.createElement('div');
  cursor.id = 'keyboard-cell';
  cursor.hidden = true;
  shell.client.append(cursor);

  let game, motion, frameRequest, due, selectionStart, cursorIndex;
  const queued = [];

  function cancelMotion() {
    cancelAnimationFrame(frameRequest);
    motion = frameRequest = null;
    queued.length = 0;
    board.setAttribute('aria-busy', 'false');
  }

  function newGame(reopen) {
    cancelMotion();
    records = readRecords() || records;
    if (reopen) game = new SevenBall.Game();
    else game.restart();
    cursor.hidden = true;
    cursorIndex = game.board.findIndex(Boolean);
    view.reset(game, records[0].score);
  }

  function gameOver() {
    shell.closeMenus();
    shell.alert({
      title: '提示',
      text: '棋盘满,游戏结束！',
      onClose() {
        // 对话框的关闭回调先于解除主窗的 inert 状态，下一次微任务再让输入框接收焦点。
        if (SevenBall.rank(records, game.score) >= 0) queueMicrotask(() => panels.entry(game.score));
      }
    });
  }

  function requestTick() {
    if (!frameRequest && !shell.hidden && (motion || game.selected >= 0)) {
      frameRequest = requestAnimationFrame(tick);
    }
  }

  function tick(time) {
    frameRequest = null;
    if (shell.hidden) return;
    if (motion) {
      while (time >= due) {
        const step = motion.next();
        if (step.done) {
          motion = null;
          board.setAttribute('aria-busy', 'false');
          if (game.over) {
            queued.length = 0;
            gameOver();
          }
          while (!motion && queued.length) press(queued.shift());
          return;
        }
        due += step.value;
      }
    } else if (game.selected >= 0 && focused) {
      const phase = Math.floor(Math.max(0, time - selectionStart) / form.tick) % 11;
      view.cell(game.selected, game.board[game.selected], phase);
    } else return;
    requestTick();
  }

  function press(index) {
    if (motion) {
      // Delphi 的消息循环在 Sleep 后才处理鼠标按下。保留动画中的下一对点击。
      if (queued.length < 2) queued.push(index);
      return;
    }
    if (game.selected >= 0) view.cell(game.selected, game.board[game.selected]);
    const events = game.press(index);
    if (!events.length) return;
    switch (events[0].kind) {
      case 'select':
        // DXTimer1 在运行中。点选只归零帧号，等下一个定时器节拍才画第 0 帧。
        // 第 1 帧（第一次可见跳动）因此在按下约 30 至 60 毫秒后出现。
        selectionStart = (Math.floor(performance.now() / form.tick) + 1) * form.tick;
        requestTick();
        break;
      case 'blocked':
        ding();
        break;
      case 'move':
        motion = view.animate(events);
        due = performance.now();
        board.setAttribute('aria-busy', 'true');
        cancelAnimationFrame(frameRequest);
        tick(due);
        break;
    }
  }

  board.addEventListener('pointerdown', e => {
    if (!e.isPrimary || !shell.active || e.button > 2) return;
    e.preventDefault();
    cursor.hidden = true;
    board.focus({preventScroll: true});
    const r = board.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) * 9 / r.width);
    const y = Math.floor((e.clientY - r.top) * 9 / r.height);
    if (x >= 0 && x < 9 && y >= 0 && y < 9) {
      cursorIndex = y * 9 + x;
      press(cursorIndex);
    }
  });
  board.addEventListener('contextmenu', e => e.preventDefault());
  board.addEventListener('auxclick', e => e.preventDefault());
  board.addEventListener('blur', () => { cursor.hidden = true; });

  // 只在使用键盘操作棋盘时显示焦点框。普通鼠标和触摸不添加任何高亮。
  function keydown(e) {
    if (panels.visible) return panels.key(e);
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
    if (e.key === 'Escape') { cursor.hidden = true; return true; }
    const dirs = {ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1};
    if (e.key in dirs) {
      const candidate = cursorIndex + dirs[e.key];
      if (!cursor.hidden && candidate >= 0 && candidate < 81 &&
          (Math.abs(dirs[e.key]) === 9 || Math.floor(candidate / 9) === Math.floor(cursorIndex / 9))) {
        cursorIndex = candidate;
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (!e.repeat) press(cursorIndex);
    } else return false;
    board.focus({preventScroll: true});
    cursor.hidden = false;
    const x = cursorIndex % 9, y = Math.floor(cursorIndex / 9);
    cursor.style.left = form.bounds.DXDraw1[0] + x * 48 + 5 + 'px';
    cursor.style.top = form.bounds.DXDraw1[1] + y * 48 + 5 + 'px';
    view.status.value = '第' + (y + 1) + '行第' + (x + 1) + '列，' + view.colors[game.board[cursorIndex]];
    return true;
  }

  newGame(true);
  document.documentElement.dataset.ready = 'true';
}
