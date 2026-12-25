/* LoodaTools · roth-irmaa-optimizer · view layer
 * Reads the form, calls the engine, paints the verdict, the chart, the tables,
 * the share link and the 1080×1350 result card. No dependencies.
 */
(function () {
  "use strict";
  var E = window.LoodaRoth;
  var $ = function (id) { return document.getElementById(id); };
  var money = E.money, pct = E.pct;
  var money2 = function (n) { return (n < 0 ? "−$" : "$") + Math.abs(n).toFixed(2); };
  var rate = function (n) { return Math.round(n * 100) + "%"; };
  var last = null;

  var FIELDS = ["year", "status", "age", "spouseAge", "agi", "conv", "ltcg", "taxExempt", "nii", "ira", "future", "irmaaYear"];

  function radioValue(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }
  function setRadio(name, value) {
    var el = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
    if (el) el.checked = true;
  }
  function n(id) { var v = parseFloat($(id).value); return isFinite(v) ? v : 0; }

  function readInputs() {
    return {
      year: +radioValue("year") || 2027,
      status: radioValue("status") || "mfj",
      age: n("age"), spouseAge: n("spouseAge"),
      agi: n("agi"), conv: n("conv"), ltcg: n("ltcg"),
      taxExempt: n("taxExempt"), nii: n("nii"), ira: n("ira"),
      future: parseFloat($("future").value),
      medicare: $("medicare").checked,
      irmaaYear: +$("irmaaYear").value || 2027
    };
  }

  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }

  /* ------------------------------------------------------------------ render */
  function render() {
    var inp = readInputs();
    if (inp.status !== "mfj") {
      $("spouseAge").closest(".field").style.opacity = inp.status === "mfs" ? "1" : ".55";
    } else {
      $("spouseAge").closest(".field").style.opacity = "1";
    }
    var r = last = E.compute(inp);

    $("bigTax").textContent = money(r.extraTax);
    $("bigTax").className = "big " + (r.extraTax > 0 ? "pos" : "neg");

    var vs;
    if (r.input.conv <= 0) {
      vs = "Set a conversion amount to see the tax, the bracket headroom and the Medicare cliff.";
    } else {
      vs = "Converting " + money(r.input.conv) + " lifts taxable income to " + money(r.after.taxable) +
        " (" + pct(r.bracket.marginalAfter) + " marginal) and MAGI to " + money(r.magiAfter) +
        ", for an all-in cost of " + pct(r.allInRate) + " of the converted amount" +
        (r.irmaa.people && r.irmaa.delta > 0 ? ", which includes " + money(r.irmaa.delta) + "/yr of extra Medicare premiums from " + (r.input.year + 2) : "") + ".";
    }
    $("verdictSub").textContent = vs;

    $("kEff").textContent = pct(r.effectiveRate);
    $("kEffSub").textContent = r.input.conv > 0 ? "on " + money(r.input.conv) : "federal income tax only";
    $("kAllIn").textContent = pct(r.allInRate);
    $("kBracket").textContent = r.bracket.headroom === Infinity ? "Top band" : money(r.bracket.headroom);
    $("kBracketSub").textContent = r.bracket.edge === Infinity ? "already at 37%" : "to the " + pct(nextRate(r)) + " band";
    $("kCliff").textContent = !r.irmaa.people ? "Medicare off"
      : (r.irmaa.headroom === Infinity ? "Top band" : money(r.irmaa.headroom));
    $("kCliffSub").textContent = !r.irmaa.people ? "IRMAA not applied"
      : "IRMAA " + r.irmaa.premiumYear + (r.irmaa.estimated ? " (est.)" : "") + " · " +
        r.irmaa.people + (r.irmaa.people > 1 ? " people" : " person");

    /* alerts */
    var box = $("alerts");
    box.innerHTML = "";
    var list = r.warnings.slice();
    if (!list.length && r.input.conv > 0) {
      list.push({ kind: "good", text: "No cliff crossed: the conversion stays inside one bracket and one Medicare band." });
    }
    if (r.input.conv > 0 && r.breakEven) {
      list.push({
        kind: "info",
        text: r.breakEven.years <= 0
          ? "Rate check: " + pct(r.allInRate) + " all-in is below your " + pct(r.input.future) + " expected future bracket, so the conversion wins on rate alone."
          : "Rate check: " + pct(r.allInRate) + " all-in is above your " + pct(r.input.future) + " expected future bracket — " +
            r.breakEven.label + " before the conversion pays for itself."
      });
    }
    list.forEach(function (w) {
      var d = document.createElement("div");
      d.className = "alert " + w.kind;
      d.innerHTML = '<span class="ico" aria-hidden="true">' +
        (w.kind === "danger" ? "⚠" : w.kind === "warn" ? "!" : w.kind === "good" ? "✓" : "i") +
        '</span><span>' + w.text + "</span>";
      box.appendChild(d);
    });

    /* breakdown table */
    var rows = [
      ["AGI before the conversion", money(r.input.agi)],
      ["Tax-exempt interest (MAGI only)", money(r.input.taxExempt)],
      ["Roth conversion", money(r.input.conv) + (r.input.ira > 0 && r.input.conv >= r.input.ira ? " (whole balance)" : "")],
      ["Deduction (" + E.statusLabel(r.input.status) + ")", money(r.after.deduction) +
        (r.seniorLost > 0 ? " · " + money(r.seniorLost) + " of senior deduction lost" : "")],
      ["Taxable income before → after", money(r.before.taxable) + " → " + money(r.after.taxable)],
      ["Federal tax before → after", money(r.before.tax) + " → " + money(r.after.tax)],
      ["Federal income tax on the conversion", money(r.extraTax)],
      ["3.8% net investment income tax", money(r.niitDelta)],
      ["Medicare IRMAA (band " + (r.irmaa.tierBefore + 1) + " → " + (r.irmaa.tierAfter + 1) + ")", r.irmaa.people ? money(r.irmaa.delta) + "/yr" : "—"],
      ["All-in cost of the conversion", money(r.totalCost) + (r.input.conv > 0 ? "  (" + pct(r.allInRate) + ")" : "")],
      ["MAGI before → after", money(r.magiBefore) + " → " + money(r.magiAfter)],
      ["Room left before the next IRMAA cliff", r.irmaa.people && r.irmaa.headroom !== Infinity ? money(r.irmaa.headroom) : "—"],
      ["Room left before the " + (r.bracket.edge === Infinity ? "top " : rate(nextRate(r)) + " ") + "band", r.bracket.headroom === Infinity ? "—" : money(r.bracket.headroom)],
      ["Break-even vs paying later at " + pct(r.input.future), r.input.conv > 0
        ? (r.breakEven.years <= 0 ? "Immediate (rate win)" : isFinite(r.breakEven.years) ? r.breakEven.years.toFixed(1) + " years" : "Never")
        : "—"],
      ["Traditional IRA left", money(Math.max(0, r.input.ira - r.input.conv))]
    ];
    $("tbody").innerHTML = rows.map(function (row) {
      return "<tr><td>" + row[0] + '</td><td class="num">' + row[1] + "</td></tr>";
    }).join("");

    /* IRMAA table */
    var tiers = r.irmaa.tiers;
    $("irmaaCard").style.display = r.irmaa.people ? "" : "none";
    $("irmaaCaption").textContent = "· " + r.irmaa.year + " per person, " + E.statusLabel(r.input.status).toLowerCase();
    var prev = 0;
    $("irmaaBody").innerHTML = tiers.map(function (t, i) {
      var band = i === 0 ? "≤ " + money(tiers[1].over)
        : tiers[i + 1] === undefined ? "over " + money(t.over)
          : money(t.over + 1) + " – " + money(tiers[i + 1].over);
      var hot = (i === r.irmaa.tierAfter) ? ' class="hot"' : "";
      var extra = (t.b + t.d - tiers[0].b - tiers[0].d) * 12;
      return "<tr" + hot + "><td>" + band + "</td><td class=\"num\">" + money2(t.b) + "</td><td class=\"num\">" +
        (t.d ? money2(t.d) : "—") + "</td><td class=\"num\">" + (extra ? "+" + money(extra) : "—") + "</td></tr>";
    }).join("");
    $("irmaaNote").textContent = "Highlighted band = where this conversion lands. " +
      (r.irmaa.people ? r.irmaa.people + (r.irmaa.people > 1 ? " people" : " person") + " on Medicare; " : "") +
      "amounts are per person per month. Income year " + r.input.year + " sets premium year " + r.irmaa.premiumYear +
      (r.irmaa.estimated
        ? " — CMS has not published that year yet, so the " + r.irmaa.year + " schedule stands in and the real thresholds will be indexed higher."
        : " — that is the published schedule.");

    $("lookback").textContent = "A " + r.input.year + " conversion moves your " + r.irmaa.premiumYear +
      " premiums (two-year lookback). " + (r.irmaa.premiumYear > 2027
        ? "CMS publishes each premium year in the preceding November, so " + r.irmaa.premiumYear + " is an inflation estimate: this " + r.irmaa.year + " schedule is the closest published picture and its thresholds will rise a little."
        : "That is the published schedule.");

    drawChart(r);
  }

  function nextRate(r) {
    var b = E.TAX[r.input.year].bracket[r.input.status];
    for (var i = 0; i < b.length; i++) if (r.after.ordinaryTaxable < b[i][0]) return b[i][1];
    return 0.37;
  }

  /* ------------------------------------------------------------------- chart */
  function niceStep(v) {
    var p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1))));
    var n = v / p;
    var m = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10;
    return m * p;
  }

  function drawChart(r) {
    /* draw in CSS pixels so the labels stay legible at 390 px as well as 1280 */
    var W = Math.max(316, Math.round(($("chartBox").clientWidth || 700)));
    var narrow = W < 520;
    var H = narrow ? 214 : 252, padL = 10, padR = 10, top = 30, base = H - (narrow ? 60 : 68);
    var agi = r.input.agi, conv = r.input.conv, ded = r.after.deduction;
    /* bracket edges are ordinary-income edges: gains already in taxable income sit on top, so shift the bands by them too */
    var bandShift = ded + Math.max(0, r.after.taxable - r.after.ordinaryTaxable);
    var brackets = E.TAX[r.input.year].bracket[r.input.status];
    var status = (r.input.status === "hoh") ? "single" : r.input.status;
    var tiers = E.IRMAA[r.irmaa.year][status];

    var end = agi + conv;
    var maxXraw = Math.max(end * 1.32, (r.irmaa.people ? tiers[1].over : 0) * 1.12, 150000);
    var maxX = maxXraw;
    var x = function (v) { return padL + (W - padL - padR) * Math.min(Math.max(v, 0), maxX) / maxX; };
    var anchor = function (px) { return px < 46 ? "start" : (px > W - 46 ? "end" : "middle"); };

    var label = "Income " + money(agi) + " plus a " + money(conv) + " conversion, against the " +
      r.input.year + " bracket bands and the " + r.irmaa.year + " IRMAA cliffs.";
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + label + '">';

    /* bracket bands, drawn in AGI terms by shifting each taxable-income edge by the deduction */
    var prev = 0, cols = ["#64748b", "#0d9488", "#2563eb", "#7c3aed", "#c026d3", "#dc2626", "#7f1d1d"];
    brackets.forEach(function (b, i) {
      var hi = isFinite(b[0]) ? b[0] : maxX;
      var x1 = x(prev + bandShift), x2 = x(hi + bandShift);
      if (x2 > x1) {
        s += '<rect x="' + x1 + '" y="' + top + '" width="' + (x2 - x1) + '" height="' + (base - top) +
          '" fill="' + cols[i % 7] + '" opacity=".075"/>';
        if (x2 - x1 > 34) {
          s += '<text x="' + ((x1 + x2) / 2) + '" y="' + (top - 9) + '" font-size="10.5" text-anchor="middle" fill="currentColor" opacity=".55">' +
            Math.round(b[1] * 100) + "%</text>";
        }
      }
      prev = hi;
    });

    /* the deduction: income that is not taxable at all */
    if (ded > 0) {
      var dx = x(ded);
      s += '<rect x="' + x(0) + '" y="' + top + '" width="' + Math.max(0, dx - x(0)) + '" height="' + (base - top) +
        '" fill="currentColor" opacity=".05"/>';
      if (dx - x(0) > 96) {
        s += '<text x="' + (x(0) + (dx - x(0)) / 2) + '" y="' + (base + 18) + '" font-size="10" text-anchor="middle" fill="currentColor" opacity=".5">deduction ' + money(ded) + "</text>";
      }
    }

    /* bars */
    var barTop = base - 66;
    s += '<rect x="' + x(0) + '" y="' + barTop + '" width="' + Math.max(0, x(agi) - x(0)) + '" height="34" rx="5" fill="#0d9488"/>';
    if (conv > 0) {
      s += '<rect x="' + x(agi) + '" y="' + barTop + '" width="' + Math.max(0, x(end) - x(agi)) + '" height="34" rx="5" fill="#2563eb"/>';
    }
    if (x(agi) - x(0) > 96) {
      s += '<text x="' + (x(0) + 7) + '" y="' + (barTop + 22) + '" font-size="11" font-weight="700" fill="#fff">' + money(agi) + "</text>";
    }
    if (conv > 0 && x(end) - x(agi) > 78) {
      s += '<text x="' + (x(agi) + 7) + '" y="' + (barTop + 22) + '" font-size="11" font-weight="700" fill="#fff">+' + money(conv) + "</text>";
    }

    /* MAGI marker */
    var mx = x(r.magiAfter);
    s += '<line x1="' + mx + '" y1="' + (barTop - 14) + '" x2="' + mx + '" y2="' + base + '" stroke="currentColor" opacity=".5" stroke-width="1"/>';
    s += '<text x="' + mx + '" y="' + (barTop - 19) + '" font-size="' + (narrow ? 12 : 10.5) + '" text-anchor="' + anchor(mx) + '" fill="currentColor" opacity=".75">MAGI ' + money(r.magiAfter) + "</text>";

    /* IRMAA cliffs, with a second label row so close cliffs stay legible */
    if (r.irmaa.people) {
      var row1 = -999, shown = 0;
      tiers.forEach(function (t, i) {
        if (i === 0 || t.over > maxX) return;
        var cx = x(t.over);
        s += '<line x1="' + cx + '" y1="' + top + '" x2="' + cx + '" y2="' + base + '" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="4 3" opacity=".85"/>';
        var second = Math.abs(cx - row1) < 58;
        if (!second) row1 = cx;
        s += '<text x="' + cx + '" y="' + (second ? base + 34 : base + 18) + '" font-size="' + (narrow ? 11.5 : 10) + '" text-anchor="' + anchor(cx) + '" fill="#dc2626">' + money(t.over) + "</text>";
        shown++;
      });
      if (!shown) {
        s += '<text x="' + (W / 2) + '" y="' + (base + 18) + '" font-size="' + (narrow ? 12 : 10.5) + '" text-anchor="middle" fill="currentColor" opacity=".5">next IRMAA cliff is beyond this range</text>';
      }
    }

    /* axis */
    s += '<line x1="' + padL + '" y1="' + base + '" x2="' + (W - padR) + '" y2="' + base + '" stroke="currentColor" opacity=".22"/>';
    var step = niceStep(maxX / 4);
    for (var v = 0; v <= maxX + 1; v += step) {
      var vx = x(v);
      s += '<line x1="' + vx + '" y1="' + base + '" x2="' + vx + '" y2="' + (base + 4) + '" stroke="currentColor" opacity=".3"/>';
      s += '<text x="' + vx + '" y="' + (H - 6) + '" font-size="' + (narrow ? 11.5 : 10) + '" text-anchor="' + anchor(vx) + '" fill="currentColor" opacity=".55">' +
        (v >= 1000000 ? (v / 1000000) + "M" : v >= 1000 ? Math.round(v / 1000) + "k" : v) + "</text>";
    }

    s += "</svg>";
    $("chartBox").innerHTML = s;
  }

  /* ---------------------------------------------------------------- PNG card */
  function roundRect(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function fitFont(ctx, text, maxW, size, weight, family) {
    var s = size;
    do {
      ctx.font = weight + " " + s + "px " + family;
      if (ctx.measureText(text).width <= maxW) return s;
      s -= 2;
    } while (s > 14);
    return s;
  }
  function wrap(ctx, text, x, y, maxW, lh) {
    var words = String(text).split(" "), line = "", yy = y;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); line = words[i]; yy += lh; }
      else line = test;
    }
    if (line) ctx.fillText(line, x, yy);
    return yy;
  }

  function drawCard(r) {
    var c = $("exportCanvas"), g = c.getContext("2d");
    var W = 1080, H = 1350, fam = '-apple-system, "Segoe UI", "Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';
    var grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#0b1e3f");
    grad.addColorStop(1, "#08343a");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    g.fillStyle = "rgba(255,255,255,.06)";
    roundRect(g, 56, 56, W - 112, H - 112, 34); g.fill();

    g.fillStyle = "#8fb6ff"; g.font = "700 24px " + fam;
    g.fillText("LOODATOOLS", 92, 128);

    g.fillStyle = "#ffffff"; g.font = "800 52px " + fam;
    g.fillText("Roth conversion", 92, 200);
    g.fillText("& IRMAA check", 92, 262);

    g.fillStyle = "#9fc3d8"; g.font = "400 25px " + fam;
    g.fillText("Tax year " + r.input.year + " · " + E.statusLabel(r.input.status) + " · age " + r.input.age +
      (r.input.status === "mfj" ? " / " + r.input.spouseAge : ""), 92, 306);

    g.fillStyle = "rgba(255,255,255,.10)";
    roundRect(g, 92, 344, W - 184, 208, 22); g.fill();
    g.fillStyle = "#b8c9ee"; g.font = "600 24px " + fam;
    g.fillText("Federal tax on the conversion", 120, 392);
    g.fillStyle = "#ffffff"; g.font = "800 84px " + fam;
    g.fillText(money(r.extraTax), 120, 480);
    g.fillStyle = "#9fc3d8"; g.font = "400 24px " + fam;
    g.fillText(pct(r.effectiveRate) + " effective · " + pct(r.allInRate) + " all-in with IRMAA and NIIT", 120, 522);

    var rows = [
      ["Conversion", money(r.input.conv)],
      ["AGI before → after", money(r.input.agi) + " → " + money(r.input.agi + r.input.conv)],
      ["MAGI for IRMAA", money(r.magiAfter)],
      ["Medicare IRMAA (from " + (r.input.year + 2) + ")", r.irmaa.people ? money(Math.max(0, r.irmaa.delta)) + "/yr" : "not applied"],
      ["Room to next bracket", r.bracket.headroom === Infinity ? "top band" : money(r.bracket.headroom)],
      ["Room to next IRMAA cliff", !r.irmaa.people ? "—" : (r.irmaa.headroom === Infinity ? "top band" : money(r.irmaa.headroom))],
      ["Break-even vs " + pct(r.input.future) + " later", r.input.conv <= 0 ? "—" : (r.breakEven.years <= 0 ? "immediate" : isFinite(r.breakEven.years) ? r.breakEven.years.toFixed(1) + " yrs" : "never")]
    ];
    var y = 596;
    rows.forEach(function (row) {
      g.fillStyle = "rgba(255,255,255,.07)";
      roundRect(g, 92, y, W - 184, 78, 16); g.fill();
      g.fillStyle = "#a9bfe0"; g.font = "600 25px " + fam;
      g.fillText(row[0], 120, y + 50);
      g.fillStyle = "#ffffff";
      var size = fitFont(g, row[1], W - 300, 32, "800", fam);
      g.font = "800 " + size + "px " + fam;
      g.fillText(row[1], W - 120 - g.measureText(row[1]).width, y + 51);
      y += 90;
    });

    g.fillStyle = "#7f9dc4"; g.font = "400 22px " + fam;
    g.fillText("Source: Rev. Proc. " + (r.input.year === 2026 ? "2025-32" : "2026-35") + " · CMS " + r.irmaa.year + " IRMAA", 92, y + 26);
    g.fillStyle = "#cfe0ff"; g.font = "700 23px " + fam;
    g.fillText("loodatools.com/roth-irmaa-optimizer", 92, y + 66);
    g.fillStyle = "#7f9dc4"; g.font = "400 20px " + fam;
    g.fillText("Educational estimate only — not tax advice.", 92, y + 100);

    return c;
  }

  function savePng() {
    var r = last || E.compute(readInputs());
    var c = drawCard(r);
    var a = document.createElement("a");
    a.download = "roth-irmaa-" + r.input.year + ".png";
    a.href = c.toDataURL("image/png");
    a.click();
    toast("Result card saved (1080×1350 PNG)");
  }

  /* ------------------------------------------------------------- url + copy */
  function buildUrl() {
    var q = new URLSearchParams();
    FIELDS.forEach(function (f) {
      if (f === "year" || f === "status") q.set(f, radioValue(f));
      else q.set(f, $(f).value);
    });
    q.set("med", $("medicare").checked ? "1" : "0");
    return location.origin + location.pathname + "#" + q.toString();
  }
  function loadUrl() {
    var q = new URLSearchParams((location.hash || '').replace(/^#/, '') || location.search);
    if (![...q.keys()].length) return false;
    if (q.get("year")) setRadio("year", q.get("year"));
    if (q.get("status")) setRadio("status", q.get("status"));
    ["age", "spouseAge", "agi", "conv", "ltcg", "taxExempt", "nii", "ira", "irmaaYear"].forEach(function (f) {
      if (q.get(f) !== null && q.get(f) !== "") $(f).value = q.get(f);
    });
    if (q.get("future")) $("future").value = q.get("future");
    if (q.get("med") !== null) $("medicare").checked = q.get("med") === "1";
    $("convRange").value = Math.min(+$("conv").value || 0, +$("convRange").max);
    return true;
  }

  function summary(r) {
    return [
      "Roth conversion check — tax year " + r.input.year + ", " + E.statusLabel(r.input.status) + ", age " + r.input.age +
        (r.input.status === "mfj" ? "/" + r.input.spouseAge : ""),
      "Conversion " + money(r.input.conv) + " from a " + money(r.input.ira) + " IRA",
      "Federal tax " + money(r.extraTax) + " (" + pct(r.effectiveRate) + " effective, " + pct(r.allInRate) + " all-in)",
      "Taxable income " + money(r.before.taxable) + " -> " + money(r.after.taxable) + ", room to next bracket " +
        (r.bracket.headroom === Infinity ? "none" : money(r.bracket.headroom)),
      "MAGI " + money(r.magiBefore) + " -> " + money(r.magiAfter) + ", room to next IRMAA cliff " +
        (!r.irmaa.people ? "not applied" : r.irmaa.headroom === Infinity ? "none" : money(r.irmaa.headroom)),
      "Medicare IRMAA change from " + (r.input.year + 2) + ": " + (r.irmaa.people ? money(r.irmaa.delta) + "/yr" : "n/a"),
      "loodatools.com/roth-irmaa-optimizer"
    ].join("\n");
  }

  function copy(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); },
        function () { window.prompt("Copy this:", text); });
    } else {
      window.prompt("Copy this:", text);
    }
  }

  /* ------------------------------------------------------------------ wiring */
  FIELDS.forEach(function (f) {
    var el = $(f);
    if (el) { el.addEventListener("input", render); el.addEventListener("change", render); }
  });
  document.querySelectorAll('input[name="year"],input[name="status"]').forEach(function (el) {
    el.addEventListener("change", render);
  });
  $("medicare").addEventListener("change", render);
  $("convRange").addEventListener("input", function () {
    $("conv").value = this.value; render();
  });
  $("conv").addEventListener("input", function () {
    $("convRange").value = Math.min(Math.max(0, +this.value || 0), +$("convRange").max);
    render();
  });
  $("pngBtn").addEventListener("click", savePng);
  $("shareBtn").addEventListener("click", function () {
    var url = buildUrl();
    history.replaceState(null, "", url);
    copy(url, "Share link copied — it carries these numbers");
  });
  $("copyBtn").addEventListener("click", function () {
    copy(summary(last || E.compute(readInputs())), "Summary copied");
  });
  $("themeBtn").addEventListener("click", function () {
    var cur = document.documentElement.getAttribute("data-theme");
    var dark = cur === "dark" || (cur !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.setAttribute("data-theme", dark ? "light" : "dark");
    setTimeout(render, 0);
  });

  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (last) drawChart(last); }, 160);
  });

  loadUrl();
  $("convRange").value = Math.min(+$("conv").value || 0, +$("convRange").max);
  render();
})();
