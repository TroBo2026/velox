"""Portable WebKit smoke check. This exercises the engine in Linux, not a physical Apple device."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.webkit.launch(executable_path=pw.webkit.executable_path)
    ctx = browser.new_context(is_mobile=True,has_touch=True,viewport={"width":414,"height":896})
    p = ctx.new_page()
    errors = []
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.goto(f"http://127.0.0.1:{server.server_port}")
    p.locator("#backupFile").set_input_files(str(root/"tests/fixtures/fahrtuebersicht.json"))
    p.locator('[data-page="rides"]').first.evaluate("b=>b.click()")
    p.locator('#allRides [data-ride="velox-demo-tempo"]').click()
    plot = p.locator("#ax-plot")
    plot.locator("svg").wait_for()
    full = float(plot.get_attribute("data-range-end"))
    p.locator("#ax-plus").tap()
    p.wait_for_function("max=>+document.querySelector('#ax-plot').dataset.rangeEnd<max",arg=full)
    plot.locator("svg").focus()
    p.keyboard.press("ArrowRight")
    assert plot.locator(".vx-tip").is_visible()
    p.locator("#ax-axis").select_option("time")
    section=p.get_by_text("Abschnitt analysieren",exact=True)
    section.scroll_into_view_if_needed()
    section.tap()
    p.locator("#ax-visible").tap()
    assert "Gesamtzeit" in p.locator("#ax-result").inner_text()
    for theme in ["light","dark"]:
        p.emulate_media(color_scheme=theme,reduced_motion="reduce")
        for size in [(414,896),(896,414),(820,1180),(1280,800)]:
            p.set_viewport_size(dict(width=size[0],height=size[1]))
            assert p.locator("#activityAnalytics").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    assert not errors,errors
    browser.close();server.shutdown()
print("Linux WebKit: Tourdetail, Touch-Schaltfläche, Tastaturcursor, Segment, beide Farbschemata und vier Ansichtsgrößen bestanden.")
