# Roth Conversion + IRMAA Cliff Calculator (2026–2027)

How much can you convert to a Roth IRA before the next Medicare IRMAA tier — or the next federal bracket — costs more than the conversion saves? Enter your age, filing status, income and expected gains once, and the tool shows the federal bracket headroom, the IRMAA cliff by tier, the senior deduction phase-out and the all-in rate on the converted dollars.

**Live tool:** https://loodatools.com/roth-irmaa-optimizer/

## What it answers

- **Federal bracket headroom** — how much ordinary income still fits in the current bracket, on the published 2026 and 2027 rate tables (single, married filing jointly, married filing separately, head of household).
- **Medicare IRMAA cliff** — the Part B / Part D income-related monthly adjustment tiers with the 2-year look-back, how far below the next tier you are, and what crossing it costs per year; separate tier tables for single, MFJ and MFS filers.
- **Senior deduction phase-out** — the OBBBA enhanced deduction for filers 65+ and the MAGI where it starts to shrink.
- **3.8% NIIT** — whether the converted amount pushes net investment income over the surtax threshold.
- **All-in rate and break-even** — the blended rate on the converted amount (federal tax + Medicare surcharge + surtax), and the future tax rate at which the conversion pays for itself.
- Shareable link (inputs travel in the URL), copy-to-clipboard summary, PNG result card.

## Files

```
index.html      page, SEO meta, FAQ JSON-LD, GA4
engine.js       pure calculation engine (browser + Node/QuickJS)
app.js          UI, share URL, copy summary, PNG result card
style.css       styles
tests/          engine tests with hand-computed expectations
404.html robots.txt sitemap.xml og.png
```

## Sources

2026 rate tables and standard deduction: Rev. Proc. 2025-32. 2027: Rev. Proc. 2026-35. IRMAA thresholds and Part B premiums: CMS 2026 and 2027 announcements. Senior deduction: IRC §151(d)(5)(C) as amended by P.L. 119-21. NIIT: IRC §1411. The page's "How the numbers are produced" section walks through each line.

## Privacy & usage

No sign-up, no account, no email. The engine runs entirely in the page: what you type never leaves the browser and is not stored on a server. Estimates for education only — not tax advice.

Part of [LoodaTools](https://loodatools.com/) — free, browser-local calculators and file tools. [English hub](https://loodatools.com/en/) · [한국어 허브](https://loodatools.com/) · [About](https://loodatools.com/about.html) · [Privacy](https://loodatools.com/privacy.html)

## Related calculators

| Calculator | Live | What it pairs with |
|---|---|---|
| CliffMap — every 2026 federal tax cliff on one chart | https://loodatools.com/cliffmap/ | see the bracket, SALT, AMT and IRMAA cliffs on the same income axis |
| ACA MAGI & 400% FPL cliff | https://loodatools.com/aca-magi-cliff/ | a Roth conversion raises MAGI — check the subsidy cliff before converting |
| PlanCliff — health plan cost curve | https://loodatools.com/plancliff/ | what the premium actually does across the subsidy range |
| Tax-loss harvesting | https://loodatools.com/tax-harvest/ | losses to absorb the gain a conversion would otherwise realize |
| RSU / NSO / ESPP withholding gap | https://loodatools.com/rsu-withholding-gap/ | the other half of the same marginal-rate question |

## Keywords

**English:** roth conversion calculator 2026, how much can I convert to roth without hitting IRMAA, IRMAA cliff calculator, medicare IRMAA tiers 2026 2027, single MFJ MFS IRMAA thresholds, roth conversion break-even tax rate, senior deduction phase-out, NIIT 3.8% threshold, bracket headroom calculator, no sign-up tax calculator

**한국어:** 로스 전환 계산기, 로스 IRA 전환 한도, 메디케어 IRMAA 절벽, 2026 2027 연방세율 구간, 니트 3.8% 계산, 미국 은퇴 세금 계산기, 무가입 세금 계산기
