"""Optional integration test using local Chromium, Python Playwright and synthetic data."""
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


def stored(page):
    return page.evaluate("""id => new Promise((resolve,reject) => {
      const open = indexedDB.open("velox-local",1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const read = db.transaction("rides").objectStore("rides").get(id);
        read.onsuccess = () => {db.close(); resolve(read.result)};
        read.onerror = () => reject(read.error);
      };
    })""", ride_id)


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
        assert not errors, errors
        browser.close()
    server.shutdown()
print("Offline import/reload, preview, transaction abort, apply, stale tab and undo passed.")
