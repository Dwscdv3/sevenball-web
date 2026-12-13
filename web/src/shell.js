/* 从连连看的忠实版抽出的 Win98 外壳。坐标单位为客户区像素，拖动用视口像素。 */
(() => {
  'use strict';

  const px = n => n + 'px';
  const value = v => typeof v === 'function' ? v() : v;
  const root = document.documentElement;
  const eat = e => { e.preventDefault(); e.stopPropagation(); };

  function append(parent, tag, name = '', text = '') {
    const el = document.createElement(tag);
    if (name) el.className = name;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  // 标题栏按钮和系统菜单中的同名图案具有不同的点阵尺寸。
  const paths = {
    minimize: [6, 2, 'M0 0h6v2H0z'],
    maximize: [9, 9, 'M9 0H0v9h9V0zM8 2H1v6h7V2z'],
    close: [8, 7, 'M0 0h2v1h1v1h2V1h1V0h2v1H7v1H6v1H5v1h1v1h1v1h1v1H6V6H5V5H3v1H2v1H0V6h1V5h1V4h1V3H2V2H1V1H0V0z'],
    check: [7, 7, 'M7 0H6v1H5v1H4v1H3v1H2V3H1V2H0v3h1v1h1v1h1V6h1V5h1V4h1V3h1V0z']
  };
  const menuPaths = {
    minimize: [7, 2, 'M0 0h7v2H0z'],
    maximize: [10, 10, 'M0 0h10v10H0zM1 2h8v7H1z'],
    restore: [10, 9, 'M2 0h8v6H8v3H0V3h2zM3 2v1h5v2h1V2zM1 5h6v3H1z'],
    close: [9, 9, 'M0 0h2v1h1v1h1v1h1V2h1V1h1V0h2v2H8v1H7v1H6v1h1v1h1v1h1v2H7V8H6V7H5V6H4v1H3v1H2v1H0V7h1V6h1V5h1V4H2V3H1V2H0z'],
    check: paths.check
  };
  function glyph(parent, type, icons = paths) {
    const [width, height, path] = icons[type];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const shape = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('class', type);
    svg.setAttribute('aria-hidden', 'true');
    shape.setAttribute('d', path);
    shape.setAttribute('fill-rule', 'evenodd');
    shape.setAttribute('fill', 'currentColor');
    svg.appendChild(shape);
    parent.appendChild(svg);
    return svg;
  }

  // 同一帧更新平移与反向裁剪，避免菜单的上边缘先于内容闪出。
  function slideShow(el, diagonal) {
    cancelAnimationFrame(el._frame);
    const start = performance.now();
    function frame() {
      const remaining = Math.max(0, 1 - (performance.now() - start) / 150);
      if (!remaining || el.hidden) {
        el.style.transform = el.style.clipPath = '';
        return;
      }
      const y = (remaining * 100).toFixed(3) + '%';
      const x = diagonal ? y : '0%';
      el.style.transform = 'translate(-' + x + ',-' + y + ')';
      el.style.clipPath = 'inset(' + y + ' 0 0 ' + x + ')';
      el._frame = requestAnimationFrame(frame);
    }
    frame();
  }

  function updateItem(item, blocked = false) {
    const { spec, el, label, check } = item;
    const text = value(spec.label);
    if (text !== item.text) {
      item.text = text;
      const m = /&(\w)/.exec(text);
      item.key = m ? m[1].toLowerCase() : '';
      label.textContent = m ? text.slice(0, m.index) : text;
      if (m) {
        append(label, 'span', 'ak', m[1]);
        label.append(text.slice(m.index + 2));
      }
      el.setAttribute('aria-label', label.textContent);
    }
    const disabled = blocked || !!value(spec.disabled);
    if (disabled !== item.disabled) {
      item.disabled = disabled;
      el.classList.toggle('disabled', disabled);
      el.setAttribute('aria-disabled', disabled);
    }
    if (check) {
      const checked = !!value(spec.checked);
      check.style.display = checked ? '' : 'none';
      el.setAttribute('aria-checked', checked);
    }
  }

  window.createShell = function createShell(options) {
    let scale = 1, pan = false, status = 'open', blocked = false;
    let pageActive = true, deskActive = true, focused = true;
    let modal = null, returnFocus = null, flash = 0;
    let drag = null, pressed = null, suppress = null;
    let top = null, row = null, byKey = false, alt = false, menuPress = null;
    const menuTarget = new WeakMap();
    const current = () => modal || main;
    const foreground = () => pageActive && deskActive && status === 'open';

    function makeWindow(spec, isDialog) {
      const element = append(document.body, 'div', 'window shell-window');
      element.id = isDialog ? 'dlg' : 'app';
      element.setAttribute('aria-label', spec.title);
      if (isDialog) {
        element.setAttribute('role', 'dialog');
        element.setAttribute('aria-modal', 'true');
      }
      if (spec.width) element.style.width = px(spec.width);
      const bar = append(element, 'div', 'title-bar');
      const heading = append(bar, 'div', 'title-bar-text');
      let icon;
      if (spec.icon) {
        icon = append(heading, 'img', 'ico');
        if (!isDialog) icon.id = 'appIco';
        icon.width = icon.height = 16;
        icon.draggable = false;
        icon.alt = '';
        icon.src = spec.smallIcon || spec.icon;
      }
      append(heading, 'span', '', spec.title);
      const controls = append(bar, 'div', 'title-bar-controls');
      function control(type, title, action) {
        const btn = append(controls, 'button', type);
        btn.title = title;
        btn.tabIndex = -1;
        btn.setAttribute('aria-label', type[0].toUpperCase() + type.slice(1));
        glyph(btn, type);
        btn.disabled = !action;
        btn.onclick = action;
      }
      const win = { spec, element, bar, icon, x: 0, y: 0 };
      if (!isDialog) {
        control('minimize', '最小化', minimize);
        control('maximize', '最大化', null);
        win.menu = append(element, 'div');
        win.menu.id = 'menubar';
        win.menu.setAttribute('role', 'menubar');
      }
      control('close', '关闭', () => win.close());
      const client = win.client = append(element, 'div', isDialog ? 'win-body' : '');
      if (!isDialog) client.id = 'client';
      if (spec.width) client.style.width = px(spec.width);
      if (spec.height) client.style.height = px(spec.height);
      if (spec.content) client.append(spec.content);
      win.center = () => { win.x = win.y = 0; position(win); };

      const move = { label: '移动(&M)', action: e => startDrag(win, e, true) };
      const quit = { label: '关闭(&C)', shortcut: 'Alt+F4', glyph: 'close', bold: true, action: () => win.close() };
      const sysItems = isDialog ? [move, quit] : [
        { label: '还原(&R)', glyph: 'restore', disabled: true },
        move, { label: '大小(&S)', disabled: true },
        { label: '最小化(&N)', glyph: 'minimize', action: minimize },
        { label: '最大化(&X)', glyph: 'maximize', disabled: true },
        null, quit
      ];
      win.system = buildMenu(win, { items: sysItems }, true);
      win.system.popup.id = isDialog ? 'dlgSysMenu' : 'sysmenu';
      bar.onpointerdown = e => {
        if (e.button === 0 && !e.target.closest('button, .ico')) startDrag(win, e, false);
      };
      bar.oncontextmenu = e => {
        eat(e);
        if (!drag && (!top || top.fromContext)) openMenu(win.system, false, e);
      };
      if (icon) {
        icon.onclick = () => top === win.system && !top.fromContext ? closeMenus() : openMenu(win.system);
        icon.ondblclick = () => win.close();
      }
      return win;
    }

    const main = makeWindow(options, false);
    main.close = close;
    const menus = (options.menus || []).map(m => buildMenu(main, m, false));
    if (!menus.length) main.menu.hidden = true;
    const launch = append(document.body, 'button');
    launch.id = 'shell-launch';
    launch.hidden = true;
    if (options.icon) {
      const img = append(launch, 'img');
      img.alt = '';
      img.draggable = false;
      img.src = options.icon;
    }
    append(launch, 'span', '', options.title);
    launch.onclick = reopen;

    // fit 与连连看相同。窄桌面保留 1:1 并可滚动，触屏优先设备像素整数倍。
    function position(win) {
      const el = win.element, dpr = devicePixelRatio || 1;
      const W = root.clientWidth, H = root.clientHeight;
      const w = el.offsetWidth * scale, h = el.offsetHeight * scale;
      let cx = W / 2, cy = H / 2;
      if (win !== main) {
        const r = main.element.getBoundingClientRect();
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
      }
      const snap = x => scale < 1 ? Math.round(x * dpr) / dpr : Math.round(x);
      // 先吸附中心基准再加拖动位移。若反过来，反复切换奇偶宽度会累积半像素误差。
      const baseX = snap(cx - w / 2), baseY = snap(cy - h / 2);
      const left = snap(Math.max(0, Math.min(W - w, baseX + win.x)));
      const y = snap(Math.max(0, Math.min(H - h, baseY + win.y)));
      win.x = left - baseX;
      win.y = y - baseY;
      const x0 = Math.round(left), y0 = Math.round(y);
      const shift = scale < 1 ? 'translate(' + px(left - x0) + ',' + px(y - y0) + ') ' : '';
      el.style.transform = shift + 'scale(' + scale + ')';
      el.style.left = px(x0 + (win === main ? 0 : scrollX));
      el.style.top = px(y0 + (win === main ? 0 : scrollY));
    }

    function fit() {
      if (status !== 'open') return;
      const w = main.element.offsetWidth, h = main.element.offsetHeight;
      const dpr = devicePixelRatio || 1;
      const touch = matchMedia('(pointer: coarse)').matches;
      const wasPan = pan;
      pan = !touch && (innerWidth < w || innerHeight < h);
      root.classList.toggle('pan', pan);
      // 手机上的 innerWidth 会先被未缩放的子元素撑开。用布局视口才能一次算准。
      const available = Math.min(Math.max(1, root.clientWidth - 24) / w, Math.max(1, root.clientHeight - 24) / h);
      scale = touch && available < 1
        ? Math.floor(available * dpr) / dpr || available
        : Math.max(1, Math.min(3, Math.floor(available)));
      root.classList.toggle('font-sans', !/Windows/i.test(navigator.userAgent) || 12 * scale * dpr > 16);
      if (wasPan || pan) main.x = main.y = 0;
      position(main);
      if (pan || wasPan) scrollTo(Math.max(0, (w - root.clientWidth) / 2), Math.max(0, (h - root.clientHeight) / 2));
      if (modal) position(modal);
    }

    function syncFocus() {
      const active = foreground();
      main.bar.classList.toggle('inactive', !active || !!modal);
      if (modal) modal.bar.classList.toggle('inactive', !active);
      if (focused !== (active && !modal)) {
        focused = active && !modal;
        options.onFocus?.(focused);
      }
    }
    function minimize() {
      if (status !== 'open' || modal) return false;
      closeMenus();
      finishDrag();
      returnFocus = document.activeElement;
      status = 'minimized';
      main.element.hidden = true;
      root.classList.remove('pan');
      launch.title = '还原' + options.title;
      launch.hidden = false;
      launch.focus({ preventScroll: true });
      syncFocus();
      options.onVisibility?.(true);
      return true;
    }
    let closeTimer;
    function close() {
      if (modal) return modal.close();
      if (status !== 'open') return false;
      closeMenus();
      finishDrag();
      // 在用户操作内直接关页。浏览器拒绝时保留对局，不中断动画或遮挡结算对话框。
      try { window.close(); } catch {}
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        if (window.closed || document.hidden || modal || status !== 'open') return;
        if (document.querySelector('.close-hint')) return;
        const hint = append(document.body, 'div', 'close-hint');
        hint.setAttribute('role', 'status');
        hint.textContent = '浏览器未允许自动关闭，请手动关闭此标签页。';
        setTimeout(() => hint.remove(), 4500);
      }, 200);
      return true;
    }
    function reopen() {
      if (status === 'open') return;
      status = 'open';
      launch.hidden = true;
      main.element.hidden = false;
      deskActive = true;
      fit();
      returnFocus?.focus({ preventScroll: true });
      syncFocus();
      options.onVisibility?.(false);
      refresh();
    }

    // 移动模式的落点不能同时选中一颗球。普通拖动与系统菜单移动共用边界和偏移。
    function startDrag(win, e, sticky) {
      closeMenus();
      drag = { win, sticky, x: win.x, y: win.y, px: e?.clientX, py: e?.clientY };
      if (sticky) root.classList.add('moving');
      else {
        drag.pointer = e.pointerId;
        win.bar.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
    }
    function finishDrag(cancel = false) {
      if (!drag) return;
      if (cancel) {
        const { win, x, y } = drag;
        win.x = x; win.y = y;
        position(win);
      }
      drag = null;
      root.classList.remove('moving');
    }
    function moveKey(e) {
      if (e.key === 'Escape' || e.key === 'Enter') return finishDrag(e.key === 'Escape');
      const step = e.ctrlKey ? 1 : 8, win = drag.win;
      if (e.key === 'ArrowLeft') win.x -= step;
      if (e.key === 'ArrowRight') win.x += step;
      if (e.key === 'ArrowUp') win.y -= step;
      if (e.key === 'ArrowDown') win.y += step;
      drag.px = null;
      position(win);
    }

    // TMainMenu 与系统菜单都是一级下拉。两者共用访问键、焦点与拖放处理。
    function buildMenu(win, spec, system) {
      const el = system ? (win.icon || win.bar) : append(win.menu, 'div');
      const item = { win, spec, system, el, rows: [] };
      if (!system) {
        item.label = append(el, 'span', 'lbl');
        el.setAttribute('role', 'menuitem');
        el.onpointerenter = el.onpointermove = e => {
          if (e.pointerType === 'touch' || item.disabled || top === item || drag) return;
          if (e.target.closest('.win-popup')) return;
          if (top && !top.popup.hidden) openMenu(item);
          else if (!top) el.classList.add('hover');
        };
        el.onpointerleave = () => el.classList.remove('hover');
        el.onpointerdown = e => {
          if (e.button || e.target.closest('.win-popup')) return;
          e.preventDefault();
          refresh();
          if (item.disabled) return;
          if (top === item && !top.popup.hidden) return closeMenus();
          openMenu(item);
          menuPress = e.pointerId;
        };
        el.onclick = e => {
          if (!e.detail && !e.target.closest('.win-popup')) openMenu(item, true);
        };
      }
      el.setAttribute('aria-haspopup', 'menu');
      el.setAttribute('aria-expanded', 'false');
      const popup = item.popup = append(system ? win.element : el, 'div',
        system ? 'win-popup system-menu' : 'win-popup dropdown');
      popup.setAttribute('role', 'menu');
      popup.hidden = true;
      spec.items.forEach(entry => {
        if (!entry) {
          append(popup, 'div', 'sep').setAttribute('role', 'separator');
          return;
        }
        const line = append(popup, 'div', entry.bold ? 'item bold' : 'item');
        const label = append(line, 'span', 'lbl');
        const record = { spec: entry, el: line, label, menu: item };
        line.setAttribute('role', 'checked' in entry ? 'menuitemcheckbox' : 'menuitem');
        if ('checked' in entry) record.check = glyph(line, 'check', menuPaths);
        if (entry.glyph) glyph(line, entry.glyph, menuPaths);
        if (entry.shortcut) append(line, 'span', 'accel', entry.shortcut);
        updateItem(record);
        menuTarget.set(line, record);
        item.rows.push(record);
        line.onpointermove = () => { if (row !== record) select(record); };
        line.onpointerleave = () => { if (!byKey && row === record) select(null); };
        line.onpointerdown = e => {
          if (!e.button) { e.preventDefault(); menuPress = e.pointerId; select(record); }
        };
        line.onclick = e => { if (!e.detail) execute(record); };
      });
      return item;
    }
    function refresh() {
      for (const m of menus) {
        updateItem(m, blocked);
        m.rows.forEach(item => updateItem(item, m.disabled));
        if (m.disabled && top === m) closeMenus();
      }
    }
    function select(item, keyboard = false) {
      row?.el.classList.remove('kbsel');
      row = item;
      row?.el.classList.add('kbsel');
      byKey = keyboard;
    }
    function closeMenus() {
      select(null);
      if (!top) return;
      top.el.classList.remove('kbsel', 'open', 'hover');
      top.el.setAttribute('aria-expanded', 'false');
      top.popup.hidden = true;
      top = null;
    }
    function focusMenu(m) {
      closeMenus();
      for (const menu of menus) menu.el.classList.remove('hover');
      top = m;
      m.fromContext = false;
      if (!m.system) m.el.classList.add('kbsel');
      byKey = true;
    }
    function openMenu(m, keyboard = false, at = null, last = false) {
      if (m.disabled) return;
      focusMenu(m);
      const { popup, el, win } = m;
      popup.hidden = false;
      if (m.system) {
        // 标题栏右键用最大化作默认项，即使该命令不可用。图标与键盘入口用关闭。
        m.fromContext = !!at;
        const maximize = at && m.rows.find(r => r.spec.glyph === 'maximize');
        popup.classList.toggle('max-default', !!maximize);
        for (const r of m.rows) {
          r.el.classList.toggle('bold', maximize ? r === maximize : !!r.spec.bold);
        }
        const r = win.element.getBoundingClientRect();
        const bar = win.bar.getBoundingClientRect();
        const x = ((at ? at.clientX : bar.left) - r.left) / scale;
        const y = ((at ? at.clientY : bar.bottom) - r.top) / scale;
        popup.style.left = px(Math.round(Math.max(2, Math.min(x, win.element.offsetWidth - popup.offsetWidth - 2))));
        popup.style.top = px(Math.round(Math.max(2, Math.min(y, win.element.offsetHeight - popup.offsetHeight - 2))));
      } else {
        el.classList.add('open');
        popup.style.left = px(Math.min(0, main.menu.offsetWidth - el.offsetLeft - popup.offsetWidth));
      }
      el.setAttribute('aria-expanded', 'true');
      select(keyboard ? m.rows[last ? m.rows.length - 1 : 0] : null, keyboard);
      slideShow(popup, !!at);
    }
    function execute(item, e) {
      if (!item || item.disabled || value(item.spec.disabled)) return;
      closeMenus();
      item.spec.action?.(e);
      refresh();
    }

    // 桌面菜单的左右环包含系统菜单。上下跳分隔线，允许指向不可用的项。
    function menuKey(e) {
      const k = e.key, expanded = !top.popup.hidden;
      const list = top.rows, first = list[0], last = list[list.length - 1];
      if (k === 'Escape') {
        if (expanded && byKey && !modal) focusMenu(top);
        else closeMenus();
      } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
        const ring = modal ? [modal.system] : [main.system, ...menus.filter(m => !m.disabled)];
        const i = ring.indexOf(top) + (k === 'ArrowLeft' ? -1 : 1);
        const next = ring[(i + ring.length) % ring.length];
        if (expanded) openMenu(next, true);
        else focusMenu(next);
      } else if (k === 'ArrowUp' || k === 'ArrowDown') {
        const up = k === 'ArrowUp';
        if (!expanded) openMenu(top, true, null, up);
        else if (!byKey || !row) select(up ? last : first, true);
        else select(list[(list.indexOf(row) + (up ? -1 : 1) + list.length) % list.length], true);
      } else if (expanded && (k === 'Home' || k === 'End')) {
        select(k === 'Home' ? first : last, true);
      } else if (k === 'Enter' || k === ' ') {
        if (!expanded) openMenu(top, true);
        else if (!byKey) select(first, true);
        else execute(row);
      } else if (/^\w$/.test(k)) {
        if (expanded) execute(list.find(r => r.key === k.toLowerCase()));
        else accessKey(k);
      } else return false;
      return true;
    }
    function accessKey(k) {
      const m = menus.find(m => m.key === k.toLowerCase());
      if (m) openMenu(m, true);
    }
    function toggleBar() {
      if (top) closeMenus();
      else if (!modal) focusMenu(menus.find(m => !m.disabled) || main.system);
    }

    // 对话框是独立窗口，父窗完全停用。点击窗外只闪标题栏，不向棋盘派发点击。
    function focusDialog() {
      const client = modal.client;
      const target = client.querySelector('[autofocus], [data-default]') ||
        client.querySelector('input:not(:disabled),button:not(:disabled),[tabindex="0"]');
      target?.focus({ preventScroll: true });
    }
    function outsideDialog() {
      clearInterval(flash);
      let count = 0;
      const pulse = () => {
        if (!modal || count >= 12) { clearInterval(flash); syncFocus(); return; }
        modal.bar.classList.toggle('inactive', !(count++ % 2));
      };
      pulse();
      flash = setInterval(pulse, 1100 / 12);
      options.onDing?.();
      if (!modal.element.contains(document.activeElement)) focusDialog();
    }
    function dialog(spec) {
      if (modal) return modal;
      closeMenus();
      finishDrag();
      const previous = document.activeElement;
      const win = modal = makeWindow(spec, true);
      main.element.inert = true;
      win.close = result => {
        if (win !== modal || spec.onClose?.(result) === false) return false;
        closeMenus();
        finishDrag();
        clearInterval(flash);
        win.element.remove();
        main.element.inert = false;
        modal = null;
        syncFocus();
        previous?.focus({ preventScroll: true });
        refresh();
        return true;
      };
      win.center();
      syncFocus();
      focusDialog();
      return win;
    }
    function alertBox({ title, text, onClose }) {
      if (modal) return modal;
      const content = document.createElement('div');
      content.className = 'win-alert';
      const msg = append(content, 'div', 'message');
      append(msg, 'i', 'error').setAttribute('aria-hidden', 'true');
      append(msg, 'span', '', text);
      const ok = append(append(content, 'div', 'buttons'), 'button', 'win-button');
      ok.setAttribute('data-default', '');
      append(ok, 'span', '', '确定');
      const win = dialog({ title, content, onClose });
      ok.onclick = () => win.close();
      options.onDing?.();
      return win;
    }
    function dialogKey(e) {
      if (modal.spec.onKey?.(e)) return true;
      if (e.key === 'Escape') { modal.close(); return true; }
      if (e.key === 'Enter' && !e.target.closest?.('textarea')) {
        const button = e.target.closest?.('button') || modal.client.querySelector('[data-default]:not(:disabled)') ||
          modal.client.querySelector('button:not(:disabled)');
        button?.click();
        return true;
      }
      if (e.key !== 'Tab') return false;
      const controls = Array.from(modal.client.querySelectorAll('button,input,select,textarea,[tabindex]'))
        .filter(el => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length);
      const n = controls.length;
      if (n) controls[(controls.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + n) % n].focus();
      return true;
    }

    function releaseButton() {
      pressed?.el.classList.remove('press');
      pressed = null;
    }
    function capturePress(e) {
      suppress = e.pointerId;
      eat(e);
    }
    document.addEventListener('pointerdown', e => {
      if (!e.isPrimary) return;
      alt = false;
      suppress = null;
      const el = e.target;
      if (drag?.sticky) {
        finishDrag(e.button === 2);
        return capturePress(e);
      }
      if (status !== 'open') return;
      // 保留跟踪中的菜单和 Alt 焦点，等标题栏的 contextmenu 区分入口。
      if (e.button === 2 && current().bar.contains(el)) return;
      if (top && !el.closest('#menubar > div, .win-popup, .ico')) {
        const expanded = !top.popup.hidden;
        closeMenus();
        if (expanded) return capturePress(e);
      }
      if (modal && !modal.element.contains(el)) {
        outsideDialog();
        return capturePress(e);
      }
      deskActive = current().element.contains(el);
      syncFocus();
      const btn = el.closest('.title-bar-controls button, .win-button');
      if (e.button === 0 && btn && !btn.disabled) {
        pressed = { el: btn, pointer: e.pointerId };
        btn.classList.add('press');
        if (btn.closest('.title-bar')) e.preventDefault();
      }
    }, true);

    document.addEventListener('pointermove', e => {
      if (drag && (drag.sticky || drag.pointer === e.pointerId)) {
        const { win } = drag;
        if (drag.px == null) {
          drag.px = e.clientX - (win.x - drag.x);
          drag.py = e.clientY - (win.y - drag.y);
        }
        win.x = drag.x + e.clientX - drag.px;
        win.y = drag.y + e.clientY - drag.py;
        position(win);
        return;
      }
      if (pressed?.pointer === e.pointerId) {
        const r = pressed.el.getBoundingClientRect();
        pressed.el.classList.toggle('press', e.clientX >= r.left && e.clientX < r.right &&
          e.clientY >= r.top && e.clientY < r.bottom);
      }
      if (e.pointerId === menuPress && e.pointerType !== 'mouse') {
        // 触屏隐式捕获会使 pointerup.target 一直指向按下的标题。
        const hit = document.elementFromPoint(e.clientX, e.clientY);
        const next = menus.find(m => m.el === hit?.closest('#menubar > div'));
        if (next && next !== top && !next.disabled) openMenu(next);
        select(menuTarget.get(hit?.closest('.win-popup .item')) || null);
      }
    }, true);

    document.addEventListener('pointerup', e => {
      if (suppress === e.pointerId) return eat(e);
      if (drag?.pointer === e.pointerId) finishDrag();
      if (pressed?.pointer === e.pointerId) {
        const outside = !pressed.el.classList.contains('press');
        releaseButton();
        if (outside) return capturePress(e);
      }
      if (menuPress !== e.pointerId) return;
      menuPress = null;
      capturePress(e);
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const item = menuTarget.get(hit?.closest('.win-popup .item'));
      if (item) execute(item, e);
      else if (!hit?.closest('#menubar > div, .win-popup')) closeMenus();
    }, true);
    document.addEventListener('pointercancel', e => {
      if (pressed?.pointer === e.pointerId) releaseButton();
      if (drag?.pointer === e.pointerId) finishDrag(true);
      if (menuPress === e.pointerId) { menuPress = null; closeMenus(); }
    }, true);
    document.addEventListener('click', e => {
      if (suppress != null && e.detail) { suppress = null; eat(e); }
    }, true);
    document.addEventListener('contextmenu', e => {
      if (suppress != null || e.target.closest('.win-popup, #menubar')) eat(e);
    }, true);

    function keydown(e) {
      if (!foreground() || e.isComposing || e.defaultPrevented) return;
      const k = e.key;
      if (drag) { moveKey(e); return true; }
      if (k !== 'Alt') alt = false;
      if (k === 'Alt') { alt = true; return true; }
      if (e.altKey && (k === ' ' || e.code === 'Space')) {
        openMenu(current().system, true);
        return true;
      }
      if (e.altKey && k === 'F4') { current().close(); return true; }
      if (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(k)) return true;
      if (k === 'F10' && !e.shiftKey) { if (!e.repeat) toggleBar(); return true; }
      if (e.altKey && !e.ctrlKey && !modal && /^\w$/.test(k)) {
        refresh();
        accessKey(k);
        return true;
      }
      if (top) return menuKey(e);
      if (k === ' ' && e.target.matches?.('.win-button')) {
        pressed = { el: e.target };
        pressed.el.classList.add('press');
        return;
      }
      if (modal) return dialogKey(e);
      const shortcut = (e.ctrlKey ? 'Ctrl+' : '') + (e.shiftKey ? 'Shift+' : '') + k;
      for (const m of menus) {
        const hit = m.rows.find(r => r.spec.shortcut?.toLowerCase() === shortcut.toLowerCase());
        if (hit) { if (!e.repeat) execute(hit); return true; }
      }
      return options.onKey?.(e);
    }
    window.addEventListener('keydown', e => { if (keydown(e)) eat(e); }, true);
    window.addEventListener('keyup', e => {
      if (e.key === ' ' && pressed && pressed.pointer == null) releaseButton();
      if (e.key !== 'Alt' || !foreground()) return;
      eat(e);
      if (alt) { refresh(); toggleBar(); window.focus(); }
      alt = false;
    }, true);
    window.addEventListener('resize', fit);
    window.addEventListener('focus', () => { pageActive = true; syncFocus(); });
    window.addEventListener('blur', () => {
      pageActive = alt = false;
      menuPress = null;
      clearInterval(flash);
      closeMenus();
      finishDrag(true);
      releaseButton();
      syncFocus();
    });
    refresh();
    fit();
    return {
      element: main.element, client: main.client, refresh, closeMenus,
      minimize, restore: reopen, close, reopen, dialog, alert: alertBox,
      setModal(on) { blocked = !!on; refresh(); },
      get active() { return focused && !top && !drag; },
      get scale() { return scale; },
      get hidden() { return status !== 'open'; }
    };
  };
})();
