from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 780})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto((ROOT / "index.html").as_uri())
    page.evaluate("show(1)")
    assert page.evaluate("document.getAnimations().length > 0")
    page.evaluate("show(2); show(3); show(1)")
    assert page.locator(".slide.active").count() == 1
    assert page.evaluate("document.getAnimations().every(a => a.effect.target.closest('.slide').classList.contains('active'))")
    page.wait_for_timeout(850)
    assert page.evaluate("document.getAnimations().length === 0")
    page.locator("#replayBtn").click()
    assert page.evaluate("document.getAnimations().length > 0")
    page.locator("#motionBtn").click()
    assert page.evaluate("document.getAnimations().length === 0")
    page.evaluate("show(2)")
    assert page.evaluate("document.getAnimations().length === 0")
    page.reload()
    assert page.locator("#motionBtn").get_attribute("aria-pressed") == "false"
    page.emulate_media(reduced_motion="reduce")
    page.locator("#motionBtn").click()
    page.evaluate("show(3)")
    frames = page.evaluate("document.getAnimations().flatMap(a => a.effect.getKeyframes())")
    assert frames and all("transform" not in frame and "clipPath" not in frame for frame in frames)
    page.wait_for_timeout(170)
    assert page.evaluate("document.getAnimations().length === 0")
    page.emulate_media(media="print")
    assert page.locator(".slide:visible").count() == page.locator(".slide").count()
    assert not errors, errors
    browser.close()
print("Motion checks passed: interruption, replay, persisted toggle, reduced motion, print.")
