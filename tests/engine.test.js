/* LoodaTools · roth-irmaa-optimizer · engine tests
 * Run with:  python3 run_tests_quickjs.py
 * Every expectation here is hand-computed from the published tables, not from
 * the engine's own output.
 */
(function () {
  "use strict";
  var E = (typeof LoodaRoth !== "undefined") ? LoodaRoth : require("../engine.js");
  var tests = [];
  function ok(name, actual, expected, tol) {
    tol = tol === undefined ? 0.005 : tol;
    var pass = (expected === Infinity) ? (actual === Infinity)
      : (typeof expected === "string") ? String(actual) === expected
        : Math.abs(actual - expected) <= tol;
    tests.push({ name: name, pass: !!pass, actual: actual, expected: expected });
  }

  /* ---------------------------------------------------------- 2026 brackets */
  // Single 2026: 10% to 12,400 / 12% to 50,400 / 22% to 105,700 ...
  ok("2026 single tax on 103,900", E.ordinaryTax(2026, "single", 103900), 17570);
  ok("2026 single tax on 12,400", E.ordinaryTax(2026, "single", 12400), 1240);
  ok("2026 single tax on 50,400", E.ordinaryTax(2026, "single", 50400), 1240 + 4560);
  ok("2026 single top slice", E.ordinaryTax(2026, "single", 700000),
    1240 + 4560 + 12166 + 23058 + 17424 + 134531.25 + (700000 - 640600) * 0.37, 0.02);
  // MFJ 2026
  ok("2026 mfj tax on 87,800", E.ordinaryTax(2026, "mfj", 87800), 10040);
  ok("2026 mfj tax on 147,800", E.ordinaryTax(2026, "mfj", 147800), 21940);
  ok("2026 hoh 12% starts at 17,700", E.ordinaryTax(2026, "hoh", 17700), 1770);
  ok("2026 mfs 35% cap at 384,350", E.marginalRate(2026, "mfs", 384350), 0.35);
  ok("2026 mfs 37% above 384,350", E.marginalRate(2026, "mfs", 384351), 0.37);

  /* ---------------------------------------------------------- 2027 brackets */
  ok("2027 mfj tax on 200,000", E.ordinaryTax(2027, "mfj", 200000), 33083);
  ok("2027 single 12% starts at 12,800", E.ordinaryTax(2027, "single", 12800), 1280);
  ok("2027 hoh 22% starts at 69,650", E.ordinaryTax(2027, "hoh", 69650), 1825 + (69650 - 18250) * 0.12);
  ok("2027 single top rate threshold", E.marginalRate(2027, "single", 661375), 0.35);
  ok("2027 single top rate above", E.marginalRate(2027, "single", 661376), 0.37);

  /* ------------------------------------------------------- standard deduction */
  ok("2026 single deduction 16,100", E.deduction(2026, "single", 40, 40, 0).total, 16100);
  ok("2027 mfj deduction 33,200", E.deduction(2027, "mfj", 40, 40, 0).total, 33200);
  ok("2027 hoh deduction 24,925", E.deduction(2027, "hoh", 40, 40, 0).total, 24925);
  // aged add-on: 2026 HOH 66 -> 24,150 + 2,050 (unmarried) then senior deduction below
  ok("2026 hoh 66 base+aged", E.deduction(2026, "hoh", 66, 40, 0).base + E.deduction(2026, "hoh", 66, 40, 0).aged, 24150 + 2050);
  ok("2026 mfj both 65 aged add-on", E.deduction(2026, "mfj", 67, 66, 0).aged, 3300);
  ok("2027 mfj one 65 aged add-on", E.deduction(2027, "mfj", 65, 60, 0).aged, 1700);

  /* -------------------------------------- OBBBA senior deduction (6% phase-out) */
  ok("2026 single 67 MAGI 90,000 senior deduction", E.deduction(2026, "single", 67, 40, 90000).senior, 5100);
  ok("2026 single 67 MAGI 70,000 full senior", E.deduction(2026, "single", 67, 40, 70000).senior, 6000);
  ok("2026 single 67 MAGI 175,000 phased out", E.deduction(2026, "single", 67, 40, 175000).senior, 0);
  ok("2026 mfj both 67 MAGI 150,000 full", E.deduction(2026, "mfj", 67, 67, 150000).senior, 12000);
  ok("2026 mfj both 67 MAGI 200,000", E.deduction(2026, "mfj", 67, 67, 200000).senior, 9000);
  ok("2026 mfs gets no senior deduction", E.deduction(2026, "mfs", 70, 70, 90000).senior, 0);
  ok("2026 age 64 gets no senior deduction", E.deduction(2026, "single", 64, 40, 90000).senior, 0);

  /* ------------------------------------------------- capital gains stacking */
  ok("2026 single 40k ordinary + 20k LTCG", E.capitalGainsTax(2026, "single", 40000, 20000), 1582.5);
  ok("2026 single gains all inside 0% band", E.capitalGainsTax(2026, "single", 20000, 20000), 0);
  ok("2026 mfj gains straddling the 15%/20% line", E.capitalGainsTax(2026, "mfj", 600000, 100000), (613700 - 600000) * 0.15 + (700000 - 613700) * 0.20);
  ok("2027 single 0% band top 51,050", E.capitalGainsTax(2027, "single", 0, 51050), 0);
  ok("2027 single 1 over the 0% band", E.capitalGainsTax(2027, "single", 0, 51051), 0.15, 0.0001);
  ok("2027 mfj 20% above 633,600", E.capitalGainsTax(2027, "mfj", 640000, 10000), 10000 * 0.20, 0.01);

  /* --------------------------------------------------------------- NIIT 3.8% */
  ok("NIIT below threshold", E.netInvestmentIncomeTax(240000, 20000, "mfj"), 0);
  ok("NIIT mfj 300k MAGI 20k NII", E.netInvestmentIncomeTax(300000, 20000, "mfj"), 760);
  ok("NIIT limited by MAGI excess", E.netInvestmentIncomeTax(210000, 50000, "single"), 10000 * 0.038);
  ok("NIIT mfs threshold 125k", E.netInvestmentIncomeTax(175000, 50000, "mfs"), 50000 * 0.038);

  /* ----------------------------------------------------------- IRMAA tiers */
  var s26 = E.irmaaSchedule(2026, "single").tiers;
  ok("2026 single tier at 109,000", E.tierIndex(s26, 109000), 0);
  ok("2026 single tier at 109,001", E.tierIndex(s26, 109001), 1);
  ok("2026 single tier at 137,000", E.tierIndex(s26, 137000), 1);
  ok("2026 single tier at 500,000 is the top band", E.tierIndex(s26, 500000), 5);
  ok("2026 single Part B at tier 1", s26[1].b, 284.10);
  var mfs26 = E.irmaaSchedule(2026, "mfs").tiers;
  ok("2026 mfs has three bands", mfs26.length, 3);
  ok("2026 mfs 109,001 jumps to tier 1", E.tierIndex(mfs26, 109001), 1);
  ok("2026 mfs 649.20 middle band", mfs26[1].b, 649.20);
  ok("2026 mfs 391,000 top band", E.tierIndex(mfs26, 391000), 2);
  var s27 = E.irmaaSchedule(2027, "single").tiers;
  ok("2027 single first cliff 112,000", s27[1].over, 112000);
  ok("2027 single Part B base 209.40", s27[0].b, 209.40);
  ok("2027 single Part D tier 3", s27[3].d, 64.00);
  var mfj27 = E.irmaaSchedule(2027, "mfj").tiers;
  ok("2027 mfj first cliff 224,000", mfj27[1].over, 224000);
  ok("2027 mfj top band 750,000", mfj27[5].over, 750000);
  ok("HOH uses the single schedule", E.irmaaSchedule(2027, "hoh").tiers[1].over, 112000);

  /* -------------------------------------------------------- full scenarios */
  // Default scenario: 2026 MFJ, 120k AGI, 60k conversion, ages 63/61.
  var a = E.compute({ year: 2026, status: "mfj", age: 63, spouseAge: 61, agi: 120000, conv: 60000, ira: 850000, future: 0.24, medicare: true, irmaaYear: 2026 });
  ok("scenario extra federal tax", a.extraTax, 11900);
  ok("scenario effective rate", a.effectiveRate, 11900 / 60000, 1e-9);
  ok("scenario MAGI after", a.magiAfter, 180000);
  ok("scenario bracket headroom", a.bracket.headroom, 211400 - 147800);
  ok("scenario IRMAA delta zero", a.irmaa.delta, 0);
  ok("scenario cliff headroom", a.irmaa.headroom, 218000 - 180000);
  ok("scenario break-even immediate", a.breakEven.years, 0);

  // IRMAA crossing: 2026 MFJ 200k AGI + 30k -> MAGI 230,000 = tier 1
  var b = E.compute({ year: 2026, status: "mfj", age: 65, spouseAge: 64, agi: 200000, conv: 30000, ira: 500000, future: 0.24, medicare: true, irmaaYear: 2026 });
  ok("crossing IRMAA tier after", b.irmaa.tierAfter, 1);
  ok("two people on Medicare", b.irmaa.people, 2);
  ok("IRMAA delta per year (2 people)", b.irmaa.delta, (284.10 + 14.50 - 202.90) * 12 * 2, 0.02);
  ok("next cliff jump", b.irmaa.jumpNext, (405.80 + 37.50 - 284.10 - 14.50) * 12 * 2, 0.02);
  ok("all-in rate above tax-only rate", b.allInRate > b.effectiveRate, true);

  // Senior deduction phase-out eats part of the conversion
  var c = E.compute({ year: 2026, status: "single", age: 67, agi: 90000, conv: 20000, ira: 400000, future: 0.22, medicare: false });
  ok("senior deduction lost", c.seniorLost, 0.06 * 20000, 1e-9);
  ok("MAGI after conversion", c.magiAfter, 110000);

  // LTCG pushed from the 0% band into the 15% band by the conversion
  ok("gains were 0% before", E.capitalGainsTax(2026, "single", 60000 - 16100 - 30000, 30000), 0);
  var d = E.compute({ year: 2026, status: "single", age: 60, agi: 60000, ltcg: 30000, conv: 20000, ira: 500000, future: 0.24, medicare: false });
  ok("gains pushed to 15%", d.cgRateAfter, 0.15);
  ok("push warning raised", d.warnings.some(function (w) { return /long-term gains/.test(w.text); }), true);

  // Conversion clamped to the IRA balance
  var e = E.compute({ year: 2027, status: "single", age: 60, agi: 50000, conv: 999999, ira: 250000, medicare: false });
  ok("conversion clamped to balance", e.input.conv, 250000);

  // Break-even maths: 30% all-in vs 24% future = ln(1.25)/ln(1.05) years
  var f = { allIn: 0.30, future: 0.24 };
  ok("break-even formula", Math.log(f.allIn / f.future) / Math.log(1.05), 4.5736, 0.001);

  // Zero conversion behaves
  var g = E.compute({ year: 2027, status: "single", age: 60, agi: 100000, conv: 0, medicare: true, irmaaYear: 2027 });
  ok("zero conversion zero tax", g.extraTax, 0);
  ok("zero conversion zero rate", g.allInRate, 0);
  ok("zero conversion break-even empty", g.breakEven, null);

  // Deduction cannot exceed AGI in the taxable-income step
  var h = E.incomeTax(2026, "mfj", 10000, 0, 70, 70);
  ok("taxable never negative", h.taxable, 0);
  ok("no tax on income under the deduction", h.tax, 0);

  /* ------------------------------------------------ premium year and coverage */
  var p26 = E.compute({ year: 2026, status: "mfj", age: 63, spouseAge: 61, agi: 120000, conv: 60000, ira: 850000, medicare: true, irmaaYear: 2027 });
  ok("premium year is conversion year + 2", p26.irmaa.premiumYear, 2028);
  ok("unpublished premium year is flagged as an estimate", p26.irmaa.estimated, true);
  ok("one person on Medicare in 2028", p26.irmaa.people, 1);
  ok("60-year-olds are not counted", E.medicarePeople(60, 58, "mfj", true), 0);
  ok("63-year-old is counted (turns 65 in the premium year)", E.medicarePeople(63, 58, "mfj", true), 1);
  ok("both 63+ in a joint return counted", E.medicarePeople(64, 63, "mfj", true), 2);
  ok("single status never counts the spouse", E.medicarePeople(64, 64, "single", true), 1);
  var young = E.compute({ year: 2027, status: "mfj", age: 50, spouseAge: 48, agi: 120000, conv: 50000, ira: 400000, medicare: true, irmaaYear: 2027 });
  ok("no IRMAA before Medicare age", young.irmaa.people, 0);
  ok("no premium delta before Medicare age", young.irmaa.delta, 0);
  ok("age warning raised", young.warnings.some(function (w) { return /reaches 65/.test(w.text); }), true);

  /* ------------------------------------------------------ the four guardrails */
  ok("SSA-44 warning names the life-changing events",
    p26.warnings.some(function (w) { return /SSA-44/.test(w.text) && /life-changing/.test(w.text); }), true);
  ok("pro-rata warning raised on a partial conversion",
    p26.warnings.some(function (w) { return /Pro-rata/.test(w.text); }), true);
  ok("irrevocability warning raised",
    p26.warnings.some(function (w) { return /cannot be reversed/.test(w.text); }), true);
  ok("joint filer sees the survivor filing-status risk",
    p26.warnings.some(function (w) { return /Filing-status risk/.test(w.text); }), true);
  var mfsCross = E.compute({ year: 2027, status: "mfs", age: 66, spouseAge: 66, agi: 120000, conv: 30000, ira: 500000, medicare: true, irmaaYear: 2027 });
  ok("MFS crosses into the compressed band", mfsCross.irmaa.tierAfter > 0, true);
  ok("MFS warning explains the compression",
    mfsCross.warnings.some(function (w) { return /compresses the IRMAA bands/.test(w.text); }), true);
  var noIrm = E.compute({ year: 2027, status: "single", age: 66, agi: 120000, conv: 30000, ira: 500000, medicare: false, irmaaYear: 2027 });
  ok("medicare off means no IRMAA and no guardrail", noIrm.irmaa.people, 0);

  var pass = tests.filter(function (t) { return t.pass; }).length;
  var fails = tests.filter(function (t) { return !t.pass; });
  (typeof window !== "undefined" ? window : globalThis).__loodaRothTests = {
    total: tests.length, pass: pass, fail: fails.length,
    failures: fails.map(function (t) { return t.name + " → got " + t.actual + ", expected " + t.expected; })
  };
  if (typeof console !== "undefined" && console.log) {
    console.log("Roth engine tests: " + pass + " passed, " + fails.length + " failed of " + tests.length);
    fails.forEach(function (t) { console.log("  x " + t.name + " → got " + t.actual + ", expected " + t.expected); });
  }
})();
