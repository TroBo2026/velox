"""Release paths with real storage, synthetic geolocation, multiple tabs and an offline shell."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from shutil import which
from threading import Thread
from time import monotonic, sleep

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def visit(page, name):
    item = page.get_by_role("navigation").get_by_role("button", name=name, exact=True)
    item.click()
    assert item.get_attribute("aria-current") == "page"


def archive(page):
    return page.evaluate("""async () => {
      const get = req => new Promise((ok,fail) => {req.onsuccess=()=>ok(req.result); req.onerror=fail});
      const db = await get(indexedDB.open('velox-local'));
      const rides = await get(db.transaction('rides').objectStore('rides').getAll());
      db.close(); return rides;
    }""")


def saved_recording(page, count):
    deadline = monotonic() + 10
    while monotonic() < deadline:
        for record in archive(page):
            if record["status"] == "recording" and len(record["points"]) == count:
                assert len(record["rawCapture"]["observations"]) == count
                return record
        sleep(0.1)
    raise AssertionError(f"Local checkpoint with {count} points was not committed")


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), (
        page.viewport_size, page.locator(".page.active").get_attribute("id"),
        page.evaluate("Array.from(document.querySelectorAll('.page.active *')).filter(e => e.getBoundingClientRect().right > innerWidth+1).slice(0,8).map(e=>[e.tagName,e.id,e.className])"))


with ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=root)) as http, sync_playwright() as pw:
    Thread(target=http.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{http.server_port}"
    browser = pw.chromium.launch(executable_path=environ.get("CHROMIUM") or which("chromium"))
    ctx = browser.new_context(viewport={"width":390,"height":844}, reduced_motion="reduce")
    ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    ctx.add_init_script("""Object.defineProperty(navigator,'geolocation',{value:{
      watchPosition(ok){window.fix = ok; return 1}, clearWatch(){window.fix = null}
    }}); window.sample = n => window.fix({timestamp:Date.now(),coords:{
      latitude:0,longitude:n*0.00005,accuracy:4,altitude:null,altitudeAccuracy:null,speed:5,heading:null}});""")
    errors = []
    ctx.on("page", lambda page: page.on("pageerror", lambda e: errors.append(str(e))))
    p = ctx.new_page()
    p.goto(origin)
    p.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    ctx.set_offline(True)
    p.reload()
    nav = p.get_by_role("navigation")
    assert nav.get_by_role("button").all_inner_texts() == ["Home","Touren","Tracken","Explorer","Mehr"]
    visit(p,"Tracken")
    p.locator("#trackStartRide").click()
    p.wait_for_function("typeof window.fix==='function'")
    p.evaluate("sample(0)")
    p.wait_for_function("document.querySelector('#trackingStatus').textContent==='Aufzeichnung läuft'")
    # Reconnect with the map CDN blocked, then lose the network between two fixes.
    attempted_maps=[]
    def no_map(route):
        attempted_maps.append(route.request.url)
        route.abort()
    ctx.route("https://unpkg.com/**",no_map)
    ctx.set_offline(False)
    p.wait_for_function("navigator.onLine")
    p.wait_for_function("!!document.querySelector('script[src*=leaflet]')")
    p.evaluate("sample(1)")
    ctx.set_offline(True)
    p.wait_for_function("!navigator.onLine")
    saved_recording(p,2)
    assert attempted_maps
    # Export during a partially filled checkpoint batch.
    visit(p,"Mehr")
    p.evaluate("sample(2)")
    with p.expect_download() as downloaded:
        p.locator("#exportBackup").click()
    partial_backup=json.loads(Path(downloaded.value.path()).read_bytes())["rides"][0]
    assert len(partial_backup["rawCapture"]["observations"])==3
    visit(p,"Tracken")
    other = ctx.new_page()
    other.goto(origin)
    visit(other,"Tracken")
    other.locator("#trackStartRide").click()
    other.get_by_text("Die Aufzeichnung ist in einem anderen VELOX-Fenster geöffnet.").wait_for()
    visit(other,"Mehr")
    other.locator("#deleteAll").click()
    other.get_by_role("button",name="Alles löschen",exact=True).click()
    other.get_by_text("Beende zuerst die aktive Tour.",exact=True).wait_for()
    live = archive(other)
    assert len(live)==1 and live[0]["status"]=="recording" and not live[0]["pauseIntervals"]
    p.locator("#pauseRide").click()
    p.reload()
    p.wait_for_function("document.querySelector('#trackingStatus').textContent.includes('wiederhergestellt')")
    p.locator("#pauseRide").click()
    p.wait_for_function("typeof window.fix==='function'")
    p.evaluate("sample(3)")
    p.locator("#stopRide").click()
    p.get_by_role("button",name="Beenden und speichern").click()
    p.get_by_role("button",name="Überspringen").click()
    p.locator("#tourReplay").wait_for()
    saved = archive(p)
    assert len(saved)==1 and saved[0]["status"]=="completed"
    assert len(saved[0]["rawCapture"]["observations"])==4 and len(saved[0]["points"])==4
    assert saved[0]["rawCapture"]["observations"][:3]==partial_backup["rawCapture"]["observations"]
    assert all(interval["endedAt"] is not None for interval in saved[0]["pauseIntervals"])
    p.locator("#tourReplay").click()
    assert nav.locator('[aria-current="page"]').inner_text()=="Touren"
    p.locator("#diag-back").click()
    visit(p,"Mehr")
    p.locator("#diagnosticTools summary").click()
    p.locator("#toolLab").click()
    p.wait_for_function("document.activeElement.id === 'diag-version'")
    p.locator("#diag-back").click()
    with p.expect_download() as downloaded:
        p.locator("#exportBackup").click()
    backup = Path(downloaded.value.path()).read_bytes()
    assert json.loads(backup)["rides"]==saved
    p.locator("#backupFile").set_input_files(dict(name="backup.json",mimeType="application/json",buffer=backup))
    p.wait_for_function("document.querySelector('#toast').textContent.includes('hinzugefügt')")
    assert len(archive(p))==2
    visit(p,"Home")
    p.wait_for_function("document.querySelector('#totalRides').textContent==='1'")
    assert p.locator("#totalElevation").inner_text()=="–"
    for width,height in [(320,640),(390,844),(844,390),(820,1180),(1280,800)]:
        p.set_viewport_size(dict(width=width,height=height))
        for theme in ["light","dark"]:
            visit(p,"Mehr")
            p.locator("#appTheme").select_option(theme)
            assert p.locator("html").get_attribute("data-theme")==theme
            for name in ["Home","Touren","Tracken","Explorer","Mehr"]:
                visit(p,name)
                fits(p)
            visit(p,"Touren")
            p.locator("#tourCompare").click()
            assert nav.locator('[aria-current="page"]').inner_text()=="Touren"
            assert p.locator("#tourComparison").evaluate("e=>e.open")
            fits(p)
    p.reload()
    assert p.locator("html").get_attribute("data-theme")=="dark"
    nav.get_by_role("button",name="Touren").focus()
    p.keyboard.press("Enter")
    assert p.locator("#page-rides h1").evaluate("e=>e===document.activeElement")
    # Last fix after a checkpoint must be saved even if the GPS stops sending fixes.
    visit(p,"Tracken")
    p.locator("#trackStartRide").click()
    p.wait_for_function("typeof window.fix==='function'")
    p.evaluate("sample(0)")
    p.wait_for_function("document.querySelector('#trackingStatus').textContent==='Aufzeichnung läuft'")
    p.evaluate("sample(1)")
    checkpoint=saved_recording(p,2)
    p.close()
    p=ctx.new_page()
    p.goto(origin)
    p.wait_for_function("document.querySelector('#trackingStatus').textContent.includes('wiederhergestellt')")
    restored=next(r for r in archive(p) if r["id"]==checkpoint["id"])
    assert restored["status"]=="paused" and restored["rawCapture"]==checkpoint["rawCapture"]
    assert not errors, errors
    print("Offline recording, two tabs, recovery, diagnostics, replay, backup round trip, deduplication,"
          " missing data, keyboard, 5 viewport sizes and both themes passed.")
    browser.close()
