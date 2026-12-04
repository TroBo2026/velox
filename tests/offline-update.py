"""Simulate two shell versions, a missing release asset and an open VELOX window."""
import json
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
state = {"release":"A", "missing":False}


class Shell(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=root, **kwargs)

    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == "/sw.js":
            content = re.sub(r'velox-shell-v\d+', "velox-shell-" + state["release"],
                             (root/"sw.js").read_text()).encode()
            self.send_response(200)
            self.send_header("Content-Type","text/javascript")
            self.send_header("Cache-Control","no-store")
            self.end_headers()
            self.wfile.write(content)
        elif self.path == "/appearance.js" and state["missing"]:
            self.send_error(503)
        else:
            super().do_GET()


with ThreadingHTTPServer(("127.0.0.1",0), Shell) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    browser = pw.chromium.launch(executable_path=environ.get("CHROMIUM") or which("chromium"))
    ctx = browser.new_context()
    page = ctx.new_page()
    page.goto(origin)
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    legacy = dict(id="legacy-run",activityType="running",points=[],startedAt=0,endedAt=1000,status="completed")
    rides = [dict(id=f"archive-{i}",startedAt=i*10000,endedAt=i*10000+2000,
                  status="completed",points=[]) for i in range(45)] + [legacy]
    page.locator("#backupFile").set_input_files(dict(name="synthetic.json",mimeType="application/json",
        buffer=json.dumps(dict(app="VELOX",version=1,rides=rides)).encode()))
    page.wait_for_function("document.querySelector('#toast').textContent.includes('hinzugefügt')")
    ids = str(len(rides)-1)
    assert page.locator("#totalRides").inner_text()==ids
    page.locator('.bottom-nav [data-page="rides"]').click()
    page.wait_for_function("document.querySelectorAll('#allRides .ride-card').length===40")
    page.locator("#moreRides").click()
    assert page.locator("#allRides .ride-card").count()==45
    page.locator('.bottom-nav [data-page="settings"]').click()
    with page.expect_download() as downloaded:
        page.locator("#exportBackup").click()
    exported=json.loads(Path(downloaded.value.path()).read_bytes())["rides"]
    assert sorted(exported,key=lambda r:r["id"])==sorted(rides,key=lambda r:r["id"])
    state.update(release="B", missing=True)
    attempt = """async () => {
      const reg=await navigator.serviceWorker.ready;
      const result=new Promise(resolve=>{
        reg.addEventListener('updatefound',()=>{
          const next=reg.installing;
          next.addEventListener('statechange',()=>{
            if(['installed','redundant'].includes(next.state))resolve(next.state);
          });
        },{once:true});
      });
      await reg.update();
      return await result;
    }"""
    assert page.evaluate(attempt)=="redundant"
    assert page.evaluate("caches.has('velox-shell-A')")
    ctx.set_offline(True)
    page.reload()
    page.wait_for_function("n=>document.querySelector('#totalRides').textContent===n",arg=ids)
    ctx.set_offline(False)
    state.update(release="C", missing=False)
    assert page.evaluate(attempt)=="installed"
    assert page.evaluate("async()=>Boolean((await navigator.serviceWorker.ready).waiting)")
    page.close()
    page = ctx.new_page()
    page.goto(origin)
    page.wait_for_function("async()=>await caches.has('velox-shell-C') && !await caches.has('velox-shell-A')")
    ctx.set_offline(True)
    page.reload()
    page.wait_for_function("n=>document.querySelector('#totalRides').textContent===n",arg=ids)
    print("Incomplete update retained the previous offline shell. Complete update waited for the open window,"
          " activated after closing it, then reopened the archive offline.")
    browser.close()
