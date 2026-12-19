"""Offline release checks on generated observations. Real touch sequences use Chromium's input protocol."""
import json
import math
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def data(identifier, count):
    start = 1700000000000
    points = []
    for i in range(count):
        t = start + i * 1000 + (60000 if i >= count // 2 else 0)
        points.append(dict(t=t, lat=0, lon=i / 30000, accuracy=5, speed=3.7,
                           alt=100 + 20 * math.sin(i / 90), altAccuracy=3))
    return dict(id=identifier, name=identifier, points=points, status="completed", analysisVersion="web-2.3",
                startedAt=start, endedAt=t)


with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=root)) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or which("chromium"))
    ctx = browser.new_context(viewport={"width":414, "height":896}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    origin = f"http://127.0.0.1:{server.server_port}"
    page.goto(origin)
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    ctx.set_offline(True)
    page.reload()
    record = data("Profil A", 10000)
    page.locator("#backupFile").set_input_files(dict(name="synthetic.json", mimeType="application/json",
        buffer=json.dumps(dict(app="VELOX", version=1, rides=[record, data("Profil B", 500)])).encode()))
    page.locator('[data-page="rides"]').first.evaluate("b=>b.click()")
    page.locator('#allRides [data-ride="Profil A"]').click()
    plot = page.locator("#ax-plot")
    plot.locator("svg").wait_for()
    for mode,color in [("accuracy","rgb(197, 123, 34)"),("height","rgb(21, 157, 135)"),("speed","rgb(53, 127, 209)")]:
        page.locator("#ax-mode").select_option(mode)
        assert page.locator("#ax-mini").evaluate("e=>getComputedStyle(e).color")==color
    page.locator("#ax-axis").select_option("time")
    page.locator("#ax-tools summary").click()
    page.get_by_label("GPS-Genauigkeit", exact=True).check()
    page.get_by_label("Gerätetempo", exact=True).check()
    page.locator("#ax-tools summary").click()
    plot.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    cdp = ctx.new_cdp_session(page)
    cdp.send("Performance.enable")
    def heap():
        return next(v["value"] for v in cdp.send("Performance.getMetrics")["metrics"] if v["name"]=="JSHeapUsedSize")
    rect = plot.bounding_box()
    width = max(240, min(640, plot.evaluate("e=>e.clientWidth")))
    def px(f):
        return rect["x"] + rect["width"] * (46 + (width-62)*f)/width
    y = rect["y"] + rect["height"]/2
    def touch(kind, coordinates):
        cdp.send("Input.dispatchTouchEvent", {"type":kind,"touchPoints":[
            {"id":i+1, "x":x, "y":yy} for i,(x,yy) in enumerate(coordinates)]})
    def window():
        return plot.evaluate("e=>[+e.dataset.rangeStart,+e.dataset.rangeEnd]")
    def tap(x):
        touch("touchStart",[(x,y)])
        touch("touchEnd",[])
    total = window()[1]
    initial_range=page.locator("#ax-range").inner_text()
    scroll = page.evaluate("scrollY")
    touch("touchStart",[(px(.2),y),(px(.4),y)])
    for i in range(1,6):
        touch("touchMove",[(px(.2-i*.02),y),(px(.4+i*.02),y)])
    touch("touchEnd",[])
    page.wait_for_function("+document.querySelector('#ax-plot').dataset.rangeStart>0")
    a,b = window()
    assert abs((b-a)/total-.5)<.015 and abs((a+.3*(b-a))/total-.3)<.01,(a,b,total)
    assert abs(scroll-page.evaluate("scrollY"))<2,(scroll,page.evaluate("scrollY"),rect,plot.bounding_box())
    assert page.locator("#ax-range").inner_text()!=initial_range
    assert page.locator("#ax-pan").get_attribute("aria-valuetext")==page.locator("#ax-range").inner_text()
    assert plot.locator(".vx-tip").is_hidden()
    assert page.locator("#ax-stack .vx-plot").first.get_attribute("data-range-start")==str(plot.get_attribute("data-range-start"))
    touch("touchStart",[(px(.65),y)])
    touch("touchMove",[(px(.45),y)])
    touch("touchEnd",[])
    page.wait_for_function("(x)=>+document.querySelector('#ax-plot').dataset.rangeStart>x",arg=a+1)
    tap(px(.42))
    assert plot.locator(".vx-tip").is_visible()
    assert page.locator("#ax-stack .vx-tip:visible").count()==2
    page.wait_for_timeout(350)
    tap(px(.42));tap(px(.42))
    page.wait_for_function("+document.querySelector('#ax-plot').dataset.rangeStart===0")
    assert abs(window()[1]-total)<.001
    # Vertical one-finger movement stays with the page.
    before=page.evaluate("scrollY")
    touch("touchStart",[(px(.5),y)])
    for step in range(1,6):
        touch("touchMove",[(px(.5),y-step*12)])
    touch("touchEnd",[])
    page.wait_for_function("s=>Math.abs(scrollY-s)>8",arg=before)
    page.locator("#ax-plus").click()
    page.locator("#ax-minus:enabled").wait_for()
    mini=page.locator("#ax-mini")
    mini.click(position={"x":6,"y":12})
    page.wait_for_function("+document.querySelector('#ax-plot').dataset.rangeStart===0")
    # Keyboard, independent views and wheel response measured through the rendered range.
    page.locator("#ax-tools summary").click()
    page.locator("#ax-linked").uncheck()
    other=page.locator("#ax-stack .vx-plot").first
    unchanged=other.get_attribute("data-range-end")
    page.locator("#ax-plus").click()
    page.wait_for_function("(x)=>+document.querySelector('#ax-plot').dataset.rangeEnd<+x",arg=unchanged)
    assert other.get_attribute("data-range-end")==unchanged
    page.locator("#ax-linked").check()
    page.locator("#ax-tools summary").click()
    chart=plot.locator("svg")
    chart.focus();chart.press("ArrowRight")
    assert plot.locator(".vx-tip").is_visible()
    timings=plot.evaluate("""async el=>{
      const ms=[],draw=[];
      const original=VELOXCharts.profileChart;
      let total=0;
      VELOXCharts.profileChart=(...args)=>{
        const start=performance.now();try{return original(...args);}finally{total+=performance.now()-start;}
      };
      for(let i=0;i<24;i++){
        total=0;const r=el.getBoundingClientRect(),t=performance.now();
        el.dispatchEvent(new WheelEvent('wheel',{clientX:r.left+r.width*.5,ctrlKey:true,deltaY:i%2?7:-7,cancelable:true,bubbles:true}));
        await new Promise(resolve=>requestAnimationFrame(resolve));
        ms.push(performance.now()-t);draw.push(total);
      }
      VELOXCharts.profileChart=original;return [ms,draw].map(v=>v.sort((a,b)=>a-b));
    }""")
    latencies,draw=timings
    assert draw[12]>0
    # Mark a fractional time interval and inspect its offline map.
    page.get_by_text("Abschnitt analysieren",exact=True).click()
    page.locator("#ax-from").fill("5.5");page.locator("#ax-to").fill("25.5")
    page.locator("#ax-apply").click()
    assert page.locator("#ax-result dt",has_text="Gesamtzeit").locator("+ dd").inner_text()=="20 s"
    assert page.locator("#detailMap .analysis-lines polyline").count()>0
    page.locator("#ax-clear").click()
    assert page.locator("#detailMap .analysis-lines").count()==0
    page.locator("#ax-layer").select_option("accuracy")
    assert page.locator("#detailMap .analysis-lines polyline").count()>=2
    page.locator("#ax-layer").select_option("")
    page.locator("#ax-inspector summary").click()
    page.locator('#ax-event option',has_text="GPS-Lücke").wait_for(state="attached")
    value=page.locator('#ax-event option',has_text="GPS-Lücke").first.get_attribute("value")
    page.locator("#ax-event").select_option(value)
    assert "GPS-Lücke" in page.locator("#ax-point").inner_text()
    page.locator("#ax-play").click();page.wait_for_timeout(250);page.locator("#ax-play").click()
    assert page.locator("#ax-play").inner_text()=="Abspielen"
    page.locator("#ax-full").click();assert page.locator(".ax-fullscreen").count()==1
    page.keyboard.press("Escape");assert page.locator(".ax-fullscreen").count()==0
    for width in [375,820,1280]:
        page.set_viewport_size({"width":width,"height":800})
        assert page.locator("#activityAnalytics").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    assert not errors,errors
    # The existing summary profiles use the same controller when scrolled into view.
    page.locator("#speedPlot").scroll_into_view_if_needed()
    page.locator("#speedPlot svg").wait_for()
    assert page.locator("#speedPlot .vx-reference").count()==1
    page.locator("#speedPlot svg").focus();page.keyboard.press("ArrowRight")
    assert page.locator("#detailMap .offline-selection").get_attribute("visibility")=="visible"
    peak=heap()/2**20
    rss=[]
    for p in browser.new_browser_cdp_session().send("SystemInfo.getProcessInfo")["processInfo"]:
        if p["type"]=="renderer":
            status=Path(f"/proc/{p['id']}/status")
            if status.exists():
                rss.append(int(next(s.split()[1] for s in status.read_text().splitlines() if s.startswith("VmRSS:")))/1024)
    print(f"10,000 fixes, 3 charts, wheel dispatch to rendered frame: median {latencies[12]:.1f} ms, p95 {latencies[22]:.1f} ms; SVG draw median {draw[12]:.1f} ms, p95 {draw[22]:.1f} ms; JS heap snapshot {peak:.1f} MiB; largest renderer RSS {max(rss,default=0):.1f} MiB",flush=True)
    # Navigate to the archive comparison through its existing entry point.
    page.locator('[data-page="rides"]').first.evaluate("b=>b.click()")
    page.locator("#tourCompare").click()
    pair=page.locator("#analyticsPair")
    comparison=pair.locator(".ax-comparison .vx-plot")
    comparison.nth(1).locator("svg").wait_for()
    assert comparison.count()==2
    pair.get_by_label("Achse").select_option("time")
    axes=comparison.locator("svg .vx-axis-label")
    assert "min" in axes.all_text_contents()[-1]
    assert comparison.first.locator(".vx-axis-label").all_text_contents()==comparison.last.locator(".vx-axis-label").all_text_contents()
    page.locator("#analyticsPeriod").select_option("custom")
    page.locator("#analyticsStart").fill("2024-03-30")
    page.locator("#analyticsEnd").fill("2024-04-01")
    page.locator("#analyticsNext").click()
    assert page.locator("#analyticsStart").input_value()=="2024-04-02"
    assert page.locator("#analyticsEnd").input_value()=="2024-04-04"
    assert not errors,errors
    browser.close()
    server.shutdown()
