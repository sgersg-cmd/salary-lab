#!/usr/bin/env python3
"""월급연구소 초보자 가독성 문구 점검(2026-12-22) — 라이브 확인 + 스크린샷.

라이브 https://sgersg-cmd.github.io/salary-lab/ 를 데스크톱(1280) / 모바일(390)으로
열어 5개 탭을 돌며 결과값·바뀐 문구·가로 넘침·잘림·콘솔 오류를 확인하고
스크린샷을 review/clarity-2026-12-22/ 에 저장한다.
"""

import json
import os
import pathlib
import sys
import time

_LIB = "/workspace/.tmp/lx/root/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_LIB):
    os.environ["LD_LIBRARY_PATH"] = _LIB + ":" + _LIB

from playwright.sync_api import sync_playwright

REVIEW = pathlib.Path(__file__).resolve().parent.parent / "clarity-2026-12-22"
BASE = "https://sgersg-cmd.github.io/salary-lab/"
TABS = ["salary", "severance", "annual", "unemployment", "loan"]
RESULT_IDS = {
    "salary": "#s-net",
    "severance": "#v-total",
    "annual": "#a-pay",
    "unemployment": "#u-total",
    "loan": "#l-first",
}
NEW_COPY = [
    "세전 금액 (세금 떼기 전)",
    "9세 이상 자녀",
    "배우자·부모님·자녀를 넣습니다",
    "기준소득월액(보험료 기준 월급)",
    "<i class=\"c\"></i>세금",
    ">재직일수</span>",
    "못 쓴 연차수당",
    "통상임금(매달 고정으로 받는 돈)",
    "개인형 퇴직연금 계좌",
    "권고사직(회사 권유로 퇴사)",
    "실업 인정일(고용센터 확인일)",
    "세금 없음",
    "연차수당·실업급여·대출이자 공식과 예시",
    "최근 고친 날 2026. 12. 22.",
]
JS_OVERFLOW = """() => {
  const w = window.innerWidth;
  const out = { docOver: document.documentElement.scrollWidth - w,
                bodyOver: document.body.scrollWidth - w, clipped: [] };
  const sels = ['.legend .k', '.legend .v', '.irp-card .k', '.irp-card .k span', '.irp-card .s',
                '.field-label', '.field-hint', '.sec', '.sec p', '.sec h2', '.res-top .lb', '.res-top .cap',
                '.tr .k', '.tr .r', '.tr .v', '.kv .k', '.kv .v', '.band-h span', '.band-r span',
                '.foot', '.note', '.trust-line', '.insight', '.bd-s'];
  for (const s of sels) for (const el of document.querySelectorAll(s)) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (el.scrollWidth > el.clientWidth + 1) out.clipped.push({ sel: s, over: el.scrollWidth - el.clientWidth, text: (el.innerText || '').slice(0, 40) });
    if (r.right > w + 1) out.clipped.push({ sel: s, over: 'right+' + Math.round(r.right - w), text: (el.innerText || '').slice(0, 40) });
  }
  return out;
}"""


def main():
    REVIEW.mkdir(parents=True, exist_ok=True)
    report = {"url": BASE, "checked_at": time.strftime("%Y-%m-%d %H:%M:%S"), "http": {}, "copy": {}, "viewports": {}}
    ok = True
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        for label, w, h, dsf, mobile_tag in (("desktop", 1280, 800, 1, "desktop"), ("mobile", 390, 844, 1, "mobile")):
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=dsf)
            page = ctx.new_page()
            errors, page_errors, failed = [], [], []
            page.on("console", lambda m, e=errors: e.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda ex, e=page_errors: e.append(str(ex)))
            page.on("requestfailed", lambda r, f=failed: f.append(r.url + " :: " + str(r.failure)))
            resp = page.goto(BASE + "?v=" + str(int(time.time())), wait_until="networkidle")
            page.wait_for_timeout(500)
            report["http"][label] = resp.status if resp else None
            if label == "desktop":
                html = page.content()
                for marker in NEW_COPY:
                    report["copy"][marker] = marker in html
                    if marker not in html:
                        ok = False
                app_js = page.request.get(BASE + "assets/js/app.js?v=" + str(int(time.time()))).text()
                report["copy"]["app.js: 총 360회 중"] = "'총 ' + months + '회 중'" in app_js
                report["copy"]["app.js: 근속 + taxYears"] = "'근속 ' + taxYears + '년'" in app_js
                report["copy"]["FAQ JSON-LD = 본문 27개"] = html.count('"@type": "Question"') == 27
            vp = {"http": resp.status if resp else None, "tabs": {}}
            for tab in TABS:
                page.evaluate("(t) => { location.hash = t; }", tab)
                page.wait_for_timeout(350)
                over = page.evaluate(JS_OVERFLOW)
                val = page.locator(RESULT_IDS[tab]).inner_text().strip()
                vp["tabs"][tab] = {"result": val, "docOver": over["docOver"], "bodyOver": over["bodyOver"],
                                   "clipped": over["clipped"]}
                page.screenshot(path=str(REVIEW / f"after-live-{mobile_tag}-{tab}.png"))
                page.locator(f"#panel-{tab}").screenshot(path=str(REVIEW / f"after-live-{mobile_tag}-{tab}-panel.png"))
                if over["docOver"] > 0 or over["bodyOver"] > 0 or over["clipped"]:
                    ok = False
            vp["consoleErrors"] = errors
            vp["pageErrors"] = page_errors
            vp["failedRequests"] = failed
            if errors or page_errors or failed:
                ok = False
            report["viewports"][label] = vp
            ctx.close()
        browser.close()
    report["ok"] = ok
    (REVIEW / "live-check.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    # 요약 출력
    for label, vp in report["viewports"].items():
        print(f"[{label}] HTTP {vp['http']} · console {len(vp['consoleErrors'])} · pageerr {len(vp['pageErrors'])} · failed {len(vp['failedRequests'])}")
        for tab, t in vp["tabs"].items():
            print(f"  {tab}: result={t['result']} docOver={t['docOver']} bodyOver={t['bodyOver']} clipped={len(t['clipped'])}")
    print("copy:", {k: v for k, v in report["copy"].items() if not v} or "모두 있음")
    print("OK" if ok else "CHECK FAILED")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
