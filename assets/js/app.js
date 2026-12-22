(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  /* ---------- 2026년 기준값 ----------
     요율·금액은 해마다 바뀝니다. 고칠 때는 index.html 가이드의 표와 기준 시점도 함께 고치세요.
     아래 보험료율을 바꾸면 salaryFigures()의 floor10Ratio() 분자·분모도 같은 값으로 고치세요. */
  var RATE = {
    pension: 0.0475,          // 국민연금 근로자 부담 (총 9.5%)
    pensionMin: 410000,       // 기준소득월액 하한 (2026.7~2027.6)
    pensionMax: 6590000,      // 기준소득월액 상한
    health: 0.03595,          // 건강보험 근로자 부담 (총 7.19%)
    ltcOfHealth: 0.1314,      // 장기요양 = 건강보험료의 13.14%
    employ: 0.009,            // 고용보험(실업급여) 근로자 부담
    mealExempt: 200000,       // 비과세 식대 월 한도
    basicDeduction: 1500000,  // 기본공제 1명
    earnedDeductionMax: 20000000, // 근로소득공제 한도 (소득세법 제47조)
    standardCredit: 130000,   // 표준세액공제 (산출세액에서 차감하는 세액공제)
    unempMax: 68100,          // 2026.1.1 이후 이직자 1일 상한
    unempMin: 66048,          // 최저임금 10,320원 x 8시간 x 80%
    unempBaseMax: 113500,     // 기초일액 상한
    monthHours: 209           // 주 40시간제 월 소정근로시간
  };

  var BRACKETS = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];

  var UNEMP_DAYS = {
    under: [120, 150, 180, 210, 240],
    over: [120, 180, 210, 240, 270]
  };

  var DEFAULTS = {
    's-pay': '50,000,000',
    's-meal': '200,000',
    's-dep': '1',
    's-child': '0',
    'v-start': '2022-01-01',
    'v-end': '2026-12-31',
    'v-days': '1825',
    'v-pay': '4,000,000',
    'v-bonus': '',
    'v-leave': '',
    'a-wage': '3,000,000',
    'a-hours': '8',
    'a-days': '5',
    'u-pay': '3,000,000',
    'l-amount': '300,000,000',
    'l-rate': '4.5',
    'l-term': '30'
  };

  var DEFAULTS_RADIO = {
    's-unit': 'annual',
    'v-mode': 'date',
    'v-payunit': 'month',
    'u-age': 'under',
    'l-unit': 'year',
    'l-method': 'ep'
  };

  var DEFAULTS_SELECT = { 'u-band': '3' };

  function num(el) {
    if (!el) return 0;
    var raw = String(el.value || '').replace(/[^0-9.\-]/g, '');
    var n = parseFloat(raw);
    return isFinite(n) ? n : 0;
  }

  function int(el) {
    return Math.max(0, Math.floor(num(el)));
  }

  function fmt(n) {
    return Math.round(Math.abs(n)).toLocaleString('ko-KR');
  }

  function won(n) {
    return (n < 0 ? '−' : '') + fmt(n) + '원';
  }

  function rate(n) {
    return (Math.round(n * 10) / 10).toFixed(1) + '%';
  }

  function setText(sel, text) {
    var el = $(sel);
    if (el) el.textContent = text;
  }

  function setRow(sel, n) {
    var el = $(sel);
    if (!el) return;
    el.textContent = n === 0 ? '0원' : won(n);
  }

  function floor10(x) {
    // 10원 미만 절사. 1e-9는 3,500,000 × 0.009 = 31499.999… 같은 부동소수점 오차만 흡수한다.
    return Math.floor(x / 10 + 1e-9) * 10;
  }

  function floor10Ratio(base, num, den) {
    // 요율을 정수 분수(num/den)로 곱한 뒤 10원 미만 절사 — 부동소수점 절사 오차 제거
    // (예: 3,500,000 × 0.9% = 31,500원, 3,500,000 × 4.75% = 166,250원)
    return Math.floor(base * num / (den * 10) + 1e-9) * 10;
  }

  function round0(x) {
    return Math.round(x);
  }

  function checked(name) {
    var el = $('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  /* ---------- 화면 표시 도우미 (비율 막대·비교표) ---------- */

  function setBar(sel, pct) {
    var el = $(sel);
    if (!el) return;
    var w = isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
    el.style.width = w + '%';
  }

  function bandRows(sel, rows) {
    var el = $(sel);
    if (!el) return;
    el.innerHTML = rows.map(function (r) {
      return '<div class="band-r' + (r.cur ? ' cur' : '') + '">' +
        '<span class="a">' + r.a + '</span>' +
        '<span class="b">' + r.b + '</span>' +
        '<span class="c">' + r.c + '</span></div>';
    }).join('');
  }

  function pctOf(part, whole) {
    return whole > 0 ? part / whole * 100 : 0;
  }

  /* ---------- 입력 처리 ---------- */

  function attachMoneyFormat(el) {
    el.addEventListener('input', function () {
      var raw = el.value;
      var caret = el.selectionStart === null ? raw.length : el.selectionStart;
      var digitsBefore = raw.slice(0, caret).replace(/\D/g, '').length;
      var digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
      if (digits.length > 12) digits = digits.slice(0, 12);
      var out = digits ? Number(digits).toLocaleString('ko-KR') : '';
      el.value = out;

      var pos = out.length;
      if (digitsBefore === 0) {
        pos = 0;
      } else {
        var seen = 0;
        for (var i = 0; i < out.length; i++) {
          if (out.charAt(i) >= '0' && out.charAt(i) <= '9') {
            seen++;
            if (seen === digitsBefore) { pos = i + 1; break; }
          }
        }
      }
      try { el.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
    });
  }

  function attachDecimalFilter(el) {
    el.addEventListener('input', function () {
      var cleaned = el.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
      if (cleaned.length > 7) cleaned = cleaned.slice(0, 7);
      if (cleaned !== el.value) el.value = cleaned;
    });
  }

  function attachPercentFilter(el) {
    el.addEventListener('input', function () {
      var cleaned = el.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
      if (cleaned.length > 6) cleaned = cleaned.slice(0, 6);
      if (cleaned !== el.value) el.value = cleaned;
    });
  }

  function attachCountFilter(el) {
    el.addEventListener('input', function () {
      var digits = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
      if (digits.length > 5) digits = digits.slice(0, 5);
      if (digits !== el.value) el.value = digits;
    });
  }

  /* ---------- 탭 ---------- */

  var tabButtons = $$('.tab');
  var panels = $$('.tab-panel');

  function selectTab(name, updateHash) {
    if (!panels.length) return;
    var found = false;
    panels.forEach(function (p) {
      var on = p.id === 'panel-' + name;
      if (on) found = true;
      p.hidden = !on;
    });
    if (!found) return;
    tabButtons.forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    $$('[data-goto-tab]').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-goto-tab') === name);
    });
    if (updateHash !== false && window.history && window.history.replaceState) {
      window.history.replaceState(null, '', '#' + name);
    }
  }

  tabButtons.forEach(function (btn, idx) {
    btn.addEventListener('click', function () {
      selectTab(btn.getAttribute('data-tab'));
    });
    btn.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabButtons.length;
      if (e.key === 'ArrowLeft') next = (idx - 1 + tabButtons.length) % tabButtons.length;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = tabButtons.length - 1;
      if (next !== null) {
        e.preventDefault();
        tabButtons[next].focus();
        selectTab(tabButtons[next].getAttribute('data-tab'));
      }
    });
  });

  /* ---------- 칩 버튼 ---------- */

  $$('.chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var target = $('#' + chip.getAttribute('data-for'));
      if (!target) return;
      if (chip.hasAttribute('data-add')) {
        var base = num(target);
        var next = Math.max(0, base + Number(chip.getAttribute('data-add')));
        target.value = next ? next.toLocaleString('ko-KR') : '';
      } else if (chip.hasAttribute('data-set')) {
        var value = chip.getAttribute('data-set');
        var digits = value.replace(/\D/g, '');
        if (target.id === 's-pay') {
          var annual = $('input[name="s-unit"][value="annual"]');
          if (annual && !annual.checked) {
            annual.checked = true;
            syncUnitLabel();
          }
        }
        target.value = digits.length > 4 ? Number(digits).toLocaleString('ko-KR') : value;
      }
      target.dispatchEvent(new Event('input', { bubbles: true }));
      recalc();
      target.focus();
    });
  });

  /* ---------- 초기화 ---------- */

  $$('[data-reset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      Object.keys(DEFAULTS).forEach(function (id) {
        var el = $('#' + id);
        if (el) el.value = DEFAULTS[id];
      });
      Object.keys(DEFAULTS_RADIO).forEach(function (name) {
        var el = $('input[name="' + name + '"][value="' + DEFAULTS_RADIO[name] + '"]');
        if (el) el.checked = true;
      });
      Object.keys(DEFAULTS_SELECT).forEach(function (id) {
        var el = $('#' + id);
        if (el) el.value = DEFAULTS_SELECT[id];
      });
      syncUnitLabel();
      syncVPayUnit();
      syncVMode();
      syncTermUnit();
      recalc();
    });
  });

  /* ---------- 연봉/월급 단위 ---------- */

  function syncUnitLabel() {
    var unit = checked('s-unit');
    var label = $('#s-pay-label');
    if (label) label.textContent = unit === 'monthly' ? '월급' : '연봉';
    setText('#s-pay-unit', unit === 'monthly' ? '원 / 월' : '원 / 년');
    var pay = $('#s-pay');
    if (!pay) return;
    pay.setAttribute('aria-label', unit === 'monthly' ? '월급' : '연봉');
  }

  $$('input[name="s-unit"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      var pay = $('#s-pay');
      if (pay) {
        var current = num(pay);
        if (current > 0) {
          var converted = radio.value === 'monthly'
            ? round0(current / 12)
            : Math.round(current * 12 / 1000) * 1000;
          pay.value = converted.toLocaleString('ko-KR');
        }
      }
      syncUnitLabel();
      recalc();
    });
  });

  /* ---------- 대출 기간 단위 ---------- */

  function syncTermUnit() {
    var unit = checked('l-unit');
    setText('#l-term-unit', unit === 'month' ? '개월' : '년');
  }

  $$('input[name="l-unit"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      var term = $('#l-term');
      if (term) {
        var current = num(term);
        if (current > 0) {
          var converted = radio.value === 'month' ? round0(current * 12) : Math.max(1, round0(current / 12));
          term.value = String(converted);
        }
      }
      syncTermUnit();
      recalc();
    });
  });

  /* ---------- 퇴직금: 입력 단위·기간 방식 ---------- */

  function syncVPayUnit() {
    var unit = checked('v-payunit');
    var label = $('#v-pay-label');
    var u = $('#v-pay-unit');
    var pay = $('#v-pay');
    if (label) label.textContent = unit === 'total' ? '최근 3개월 세전 급여 합계' : '월급 (세전)';
    if (u) u.textContent = unit === 'total' ? '원 / 3개월' : '원 / 월';
    if (pay) pay.setAttribute('aria-label', unit === 'total' ? '최근 3개월 세전 급여 합계' : '월급');
  }

  function syncVMode() {
    var mode = checked('v-mode');
    var dateFields = $('#v-date-fields');
    var daysFields = $('#v-days-fields');
    if (dateFields) dateFields.hidden = mode !== 'date';
    if (daysFields) daysFields.hidden = mode !== 'days';
  }

  $$('input[name="v-payunit"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      var pay = $('#v-pay');
      if (pay) {
        var current = num(pay);
        if (current > 0) {
          var converted = radio.value === 'total' ? round0(current * 3) : round0(current / 3);
          pay.value = converted.toLocaleString('ko-KR');
        }
      }
      syncVPayUnit();
      recalc();
    });
  });

  $$('input[name="v-mode"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      if (radio.checked && radio.value === 'days') {
        var s = parseYmd($('#v-start'));
        var e = parseYmd($('#v-end'));
        var daysEl = $('#v-days');
        if (daysEl && s && e && e > s) {
          daysEl.value = String(Math.round((e - s) / 86400000));
        }
      }
      syncVMode();
      recalc();
    });
  });

  /* ---------- 소득세 (연말정산 구조 근사) ---------- */

  // 소득세법 제47조 현행 근로소득공제 (한도 2,000만 원)
  function earnedDeduction(gross) {
    var d;
    if (gross <= 5000000) d = gross * 0.7;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.min(d, RATE.earnedDeductionMax);
  }

  function incomeTax(base) {
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) return base * BRACKETS[i][1] - BRACKETS[i][2];
    }
    return 0;
  }

  function earnedTaxCredit(calculated, gross) {
    var raw = calculated <= 1300000 ? calculated * 0.55 : 715000 + (calculated - 1300000) * 0.3;
    var cap;
    if (gross <= 33000000) cap = 740000;
    else if (gross <= 70000000) cap = Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    else if (gross <= 120000000) cap = Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    else cap = Math.max(200000, 500000 - (gross - 120000000) * 0.5);
    return Math.min(raw, cap);
  }

  function childCredit(children) {
    if (children <= 0) return 0;
    if (children === 1) return 250000;
    if (children === 2) return 550000;
    return 550000 + (children - 2) * 400000;
  }

  function salaryFigures(annual, meal, dependents, children) {
    var monthlyGross = annual / 12;
    var mealExempt = Math.min(Math.max(meal, 0), RATE.mealExempt);
    var taxable = monthlyGross - mealExempt;

    var pensionBase = Math.min(Math.max(taxable, RATE.pensionMin), RATE.pensionMax);
    // 요율: 국민연금 4.75% = 475/10000, 건강보험 3.595% = 3595/100000,
    //       장기요양 = 건강보험료의 13.14% = 1314/10000, 고용보험 0.9% = 9/1000
    var pension = floor10Ratio(pensionBase, 475, 10000);
    var health = floor10Ratio(taxable, 3595, 100000);
    var ltc = floor10Ratio(health, 1314, 10000);
    var employ = floor10Ratio(taxable, 9, 1000);

    var gross = taxable * 12;
    var earned = Math.max(0, gross - earnedDeduction(gross));
    // 소득공제: 기본공제 + 연금보험료 공제 + 건강보험료(장기요양 포함)·고용보험료 공제
    var base = Math.max(0, earned - RATE.basicDeduction * dependents
      - (pension + health + ltc + employ) * 12);
    base = Math.floor(base + 1e-9);
    var calculated = incomeTax(base);
    var credit = earnedTaxCredit(calculated, gross);
    // 세액공제: 근로소득세액공제 + 표준세액공제 13만 원 + 자녀세액공제 (결정세액 최소 0원)
    var finalTax = Math.max(0, calculated - credit - RATE.standardCredit - childCredit(children));

    var tax = floor10(finalTax / 12);
    var local = floor10(tax / 10);
    var deductions = pension + health + ltc + employ + tax + local;
    var net = round0(monthlyGross) - deductions;

    return {
      monthlyGross: round0(monthlyGross),
      pension: pension,
      health: health,
      ltc: ltc,
      employ: employ,
      tax: tax,
      local: local,
      deductions: deductions,
      net: net,
      effective: monthlyGross > 0 ? deductions / monthlyGross * 100 : 0
    };
  }

  /* ---------- 계산: 연봉 실수령액 ---------- */

  function calcSalary() {
    var amount = num($('#s-pay'));
    var unit = checked('s-unit');
    var meal = num($('#s-meal'));
    var dependents = Math.max(1, int($('#s-dep')));
    var children = int($('#s-child'));
    var annual = unit === 'monthly' ? amount * 12 : amount;

    var f = salaryFigures(annual, meal, dependents, children);
    var empty = amount <= 0;

    setText('#s-net', empty ? '—' : fmt(f.net));
    var box = $('.result-main[data-result="salary"]');
    if (box) box.classList.toggle('is-empty', empty);

    setRow('#s-row-gross', f.monthlyGross);
    setRow('#s-row-pension', -f.pension);
    setRow('#s-row-health', -f.health);
    setRow('#s-row-ltc', -f.ltc);
    setRow('#s-row-employ', -f.employ);
    setRow('#s-row-tax', -f.tax);
    setRow('#s-row-local', -f.local);
    setRow('#s-row-total', f.deductions);

    setText('#s-sub', empty ? '연봉을 입력하면 실수령액이 계산됩니다.'
      : '세전 월급 ' + fmt(f.monthlyGross) + '원에서 4대보험·세금 ' + fmt(f.deductions) + '원을 뺀 금액');
    setText('#s-effective', empty ? '—' : rate(f.effective));
    setText('#s-annual-net', empty ? '—' : won(f.net * 12));

    var msg;
    if (empty) {
      msg = '연봉이나 월급을 입력하면 바로 계산됩니다.';
    } else {
      var up = salaryFigures(annual + 1000000, meal, dependents, children);
      var delta = up.net - f.net;
      msg = '연봉을 100만 원 올리면 실수령액은 한 달에 약 <strong>' + fmt(delta) + '원</strong> 늘어납니다. ' +
        '4대보험료와 세금도 함께 늘어서, 인상분의 ' + rate(delta / (1000000 / 12) * 100) + '만 손에 남습니다.';
    }
    var insight = $('#s-insight');
    if (insight) insight.innerHTML = msg;

    /* 비율 막대: 실수령 / 4대보험 / 소득세 */
    var gross = f.monthlyGross;
    var ins = f.pension + f.health + f.ltc + f.employ;
    var taxTotal = f.tax + f.local;
    var pn = pctOf(f.net, gross);
    var pi = pctOf(ins, gross);
    var pt = pctOf(taxTotal, gross);
    setBar('#s-seg-net', pn);
    setBar('#s-seg-ins', pi);
    setBar('#s-seg-tax', pt);
    setText('#s-lg-net', empty ? '—' : fmt(f.net));
    setText('#s-pc-net', empty ? '' : rate(pn));
    setText('#s-lg-ins', empty ? '—' : fmt(ins));
    setText('#s-pc-ins', empty ? '' : rate(pi));
    setText('#s-lg-tax', empty ? '—' : fmt(taxTotal));
    setText('#s-pc-tax', empty ? '' : rate(pt));

    /* 같은 조건, 다른 연봉 */
    bandRows('#s-band-rows', [36000000, 50000000, 70000000, 100000000].map(function (a) {
      var g = salaryFigures(a, meal, dependents, children);
      return {
        a: '연봉 ' + fmt(a / 10000) + '만',
        b: fmt(g.net) + '원',
        c: rate(g.effective),
        cur: Math.abs(a - annual) < 1
      };
    }));
  }

  /* ---------- 계산: 퇴직금 (2026년 근로기준법·소득세법) ---------- */

  var DAY_MS = 86400000;

  function parseYmd(el) {
    var v = el ? String(el.value || '') : '';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (isNaN(d.getTime())) return null;
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return d;
  }

  function ymdLabel(d) {
    return (d.getUTCMonth() + 1) + '. ' + d.getUTCDate() + '.';
  }

  function threeMonthPeriod(end) {
    var y = end.getUTCFullYear(), m = end.getUTCMonth(), d = end.getUTCDate();
    var last = new Date(Date.UTC(y, m, d - 1));
    var sm = m - 3, sy = y;
    if (sm < 0) { sm += 12; sy -= 1; }
    var dim = new Date(Date.UTC(sy, sm + 1, 0)).getUTCDate();
    var start = new Date(Date.UTC(sy, sm, Math.min(d, dim)));
    var days = Math.round((last - start) / DAY_MS) + 1;
    return { start: start, end: last, days: days };
  }

  function yearsCeil(start, end) {
    function anniv(yy) {
      var fy = start.getUTCFullYear() + yy;
      var dim = new Date(Date.UTC(fy, start.getUTCMonth() + 1, 0)).getUTCDate();
      return new Date(Date.UTC(fy, start.getUTCMonth(), Math.min(start.getUTCDate(), dim)));
    }
    var y = end.getUTCFullYear() - start.getUTCFullYear();
    if (anniv(y).getTime() > end.getTime()) y -= 1;
    return anniv(y).getTime() === end.getTime() ? y : y + 1;
  }

  function yearDeduction(y) {
    if (y <= 5) return 1000000 * y;
    if (y <= 10) return 5000000 + 2000000 * (y - 5);
    if (y <= 20) return 15000000 + 2500000 * (y - 10);
    return 40000000 + 3000000 * (y - 20);
  }

  function convDeduction(conv) {
    if (conv <= 8000000) return conv;
    if (conv <= 70000000) return 8000000 + (conv - 8000000) * 0.6;
    if (conv <= 100000000) return 45200000 + (conv - 70000000) * 0.55;
    if (conv <= 300000000) return 61700000 + (conv - 100000000) * 0.45;
    return 151700000 + (conv - 300000000) * 0.35;
  }

  function convBandLabel(conv) {
    if (conv <= 8000000) return '100% 구간';
    if (conv <= 70000000) return '60% 구간';
    if (conv <= 100000000) return '55% 구간';
    if (conv <= 300000000) return '45% 구간';
    return '35% 구간';
  }

  function bracketRateOf(base) {
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i][0]) return BRACKETS[i][1];
    }
    return 0.45;
  }

  function severanceTax(pay, years) {
    if (pay <= 0 || years <= 0) {
      return { years: 0, yearDed: 0, conv: 0, convDed: 0, taxBase: 0, rate: 0, tax: 0, local: 0, total: 0 };
    }
    var yd = Math.min(yearDeduction(years), pay);
    var conv = Math.max(0, (pay - yd) * 12 / years);
    var cd = Math.min(convDeduction(conv), conv);
    var base = Math.max(0, conv - cd);
    var calc = base > 0 ? Math.max(0, incomeTax(base)) : 0;
    var tax = base > 0 ? Math.floor(calc * years / 12) : 0;
    var local = Math.floor(tax * 0.1);
    return { years: years, yearDed: yd, conv: conv, convDed: cd, taxBase: base,
      rate: base > 0 ? bracketRateOf(base) : 0, tax: tax, local: local, total: tax + local };
  }

  function calcSeverance() {
    var mode = checked('v-mode');
    var serviceDays = 0;
    var start = null, end = null, period = null;
    var valid = false;

    if (mode === 'days') {
      serviceDays = int($('#v-days'));
      valid = serviceDays > 0;
    } else {
      start = parseYmd($('#v-start'));
      end = parseYmd($('#v-end'));
      if (start && end && end > start) {
        serviceDays = Math.round((end - start) / DAY_MS);
        period = threeMonthPeriod(end);
        valid = true;
      }
    }

    var payInput = num($('#v-pay'));
    var unit = checked('v-payunit');
    var pay3m = unit === 'total' ? payInput : payInput * 3;
    var bonus = num($('#v-bonus'));
    var leavePay = num($('#v-leave'));
    var bonus3 = bonus * 3 / 12;
    var leave3 = leavePay * 3 / 12;

    var days3m = period ? period.days : 91;
    var avgDaily = days3m > 0 ? (pay3m + bonus3 + leave3) / days3m : 0;
    var yearsExact = serviceDays / 365;
    var eligible = valid && serviceDays >= 365;
    var taxYears = 0;
    if (eligible) taxYears = mode === 'days' ? Math.ceil(serviceDays / 365 - 1e-9) : yearsCeil(start, end);
    var sev = (eligible && payInput > 0) ? round0(avgDaily * 30 * yearsExact) : 0;
    var t = severanceTax(sev, taxYears);
    var active = eligible && payInput > 0 && sev > 0;
    var empty = !active;

    setText('#v-total', empty ? '—' : fmt(sev));
    var box = $('.result-main[data-result="severance"]');
    if (box) box.classList.toggle('is-empty', empty);

    var warn = $('#v-warn');
    if (warn) warn.hidden = !(valid && !eligible);

    var tenure = $('#v-tenure');
    if (tenure) {
      if (!valid) {
        tenure.textContent = mode === 'days' ? '재직일수를 입력하면 퇴직금이 계산됩니다.'
          : '입사일과 퇴사일을 넣으면 재직일수와 최근 3개월 일수를 계산합니다.';
      } else if (mode === 'days') {
        tenure.textContent = '재직 ' + fmt(serviceDays) + '일 · 근속연수 ' + taxYears + '년 · 최근 3개월 총일수는 기본 91일로 계산합니다.';
      } else {
        tenure.textContent = '재직 ' + fmt(serviceDays) + '일 · 근속연수 ' + taxYears + '년 · 최근 3개월 ' +
          ymdLabel(period.start) + ' ~ ' + ymdLabel(period.end) + ' (' + period.days + '일)';
      }
    }

    var yearsText = String(Math.round(yearsExact * 100) / 100);
    var sub;
    if (!valid) sub = mode === 'days' ? '재직일수를 입력하면 계산됩니다.' : '입사일과 퇴사일을 확인해 주세요.';
    else if (!eligible) sub = '재직 ' + fmt(serviceDays) + '일 — 1년(365일) 미만은 법정 퇴직금이 없습니다.';
    else if (payInput <= 0) sub = '월급(또는 3개월 급여 합계)을 입력하면 계산됩니다.';
    else sub = '1일 평균임금 ' + fmt(avgDaily) + '원 × 30일 × ' + yearsText + '년';
    setText('#v-sub', sub);

    setText('#v-net', empty ? '—' : won(sev - t.total));
    setText('#v-net-sub', empty ? '퇴직소득세 계산 전'
      : (t.total > 0 ? '퇴직소득세·지방소득세 ' + fmt(t.total) + '원' : '퇴직소득세 0원'));
    setText('#v-irp', empty ? '—' : won(sev));
    setText('#v-irp-sub', empty ? 'IRP로 옮기면 과세 이연' : '당장 내는 세금 0원 · 연금 수령 시 30~50% 감면');

    setText('#v-row-payr', unit === 'total' ? '3개월' : '월급×3');
    setRow('#v-row-pay3', pay3m);
    setRow('#v-row-bonus', bonus3);
    setRow('#v-row-leave', leave3);
    setText('#v-row-days3', '÷ ' + days3m + '일');

    if (empty) {
      ['#v-row-avg', '#v-row-service', '#v-row-years', '#v-row-total', '#v-row-yrded', '#v-row-conv',
        '#v-row-convded', '#v-row-taxbase', '#v-row-tax', '#v-row-local', '#v-row-net'].forEach(function (s) { setText(s, '—'); });
      setText('#v-row-totalr', '—');
      setText('#v-row-yrdedr', '근속연수');
      setText('#v-row-convdedr', '구간');
      setText('#v-row-taxrate', '세율');
    } else {
      setRow('#v-row-avg', avgDaily);
      setText('#v-row-service', fmt(serviceDays) + '일');
      setText('#v-row-years', taxYears + '년');
      setRow('#v-row-total', sev);
      setText('#v-row-totalr', '× 30 × ' + yearsText);
      setRow('#v-row-yrded', -t.yearDed);
      setText('#v-row-yrdedr', '근속 ' + taxYears + '년');
      setRow('#v-row-conv', t.conv);
      setRow('#v-row-convded', -t.convDed);
      setText('#v-row-convdedr', convBandLabel(t.conv));
      setRow('#v-row-taxbase', t.taxBase);
      setRow('#v-row-tax', -t.tax);
      setText('#v-row-taxrate', t.rate > 0 ? Math.round(t.rate * 100) + '%' : '0%');
      setRow('#v-row-local', -t.local);
      setRow('#v-row-net', sev - t.total);
    }

    var msg;
    if (!valid) {
      msg = '입사일과 퇴사일(또는 재직일수)을 확인하면 세전 퇴직금과 퇴직소득세가 계산됩니다.';
    } else if (!eligible) {
      msg = '재직 기간이 1년(365일) 미만이면 법정 퇴직금이 발생하지 않습니다. 근로자퇴직급여 보장법은 1년 이상 계속근로하고 주 15시간 이상 일한 근로자에게 퇴직금을 지급하도록 정하고 있습니다.';
    } else if (empty) {
      msg = '월급(또는 최근 3개월 급여 합계)을 입력하면 세전 퇴직금과 퇴직소득세가 계산됩니다.';
    } else if (t.total <= 0) {
      msg = '세전 퇴직금 <strong>' + fmt(sev) + '원</strong>은 근속연수공제·환산급여공제 안에 들어 퇴직소득세가 <strong>0원</strong>입니다. 일시금으로 받아도 IRP로 이체해도 실수령액이 같습니다.';
    } else {
      msg = '일시금으로 받으면 퇴직소득세·지방소득세 <strong>' + fmt(t.total) + '원</strong>을 뗀 <strong>' + fmt(sev - t.total) + '원</strong>이 실수령액입니다. IRP로 이체하면 당장 내는 세금은 <strong>0원</strong>이고, 55세 이후 연금으로 나눠 받을 때는 퇴직소득세의 50~70%만 냅니다(수령연차에 따라 30~50% 감면).';
    }
    var insight = $('#v-insight');
    if (insight) insight.innerHTML = msg;

    var roundedYears = Math.round(yearsExact);
    bandRows('#v-band-rows', [1, 3, 5, 10].map(function (y) {
      return {
        a: '근속 ' + y + '년',
        b: (valid && payInput > 0) ? fmt(avgDaily * 30 * y) + '원' : '—',
        c: y + '년',
        cur: eligible && payInput > 0 && roundedYears === y
      };
    }));
  }

  /* ---------- 계산: 연차수당 ---------- */

  function calcAnnual() {
    var wage = num($('#a-wage'));
    var hours = num($('#a-hours')) || 8;
    var days = num($('#a-days'));

    var hourly = wage / RATE.monthHours;
    var daily = hourly * hours;
    var pay = daily * days;

    setText('#a-pay', wage > 0 ? fmt(pay) : '—');
    var box = $('.result-main[data-result="annual"]');
    if (box) box.classList.toggle('is-empty', wage <= 0);

    setRow('#a-row-wage', wage);
    setText('#a-row-hours', RATE.monthHours + '시간');
    setRow('#a-row-hourly', hourly);
    setRow('#a-row-daily', daily);
    setText('#a-row-days', days + '일');
    setRow('#a-row-total', pay);

    setText('#a-sub', wage > 0 ? '1일 통상임금 ' + fmt(daily) + '원 × ' + days + '일'
      : '통상임금을 입력하면 계산됩니다.');
    setText('#a-daily', wage > 0 ? won(daily) : '—');
    setText('#a-hourly', wage > 0 ? won(hourly) : '—');

    var msg;
    if (wage <= 0) {
      msg = '통상임금을 입력하면 1일 통상임금과 연차수당이 계산됩니다.';
    } else {
      var increase = (wage + 100000) / RATE.monthHours * hours;
      msg = '연차를 하루 더 남기면 <strong>' + fmt(daily) + '원</strong>을 받습니다. ' +
        '통상임금이 10만 원 오르면 1일 통상임금은 ' + fmt(increase - daily) + '원 늘어납니다.';
    }
    var insight = $('#a-insight');
    if (insight) insight.innerHTML = msg;

    setText('#a-row-calcd', '× ' + hours + 'h');

    /* 비율 막대: 월 통상임금 대비 연차수당 */
    var pp = wage > 0 ? Math.min(100, pctOf(pay, wage)) : 0;
    setBar('#a-seg-pay', pp);
    setBar('#a-seg-rest', 100 - pp);
    setText('#a-lg-pay', wage > 0 ? fmt(pay) : '—');
    setText('#a-pc-pay', wage > 0 ? rate(pp) : '');
    setText('#a-lg-wage', wage > 0 ? fmt(wage) : '—');
    setText('#a-pc-wage', wage > 0 ? '100%' : '');

    /* 잔여 연차별 비교 */
    bandRows('#a-band-rows', [3, 5, 10, 15].map(function (d) {
      return {
        a: '남은 ' + d + '일',
        b: fmt(daily * d) + '원',
        c: '× ' + d,
        cur: Math.abs(d - days) < 0.001
      };
    }));
  }

  /* ---------- 계산: 실업급여 ---------- */

  function calcUnemployment() {
    var avg = num($('#u-pay'));
    var over = checked('u-age') === 'over';
    var band = parseInt($('#u-band') ? $('#u-band').value : '3', 10) || 3;

    var baseDay = avg * 3 / 91.25;
    var raw = baseDay * 0.6;
    var daily, applied;
    if (raw >= RATE.unempMax) { daily = RATE.unempMax; applied = '상한 적용'; }
    else if (raw <= RATE.unempMin) { daily = RATE.unempMin; applied = '하한 적용'; }
    else { daily = Math.floor(raw); applied = '60% 적용'; }

    var days = UNEMP_DAYS[over ? 'over' : 'under'][band - 1];
    var total = daily * days;
    var empty = avg <= 0;

    setText('#u-total', empty ? '—' : fmt(total));
    var box = $('.result-main[data-result="unemployment"]');
    if (box) box.classList.toggle('is-empty', empty);

    setRow('#u-row-wage', avg);
    setRow('#u-row-base', baseDay);
    setRow('#u-row-raw', raw);
    setText('#u-row-apply', applied);
    setRow('#u-row-daily', daily);
    setText('#u-row-days', days + '일');
    setRow('#u-row-total', total);

    setText('#u-sub', empty ? '퇴직 전 3개월 평균 월급을 입력하면 계산됩니다.'
      : '1일 ' + fmt(daily) + '원 × ' + days + '일');
    setText('#u-daily', won(daily));
    setText('#u-days', days + '일');

    var minMonth = RATE.unempMin * 91.25 / 3 / 0.6;
    var maxMonth = RATE.unempBaseMax * 91.25 / 3;
    var msg;
    if (empty) {
      msg = '퇴직 전 3개월 평균 월급을 입력하면 예상 수령액이 계산됩니다.';
    } else if (daily === RATE.unempMin) {
      msg = '이 조건에서는 최소 금액인 <strong>' + fmt(RATE.unempMin) + '원</strong>이 적용됩니다. ' +
        '월급이 ' + fmt(Math.ceil(minMonth / 1000) * 1000) + '원을 넘으면 월급의 60%가 이보다 커집니다.';
    } else if (daily === RATE.unempMax) {
      msg = '이 조건에서는 최대 금액인 <strong>' + fmt(RATE.unempMax) + '원</strong>이 적용됩니다. ' +
        '월급이 ' + fmt(Math.floor(maxMonth / 1000) * 1000) + '원을 넘으면 더 올라가도 1일 구직급여는 같습니다.';
    } else {
      msg = '월급의 60%인 <strong>' + fmt(daily) + '원</strong>이 그대로 적용됩니다. ' +
        '이 구간은 월급 ' + fmt(Math.ceil(minMonth / 1000) * 1000) + '~' + fmt(Math.floor(maxMonth / 1000) * 1000) + '원 사이입니다.';
    }
    var insight = $('#u-insight');
    if (insight) insight.innerHTML = msg;

    /* 가입기간별 비교 */
    var labels = ['1년 미만', '1년 ~ 3년', '3년 ~ 5년', '5년 ~ 10년', '10년 이상'];
    var daysList = UNEMP_DAYS[over ? 'over' : 'under'];
    bandRows('#u-band-rows', labels.map(function (label, i) {
      var d = daysList[i];
      return {
        a: label,
        b: fmt(daily * d) + '원',
        c: d + '일',
        cur: (i + 1) === band
      };
    }));
  }

  /* ---------- 계산: 대출이자 ---------- */

  function loanFigures(principal, annualRate, months, method) {
    var r = annualRate / 100 / 12;
    var n = months;
    if (n <= 0) return null;

    if (method === 'principal') {
      var principalPart = principal / n;
      var firstInterest = principal * r;
      var interest = principal * r * (n + 1) / 2;
      return {
        first: principalPart + firstInterest,
        firstPrincipal: principalPart,
        firstInterest: firstInterest,
        total: principal + interest,
        interest: interest,
        avg: (principal + interest) / n
      };
    }
    if (method === 'bullet') {
      var monthlyInterest = principal * r;
      var bulletInterest = monthlyInterest * n;
      return {
        first: monthlyInterest,
        firstPrincipal: 0,
        firstInterest: monthlyInterest,
        total: principal + bulletInterest,
        interest: bulletInterest,
        avg: (principal + bulletInterest) / n
      };
    }
    var m = r === 0 ? principal / n : principal * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
    var firstInt = principal * r;
    var totalPay = m * n;
    return {
      first: m,
      firstPrincipal: m - firstInt,
      firstInterest: firstInt,
      total: totalPay,
      interest: totalPay - principal,
      avg: totalPay / n
    };
  }

  function calcLoan() {
    var principal = num($('#l-amount'));
    var annualRate = num($('#l-rate'));
    var term = num($('#l-term'));
    var months = checked('l-unit') === 'month' ? Math.round(term) : Math.round(term * 12);
    var method = checked('l-method');

    var f = loanFigures(principal, annualRate, months, method);
    var empty = principal <= 0 || months <= 0;

    setText('#l-first', empty || !f ? '—' : fmt(f.first));
    var box = $('.result-main[data-result="loan"]');
    if (box) box.classList.toggle('is-empty', empty || !f);

    setRow('#l-row-amount', principal);
    setRow('#l-row-principal', f ? f.firstPrincipal : 0);
    setRow('#l-row-interest', f ? f.firstInterest : 0);
    setRow('#l-row-total-interest', f ? f.interest : 0);
    setRow('#l-row-total', f ? f.total : 0);

    setText('#l-sub', empty || !f ? '대출금액과 기간을 입력하면 계산됩니다.'
      : '월 평균 납입액 ' + fmt(f.avg) + '원 · 총 ' + months + '회');
    setText('#l-avg', f ? won(f.avg) : '—');
    setText('#l-interest', f ? fmt(f.interest) : '—');

    var msg;
    if (empty || !f) {
      msg = '대출금액과 기간을 입력하면 첫 달 납입액과 총이자가 계산됩니다.';
    } else {
      var others = ['ep', 'principal', 'bullet'].filter(function (m) { return m !== method; });
      var alt = loanFigures(principal, annualRate, months, others[0]);
      var diff = f.interest - alt.interest;
      var names = { ep: '원리금균등', principal: '원금균등', bullet: '만기일시' };
      if (Math.abs(diff) < 1) {
        msg = '비교할 다른 방식이 없습니다.';
      } else if (diff > 0) {
        msg = names[others[0]] + '으로 갚으면 총이자가 <strong>' + fmt(diff) + '원</strong> 적고, 첫 달 납입액은 ' +
          fmt(Math.abs(alt.first - f.first)) + '원 ' + (alt.first > f.first ? '많습니다' : '적습니다') + '.';
      } else {
        msg = names[others[0]] + '보다 총이자가 <strong>' + fmt(-diff) + '원</strong> 적습니다. 대신 첫 달 납입액이 ' +
          fmt(Math.abs(f.first - alt.first)) + '원 ' + (f.first > alt.first ? '많습니다' : '적습니다') + '.';
      }
    }
    var insight = $('#l-insight');
    if (insight) insight.innerHTML = msg;

    setText('#l-row-months', months > 0 ? '총 ' + months + '회 중' : '—');
    setText('#l-row-rate', '월 ' + (Math.round(annualRate / 12 * 1000) / 1000) + '%');

    /* 비율 막대: 총 상환액 중 원금과 이자 */
    var total = principal + (f ? f.interest : 0);
    var pp = pctOf(principal, total);
    setBar('#l-seg-prin', pp);
    setBar('#l-seg-int', 100 - pp);
    setText('#l-lg-prin', fmt(principal));
    setText('#l-pc-prin', empty ? '' : rate(pp));
    setText('#l-pc-int', empty ? '' : rate(100 - pp));

    /* 상환방식별 비교 */
    var METHODS = [['ep', '원리금균등'], ['principal', '원금균등'], ['bullet', '만기일시']];
    bandRows('#l-band-rows', METHODS.map(function (m) {
      var g = loanFigures(principal, annualRate, months, m[0]);
      return {
        a: m[1],
        b: g ? fmt(g.interest) + '원' : '—',
        c: g ? fmt(g.first) + '원' : '—',
        cur: m[0] === method
      };
    }));
  }

  /* ---------- 실행 ---------- */

  var hasSalary = !!$('#s-pay');
  var hasSeverance = !!$('#v-pay');
  var hasAnnual = !!$('#a-wage');
  var hasUnemployment = !!$('#u-pay');
  var hasLoan = !!$('#l-amount');

  function recalc() {
    if (hasSalary) calcSalary();
    if (hasSeverance) calcSeverance();
    if (hasAnnual) calcAnnual();
    if (hasUnemployment) calcUnemployment();
    if (hasLoan) calcLoan();
  }

  $$('input[data-money]').forEach(attachMoneyFormat);
  $$('input[data-percent]').forEach(attachPercentFilter);
  $$('input[data-decimal]').forEach(attachDecimalFilter);
  $$('input[data-count]').forEach(attachCountFilter);

  $$('input[data-money], input[data-percent], input[data-decimal], input[data-count], input[type="radio"], input[type="date"], select').forEach(function (el) {
    el.addEventListener('input', recalc);
    el.addEventListener('change', recalc);
  });

  $$('[data-goto-tab]').forEach(function (el) {
    el.addEventListener('click', function () {
      selectTab(el.getAttribute('data-goto-tab'));
    });
  });

  syncUnitLabel();
  syncVPayUnit();
  syncVMode();
  syncTermUnit();

  var TABS = ['salary', 'severance', 'annual', 'unemployment', 'loan'];

  function tabFromHash() {
    var hash = (window.location.hash || '').replace('#', '');
    return TABS.indexOf(hash) !== -1 ? hash : null;
  }

  var initial = tabFromHash();
  if (initial) {
    selectTab(initial, false);
  } else if (!window.location.hash || window.location.hash === '#') {
    selectTab('salary', true);
  } else {
    // #basis·#guide-salary 같은 탭이 아닌 앵커로 들어온 경우 해시를 덮어쓰지 않는다
    selectTab('salary', false);
  }

  /* ---------- 계산 기준 접기: 앵커로 이동하면 펼쳐서 보여 준다 ---------- */
  var basisDetails = document.querySelector('.basis-details');
  function openBasisIfAnchor(hash) {
    if (!basisDetails || !hash) return null;
    if (hash !== '#basis' && hash.indexOf('#guide-') !== 0) return null;
    basisDetails.open = true;
    return document.querySelector(hash);
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    var target = openBasisIfAnchor(href);
    if (target) {
      e.preventDefault();
      if (window.history && window.history.replaceState) window.history.replaceState(null, '', href);
      target.scrollIntoView();
    }
  });

  var firstBasisTarget = openBasisIfAnchor(window.location.hash);
  if (firstBasisTarget) {
    setTimeout(function () { firstBasisTarget.scrollIntoView(); }, 0);
  }

  window.addEventListener('hashchange', function () {
    var name = tabFromHash();
    if (name) selectTab(name, false);
    var basisTarget = openBasisIfAnchor(window.location.hash);
    if (basisTarget) basisTarget.scrollIntoView();
  });

  recalc();
})();
