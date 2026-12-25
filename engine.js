/* LoodaTools · roth-irmaa-optimizer · calculation engine
 * Pure functions only: no DOM, no globals beyond the LoodaRoth export, so the
 * browser, the test runner and an independent cross-check can all drive it.
 *
 * Every statutory figure below is a primary-source value:
 *   2026 income tax rates, standard deduction, 0/15/20% capital-gain bands
 *        : IRS Rev. Proc. 2025-32 (§4.01, §4.15, §4.03)
 *   2027 income tax rates, standard deduction, capital-gain bands
 *        : IRS Rev. Proc. 2026-35 (§3.01, §3.15, §3.03), released 2026-11-05 (IR-2026-133)
 *   Additional standard deduction, aged or blind : IRC §63(f) amounts per the same Rev. Procs.
 *   Enhanced senior deduction ($6,000, 2025-2028, 6% phase-out over $75k/$150k MAGI, no MFS)
 *        : IRC §151(d)(5)(C) as added by P.L. 119-21 §70103 (OBBBA); IRS Pub. 6142 (Rev. 10-2026)
 *   Net investment income tax 3.8%, thresholds $200k / $250k / $125k : IRC §1411 (statutory, not indexed)
 *   Medicare IRMAA (2-year lookback), Part B premium and Part D IRMAA per person
 *        : CMS 2026 fact sheet (2025-11-14) and CMS 2027 fact sheet (2026-11-17),
 *          SSA POMS HI 01101.020 (2027 sliding-scale tables, 2026-12-02)
 */
(function (root) {
  "use strict";

  var YEARS = [2026, 2027];

  /* ---------------------------------------------------------------- tax law */
  var TAX = {
    2026: {
      bracket: {
        single: [[0, .10], [12400, .12], [50400, .22], [105700, .24], [201775, .32], [256225, .35], [640600, .37]],
        mfj:    [[0, .10], [24800, .12], [100800, .22], [211400, .24], [403550, .32], [512450, .35], [768700, .37]],
        mfs:    [[0, .10], [12400, .12], [50400, .22], [105700, .24], [201775, .32], [256225, .35], [384350, .37]],
        hoh:    [[0, .10], [17700, .12], [67450, .22], [105700, .24], [201750, .32], [256200, .35], [640600, .37]]
      },
      std: { single: 16100, mfj: 32200, mfs: 16100, hoh: 24150 },
      aged: { married: 1650, unmarried: 2050 },
      ltcg: { single: [49450, 545500], mfj: [98900, 613700], mfs: [49450, 306850], hoh: [66200, 579600] },
      seniorDed: 6000,
      seniorPhase: { joint: 150000, other: 75000 }
    },
    2027: {
      bracket: {
        single: [[0, .10], [12800, .12], [52025, .22], [109125, .24], [208325, .32], [264550, .35], [661375, .37]],
        mfj:    [[0, .10], [25600, .12], [104050, .22], [218250, .24], [416650, .32], [529100, .35], [793650, .37]],
        mfs:    [[0, .10], [12800, .12], [52025, .22], [109125, .24], [208325, .32], [264550, .35], [396825, .37]],
        hoh:    [[0, .10], [18250, .12], [69650, .22], [109100, .24], [208300, .32], [264550, .35], [661350, .37]]
      },
      std: { single: 16600, mfj: 33200, mfs: 16600, hoh: 24925 },
      aged: { married: 1700, unmarried: 2100 },
      ltcg: { single: [51050, 563200], mfj: [102100, 633600], mfs: [51050, 316800], hoh: [68350, 598400] },
      seniorDed: 6000,
      seniorPhase: { joint: 150000, other: 75000 }
    }
  };

  /* IRMAA: one tier per band, `over` is the exclusive lower bound (the top band
     is ">= lower", which tierIndex handles). b = total Part B monthly premium,
     d = Part D income-related monthly adjustment. Both are per person. */
  var IRMAA = {
    2026: {
      single: [
        { over: 0,      b: 202.90, d: 0 },
        { over: 109000, b: 284.10, d: 14.50 },
        { over: 137000, b: 405.80, d: 37.50 },
        { over: 171000, b: 527.50, d: 60.40 },
        { over: 205000, b: 649.20, d: 83.30 },
        { over: 500000, b: 689.90, d: 91.00 }
      ],
      mfj: [
        { over: 0,      b: 202.90, d: 0 },
        { over: 218000, b: 284.10, d: 14.50 },
        { over: 274000, b: 405.80, d: 37.50 },
        { over: 342000, b: 527.50, d: 60.40 },
        { over: 410000, b: 649.20, d: 83.30 },
        { over: 750000, b: 689.90, d: 91.00 }
      ],
      mfs: [
        { over: 0,      b: 202.90, d: 0 },
        { over: 109000, b: 649.20, d: 83.30 },
        { over: 391000, b: 689.90, d: 91.00 }
      ]
    },
    2027: {
      single: [
        { over: 0,      b: 209.40, d: 0 },
        { over: 112000, b: 293.10, d: 15.40 },
        { over: 141000, b: 418.80, d: 39.70 },
        { over: 177000, b: 544.40, d: 64.00 },
        { over: 212000, b: 670.00, d: 88.30 },
        { over: 500000, b: 711.80, d: 96.40 }
      ],
      mfj: [
        { over: 0,      b: 209.40, d: 0 },
        { over: 224000, b: 293.10, d: 15.40 },
        { over: 282000, b: 418.80, d: 39.70 },
        { over: 354000, b: 544.40, d: 64.00 },
        { over: 424000, b: 670.00, d: 88.30 },
        { over: 750000, b: 711.80, d: 96.40 }
      ],
      mfs: [
        { over: 0,      b: 209.40, d: 0 },
        { over: 112000, b: 670.00, d: 88.30 },
        { over: 388000, b: 711.80, d: 96.40 }
      ]
    }
  };

  var NIIT = { mfj: 250000, mfs: 125000, other: 200000 };
  var GROWTH = 0.05;              // assumed annual return for the break-even maths
  var STATUSES = ["single", "mfj", "mfs", "hoh"];

  /* ---------------------------------------------------------------- helpers */
  function num(v, dflt) {
    var n = typeof v === "number" ? v : parseFloat(v);
    return isFinite(n) ? n : (dflt || 0);
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function isMarried(status) { return status === "mfj" || status === "mfs"; }
  function irmaaKey(status) { return status === "hoh" ? "single" : (status === "mfj" ? "mfj" : (status === "mfs" ? "mfs" : "single")); }

  /* ------------------------------------------------------------- income tax */
  function ordinaryTax(year, status, taxable) {
    var b = TAX[year].bracket[status];
    var tax = 0;
    for (var i = 0; i < b.length; i++) {
      var lo = b[i][0];
      var hi = (i + 1 < b.length) ? b[i + 1][0] : Infinity;
      if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * b[i][1];
    }
    return tax;
  }

  function marginalRate(year, status, taxable) {
    var b = TAX[year].bracket[status];
    var r = b[0][1];
    for (var i = 1; i < b.length; i++) if (taxable > b[i][0]) r = b[i][1];
    return r;
  }

  function nextBracketEdge(year, status, taxable) {
    var b = TAX[year].bracket[status];
    for (var i = 0; i < b.length; i++) if (taxable < b[i][0]) return b[i][0];
    return Infinity;
  }

  /* Deduction stack: standard deduction + aged/blind add-on per person 65+
     + the temporary OBBBA senior deduction, which phases out on MAGI. */
  function deduction(year, status, age, spouseAge, agi) {
    var y = TAX[year];
    var married = isMarried(status);
    var base = y.std[status];
    var n65 = 0;
    if (age >= 65) n65++;
    if (married && spouseAge >= 65) n65++;
    var agedTotal = n65 * (married ? y.aged.married : y.aged.unmarried);

    var senior = 0;
    var seniorFull = 0;
    if (year <= 2028 && status !== "mfs" && n65 > 0) {
      seniorFull = n65 * y.seniorDed;
      var start = (status === "mfj") ? y.seniorPhase.joint : y.seniorPhase.other;
      // IRC §151(d)(5)(C)(iii) / Schedule 1-A Part V: each person's $6,000 is cut by 6% of the excess,
      // so two qualifying spouses lose 12 cents per dollar and the deduction is gone at $250,000.
      senior = n65 * Math.max(0, y.seniorDed - Math.max(0, agi - start) * 0.06);
    }
    return {
      base: base,
      aged: agedTotal,
      senior: senior,
      seniorFull: seniorFull,
      total: base + agedTotal + senior,
      n65: n65
    };
  }

  /* Long-term gains and qualified dividends stack on top of ordinary taxable
     income and fill the 0% band first, then 15%, then 20%. */
  function capitalGainsTax(year, status, ordinaryTaxable, ltcg) {
    if (!(ltcg > 0)) return 0;
    var bands = TAX[year].ltcg[status];
    var z = bands[0], f = bands[1];
    var total = ordinaryTaxable + ltcg;
    var in0 = Math.max(0, Math.min(total, z) - ordinaryTaxable);
    var in15 = Math.max(0, Math.min(total, f) - Math.max(ordinaryTaxable, z));
    var in20 = Math.max(0, total - Math.max(ordinaryTaxable, f));
    return in15 * 0.15 + in20 * 0.20 + in0 * 0;
  }

  function capitalGainsRate(year, status, ordinaryTaxable) {
    var bands = TAX[year].ltcg[status];
    if (ordinaryTaxable >= bands[1]) return 0.20;
    if (ordinaryTaxable >= bands[0]) return 0.15;
    return 0;
  }

  function incomeTax(year, status, agi, ltcg, age, spouseAge) {
    var ded = deduction(year, status, age, spouseAge, agi);
    var taxable = Math.max(0, agi - ded.total);
    var ordTaxable = Math.max(0, taxable - Math.max(0, ltcg));
    return {
      deduction: ded.total,
      deductionDetail: ded,
      taxable: taxable,
      ordinaryTaxable: ordTaxable,
      tax: ordinaryTax(year, status, ordTaxable) + capitalGainsTax(year, status, ordTaxable, Math.max(0, ltcg)),
      ordinaryPart: ordinaryTax(year, status, ordTaxable),
      cgPart: capitalGainsTax(year, status, ordTaxable, Math.max(0, ltcg))
    };
  }

  function niitThreshold(status) {
    if (status === "mfj") return NIIT.mfj;
    if (status === "mfs") return NIIT.mfs;
    return NIIT.other;
  }

  function netInvestmentIncomeTax(magi, nii, status) {
    if (!(nii > 0)) return 0;
    var t = niitThreshold(status);
    return Math.min(nii, Math.max(0, magi - t)) * 0.038;
  }

  /* ------------------------------------------------------------------ IRMAA */
  function irmaaSchedule(year, status) {
    var y = IRMAA[year] ? year : 2027;
    return { year: y, tiers: IRMAA[y][irmaaKey(status)] };
  }

  function tierIndex(tiers, magi) {
    var idx = 0;
    for (var i = 1; i < tiers.length; i++) {
      var last = (i === tiers.length - 1);
      if (last ? magi >= tiers[i].over : magi > tiers[i].over) idx = i;
    }
    return idx;
  }

  function tierUpper(tiers, i) {
    return (i + 1 < tiers.length) ? tiers[i + 1].over : Infinity;
  }

  function irmaaMonthly(tiers, i) { return tiers[i].b + tiers[i].d; }

  function irmaaAnnual(tiers, i, people) { return irmaaMonthly(tiers, i) * 12 * people; }

  /* People whose Part B / Part D premium the conversion can move. A conversion
     in year Y lands in the premium year Y+2, so a 63-year-old enrolled at 65
     already feels it. If nobody reaches 65 by the premium year there is no IRMAA
     to pay yet, so the count is genuinely zero. */
  function medicarePeople(age, spouseAge, status, include) {
    if (!include) return 0;
    var n = 0;
    if (age >= 63) n++;
    if (status === "mfj" && spouseAge >= 63) n++;
    return n;
  }

  /* --------------------------------------------------------------- scenario */
  function compute(input) {
    var inp = input || {};
    var year = YEARS.indexOf(+inp.year) >= 0 ? +inp.year : 2027;
    var status = STATUSES.indexOf(inp.status) >= 0 ? inp.status : "single";
    var age = clamp(num(inp.age, 63), 18, 110);
    var spouseAge = clamp(num(inp.spouseAge, 63), 18, 110);
    var agi = Math.max(0, num(inp.agi, 0));            // AGI before the conversion
    var taxExempt = Math.max(0, num(inp.taxExempt, 0)); // tax-exempt interest: MAGI only
    var ltcg = Math.max(0, num(inp.ltcg, 0));           // qualified dividends + net LTCG
    var nii = Math.max(0, num(inp.nii, 0));             // net investment income
    var ira = Math.max(0, num(inp.ira, 0));
    var conv = clamp(Math.max(0, num(inp.conv, 0)), 0, ira > 0 ? ira : Infinity);
    var future = clamp(num(inp.future, 0.24), 0, 0.5);
    var includeIrmaa = !!inp.medicare;
    var irmaaYear = IRMAA[+inp.irmaaYear] ? +inp.irmaaYear : 2027;

    var magi0 = agi + taxExempt;
    var magi1 = magi0 + conv;

    var before = incomeTax(year, status, agi, ltcg, age, spouseAge);
    var after = incomeTax(year, status, agi + conv, ltcg, age, spouseAge);
    var extraTax = after.tax - before.tax;

    // IRC §1411(d): this MAGI is AGI plus the foreign earned income exclusion. Tax-exempt
    // interest is not part of it (it belongs only in the IRMAA MAGI above).
    var niit0 = netInvestmentIncomeTax(agi, nii, status);
    var niit1 = netInvestmentIncomeTax(agi + conv, nii, status);
    var niitDelta = niit1 - niit0;

    var sch = irmaaSchedule(irmaaYear, status);
    var tiers = sch.tiers;
    var premiumYear = year + 2;
    var people = medicarePeople(age, spouseAge, status, includeIrmaa);
    var t0 = tierIndex(tiers, magi0);
    var t1 = tierIndex(tiers, magi1);
    var irmaaDelta = people ? irmaaAnnual(tiers, t1, people) - irmaaAnnual(tiers, t0, people) : 0;

    var totalCost = extraTax + niitDelta + irmaaDelta;
    var effective = conv > 0 ? extraTax / conv : 0;
    var allIn = conv > 0 ? totalCost / conv : 0;

    var upper = people ? tierUpper(tiers, t1) : Infinity;
    var headCliff = people && upper !== Infinity ? upper - magi1 : Infinity;
    var jumpNext = people && t1 + 1 < tiers.length
      ? (irmaaMonthly(tiers, t1 + 1) - irmaaMonthly(tiers, t1)) * 12 * people
      : 0;
    /* how much conversion room is left before the next cliff, from where you are */
    var cliffRoomTotal = people && upper !== Infinity ? Math.max(0, upper - magi0) : Infinity;

    // Ordinary brackets apply to ordinary taxable income; long-term gains stack on top of it.
    var edge = nextBracketEdge(year, status, after.ordinaryTaxable);
    var headBracket = edge === Infinity ? Infinity : edge - after.ordinaryTaxable;
    var marginalAfter = marginalRate(year, status, after.ordinaryTaxable);
    var cgRateAfter = capitalGainsRate(year, status, after.taxable);

    var seniorLost = Math.max(0, before.deductionDetail.senior - after.deductionDetail.senior);

    var breakEven = null;
    if (conv > 0) {
      if (future > allIn) breakEven = { years: 0, label: "Wins on rate immediately" };
      else if (future <= 0) breakEven = { years: Infinity, label: "Never at a 0% future rate" };
      else {
        var y = Math.log(allIn / future) / Math.log(1 + GROWTH);
        if (!isFinite(y) || y < 0) y = 0;
        breakEven = { years: y, label: (y <= 0 ? "Wins on rate immediately" : y.toFixed(1) + " years of growth") };
      }
    }

    var warnings = [];
    if (includeIrmaa && people === 0) {
      warnings.push({
        kind: "info",
        text: "No one in this household reaches 65 by " + premiumYear + ", the premium year this conversion sets, so no IRMAA applies. " +
          "The federal tax on the conversion still applies."
      });
    }
    if (people && irmaaDelta > 0) {
      warnings.push({
        kind: "danger",
        text: "This conversion crosses an IRMAA cliff: " + money(irmaaDelta) +
          "/year more in Medicare premiums for " + people + (people > 1 ? " people" : " person") +
          ", charged in " + (year + 2) + " (the 2-year lookback). Converting " +
          money(Math.max(0, magi1 - tiers[t1].over)) + " less keeps you in the lower band."
      });
    } else if (people && jumpNext > 0 && headCliff <= 20000) {
      warnings.push({
        kind: "warn",
        text: "Only " + money(headCliff) + " of MAGI headroom left before the next IRMAA cliff — " +
          "$1 over it costs " + money(jumpNext) + "/year in premiums from " + (year + 2) + "."
      });
    }
    if (seniorLost > 0) {
      warnings.push({
        kind: "warn",
        text: "The conversion phases out " + money(seniorLost) + " of the $6,000-per-person senior deduction " +
          "(6% of MAGI above " + money(status === "mfj" ? 150000 : 75000) + ", for each person 65 or older). That adds " +
          pct(0.06 * after.deductionDetail.n65 * marginalAfter) + " to the true marginal rate over this range."
      });
    }
    // Fires whenever the conversion raises the tax on gains the filer already had, including
    // the case where total taxable income was above the 0% band before the conversion.
    var cgPushed = after.cgPart - before.cgPart;
    if (ltcg > 0 && cgPushed > 0.5) {
      warnings.push({
        kind: "warn",
        text: "The conversion pushes long-term gains and qualified dividends you already had into a higher 0/15/20% band: " +
          money(cgPushed) + " of extra tax on those gains, on top of the " + pct(marginalAfter) +
          " ordinary rate on the conversion itself."
      });
    }
    if (niitDelta > 0) {
      warnings.push({
        kind: "warn",
        text: "Higher MAGI exposes " + money(niitDelta) + " of your investment income to the 3.8% net investment income tax."
      });
    }
    if (conv >= ira && ira > 0) {
      warnings.push({ kind: "info", text: "You are converting the whole traditional IRA balance. A full conversion has no pro-rata problem if every IRA is empty at year end." });
    }
    if (conv > 0 && ira > 0 && conv < ira) {
      warnings.push({
        kind: "info",
        text: "Pro-rata rule (Form 8606): every traditional, SEP and SIMPLE IRA you own is one pool, so a partial conversion carries its share of after-tax basis with it. " +
          "If 10% of your combined IRA is nondeductible, 90% of this " + money(conv) + " is taxable — you cannot convert only the after-tax dollars."
      });
    }
    if (conv > 0 && people > 0) {
      warnings.push({
        kind: "info",
        text: "Form SSA-44 will not undo this. It only re-prices Medicare premiums after a listed life-changing event (marriage, divorce, death of a spouse, work stoppage or reduction, loss of income-producing property not at your direction, loss of pension, employer settlement). " +
          "A Roth conversion is one-time income, not a life-changing event, so the higher premium stands for " + premiumYear + "."
      });
    }
    if (conv > 0) {
      warnings.push({
        kind: "info",
        text: "A conversion cannot be reversed: since 2018 a traditional-to-Roth conversion cannot be recharacterized, so the tax is locked in for " + year + " even if the market falls."
      });
    }
    if (status === "mfs" && people > 0 && t1 > 0) {
      warnings.push({
        kind: "warn",
        text: "Married filing separately compresses the IRMAA bands: the first band ends at " + money(tiers[1].over) +
          " and the next one already costs " + money(irmaaMonthly(tiers, 1) * 12) + " a year per person, with no middle steps. " +
          "MFS also loses the senior deduction."
      });
    }
    if (status === "mfj" && people > 0 && conv > 0) {
      warnings.push({
        kind: "info",
        text: "Filing-status risk: these cliffs are the joint scale. If your spouse dies, the survivor files single, whose first IRMAA band starts at " +
          money(IRMAA[sch.year].single[1].over) + " instead of " + money(tiers[1].over) + " — the same MAGI can then sit several bands higher."
      });
    }
    if (conv > 0 && future <= allIn) {
      warnings.push({
        kind: "info",
        text: "At an all-in rate of " + pct(allIn) + " against a " + pct(future) + " future bracket, the conversion only wins after " +
          (breakEven && isFinite(breakEven.years) ? breakEven.years.toFixed(1) + " years" : "an unreachable horizon") +
          " of tax-free growth — it is not free money, it is a bet on your future rate."
      });
    }

    return {
      input: {
        year: year, status: status, age: age, spouseAge: spouseAge, agi: agi,
        taxExempt: taxExempt, ltcg: ltcg, nii: nii, ira: ira, conv: conv,
        future: future, medicare: includeIrmaa, irmaaYear: sch.year
      },
      magiBefore: magi0,
      magiAfter: magi1,
      before: before,
      after: after,
      extraTax: extraTax,
      effectiveRate: effective,
      allInRate: allIn,
      totalCost: totalCost,
      niitBefore: niit0,
      niitAfter: niit1,
      niitDelta: niitDelta,
      irmaa: {
        year: sch.year,
        premiumYear: premiumYear,
        estimated: premiumYear > 2027,
        tiers: tiers,
        people: people,
        tierBefore: t0,
        tierAfter: t1,
        before: people ? irmaaAnnual(tiers, t0, people) : 0,
        after: people ? irmaaAnnual(tiers, t1, people) : 0,
        delta: irmaaDelta,
        headroom: headCliff,
        jumpNext: jumpNext,
        roomTotal: cliffRoomTotal
      },
      bracket: {
        marginalBefore: marginalRate(year, status, before.ordinaryTaxable),
        marginalAfter: marginalAfter,
        edge: edge,
        headroom: headBracket
      },
      cgRateAfter: cgRateAfter,
      seniorLost: seniorLost,
      breakEven: breakEven,
      warnings: warnings
    };
  }

  /* ------------------------------------------------------------- formatting */
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return (n < 0 ? "−$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US");
  }
  function pct(n, dp) {
    if (!isFinite(n)) return "—";
    return (n * 100).toFixed(dp === undefined ? 1 : dp) + "%";
  }
  function statusLabel(s) {
    return { single: "Single", mfj: "Married filing jointly", mfs: "Married filing separately", hoh: "Head of household" }[s] || s;
  }

  var api = {
    YEARS: YEARS,
    STATUSES: STATUSES,
    TAX: TAX,
    IRMAA: IRMAA,
    GROWTH: GROWTH,
    compute: compute,
    incomeTax: incomeTax,
    deduction: deduction,
    ordinaryTax: ordinaryTax,
    capitalGainsTax: capitalGainsTax,
    marginalRate: marginalRate,
    netInvestmentIncomeTax: netInvestmentIncomeTax,
    irmaaSchedule: irmaaSchedule,
    tierIndex: tierIndex,
    tierUpper: tierUpper,
    medicarePeople: medicarePeople,
    money: money,
    pct: pct,
    statusLabel: statusLabel
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  root.LoodaRoth = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
