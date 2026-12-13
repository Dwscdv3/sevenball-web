"""Exercise the real tab close, the blocked fallback and minimize/restore offline."""
from pathlib import Path
import os
from playwright.sync_api import Error, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def quit_game(page, method):
    if method == 'button':
        page.click('#app button.close')
    elif method == 'icon':
        page.dblclick('#appIco')
    elif method == 'system':
        page.click('#appIco')
        page.click('#sysmenu .item.bold')
    elif method == 'menu':
        page.keyboard.press('Alt+y')
        page.keyboard.press('z')
    elif method == 'keyboard':
        page.keyboard.press('Alt+F4')


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.environ.get('BROWSER_CHANNEL','chrome'))
        ctx = browser.new_context(offline=True)
        launcher = ctx.new_page()
        launcher.set_default_timeout(5000)
        for suffix in ('.html', '.min.html'):
            url = (ROOT / 'web' / ('七色彩珠-忠实复刻版' + suffix)).as_uri()
            launcher.goto(url)
            launcher.wait_for_selector('html[data-ready]')
            launcher.evaluate("""url=>{
              const link=document.createElement('a');
              link.href=url; link.target='_blank'; link.rel='noopener';
              link.textContent='开始游戏';link.id='test-link';
              link.style='position:fixed;top:0;left:0;z-index:99999';
              document.body.append(link);
            }""",url)
            for method in ('button','menu','system','keyboard','icon'):
                with ctx.expect_page(timeout=5000) as opened:
                    launcher.click('#test-link')
                page = opened.value
                page.set_default_timeout(5000)
                page.wait_for_selector('html[data-ready]')
                with page.expect_event('close', timeout=5000):
                    try:
                        quit_game(page,method)
                    except Error:
                        # The page can close before the browser acknowledges keyup.
                        if not page.is_closed():
                            raise
                assert not launcher.is_closed()
                print(suffix,method,'closed')
            launcher.bring_to_front()
            launcher.click('#app button.minimize')
            launcher.click('#shell-launch')
            assert launcher.is_visible('#app')
            launcher.evaluate('window.close=()=>{window.attempted=true}')
            before=launcher.locator('#board').evaluate("el=>el.toDataURL()")
            quit_game(launcher,'button')
            launcher.wait_for_selector('.close-hint')
            assert launcher.evaluate('window.attempted')
            assert launcher.is_visible('#app') and not launcher.is_visible('#shell-launch')
            assert launcher.locator('#board').evaluate("el=>el.toDataURL()")==before
            print(suffix,'restore and blocked close passed')
        browser.close()


if __name__ == '__main__':
    run()
