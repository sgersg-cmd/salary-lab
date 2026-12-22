#!/usr/bin/env python3
"""월급연구소 2026·2027 기준 표기 점검 (2026-12-22).

로컬 저장소를 임시 서버(127.0.0.1)로 띄워 index.html 을 데스크톱(1280)·모바일(390·360·320)으로
열고, 이번에 바뀐 2026 기준 표기·2027 전환 안내가 깨지지 않았는지 확인한다.
- 자녀 입력 라벨 옆 '2026년 기준' 힌트: 한 줄 유지, 라벨과 겹침·넘침 없음
- '자녀 나이도 따지나요?' FAQ: JSON-LD 27문항 = 화면 FAQ 100% 일치, 390px 기준 문단마다 4줄 이하
- 실업급여 안내·2027년 블록: 가로 넘침·잘림 없음, 390px 문단 4줄 이하
- 페이지 가로 넘침 0, 콘솔 오류 0
스크린샷과 결과를 review/yearcheck-2026-12-22/ 에 저장한다.
"""
import functools
import http.server
import json
import os
import pathlib
import socketserver
import threading

_LIB = "/workspace/.tmp/lx/root/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_LIB):
    os.environ["LD_LIBRARY_PATH"] = _LIB + ":" + _LIB

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "review" / "yearcheck-2026-12-22"
OUT.mkdir(parents=True, exist_ok=True)
PORT = 8783
BASE = f"http://127.0.0.1:{PORT}"

results = []


def check(name, ok, detail=""):
    results.append({"name": name, "ok": bool(ok), "detail": str(detail)})
    print(("PASS  " if ok else "FAIL  ") + name + (("  :: " + str(detail)) if detail else ""))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    socketserver.TCPServer.allow_reuse_address = True
    h = functools.partial(Quiet, directory=str(ROOT))
    srv = socketserver.TCPServer(("127.0.0.1", PORT), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


JS_SALARY = """() => {
  const lines = el => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.6;
    return Math.round(el.getBoundingClientRect().height / lh); };
  const out = { docOver: document.documentElement.scrollWidth - window.innerWidth };
  const lab = document.querySelector('label[for="s-child"]');
  const hint = lab.parentElement.querySelector('.field-hint');
  const lb = lab.getBoundingClientRect(), hb = hint.getBoundingClientRect();
  out.hint = { text: hint.textContent, label: lab.textContent, labelLines: lines(lab), hintLines: lines(hint),
               overlap: hb.left < lb.right - 0.5, gap: Math.round(hb.left - lb.right),
               hintRight: Math.round(hb.right), fieldRight: Math.round(lab.parentElement.getBoundingClientRect().right) };
  const faq = [...document.querySelectorAll('.faq details')].find(d =>
    d.querySelector('summary').textContent.trim() === '자녀 나이도 따지나요?');
  faq.open = true;
  const p = faq.querySelector('p');
  // 문단(<br><br> 구분)별 줄 수 — 실제 줄바꿈 폭으로 계산
  const segs = []; let cur = '';
  for (const n of p.childNodes) {
    if (n.nodeType === 3) cur += n.textContent;
    else if (n.nodeName === 'BR') { if (cur.trim()) segs.push(cur.trim()); cur = ''; }
    else cur += n.textContent;
  }
  if (cur.trim()) segs.push(cur.trim());
  const cs = getComputedStyle(p);
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.6;
  const c = document.createElement('canvas').getContext('2d');
  c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
  out.faqParas = segs.map(s => {
    let n = 1, w = 0;
    for (const ch of s.replace(/\\s+/g, ' ')) { const cw = c.measureText(ch).width; if (w + cw > p.clientWidth) { n++; w = cw; } else w += cw; }
    return { lines: n, chars: s.length };
  });
  // FAQ JSON-LD = 화면 FAQ 100% 일치
  const lds = [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent));
  const faqLd = (lds.find(x => x['@graph']) || { '@graph': [] })['@graph'].find(n => n['@type'] === 'FAQPage');
  const ldItems = (faqLd ? faqLd.mainEntity : []).map(x => [x.name, x.acceptedAnswer.text]);
  const body = [...document.querySelectorAll('.faq details')].map(d => ({
    q: d.querySelector('summary').textContent.replace(/\\s+/g, ' ').trim(),
    a: d.querySelector('p').textContent.replace(/\\s+/g, ' ').trim() }));
  out.faqMatch = { ld: ldItems.length, body: body.length, same: JSON.stringify(ldItems) === JSON.stringify(body.map(b => [b.q, b.a])) };
  return out;
}"""

JS_UNEMP = """() => {
  const lines = el => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.6;
    return Math.round(el.getBoundingClientRect().height / lh); };
  const out = {};
  out.docOver = document.documentElement.scrollWidth - window.innerWidth;
  const uf = document.querySelector('#panel-unemployment .sec-foot');
  const un = document.querySelector('#panel-unemployment .note');
  out.uFoot = { lines: lines(uf), sw: uf.scrollWidth, cw: uf.clientWidth, text: uf.textContent.slice(0, 60) };
  out.uNote = { lines: lines(un), sw: un.scrollWidth, cw: un.clientWidth, text: un.textContent.slice(0, 60) };
  const g = document.querySelector('#guide-unemployment');
  const h3 = [...g.querySelectorAll('h3')].find(h => h.textContent.includes('2027년 이직자'));
  out.guideH3 = h3 ? h3.textContent : null;
  const ps = [];
  let n = h3 ? h3.nextElementSibling : null;
  while (n && n.tagName === 'P') { ps.push({ lines: lines(n), chars: n.textContent.length, sw: n.scrollWidth, cw: n.clientWidth }); n = n.nextElementSibling; }
  out.guideParas = ps;
  const clip = [];
  for (const sel of ['.sec-foot', '.note', '#guide-unemployment h3', '#guide-unemployment p', '.faq details p']) {
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (el.scrollWidth > el.clientWidth + 1) clip.push([sel, 'sw', el.scrollWidth - el.clientWidth]);
      if (r.right > window.innerWidth + 1) clip.push([sel, 'right', Math.round(r.right - window.innerWidth)]);
    }
  }
  out.clip = clip;
  return out;
}"""


def main():
    srv = serve()
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--disable-dev-shm-usage"])
        for w in (1280, 390, 360, 320):
            ctx = b.new_context(viewport={"width": w, "height": 844}, device_scale_factor=2 if w == 390 else 1)
            pg = ctx.new_page()
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE + "/index.html", wait_until="load")
            pg.wait_for_timeout(400)
            s = pg.evaluate(JS_SALARY)
            check(f"[{w}] 페이지 가로 넘침 0", s["docOver"] <= 0, s["docOver"])
            check(f"[{w}] 자녀 라벨 '9세 이상 자녀' + 힌트 '2026년 기준' 한 줄·겹침 없음",
                  s["hint"]["text"] == "2026년 기준" and s["hint"]["label"] == "9세 이상 자녀"
                  and s["hint"]["labelLines"] == 1 and s["hint"]["hintLines"] == 1
                  and not s["hint"]["overlap"] and s["hint"]["hintRight"] <= s["hint"]["fieldRight"] + 1,
                  s["hint"])
            check(f"[{w}] 자녀 FAQ JSON-LD = 화면 FAQ 100% 일치 ({s['faqMatch']['body']}문항)",
                  s["faqMatch"]["same"] and s["faqMatch"]["body"] == 27, s["faqMatch"])
            if w == 390:
                check("[390] 자녀 FAQ 문단별 4줄 이하", all(x["lines"] <= 4 for x in s["faqParas"]), s["faqParas"])
            pg.locator('.tab[data-tab="unemployment"]').click()
            pg.wait_for_timeout(200)
            pg.evaluate("document.querySelector('.basis-details').open = true")
            pg.wait_for_timeout(200)
            u = pg.evaluate(JS_UNEMP)
            check(f"[{w}] 실업급여 탭 가로 넘침 0", u["docOver"] <= 0, u["docOver"])
            check(f"[{w}] 실업급여 안내·2027년 블록 잘림 없음",
                  u["uFoot"]["sw"] <= u["uFoot"]["cw"] + 1 and u["uNote"]["sw"] <= u["uNote"]["cw"] + 1
                  and u["guideH3"] == "2027년 이직자는 이렇게 달라집니다"
                  and len(u["guideParas"]) == 4 and all(x["sw"] <= x["cw"] + 1 for x in u["guideParas"])
                  and not u["clip"], u["clip"])
            if w == 390:
                check("[390] 2027년 안내 문단별 4줄 이하", all(x["lines"] <= 4 for x in u["guideParas"]),
                      [x["lines"] for x in u["guideParas"]])
                pg.locator('.tab[data-tab="salary"]').click()
                pg.wait_for_timeout(200)
                pg.locator("#panel-salary .fields").screenshot(path=str(OUT / "m390-salary-fields.png"))
                pg.locator("#panel-salary .foot").first.screenshot(path=str(OUT / "m390-salary-foot.png"))
                pg.evaluate("""() => { const d=[...document.querySelectorAll('.faq details')]
                    .find(x=>x.querySelector('summary').textContent.trim()==='자녀 나이도 따지나요?'); d.open=true; d.scrollIntoView(); }""")
                pg.wait_for_timeout(200)
                pg.locator('.faq details[open]').first.screenshot(path=str(OUT / "m390-faq-child.png"))
                pg.locator('.tab[data-tab="unemployment"]').click()
                pg.wait_for_timeout(200)
                pg.locator("#panel-unemployment .form").screenshot(path=str(OUT / "m390-unemployment-form.png"))
                pg.locator("#panel-unemployment .res .note").screenshot(path=str(OUT / "m390-unemployment-note.png"))
                pg.evaluate("""() => { const h=[...document.querySelectorAll('#guide-unemployment h3')]
                    .find(x=>x.textContent.includes('2027년 이직자')); h.scrollIntoView({block:'start'}); window.scrollBy(0,-20); }""")
                pg.wait_for_timeout(200)
                pg.screenshot(path=str(OUT / "m390-guide-2027-block.png"))
            ctx.close()
        b.close()
    srv.shutdown()
    check("콘솔·페이지 오류 0건", len(errs) == 0, errs[:3])
    passed = sum(1 for r in results if r["ok"])
    summary = {"total": len(results), "passed": passed, "failed": len(results) - passed,
               "console_errors": errs, "checks": results}
    (OUT / "report.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n{passed}/{len(results)} 통과")
    raise SystemExit(0 if passed == len(results) else 1)


if __name__ == "__main__":
    main()
