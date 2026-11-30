"""Optional integration test using local Chromium, Python Playwright and synthetic data."""
import csv
import json
from xml.etree import ElementTree
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
ride_id = "velox-demo-tempo"


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def open_detail(page):
    page.locator('[data-page="rides"]').first.evaluate("el => el.click()")
    page.locator(f'#allRides [data-ride="{ride_id}"]').click()
    page.locator("#previewAnalysis").wait_for()


def stored(page, record_id=ride_id):
    return page.evaluate("""id => new Promise((resolve,reject) => {
      const open = indexedDB.open("velox-local",1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const read = db.transaction("rides").objectStore("rides").get(id);
        read.onsuccess = () => {db.close(); resolve(read.result)};
        read.onerror = () => reject(read.error);
      };
    })""", record_id)


with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=root)) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium"),
                                     args=["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
        context = browser.new_context(viewport={"width":390, "height":844})
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(origin)
        page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
        page.locator("#backupFile").set_input_files(str(root / "tests/fixtures/fahrtuebersicht.json"))
        open_detail(page)
        original = stored(page)
        context.set_offline(True)
        page.reload()
        open_detail(page)
        page.locator("#previewAnalysis").click()
        assert stored(page) == original
        # Abort the first write inside the real transaction.
        page.evaluate("""() => {
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(...args) {
            IDBObjectStore.prototype.put = put;
            this.transaction.abort();
          };
        }""")
        page.locator("#applyAnalysis").click()
        page.wait_for_function('document.querySelector("#toast").textContent.includes("gespeichert werden")')
        assert stored(page) == original
        other = context.new_page()
        other.goto(origin)
        open_detail(other)
        other.locator("#previewAnalysis").click()
        page.locator("#applyAnalysis").click()
        page.locator("#undoAnalysis").wait_for()
        applied = stored(page)
        assert applied["analysisChange"]["before"]["version"] == "web-0.13.1"
        assert applied["analysisRevision"] == 1 and applied["points"] == original["points"]
        other.locator("#applyAnalysis").click()
        other.wait_for_function('document.querySelector("#toast").textContent.includes("zwischenzeitlich")')
        assert stored(other) == applied
        page.reload()
        open_detail(page)
        page.locator("#undoAnalysis").click()
        page.locator("#undoAnalysis").wait_for(state="detached")
        reverted = stored(page)
        assert reverted["analysisVersion"] == "web-0.13.1" and reverted["analysisChange"] is None
        assert all(reverted[k] == v for k, v in original.items())
        page.locator("#openDiagnostics").click()
        page.wait_for_function('document.querySelector("#diag-point").textContent.includes("Gespeicherter Altpunkt")')
        page.locator("#diag-back").click()

        # A larger, entirely synthetic stream, imported via the normal offline UI.
        start = 1700000000000
        points, observations = [], []
        for i in range(5000):
            t = start + 1000 * i + (60000 if i >= 2500 else 0)
            motion = i - min(30, max(0, i - 60))
            lon = motion / 40000
            alt = 100 + abs(motion % 400 - 200) / 5
            points.append(dict(t=t, lat=0, lon=lon, accuracy=6, speed=3))
            gps = dict(latitude=0, longitude=lon, altitude=alt, accuracy=6,
                       altitudeAccuracy=3, heading=None, speed=0 if 60<i<=90 else 3)
            observations.append(dict(sequence=i, timestamp=None if i==15 else t, receivedAt=t+5, state="recording",
                                     gps=gps, nativeSample=None))
        synthetic = dict(id="offline-diag-test", name="Synthetischer Diagnosetest", startedAt=start,
                         endedAt=t, points=points, status="completed", analysisVersion="web-2.0",
                         rawCapture=dict(format=1, legacyPointCount=0, observations=observations))
        backup = dict(app="VELOX", version=1, rides=[synthetic])
        page.locator("#backupFile").set_input_files(dict(name="synthetic.json", mimeType="application/json",
                                                        buffer=json.dumps(backup).encode()))
        page.locator('[data-page="rides"]').first.evaluate("el => el.click()")
        page.locator('#allRides [data-ride="offline-diag-test"]').click()
        before = stored(page, synthetic["id"])
        requests = []
        page.on("request", lambda request: requests.append(request.url))
        page.locator("#openDiagnostics").click()
        page.wait_for_function('document.querySelector("#diag-stats").textContent.includes("5000")')
        assert page.locator("#page-diagnostics").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        page.locator("#diag-index").fill("16")
        page.locator("#diag-index").press("Enter")
        assert "Punkt ohne Sensorzeit" in page.locator("#diag-clock").inner_text()
        page.locator("#diag-index").fill("2501")
        page.locator("#diag-index").press("Enter")
        page.wait_for_function('document.querySelector("#diag-point").textContent.includes("GPS-Zeitlücke")')
        page.locator("#diag-window").select_option("16")
        for key in page.locator("#diag-series option").evaluate_all("els=>els.map(el=>el.value)"):
            page.locator("#diag-series").select_option(key)
            page.locator("#diag-chart").click(position=dict(x=50,y=65))
        page.locator("#diag-map").click()
        page.locator("#diag-map-zoom").select_option("4")
        page.locator("#diag-layers input").first.uncheck()
        page.locator("#diag-index").fill("1")
        page.locator("#diag-index").press("Enter")
        page.locator("#diag-rate").select_option("60")
        page.locator("#diag-play").click()
        page.wait_for_function('Number(document.querySelector("#diag-index").value)>1')
        page.locator("#diag-play").click()
        page.locator("#diag-version").select_option("web-0.13.1")
        page.locator("#diag-accuracy").fill("3")
        page.locator("#diag-form button").click()
        assert "web-0.13.1" in page.locator("#diag-active").inner_text()
        for ext in ["csv","json","gpx"]:
            with page.expect_download() as event:
                page.locator(f'[data-diag-file="{ext}"]').click()
            path = event.value.path()
            if ext=="json":
                exported=json.loads(path.read_text())
                assert exported["ride"]["rawCapture"]==synthetic["rawCapture"]
                assert exported["parameters"]["maxHorizontalAccuracyM"]==3
                assert len(exported["rows"])==5000
                assert exported["revision"]==2 and exported["activeVersion"]=="web-2.0"
                assert exported["version"]=="web-0.13.1" and exported["trackSegments"]==[]
                assert exported["gaps"][0]["durationS"]==61
                assert exported["metrics"]["time"]["movingSeconds"]==0
            elif ext=="csv":
                with path.open() as file:
                    assert len(list(csv.DictReader(file)))==5000
            else:
                assert ElementTree.parse(path).getroot().tag.endswith("gpx")
        assert before==stored(page,synthetic["id"])
        assert not [url for url in requests if url.startswith(("http:", "https:"))], requests
        page.locator("#diag-back").click()
        page.locator("#page-detail.active #activityAnalytics").wait_for()
        # Analytics uses the same saved version, offline, at phone and tablet widths.
        page.locator('[data-page="stats"]').first.evaluate("el => el.click()")
        page.locator("#analyticsHistory .analytics-bar").first.wait_for()
        for width in [390, 820]:
            page.set_viewport_size({"width":width, "height":844})
            assert page.locator("#analyticsBoard").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        page.set_viewport_size({"width":390, "height":844})
        for grouping in ["day","week","month","year"]:
            page.locator("#analyticsGroup").select_option(grouping)
            page.locator("#analyticsHistory .analytics-bar").first.click()
            assert "Fahrten" in page.locator("#analyticsHistory [role=status]").inner_text()
        page.locator("#analyticsPeriod").select_option("custom")
        page.locator("#analyticsStart").fill("2099-01-01")
        page.locator("#analyticsEnd").fill("2099-01-02")
        assert "Keine abgeschlossenen" in page.locator("#analyticsHistory").inner_text()
        page.locator("#analyticsPeriod").select_option("all")
        page.locator("#analyticsMetric").select_option("gainM")
        page.locator("#analyticsCompare").locator("..").locator("summary").click()
        page.locator("#analyticsCompare button",has_text=synthetic["name"]).click()
        assert page.locator("#vxProRide").input_value()==synthetic["id"]
        page.locator("#analyticsA").select_option(synthetic["id"])
        page.locator("#analyticsB").select_option(ride_id)
        assert page.locator("#analyticsPair tbody tr").count()>=8
        assert synthetic["name"] in page.locator("#analyticsPair thead").inner_text()
        page.locator("#analyticsAdvanced summary").click()
        page.wait_for_function('document.querySelector("#vxProResult").textContent.includes("GPS-Datenprüfung")')
        page.locator("#analyticsOpen").click()
        page.locator("#ax-plot svg").wait_for()
        for mode in ["height","grade","distance","gain","hill","accuracy","speed"]:
            page.locator("#ax-mode").select_option(mode)
            chart=page.locator("#ax-plot svg")
            chart.focus()
            chart.press("ArrowRight")
            assert page.locator("#ax-plot .vx-tip").is_visible(), mode
            assert page.locator("#detailMap .offline-selection").get_attribute("visibility")=="visible", mode
        page.locator("#ax-axis").select_option("time")
        page.locator("#ax-zoom").select_option("4")
        page.locator("#ax-pan").fill("30")
        assert "min" in page.locator("#ax-plot svg").text_content()
        for mode in ["zones","times","stops","splits","coverage","intervals"]:
            page.locator("#ax-mode").select_option(mode)
            page.locator("#ax-plot button").first.click()
            assert page.locator("#ax-info").inner_text(), mode
        assert page.locator("#activityAnalytics").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        assert before==stored(page,synthetic["id"])
        assert not errors, errors
        browser.close()
    server.shutdown()
print("Offline import/reload, preview, transaction abort, apply, stale tab, undo and 5000-point mobile diagnostics, analytics profiles, calendar filters, comparison, chart/map selection and exports passed.")
