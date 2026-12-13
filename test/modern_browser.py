"""Offline integration checks for the standalone touch remake in Edge."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'web' / '七色彩珠-现代重制版.html'
SHOTS = ROOT / 'work' / 'modern-test'
SHOTS.mkdir(exist_ok=True, parents=True)
STORAGE = 'sevenball.modern.v1'


def open_page(page):
    page.goto(WEB.as_uri(), wait_until='load')
    page.wait_for_selector('html[data-ready]')
    page.wait_for_function("document.querySelector('#wood').width>150")
    assert page.locator('#board').count() == 1


def size(page, w, h, label):
    page.set_viewport_size({'width': w, 'height': h})
    page.wait_for_timeout(120)
    box = page.locator('#game').bounding_box()
    page.screenshot(path=SHOTS/f'{label}.png')
    print(label, [round(box[k],1) for k in ('x','y','width','height')])
    problems = page.evaluate("""() => {
      const r=e=>e.getBoundingClientRect();
      const errors=[];
      const onscreen=(b)=>b.left>=-1 && b.top>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1;
      for (const el of document.querySelectorAll('#game, h1,.tool,.btn,#forecast,.metric b,.notice,#table')){
        if (!onscreen(r(el))) errors.push((el.id||el.tagName)+' outside viewport');
      }
      for(const item of document.querySelectorAll('#game button .symbol')) {
        let a=r(item), b=r(item.parentElement);
        if (a.left<b.left-1 || a.right>b.right+1 || a.top<b.top-1 || a.bottom>b.bottom+1)
          errors.push('icon overflows '+item.parentElement.id);
      }
      const boxes=[...document.querySelectorAll('h1,#emblem,.tool,.metric,.forecast,#table,#notice,.actions')];
      for(const [j,node] of boxes.entries())for(const other of boxes.slice(j+1)){
        const a=r(node),b=r(other);
        const dx=Math.min(a.right,b.right)-Math.max(a.left,b.left);
        const dy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
        if(dx>1 && dy>1)errors.push([node.id||node.className,other.id||other.className,dx,dy]);
      }
      return errors;
    }""")
    if problems:
        print(label,problems)
    return problems


def read(page):
    return page.evaluate("k=>JSON.parse(localStorage.getItem(k))", STORAGE)


def center(page, i):
    b = page.locator('#board').bounding_box()
    return (b['x']+b['width']*(84+104*(i%9))/1000,b['y']+b['height']*(84+104*(i//9))/1000)


def inspect(page):
    open_page(page)
    checks=[(1366,768,'desktop'),(1600,1000,'large'),(900,720,'small'),(768,1024,'tablet'),
            (1024,768,'standard'),(800,650,'short'),(740,740,'square'),(680,690,'medium'),
            (820,1180,'tall'),(390,844,'phone'),(360,640,'compact'),(320,568,'smallest'),
            (844,390,'landscape'),(568,320,'narrow'),(640,480,'vga'),(740,600,'compact-desktop'),
            (320,480,'short-phone'),(360,420,'split'),(667,541,'short-window'),(540,720,'foldable')]
    errors=[]
    for w,h,label in checks:
        errors.extend(size(page,w,h,label))
    assert not errors, errors


def idle(page):
    page.wait_for_function("document.getElementById('board').getAttribute('aria-busy')==='false'")


def seeded(page, pace='normal'):
    initial = page.evaluate("""([key,pace])=>{
        const game=ModernGame.start(2026);
        localStorage.setItem(key,JSON.stringify({game,options:{pace,sound:false}}));
        return game;
    }""",[STORAGE,pace])
    open_page(page)
    assert initial == read(page)['game']
    assert page.locator('#undo').is_disabled()
    return initial


def move(page, a, b):
    page.mouse.click(*center(page,a))
    page.mouse.click(*center(page,b))
    idle(page)


def prefs(page, pace='none', marked=False):
    page.locator('#settings').click()
    page.locator(f'#content input[value="{pace}"]').check()
    page.locator('#content input[name="marks"]').set_checked(marked)
    page.locator('#buttons button').click()
    saved = read(page)['options']
    assert saved['pace']==pace and saved['marks']==marked


def controls(page):
    page.set_viewport_size({'width':1256, 'height':766})
    initial = seeded(page)
    page.mouse.move(*center(page,8))
    page.mouse.down()
    page.mouse.move(*center(page,40),steps=6)
    page.screenshot(path=SHOTS/'route.png')
    page.mouse.up()
    assert page.locator('#board').get_attribute('aria-busy')=='true'
    assert page.locator('#undo').is_disabled() and page.locator('#restart').is_disabled()
    saved = read(page)
    assert saved['game']['turns']==1 and saved['game']['board'][40]==4
    # Closing during an animation commits the whole hand, including new marbles.
    open_page(page)
    assert saved == read(page)
    assert '续上' in page.locator('#notice').inner_text()
    page.locator('#undo').click()
    assert initial == read(page)['game']
    page.keyboard.press('Space')
    assert '选择空格' in page.locator('#notice').inner_text()
    page.keyboard.press('ArrowDown')
    assert '第2行第9列' in page.locator('#spoken').inner_text()
    page.keyboard.press('Enter')
    idle(page)
    assert read(page)['game']['board'][17]==4
    page.keyboard.press('Control+z')
    assert initial == read(page)['game']
    page.mouse.click(*center(page,8))
    page.locator('#settings').click()
    page.screenshot(path=SHOTS/'settings.png')
    page.locator('#content input[name="guide"]').uncheck()
    page.locator('#content input[name="sound"]').check()
    page.keyboard.press('Escape')
    assert page.locator('#audio').get_attribute('aria-pressed')=='true'
    page.locator('#audio').click()
    assert not read(page)['options']['sound'] and not read(page)['options']['guide']
    # Selecting survives the dialog, and a second tap cancels.
    page.mouse.click(*center(page,8))
    assert '点选一颗' in page.locator('#notice').inner_text()
    prefs(page,'fast',True)
    page.locator('#help').click()
    assert page.locator('#content .example canvas').is_visible()
    page.screenshot(path=SHOTS/'help.png')
    page.locator('.exit').click()
    page.locator('#ranks').click()
    assert '还没有' in page.locator('#content').inner_text()
    page.locator('#buttons button').click()
    move(page,8,40)
    assert read(page)['game']==saved['game']
    page.locator('#restart').click()
    page.locator('#buttons button').first.click()
    assert read(page)['game']==saved['game']
    page.locator('#restart').click()
    page.locator('#buttons button').last.click()
    assert read(page)['game']['turns']==0 and not read(page)['history']
    assert read(page)['options']['marks']
    print('Drag, keyboard, undo, save during animation, sound and controls passed.')


def replay(page):
    # Fixed legal moves. Three player clears, followed by a full board.
    plays = [(35,40,0),(8,31,0),(41,58,0),(1,49,10),(65,40,10),(13,38,10),
             (55,41,10),(67,42,20),(44,58,20),(21,49,20),(17,38,20),(35,50,20),
             (30,48,30),(28,48,30),(27,42,30),(3,2,30),(2,1,30)]
    plays += [(1,0,30),(0,1,30)] * 8 + [(13,22,30),(4,13,30)]
    seeded(page)
    for turn,(a,b,score) in enumerate(plays,1):
        move(page,a,b)
        saved = read(page)
        assert saved['game']['turns']==turn and saved['game']['score']==score, (turn, saved['game'])
        assert page.locator('#score').inner_text()==str(score)
        if turn==4:
            assert page.locator('#notice').inner_text().endswith('+10 分')
            page.locator('#undo').click()
            assert read(page)['game']['score']==0 and read(page)['high']==10
            prefs(page)
            move(page,a,b)
            assert saved['game']==read(page)['game']
        if turn==20:
            assert '自动消除' in page.locator('#notice').inner_text()
        if turn==16:
            assert ''.join(map(str,saved['game']['board'])) == '002000000070200000100023400000000670301020200606100222350010000600001054000300604'
            page.mouse.move(2,2)
            page.screenshot(path=SHOTS/'play.png')
            prefs(page,'none',True)
            page.screenshot(path=SHOTS/'marks.png')
            prefs(page)
        if turn==34:
            assert saved['game']['next']==[2,4,5]
            open_page(page)
            assert saved == read(page)
    page.wait_for_selector('#modal[open]')
    assert page.locator('#heading').inner_text()=='棋盘已满'
    page.locator('input.name').fill('彩珠小将')
    page.screenshot(path=SHOTS/'finish.png')
    page.keyboard.press('Enter')
    assert not page.locator('#modal').is_visible()
    assert page.locator('#undo').is_disabled()
    assert read(page)['records'][0]['name']=='彩珠小将'
    assert len(read(page)['records'])==1 and not read(page)['game']['next']
    page.mouse.click(*center(page,0))
    assert read(page)['game']['turns']==35
    open_page(page)
    assert page.locator('#score').inner_text()=='0' and page.locator('#best').inner_text()=='30'
    page.locator('#ranks').click()
    assert page.locator('tbody td').all_text_contents()==['1','彩珠小将','35','30']
    page.locator('#buttons button').click()
    print('35-turn full game, 3 clears, late forecast, undo, high score and local rankings passed.')


def extremes(page):
    # One hole, one preview. The last addition clears a line and prevents game over.
    page.evaluate("""key=>{
        const game=ModernGame.start(9);
        game.board=Array.from({length:81},(_,i)=>(i%9+2*Math.floor(i/9))%7+1);
        game.board.fill(1,0,5);game.board[1]=0;game.next=[1];
        localStorage.setItem(key,JSON.stringify({game,options:{sound:false,pace:'none'}}));
    }""", STORAGE)
    open_page(page)
    assert page.locator('#forecast').get_attribute('aria-label')=='下一组，红'
    move(page,0,1)
    game=read(page)['game']
    assert not page.locator('#modal').is_visible()
    assert game['board'].count(0)==5 and len(game['next'])==3
    page.evaluate("""key=>{
        const game=ModernGame.start(7);
        game.board.fill(0);game.board[0]=1;game.board[1]=3;game.board[9]=6;
        localStorage.setItem(key,JSON.stringify({game,options:{sound:false,pace:'none'}}));
    }""", STORAGE)
    open_page(page)
    move(page,0,2)
    assert '挡住' in page.locator('#notice').inner_text()
    assert read(page)['game']['turns']==0
    page.keyboard.press('Escape')
    page.evaluate("key=>localStorage.setItem(key, '{broken')", STORAGE)
    open_page(page)
    assert read(page)['game']['board'].count(0)==76
    assert page.evaluate("localStorage.getItem('sevenball.v1.top3')===null")
    page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    open_page(page)
    assert '仅临时' in page.locator('#notice').inner_text()
    page.locator('#settings').click()
    page.locator('#content input[value=none]').check()
    page.locator('#buttons button').click()
    page.keyboard.press('Space')
    assert '选择空格' in page.locator('#notice').inner_text()
    print('Blocked path, last-cell automatic clear, corrupt and denied storage passed.')


def mobile(page):
    open_page(page)
    assert read(page)['options']['pace']=='none'
    start=seeded(page,'none')
    assert page.evaluate('document.querySelector("#board").width > 1100')
    for i in (35,40):
        page.touchscreen.tap(*center(page,i))
    idle(page)
    one=read(page)['game']
    assert one['turns']==1 and one['board'][40]==4
    page.tap('#settings')
    page.tap('input[name=marks]')
    page.screenshot(path=SHOTS/'settings-mobile.png')
    page.tap('#buttons button')
    assert read(page)['options']['marks']
    page.tap('#help')
    assert not page.locator('#content .key-guide').is_visible()
    page.tap('#buttons button')
    assert not size(page,844,390,'touch-landscape')
    assert read(page)['game']==one
    page.tap('#undo')
    assert read(page)['game']==start
    page.touchscreen.tap(*center(page,35))
    assert not size(page,390,844,'touch-selected')
    page.touchscreen.tap(*center(page,40))
    idle(page)
    assert read(page)['game']==one
    page.tap('#undo')
    # The Playwright touchscreen only offers tap. Send a continuous finger
    # gesture to this test's isolated Edge page to exercise pointer capture.
    session=page.context.new_cdp_session(page)
    try:
        def gesture(target, cancel=False):
            x0,y0=center(page,35)
            x1,y1=center(page,target)
            for step in range(7):
                u=step/6
                session.send('Input.dispatchTouchEvent', {
                    'type':'touchStart' if not step else 'touchMove',
                    'touchPoints':[{'id':1,'x':x0+(x1-x0)*u,'y':y0+(y1-y0)*u}]
                })
            page.wait_for_selector('#board.dragging')
            session.send('Input.dispatchTouchEvent', {
                'type':'touchCancel' if cancel else 'touchEnd', 'touchPoints':[]
            })
            page.wait_for_selector('#board.dragging',state='detached')
            idle(page)

        gesture(40, cancel=True)
        assert read(page)['game']==start
        gesture(40)
        assert read(page)['game']==one
        assert page.evaluate('window.scrollX===0 && window.scrollY===0')
    finally:
        session.detach()
    print('Touch tap, drag, cancellation, rotation, reduced motion, marks, high DPI and exact replay passed.')


def run():
    errors=[]
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='msedge',headless=True,timeout=25000)
        try:
            for touch in (False,True):
                context = b.new_context(offline=True, is_mobile=touch, has_touch=touch,
                    reduced_motion='reduce' if touch else 'no-preference', device_scale_factor=3 if touch else 1,
                    viewport={'width':390,'height':844} if touch else {'width':1366,'height':768})
                page=context.new_page()
                page.set_default_timeout(7000)
                page.on('pageerror',lambda e: (errors.append(str(e)),print('JS error',e)))
                page.on('request',lambda req:errors.append(req.url[:80]) if req.url.startswith(('http:','https:')) else None)
                if touch:
                    mobile(page)
                else:
                    if '--quick' in sys.argv:
                        open_page(page)
                    else:
                        inspect(page)
                    controls(page)
                    replay(page)
                    extremes(page)
                assert not errors, errors
                context.close()
        finally:
            b.close()
    print('Offline modern version passed.')


if __name__=='__main__':
    run()
