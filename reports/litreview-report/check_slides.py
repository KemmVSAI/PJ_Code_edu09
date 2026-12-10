from pathlib import Path
import json
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
OUT = ROOT / ".preview"
OUT.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 780}, device_scale_factor=1)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((ROOT / "index.html").as_uri())
    page.emulate_media(reduced_motion="reduce")
    count = page.locator(".slide").count()
    checks = []
    for i in range(count):
        page.evaluate("i => show(i)", i)
        page.wait_for_timeout(160)
        checks.append(page.locator(".slide.active").evaluate("""s => {
          const r=s.getBoundingClientRect();
          const overflow=[...s.querySelectorAll('h1,h2,h3,p,td,th,.source,.solution-bottom,.position-line')].filter(e=>{
            const b=e.getBoundingClientRect();return b.bottom>r.bottom-10||b.right>r.right+1||b.left<r.left-1;
          }).map(e=>e.textContent.slice(0,80));
          const body=s.querySelector('.body'), source=s.querySelector('.source');
          const b=body.getBoundingClientRect(), f=source.getBoundingClientRect();
          const children=[...body.children].map(e=>e.getBoundingClientRect().bottom);
          const heading=s.querySelector('.slide-heading');
          const h2=heading?.querySelector('h2');
          const textOverflow=[...s.querySelectorAll('td,th,h2,h3,p')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.slice(0,80));
          const stepTitles=[...s.querySelectorAll('.workflow h3')].map(e=>Math.round(e.getBoundingClientRect().top-r.top));
          const stepDescriptions=[...s.querySelectorAll('.workflow p')].map(e=>Math.round(e.getBoundingClientRect().top-r.top));
          return {title:s.dataset.title,overflow,textOverflow,sourceOverlap:Math.max(...children)>f.top-5,
            contentTop:Math.round(b.top-r.top),contentLeft:Math.round(b.left-r.left),
            sourceTop:Math.round(f.top-r.top),headingHeight:h2?Math.round(h2.getBoundingClientRect().height):null,
            stepTitles,stepDescriptions};
        }"""))
        assert page.locator('.slide.active img').evaluate_all('(es)=>es.every(e=>e.complete&&e.naturalWidth>0)'), 'Missing screenshot asset'
        page.locator("#stage").screenshot(path=str(OUT / f"slide-{i+1:02}.png"))
    page.evaluate("show(0)")
    page.keyboard.press("ArrowRight")
    assert page.locator("#jump").input_value() == "1"
    page.locator("#noteBtn").click()
    assert page.locator("#notes").is_visible()
    page.locator("#closeNotes").click()
    page.set_viewport_size({"width":390,"height":844})
    page.evaluate("show(5)")
    page.screenshot(path=str(OUT / "mobile.png"))
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    for check in checks:
        assert not check['overflow'] and not check['textOverflow'] and not check['sourceOverlap'], check
        assert check['contentLeft'] == 64 and check['sourceTop'] == 648, check
        if check['headingHeight'] is not None:
            assert check['headingHeight'] == 48 and check['contentTop'] == 184, check
        if check['stepTitles']:
            assert len(set(check['stepTitles'])) == len(set(check['stepDescriptions'])) == 1, check
    assert not errors, errors
    print(json.dumps({"slides":count,"errors":errors,"layout":checks},ensure_ascii=True,indent=2))
    (OUT / "checks.json").write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding="utf-8")
    browser.close()
