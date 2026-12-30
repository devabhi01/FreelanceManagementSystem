import os
import threading
import time
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn
from playwright.sync_api import sync_playwright

os.environ.update(MONGODB_URI="", OWNER_PASSWORD="")
import main

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    main.file = Path(tmp) / "sample.json"
    server = uvicorn.Server(uvicorn.Config(main.app, host="127.0.0.1", port=8971, log_level="error"))
    threading.Thread(target=server.run, daemon=True).start()
    for _ in range(100):
        if server.started:
            break
        time.sleep(.05)
    assert server.started
    browser = pw.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page()
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8971")
    print(page.locator("body").inner_text()[:350], errors)
    page.click(".item input")
    page.wait_for_function("d.version===1")
    page.click("#navclients")
    page.click(".primary")
    page.fill('[name=name]',"Example Studio")
    page.click("dialog .primary")
    page.get_by_text("Example Studio").wait_for()
    page.reload()
    page.get_by_text("Example Studio").wait_for()
    for key in main.fields:
        page.click("#nav"+key)
        page.click(".primary")
        page.wait_for_selector("#editor")
        page.keyboard.press("Escape")
    page.click("#navhome")
    page.set_viewport_size(dict(width=390,height=844))
    assert page.evaluate("document.body.scrollWidth<=390")
    assert not errors, errors
    browser.close()
    server.should_exit = True
    time.sleep(.3)

