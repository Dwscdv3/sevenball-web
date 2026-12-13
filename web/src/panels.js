// Panel1、Panel2、Panel3 和 inputname 都是窗体内的 VCL 控件，能互相叠放。
function createPanels(shell, assets, records, save) {
  'use strict';
  const {client} = shell;
  const {form, labels} = assets;
  const opened = new Map();
  const display = document.createElement('div');
  display.id = 'panels';
  client.append(display);
  display.style.setProperty('--letters', 'url("' + assets.labelsImage + '")');
  display.style.setProperty('--checks', 'url("' + assets.check + '")');

  function node(parent, tag, className, text = '') {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    parent.append(el);
    return el;
  }

  function control(parent, name, tag, className) {
    const el = node(parent, tag, className);
    el.id = name;
    const [x, y, w, h] = form.bounds[name];
    Object.assign(el.style, {left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px'});
    return el;
  }

  // 文本来自原窗体。按行用 GDI 生成的图版保证没有宋体的设备上也保持字距和断行。
  function lettering(el, key, text, x = 0, width) {
    const [y, w, h] = labels[key];
    el.textContent = text;
    el.classList.add('lettering');
    el.style.width = (width ?? w) + 'px';
    el.style.height = h + 'px';
    el.style.backgroundPosition = -x + 'px ' + -y + 'px';
    return el;
  }

  function addLabel(panel, name, key) {
    return lettering(control(panel, name, 'div', 'caption'), key, form.captions[name]);
  }

  function restoreFocus() {
    const first = display.lastElementChild?.querySelector('input, [tabindex="0"], button');
    (first || client.querySelector('#board'))?.focus({preventScroll: true});
  }

  function close(id) {
    const panel = opened.get(id);
    if (!panel) return;
    const focused = panel.contains(document.activeElement);
    panel.remove();
    opened.delete(id);
    shell.refresh();
    if (focused) restoreFocus();
  }

  function open(id, title, button, build, accept) {
    if (opened.has(id)) {
      display.append(opened.get(id));
      restoreFocus();
      return;
    }
    const panel = control(display, id, 'section', 'panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    opened.set(id, panel);
    build(panel);
    const ok = control(panel, button, 'button', 'win-button bit-button');
    ok.type = 'button';
    node(ok, 'i', 'check');
    lettering(node(ok, 'span', 'confirm'), 'ok', form.captions[button]);
    ok.onclick = () => {
      if (accept) accept(panel);
      close(id);
    };
    shell.refresh();
    restoreFocus();
  }

  function memo(panel, id) {
    const box = control(panel, id, 'div', 'memo');
    box.tabIndex = 0;
    box.setAttribute('role', 'textbox');
    box.setAttribute('aria-multiline', 'true');
    box.setAttribute('aria-readonly', 'true');
    box.setAttribute('aria-label', panel.getAttribute('aria-label'));
    return box;
  }

  function scrollbar(box, viewport) {
    const rail = node(box, 'div', 'scroll');
    rail.setAttribute('aria-hidden', 'true');
    const thumb = node(rail, 'div', 'thumb');
    const travel = rail.clientHeight - 34 - thumb.offsetHeight;
    const max = viewport.scrollHeight - viewport.clientHeight;
    viewport.onscroll = () => {
      thumb.style.top = 17 + Math.round(travel * viewport.scrollTop / max) + 'px';
    };
    let start, offset;
    rail.onpointerdown = e => {
      if (e.button !== 0) return;
      e.preventDefault();
      const rect = thumb.getBoundingClientRect();
      if (e.clientY < rect.top || e.clientY > rect.bottom) {
        viewport.scrollTop += e.clientY < rect.top ? -viewport.clientHeight : viewport.clientHeight;
        return;
      }
      start = e.clientY;
      offset = viewport.scrollTop;
      rail.setPointerCapture(e.pointerId);
    };
    rail.onpointermove = e => {
      if (!rail.hasPointerCapture(e.pointerId)) return;
      viewport.scrollTop = offset + Math.round((e.clientY - start) / shell.scale * max / travel / 16) * 16;
    };
    rail.onwheel = e => { viewport.scrollTop += e.deltaY; e.preventDefault(); };
  }

  function showInfo(about) {
    const key = about ? 'about' : 'rules';
    const id = about ? 2 : 3;
    open('Panel' + id, form.menu[1][about ? 2 : 1], 'BitBtn' + (id + 1), panel => {
      const box = memo(panel, 'Memo' + id);
      const viewport = about ? node(box, 'div', 'viewport') : box;
      if (about) {
        box.removeAttribute('tabindex');
        viewport.tabIndex = 0;
        viewport.setAttribute('aria-label', form.menu[1][2]);
      }
      lettering(node(viewport, 'div', 'paragraph'), key, form[key].join('\n'));
      if (about) scrollbar(box, viewport);
    });
  }

  function showRanks() {
    open('Panel1', form.captions.Label5, 'BitBtn2', panel => {
      addLabel(panel, 'Label5', 'rankTitle');
      const box = memo(panel, 'Memo1');
      lettering(node(box, 'div', ''), 'rankHeader', '名  次      姓  名       分 数');
      records().forEach(({name, score}, i) => {
        const row = node(box, 'div', 'rank-row');
        const rank = '第' + '一二三'[i] + '名:';
        lettering(node(row, 'span', ''), 'rank' + i, rank);
        node(row, 'span', 'rank-pad', '     ');
        if (name === '杨春林') lettering(node(row, 'span', ''), 'rankName', name);
        else node(row, 'span', 'rank-player', name || '        ');
        // 保留原版的五个和七个半角空格。姓名较长时先缩短分数前的空白。
        node(row, 'span', 'rank-gap', '       ');
        row.style.setProperty('--digits', String(score).length * 8 + 'px');
        for (const n of String(score)) lettering(node(row, 'span', ''), 'rankDigits', n, 8 * n, 8);
      });
    });
  }

  let lastName = '';
  function showEntry(total) {
    open('inputname', form.captions.Label4, 'BitBtn1', panel => {
      addLabel(panel, 'Label4', 'entryTitle');
      const prompt = lettering(node(panel, 'label', 'prompt'), 'prompt', form.namePrompt);
      const field = control(panel, 'LabeledEdit1', 'input', 'name-field');
      prompt.htmlFor = field.id;
      field.type = 'text';
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.maxLength = form.maxLength;
      field.value = lastName;
      field.select();
    }, panel => {
      lastName = panel.querySelector('input').value;
      save(total, lastName);
    });
  }

  function key(e) {
    const panel = display.lastElementChild;
    if (!panel) return false;
    if (e.key === 'Escape' && panel.id !== 'inputname') {
      close(panel.id);
      return true;
    }
    if (e.key === 'Enter' && !e.repeat) {
      panel.querySelector('button').click();
      return true;
    }
    return false;
  }

  return {
    ranks: showRanks, about: () => showInfo(true), rules: () => showInfo(false),
    entry: showEntry, key,
    get locked() { return opened.has('Panel1') || opened.has('inputname'); },
    get visible() { return opened.size > 0; },
    reset() { display.replaceChildren(); opened.clear(); lastName = ''; shell.refresh(); }
  };
}
