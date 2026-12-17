#!/usr/bin/env python3
"""Independent Python re-computation of the Roth / IRMAA engine.

Rebuilt from Rev. Proc. 2025-32 / 2026-35, IRC §63(f) and §151(d)(5)(C), IRC
§1411, and the CMS 2026 / 2027 Part B and Part D tables — no code shared with
engine.js.

    python3 tests/crosscheck.py
"""
import json
import os
import sys

import quickjs

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)

BR = {
    2026: {
        "single": [(0, .10), (12400, .12), (50400, .22), (105700, .24), (201775, .32), (256225, .35), (640600, .37)],
        "mfj": [(0, .10), (24800, .12), (100800, .22), (211400, .24), (403550, .32), (512450, .35), (768700, .37)],
        "mfs": [(0, .10), (12400, .12), (50400, .22), (105700, .24), (201775, .32), (256225, .35), (384350, .37)],
        "hoh": [(0, .10), (17700, .12), (67500, .22), (105700, .24), (201750, .32), (256200, .35), (640600, .37)],
    },
    2027: {
        "single": [(0, .10), (12800, .12), (52025, .22), (109125, .24), (208325, .32), (264550, .35), (661375, .37)],
        "mfj": [(0, .10), (25600, .12), (104050, .22), (218250, .24), (416650, .32), (529100, .35), (793650, .37)],
        "mfs": [(0, .10), (12800, .12), (52025, .22), (109125, .24), (208325, .32), (264550, .35), (396825, .37)],
        "hoh": [(0, .10), (18250, .12), (69650, .22), (109100, .24), (208300, .32), (264550, .35), (661350, .37)],
    },
}
STD = {2026: {"single": 16100, "mfj": 32200, "mfs": 16100, "hoh": 24150},
       2027: {"single": 16600, "mfj": 33200, "mfs": 16600, "hoh": 24925}}
AGED = {2026: {"married": 1650, "unmarried": 2050}, 2027: {"married": 1700, "unmarried": 2100}}
LTCG = {2026: {"single": (49450, 545500), "mfj": (98900, 613700), "mfs": (49450, 306850), "hoh": (66200, 579600)},
        2027: {"single": (51050, 563200), "mfj": (102100, 633600), "mfs": (51050, 316800), "hoh": (68350, 598400)}}

# CMS tables: (lower bound exclusive except the first band, Part B total, Part D IRMAA)
IRMAA = {
    2026: {
        "single": [(0, 202.90, 0), (109000, 284.10, 14.50), (137000, 405.80, 37.50), (171000, 527.50, 60.40),
                   (205000, 649.20, 83.30), (500000, 689.90, 91.00)],
        "mfj": [(0, 202.90, 0), (218000, 284.10, 14.50), (274000, 405.80, 37.50), (342000, 527.50, 60.40),
                (410000, 649.20, 83.30), (750000, 689.90, 91.00)],
        "mfs": [(0, 202.90, 0), (109000, 649.20, 83.30), (391000, 689.90, 91.00)],
    },
    2027: {
        "single": [(0, 209.40, 0), (112000, 293.10, 15.40), (141000, 418.80, 39.70), (177000, 544.40, 64.00),
                   (212000, 670.00, 88.30), (500000, 711.80, 96.40)],
        "mfj": [(0, 209.40, 0), (224000, 293.10, 15.40), (282000, 418.80, 39.70), (354000, 544.40, 64.00),
                (424000, 670.00, 88.30), (750000, 711.80, 96.40)],
        "mfs": [(0, 209.40, 0), (112000, 670.00, 88.30), (388000, 711.80, 96.40)],
    },
}
NIIT = {"mfj": 250000, "mfs": 125000, "other": 200000}


def ordinary(year, status, ti):
    t = 0.0
    tab = BR[year][status]
    for i, (lo, rate) in enumerate(tab):
        hi = tab[i + 1][0] if i + 1 < len(tab) else float("inf")
        if ti > lo:
            t += (min(ti, hi) - lo) * rate
    return t


def cg(year, status, ord_ti, gain):
    if gain <= 0:
        return 0.0
    z, f = LTCG[year][status]
    total = ord_ti + gain
    in0 = max(0.0, min(total, z) - ord_ti)
    in15 = max(0.0, min(total, f) - max(ord_ti, z))
    in20 = max(0.0, total - max(ord_ti, f))
    return in0 * 0 + in15 * .15 + in20 * .20


def deduction(year, status, age, sage, magi):
    married = status in ("mfj", "mfs")
    n65 = (1 if age >= 65 else 0) + (1 if (married and sage >= 65) else 0)
    aged = n65 * (AGED[year]["married"] if married else AGED[year]["unmarried"])
    senior = 0.0
    if year <= 2028 and status != "mfs" and n65:
        start = 150000 if status == "mfj" else 75000
        senior = max(0.0, 6000 * n65 - 0.06 * max(0.0, magi - start))
    return STD[year][status] + aged + senior


def income_tax(year, status, agi, ltcg, age, sage):
    ded = deduction(year, status, age, sage, agi)
    taxable = max(0.0, agi - ded)
    ord_ti = max(0.0, taxable - max(0.0, ltcg))
    return taxable, ord_ti, ordinary(year, status, ord_ti) + cg(year, status, ord_ti, max(0.0, ltcg))


def tier(tiers, magi):
    idx = 0
    for i in range(1, len(tiers)):
        over = tiers[i][0]
        if (i == len(tiers) - 1 and magi >= over) or (i != len(tiers) - 1 and magi > over):
            idx = i
    return idx


def monthly(t):
    return t[1] + t[2]


def compute(i):
    year, status = i["year"], i["status"]
    age, sage = i.get("age", 63), i.get("spouseAge", 63)
    agi, conv = i.get("agi", 0), i.get("conv", 0)
    ltcg = i.get("ltcg", 0)
    tex = i.get("taxExempt", 0)
    nii = i.get("nii", 0)
    magi0 = agi + tex
    magi1 = magi0 + conv

    before = income_tax(year, status, agi, ltcg, age, sage)
    after = income_tax(year, status, agi + conv, ltcg, age, sage)
    extra = after[2] - before[2]

    th = NIIT["mfj"] if status == "mfj" else NIIT["mfs"] if status == "mfs" else NIIT["other"]
    niit0 = min(nii, max(0.0, magi0 - th)) * 0.038 if nii > 0 else 0.0
    niit1 = min(nii, max(0.0, magi1 - th)) * 0.038 if nii > 0 else 0.0

    include = bool(i.get("medicare"))
    people = 0
    if include:
        if age >= 63:
            people += 1
        if status == "mfj" and sage >= 63:
            people += 1

    tiers = IRMAA[i.get("irmaaYear", 2027)][("single" if status in ("single", "hoh") else status)]
    t0, t1 = tier(tiers, magi0), tier(tiers, magi1)
    prem = lambda t: monthly(tiers[t]) * 12 * people if people else 0.0
    irmaa_delta = prem(t1) - prem(t0)

    upper = tiers[t1 + 1][0] if (people and t1 + 1 < len(tiers)) else float("inf")
    jump = (monthly(tiers[t1 + 1]) - monthly(tiers[t1])) * 12 * people if (people and t1 + 1 < len(tiers)) else 0.0

    return dict(extra=extra, total=extra + (niit1 - niit0) + irmaa_delta,
                eff=extra / conv if conv > 0 else 0.0,
                allin=(extra + (niit1 - niit0) + irmaa_delta) / conv if conv > 0 else 0.0,
                taxable_after=after[0], magi0=magi0, magi1=magi1,
                niit=niit1 - niit0, people=people, t0=t0, t1=t1,
                irmaaBefore=prem(t0), irmaaAfter=prem(t1), delta=irmaa_delta,
                headroom=(upper - magi1) if people and upper != float("inf") else float("inf"),
                jump=jump, premiumYear=year + 2)


SCEN = [
    dict(year=2026, status="mfj", age=63, spouseAge=61, agi=120000, conv=60000, ira=850000, future=0.24,
         medicare=True, irmaaYear=2026),
    dict(year=2026, status="mfj", age=65, spouseAge=64, agi=200000, conv=30000, ira=500000, future=0.24,
         medicare=True, irmaaYear=2026),
    dict(year=2026, status="single", age=67, agi=90000, conv=20000, ira=400000, future=0.22,
         medicare=False, irmaaYear=2026),
    dict(year=2026, status="single", age=60, agi=60000, ltcg=30000, conv=20000, ira=500000, future=0.24,
         medicare=False, irmaaYear=2026),
    dict(year=2027, status="single", age=66, agi=150000, conv=80000, ira=900000, future=0.24,
         medicare=True, irmaaYear=2027),
    dict(year=2027, status="mfj", age=66, spouseAge=66, agi=220000, conv=100000, ira=1200000, future=0.22,
         medicare=True, irmaaYear=2027),
    dict(year=2027, status="mfs", age=68, spouseAge=66, agi=120000, conv=30000, ira=700000, future=0.24,
         medicare=True, irmaaYear=2027),
    dict(year=2026, status="mfj", age=50, spouseAge=48, agi=120000, conv=50000, ira=400000, future=0.24,
         medicare=True, irmaaYear=2026),
    dict(year=2026, status="hoh", age=70, agi=140000, conv=120000, ira=800000, future=0.24, taxExempt=8000,
         nii=25000, medicare=True, irmaaYear=2026),
    dict(year=2027, status="mfj", age=72, spouseAge=70, agi=300000, conv=200000, ira=2000000, future=0.32,
         ltcg=40000, taxExempt=15000, nii=60000, medicare=True, irmaaYear=2027),
    dict(year=2026, status="single", age=64, agi=105000, conv=5000, ira=300000, future=0.22,
         medicare=True, irmaaYear=2026),
    dict(year=2027, status="mfj", age=67, spouseAge=67, agi=400000, conv=250000, ira=1500000, future=0.37,
         ltcg=80000, nii=90000, medicare=True, irmaaYear=2027),
]

FAILS = []
N = [0]


def cmp(tag, a, b, tol=0.02):
    N[0] += 1
    # JSON.stringify turns JavaScript Infinity into null
    if a is None and isinstance(b, float) and b == float("inf"):
        return
    if isinstance(b, float) and b == float("inf"):
        FAILS.append(f"{tag}: js={a} py=Infinity")
        return
    if abs(float(a) - float(b)) > tol:
        FAILS.append(f"{tag}: js={a} py={b}")


def main():
    ctx = quickjs.Context()
    ctx.eval("var window=globalThis; var self=globalThis; var console={log:function(){}};")
    with open(os.path.join(REPO, "engine.js"), encoding="utf-8") as fh:
        ctx.eval(fh.read())
    for idx, sc in enumerate(SCEN, 1):
        py = compute(sc)
        js = json.loads(ctx.eval("JSON.stringify(LoodaRoth.compute(" + json.dumps(sc) + "))"))
        tag = f"#{idx} {sc['year']}/{sc['status']}/{sc['age']}"
        cmp(tag + " extra tax", js["extraTax"], py["extra"])
        cmp(tag + " all-in cost", js["totalCost"], py["total"])
        cmp(tag + " effective rate", js["effectiveRate"], py["eff"], 1e-9)
        cmp(tag + " all-in rate", js["allInRate"], py["allin"], 1e-9)
        cmp(tag + " taxable after", js["after"]["taxable"], py["taxable_after"])
        cmp(tag + " MAGI after", js["magiAfter"], py["magi1"])
        cmp(tag + " NIIT delta", js["niitDelta"], py["niit"])
        cmp(tag + " people on Medicare", js["irmaa"]["people"], py["people"])
        cmp(tag + " tier before", js["irmaa"]["tierBefore"], py["t0"])
        cmp(tag + " tier after", js["irmaa"]["tierAfter"], py["t1"])
        cmp(tag + " IRMAA before", js["irmaa"]["before"], py["irmaaBefore"])
        cmp(tag + " IRMAA after", js["irmaa"]["after"], py["irmaaAfter"])
        cmp(tag + " IRMAA delta", js["irmaa"]["delta"], py["delta"])
        cmp(tag + " next-cliff jump", js["irmaa"]["jumpNext"], py["jump"])
        cmp(tag + " premium year", js["irmaa"]["premiumYear"], py["premiumYear"])
        cmp(tag + " cliff headroom", js["irmaa"]["headroom"], py["headroom"])
    print(f"Roth/IRMAA cross-check: {N[0]} comparisons over {len(SCEN)} scenarios, {len(FAILS)} mismatches")
    for f in FAILS[:40]:
        print("  x " + f)
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
