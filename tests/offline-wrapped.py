"""End-to-end Wrapped check with invented routes, offline Chromium and actual PNGs."""
import io
import json
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
year = datetime.now(timezone.utc).year - 1


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def ride(name, y, m, offset):
    start = int(datetime(y, m, 12, 12, tzinfo=timezone.utc).timestamp()*1000)
    pts = [dict(t=start+i*2000, lat=offset, lon=i*.00005, accuracy=4, alt=100+i/2, altAccuracy=4)
           for i in range(81)]
    return dict(id=name, name=name, startedAt=start, endedAt=pts[-1]["t"], points=pts, status="completed")


def import_rides(page, records):
    page.locator("#backupFile").set_input_files(dict(name="synthetic.json", mimeType="application/json",
        buffer=json.dumps(dict(app="VELOX",version=1,rides=records)).encode()))
    page.wait_for_function('document.querySelector("#toast").textContent.includes("hinzugefügt")')


def stored(page):
    return page.evaluate("""async year=>{
      const get=req=>new Promise((res,rej)=>{req.onsuccess=()=>res(req.result);req.onerror=rej});
      const db=await get(indexedDB.open("velox-local")),tx=db.transaction(["rides","explorer"]);
      const [rides,annual]=await Promise.all([get(tx.objectStore("rides").getAll()),get(tx.objectStore("explorer").get(["annual",year]))]);
      db.close();return {rides,annual:annual??null};
    }""",year)


with ThreadingHTTPServer(("127.0.0.1",0),partial(Local,directory=root)) as http, sync_playwright() as pw:
    Thread(target=http.serve_forever,daemon=True).start()
    origin=f"http://127.0.0.1:{http.server_port}"
    browser=pw.chromium.launch(executable_path=which("chromium"),args=["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
    context=browser.new_context(viewport={"width":390,"height":844},timezone_id="Europe/Berlin")
    page=context.new_page()
    errors=[]; requests=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    context.on("request",lambda req: requests.append(req.url))
    page.goto(origin)
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    context.set_offline(True)
    page.reload()
    link=page.locator('#page-home [data-page="wrapped"]')
    link.click()
    page.get_by_text("Keine abgeschlossenen Touren im gewählten Zeitraum.").wait_for()
    a=ride("PRIVATE_ALPHA",year,1,0); b=ride("PRIVATE_BETA",year,6,0)
    old=ride("PRIVATE_PREVIOUS",year-1,12,.003)
    other=context.new_page();other.goto(origin)
    import_rides(other,[a,b,old,a])
    page.locator("#wr-period").select_option("all")
    page.get_by_text("3 abgeschlossene Touren",exact=False).first.wait_for()
    page.get_by_text("1 Importkopie",exact=False).wait_for()
    other.locator('[data-page="stats"]').first.evaluate("b=>b.click()")
    other.wait_for_function('document.querySelector("#statsDistance").textContent.startsWith("1,3")')
    snapshot=stored(page)["rides"]
    page.locator('[aria-label="Diagrammkennzahl"]').select_option("cumulative")
    page.locator(".wr-bars button").last.click()
    page.locator('[aria-label="Kartenebene"]').select_option("hot")
    page.locator('[aria-label="Wegabschnitt auswählen"]').press("ArrowRight")
    page.locator(".wr-map-detail button").first.wait_for()
    page.locator("#wr-period").select_option("custom")
    page.locator("#wr-start").fill(f"{year}-01-01");page.locator("#wr-end").fill(f"{year}-01-31")
    page.get_by_text("1 abgeschlossene Tour",exact=False).first.wait_for()
    page.locator("#wr-annual").click()
    page.locator("#wrappedYear").select_option(str(year))
    start=page.get_by_role("button",name="Mein Jahr ansehen")
    start.click()
    dialog=page.locator("#wr-story")
    assert dialog.evaluate("d=>d.open")
    for width in [390,820,1280]:
        page.set_viewport_size({"width":width,"height":844})
        assert dialog.evaluate("d=>d.scrollWidth<=d.clientWidth+1")
    assert page.locator(".wr-reveal").evaluate('e=>getComputedStyle(e).animationName')=="wr-appear"
    page.emulate_media(reduced_motion="reduce",color_scheme="light")
    assert page.locator(".wr-reveal").evaluate('e=>getComputedStyle(e).animationName')=="none"
    dialog.get_by_role("button",name="Abspielen").click()
    page.wait_for_function('document.querySelector("#wr-story h2").textContent==="PRIVATE_ALPHA"',timeout=15000)
    dialog.get_by_role("button",name="Pause").click()
    assert dialog.locator("h2").inner_text()==a["name"]
    dialog.locator("summary").click()
    assert dialog.locator("details").evaluate("e=>e.open")
    page.keyboard.press("Escape")
    assert not dialog.evaluate("d=>d.open")
    start.click()
    page.keyboard.press("ArrowRight")
    assert dialog.locator("h2").inner_text()==a["name"]
    jump=dialog.get_by_label("Kapitel wählen")
    opts=jump.locator("option").all_text_contents()
    jump.select_option(index=next(i for i,s in enumerate(opts) if "Time Machine" in s))
    assert dialog.get_by_label("Vergleichsjahr").input_value()==str(year-1)
    jump.select_option(index=next(i for i,s in enumerate(opts) if "Dein Netz wächst" in s))
    dialog.locator('input[aria-label="Entdeckungen bis Monat"]').fill("1")
    assert dialog.locator(".wr-map path").count()>0
    dialog.get_by_role("button",name="Von vorn").click()
    assert jump.input_value()=="0"
    dialog.get_by_role("button",name="Schließen").click()
    page.locator("#wr-theme").click()
    assert page.locator("#page-wrapped").get_attribute("data-theme")=="light"
    page.evaluate("""() => {window.pngText=[];const paint=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(t,...rest){window.pngText.push(t);return paint.call(this,t,...rest);};}""")
    for name in ["Jahresgrafik","Sammelkarte"]:
        page.get_by_role("button",name=name,exact=True).click()
        with page.expect_download() as downloaded: page.locator("#wrappedSave").click()
        png=Path(downloaded.value.path()).read_bytes()
        with Image.open(io.BytesIO(png)) as image:
            assert image.format=="PNG" and image.size[0]==1080
            assert not any(key in image.info for key in ["exif","Description","Comment","XML:com.adobe.xmp"])
        page.locator("#wrappedPreview").get_by_role("button",name="Schließen").click()
    assert all("PRIVATE" not in str(s) and ":" not in str(s) for s in page.evaluate("pngText"))
    saved=stored(page);assert saved["annual"]["current"]["stats"]["count"]==2 and saved["rides"]==snapshot
    page.get_by_role("button",name="Jahr in der persönlichen Routenkarte öffnen").click()
    assert page.locator("#mapDateFilter").input_value()=="wrapped"
    assert not page.locator("#personalBase").evaluate("e=>e.open")
    # Reading an archived year survives restart; explicit recalculation tracks both revisions.
    page.reload();link.click();page.locator("#wr-annual").click()
    page.locator("#wrappedYear").select_option(str(year));start.wait_for()
    import_rides(other,[ride("PRIVATE_NEW",year,9,.006)])
    page.get_by_text("Das Tourenarchiv hat sich",exact=False).wait_for()
    page.get_by_role("button",name="Aus Archiv neu berechnen").click()
    page.get_by_text("Vorherige Berechnung",exact=False).wait_for()
    saved=stored(page)["annual"];assert saved["previous"]["count"]==2 and saved["current"]["stats"]["count"]==3
    other.locator('[data-page="rides"]').first.evaluate("b=>b.click()")
    other.locator('#allRides [data-ride="PRIVATE_NEW"]').click()
    other.locator("#deleteRide").click();other.locator('dialog button[value="delete"]').click()
    page.wait_for_function('document.querySelector(".wr-annual-hero p")?.textContent.startsWith("2 Touren")')
    assert stored(page)["annual"]["current"]["stats"]["count"]==2
    other.locator("#deleteAll").evaluate("b=>b.click()");other.locator('dialog button[value="delete"]').click()
    page.wait_for_function('document.querySelector("#yearContent").textContent.includes("fehlen") || document.querySelector("#yearContent").textContent.includes("1. Dezember")')
    assert stored(page)=={"rides":[],"annual":None}
    # Cold rebuild and real chart/map rendering without an Explorer cache.
    page.locator("#wr-live").click();page.locator("#wr-period").select_option("all")
    big=[]
    for i in range(80):
        row=ride(f"perf-{i}",year,i%12+1,(i//4)*.0002)
        row["startedAt"]+=86400000*(i//12)
        row["points"]=[dict(t=row["startedAt"]+j*2000,lat=(i//4)*.0002,lon=j*.00005,accuracy=4)
                       for j in range(401)]
        row["endedAt"]=row["points"][-1]["t"]
        big.append(row)
    other.locator("#backupFile").set_input_files(dict(name="large.json",mimeType="application/json",
        buffer=json.dumps(dict(app="VELOX",version=1,rides=big)).encode()))
    page.get_by_text("80 abgeschlossene Touren",exact=False).first.wait_for(timeout=60000)
    page.locator('[aria-label="Kartenebene"]').select_option("hot")
    assert page.locator(".wr-map path.hot").count()==1
    page.locator("#wr-annual").click();page.locator("#wrappedYear").select_option(str(year));start.wait_for()
    assert stored(page)["annual"]["current"]["stats"]["count"]==80
    assert not errors,errors
    assert not [u for u in requests if not u.startswith(origin+"/") and not u.startswith("blob:")],requests
    browser.close();http.shutdown()
print("Wrapped offline: Live, Annual, chapters, reduced motion, phone/tablet/desktop, two private PNGs, archived reload, import/rebuild/delete and source integrity passed.")
