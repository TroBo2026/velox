"""Local browser integration, using synthetic coordinates and a pre-Explorer IndexedDB."""
import json
import math
from statistics import median
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
base = 1700000000000


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def ride(name, day, offset):
    start = base + day * 86400000
    points = [dict(lat=offset, lon=i*5/6371000*180/math.pi, accuracy=4, t=start+i*2000) for i in range(81)]
    return dict(id=name, name=name, startedAt=start, endedAt=points[-1]["t"], status="completed", points=points)


def open_explorer(page):
    page.locator('[data-page="explorer"]').first.evaluate("b=>b.click()")
    page.wait_for_function('document.querySelector("#xp-status").textContent.includes("lokal gespeichert")')


def snapshot(page):
    return page.evaluate("""async () => {
      const req = indexedDB.open("velox-local");
      const db = await new Promise(r=>req.onsuccess=()=>r(req.result));
      const tx=db.transaction(["rides","explorer"]);
      const get=q=>new Promise(r=>q.onsuccess=()=>r(q.result));
      const [rides,cache]=await Promise.all([get(tx.objectStore("rides").getAll()),get(tx.objectStore("explorer").get("network"))]);
      db.close();return {rides,cache:cache?.network??null};
    }""")


with ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=root)) as http, sync_playwright() as pw:
    Thread(target=http.serve_forever,daemon=True).start()
    origin=f"http://127.0.0.1:{http.server_port}"
    browser=pw.chromium.launch(executable_path=which("chromium"),args=["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
    context=browser.new_context(viewport={"width":390,"height":844})
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.goto(origin+"/icon.svg")
    original=ride("original",0,0)
    page.evaluate("""ride=>new Promise((resolve,reject)=>{
      const open=indexedDB.open("velox-local",1);
      open.onupgradeneeded=()=>open.result.createObjectStore("rides",{keyPath:"id"});
      open.onsuccess=()=>{const db=open.result,tx=db.transaction("rides","readwrite");
        tx.objectStore("rides").put(ride);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=reject;};
    })""",original)
    page.goto(origin)
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    context.set_offline(True)
    page.reload()
    requests=[]
    context.on("request",lambda req:requests.append(req.url))
    open_explorer(page)
    first=snapshot(page)
    assert first["rides"]==[original] and first["cache"]["rides"][0]["growth"]>399
    # An unchanged archive revision can still contain the previous algorithm.
    page.evaluate("""async () => {
      const open=indexedDB.open("velox-local");
      const db=await new Promise(r=>open.onsuccess=()=>r(open.result));
      const tx=db.transaction("explorer","readwrite"),store=tx.objectStore("explorer"),req=store.get("network");
      req.onsuccess=()=>{const old=req.result;old.network.version=1;old.network.rides[0].growth=-1;store.put(old,"network");};
      await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=fail;});db.close();
    }""")
    page.reload()
    open_explorer(page)
    assert snapshot(page)==first and first["cache"]["version"]==2
    assert page.locator("#xp-info").inner_text()==""
    for layer in ["tracks","network","novel","count","heat","age","quality"]:
        page.locator("#xp-layer").select_option(layer)
        assert page.locator("#xp-legend").text_content()
    for width in [390,820]:
        page.set_viewport_size({"width":width,"height":844})
        assert page.locator("#page-explorer").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.locator("#xp-in").click()
    page.locator("#xp-fit").click()
    page.locator("#xp-section").focus()
    page.locator("#xp-section").press("ArrowRight")
    assert "Abschnitt" in page.locator("#xp-info").inner_text()
    assert "original" in page.locator("#xp-info button").first.inner_text()
    for key in ["count","fresh","discovery","growth"]:
        page.locator("#xp-chart").select_option(key)
        page.locator("#xp-bars button").first.click()
        page.locator("#xp-tour").select_option("all")
    # Second tab imports, changes calculation version and deletes using normal UI transactions.
    other=context.new_page()
    other.goto(origin)
    later=ride("second",1,0)
    other.locator("#backupFile").set_input_files(dict(name="synthetic.json",mimeType="application/json",
        buffer=json.dumps(dict(app="VELOX",version=1,rides=[original,later])).encode()))
    page.wait_for_function('document.querySelector("#xp-status").textContent.startsWith("Ausgewertete Fahrten: 2 · Übersprungene Kopien: 1")')
    added=snapshot(page)
    assert len(added["cache"]["rides"])==2 and added["cache"]["rides"][1]["known"]>399
    page.locator("#xp-time").fill("0")
    assert "original" in page.locator("#xp-date-label").inner_text()
    page.locator("#xp-time").fill("1")
    page.locator("#xp-period").select_option("custom")
    page.locator("#xp-date").fill("2099-01-01")
    page.locator("#xp-end").fill("2099-01-02")
    assert page.locator("#xp-section").is_disabled()
    page.locator("#xp-period").select_option("all")
    page.locator("#xp-rebuild").click()
    page.wait_for_function('document.querySelector("#xp-status").textContent.includes("lokal gespeichert")')
    assert snapshot(page)==added
    other.locator('[data-page="rides"]').first.evaluate("e=>e.click()")
    other.locator('#allRides [data-ride="second"]').click()
    other.locator("#previewAnalysis").click()
    other.locator("#applyAnalysis").click()
    other.locator("#undoAnalysis").wait_for()
    page.wait_for_function('document.querySelector("#xp-status").textContent.includes("lokal gespeichert")')
    assert snapshot(other)["rides"][-1]["analysisVersion"]=="web-2.2"
    other.locator("#deleteRide").click()
    other.locator('dialog button[value="delete"]').click()
    page.wait_for_function('document.querySelector("#xp-status").textContent.startsWith("Ausgewertete Fahrten: 1")')
    assert len(snapshot(page)["cache"]["rides"])==1
    # A path with poor reported accuracy must be inspectable without becoming network length.
    weak=ride("weak",2,0.001)
    for point in weak["points"]:
        point["accuracy"]=35
    other.locator("#backupFile").set_input_files(dict(name="weak.json",mimeType="application/json",
        buffer=json.dumps(dict(app="VELOX",version=1,rides=[weak])).encode()))
    page.wait_for_function('document.querySelector("#xp-status").textContent.startsWith("Ausgewertete Fahrten: 2") && document.getElementById("xp-tour").options.length===3')
    page.locator("#xp-tour").select_option("1")
    page.locator("#xp-layer").select_option("quality")
    page.locator("#xp-section").focus()
    page.locator("#xp-section").press("ArrowRight")
    assert "Genauigkeit" in page.locator("#xp-info").inner_text() or "Positionsgenauigkeit" in page.locator("#xp-info").inner_text()
    page.locator("#xp-tour").select_option("0")
    context.set_offline(False)
    page.locator("#xp-section").focus()
    page.locator("#xp-section").press("ArrowRight")
    page.locator("#xp-info button").first.click()
    page.locator("#detailLoadTiles").wait_for()
    assert page.locator("#detailMap .offline-route-svg").count()==1
    assert not [url for url in requests if not url.startswith(origin+"/")],requests
    other.locator("#deleteAll").evaluate("b=>b.click()")
    other.locator('dialog button[value="delete"]').click()
    other.wait_for_function('document.querySelector("#toast").textContent.includes("Alle lokalen Tourdaten gelöscht")')
    assert snapshot(other)=={"rides":[],"cache":None}
    open_explorer(page)
    assert snapshot(page)["cache"]["edges"]==[] and snapshot(page)["cache"]["rides"]==[]
    # Exercise the real map at archive scale, including the first display and buffered redraws.
    context.set_offline(True)
    archive=[]
    for i in range(80):
        r=ride(f"perf-{i}",i,(i//4)*20/6371000*180/math.pi)
        r["points"]=[dict(lat=r["points"][0]["lat"],lon=j*5/6371000*180/math.pi,
            t=r["startedAt"]+j*2000,accuracy=4) for j in range(401)]
        r["endedAt"]=r["points"][-1]["t"]
        archive.append(r)
    other.locator("#backupFile").set_input_files(dict(name="synthetic-archive.json",mimeType="application/json",
        buffer=json.dumps(dict(app="VELOX",version=1,rides=archive)).encode()))
    page.wait_for_function('document.querySelector("#xp-status").textContent.startsWith("Ausgewertete Fahrten: 80 ") && document.querySelectorAll("#xp-tour option").length===81',timeout=60000)
    page.locator("#xp-layer").select_option("heat")
    assert "40 km" in page.locator("#xp-metrics").inner_text()
    assert "160 km" in page.locator("#xp-metrics").inner_text()
    page.bring_to_front()
    page.locator("#xp-map").scroll_into_view_if_needed()
    for width in [390,820]:
        page.set_viewport_size({"width":width,"height":844})
        samples=page.evaluate("""async () => {
          const raf=window.requestAnimationFrame.bind(window),times=[];
          for(let i=0;i<12;i++){
            const start=performance.now();
            document.querySelector(i%2?"#xp-out":"#xp-in").click();
            await new Promise((resolve,reject)=>{
              const timer=setTimeout(()=>reject(new Error("No animation frame within 5 seconds")),5000);
              raf(()=>{clearTimeout(timer);resolve();});
            });
            times.push(performance.now()-start);
          }
          return times;
        }""")
        print(f"Heatmap, 32080 fixes, {width}px: zoom to next frame median {median(samples):.1f} ms, "
              f"max {max(samples):.1f} ms")
    assert not [url for url in requests if not url.startswith(origin+"/")],requests
    assert not errors,errors
    browser.close()
    http.shutdown()
print("Explorer: IndexedDB v1 upgrade, offline restart, 7 layers, phone/tablet, filters, timeline, charts, duplicate import, cross-tab edit/delete, full rebuild and private network scope passed.")
