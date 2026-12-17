#!/usr/bin/env python3
"""Headless Chromium verification of the Roth / IRMAA page (1280x800 and 390x844).

    LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu:/workspace/.libs/gl \
        python3 tests/verify_browser.py
"""
import http.server
import json
import os
import socketserver
import sys
import threading

import quickjs
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
SHOTS = os.path.join(HERE, "shots")
PORT = 8785
BASE = f"http://127.0.0.1:{PORT}"

os.makedirs(SHOTS, exist_ok=True)
results = []


def check(name, cond, detail=""):
    results.append({"name": name, "ok": bool(cond), "detail": str(detail)[:400]})
    print(("  ok   " if cond else "  FAIL ") + name + ((" — " + str(detail)[:240]) if (detail and not cond) else ""))


def money(n):
    if n is None:
        return "—"
    return ("−$" if n < 0 else "$") + f"{abs(round(n)):,}"


def engine():
    ctx = quickjs.Context()
    ctx.eval("var window = globalThis; var self = globalThis; var console = { log: function(){} };")
    with open(os.path.join(REPO, "engine.js"), encoding="utf-8") as f:
        ctx.eval(f.read())
    return ctx


def comp(ctx, over):
    base = {"year": 2027, "status": "mfj", "age": 63, "spouseAge": 61, "agi": 120000, "conv": 60000,
            "ltcg": 0, "taxExempt": 0, "nii": 0, "ira": 850000, "future": 0.24, "medicare": True,
            "irmaaYear": 2027}
    base.update(over)
    return json.loads(ctx.eval("JSON.stringify(LoodaRoth.compute(" + json.dumps(base) + "))"))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=REPO, **kw)

    def log_message(self, *a):
        pass


def main():
    ctx = engine()
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            page = browser.new_context(viewport={"width": 1280, "height": 800},
                                       accept_downloads=True).new_page()
            errors, console = [], []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: console.append((m.type, m.text)) if m.type == "error" else None)
            page.goto(BASE + "/", wait_until="load")
            page.wait_for_timeout(700)

            r = comp(ctx, {})
            check("no page errors", not errors, errors[:3])
            check("no console errors", not console, console[:3])
            check("GA4 present", page.evaluate("!!document.querySelector('script[src*=\"googletagmanager\"]')"))
            title = page.title()
            check("title within 35-60 chars", 35 <= len(title) <= 60, (len(title), title))
            check("canonical intact",
                  page.get_attribute("link[rel=canonical]", "href") == "https://loodatools.com/roth-irmaa-optimizer/")
            check("E-E-A-T bar intact", page.locator("aside.eat").count() == 1)
            check("feedback banner intact", page.locator("aside.idb").count() == 1)
            check("ad slots kept hidden", page.eval_on_selector_all(".ad-slot", "e => e.every(x => x.hidden)"))
            check("no Kmong CTA", "kmong" not in page.content().lower())

            check("federal tax on the conversion matches the engine",
                  page.inner_text("#bigTax") == money(r["extraTax"]), (page.inner_text("#bigTax"), r["extraTax"]))
            check("all-in rate shown", page.inner_text("#kAllIn") == f"{r['allInRate'] * 100:.1f}%",
                  (page.inner_text("#kAllIn"), r["allInRate"]))
            check("premium year named in the cliff stat", "2029" in page.inner_text("#kCliffSub"),
                  page.inner_text("#kCliffSub"))
            check("estimate label on the unpublished premium year", "est" in page.inner_text("#kCliffSub").lower(),
                  page.inner_text("#kCliffSub"))
            check("lookback note names the premium year", "2029" in page.inner_text("#lookback"),
                  page.inner_text("#lookback"))
            check("IRMAA note says the premium year is unpublished",
                  "not published" in page.inner_text("#irmaaNote").lower() or
                  "estimate" in page.inner_text("#irmaaNote").lower(), page.inner_text("#irmaaNote")[:220])
            check("MAGI definition on the tax-exempt field", "AGI" in page.evaluate(
                "document.querySelector('#taxExempt').closest('.field').textContent"))

            # --- new guardrail content
            check("v2 badge present", "v2" in page.inner_text(".badges"), page.inner_text(".badges")[:80])
            check("update log present", page.locator(".updatelog").count() == 1)
            check("dateModified is 2026-12-17",
                  "2026-12-17" in (page.evaluate("document.querySelector('script[type=\"application/ld+json\"]').textContent") or ""))
            check("guardrail section has four items", page.locator("#guardrails li").count() == 4,
                  page.locator("#guardrails li").count())
            gr = page.inner_text("#guardrails")
            check("SSA-44 explained", "SSA-44" in gr)
            check("pro-rata explained", "Pro-rata" in gr or "pro-rata" in gr)
            check("irrevocability explained", "irrevocable" in gr.lower())
            check("filing-status risk explained", "filing status" in gr.lower())
            faq = page.evaluate("document.querySelector('#faq').textContent")
            check("FAQ covers SSA-44", "SSA-44" in faq)
            check("FAQ covers the pro-rata rule", "pro-rata" in faq.lower())
            check("FAQ covers recharacterization", "recharacterized" in faq)

            # --- warnings driven by the engine
            mfs = comp(ctx, {"status": "mfs", "age": 68, "spouseAge": 66, "agi": 120000, "conv": 30000})
            check("MFS scenario crosses a band", mfs["irmaa"]["tierAfter"] > 0, mfs["irmaa"]["tierAfter"])

            page.check("input[name=status][value=mfs]", force=True)
            page.wait_for_timeout(500)
            alerts = page.inner_text("#alerts")
            check("MFS compression warning shown", "compresses the IRMAA bands" in alerts, alerts[:300])

            page.check("input[name=status][value=mfj]", force=True)
            page.fill("#age", "50")
            page.fill("#spouseAge", "48")
            page.wait_for_timeout(500)
            alerts2 = page.inner_text("#alerts")
            check("no-Medicare-age warning shown", "reaches 65" in alerts2, alerts2[:300])
            check("IRMAA card hidden with nobody on Medicare", page.locator("#irmaaCard").is_hidden())
            page.fill("#age", "63")
            page.fill("#spouseAge", "61")
            page.wait_for_timeout(400)
            check("IRMAA card returns", page.is_visible("#irmaaCard"))
            check("SSA-44 warning present in the alert list", "SSA-44" in page.inner_text("#alerts"),
                  page.inner_text("#alerts")[:300])
            check("pro-rata warning present in the alert list", "Pro-rata" in page.inner_text("#alerts"),
                  page.inner_text("#alerts")[:300])

            with page.expect_download(timeout=15000) as dl:
                page.click("#pngBtn")
            dl.value.save_as(os.path.join(SHOTS, "card.png"))
            from PIL import Image
            check("PNG card is 1080x1350", Image.open(os.path.join(SHOTS, "card.png")).size == (1080, 1350))

            page.screenshot(path=os.path.join(SHOTS, "desktop.png"), full_page=True)
            check("no overflow at 1280", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
                  page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))

            # --- mobile
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(BASE + "/", wait_until="load")
            page.wait_for_timeout(600)
            page.screenshot(path=os.path.join(SHOTS, "mobile.png"), full_page=True)
            over = page.evaluate("""() => {
                const vw = window.innerWidth, bad = [];
                document.querySelectorAll('body *').forEach(el => {
                    const r = el.getBoundingClientRect();
                    if (r.width > 0 && (r.right > vw + 1.5 || r.left < -1.5)) {
                        const st = getComputedStyle(el);
                        if (st.position === 'absolute' || st.position === 'fixed') return;
                        let a = el.parentElement;
                        while (a && a !== document.body) {
                            const s2 = getComputedStyle(a);
                            if (s2.overflowX === 'auto' || s2.overflowX === 'scroll') return;
                            a = a.parentElement;
                        }
                        bad.push(el.tagName + (el.id ? '#' + el.id : '') + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
                    }
                });
                return bad.slice(0, 5);
            }""")
            check("no element overflows at 390", not over, over)
            check("no sideways scroll at 390",
                  page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
                  page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
            check("conversion input usable at 390", page.is_visible("#conv"))
            page.fill("#conv", "90000")
            page.wait_for_timeout(400)
            r2 = comp(ctx, {"conv": 90000})
            check("mobile input recomputes the tax", page.inner_text("#bigTax") == money(r2["extraTax"]),
                  (page.inner_text("#bigTax"), r2["extraTax"]))
            check("guardrail list readable at 390", page.is_visible("#guardrails"))
            page.screenshot(path=os.path.join(SHOTS, "mobile-guardrails.png"), full_page=True)
            browser.close()
    finally:
        httpd.shutdown()

    failed = [r for r in results if not r["ok"]]
    print(f"\n{len(results) - len(failed)}/{len(results)} browser checks passed")
    with open(os.path.join(HERE, "browser-report.json"), "w") as f:
        json.dump(results, f, indent=1)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
