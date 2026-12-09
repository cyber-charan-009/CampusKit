# JEE Main 2027 category rank audit

Scope: Paper 1, JEE Main only. **These are planning bands, not NTA rank lists or calibrated prediction intervals.** No public 2025–2026 source independently observes all nine rank lists across the entire CRL range. The grid marks where the model is evaluated; it does not imply a real scorecard was found at each knot.

## What changed

- The previous estimator used small hand-set share profiles and resampled them onto a larger grid. That did not add observations. Its category ceilings used assumed shares, and PwD used a roughly proportional CRL model with assumed subgroup counts. The rank bands varied chiefly because the CRL and pool changed.
- The replacement uses 28 specified CRL knots. It fits the regular and common PwD lists from rank observations plus participation totals, and compounds category variance with the existing CRL band. The four reserved PwD lists remain explicitly modeled.
- OPEN uses CRL. Reserved rows use the corresponding category rank, and OPEN-PwD uses CRL-PwD. For estimated Main matches the programme, institute, quota and gender pool group keeps its strongest eligible comparison. Category estimates use a 5–10% cushion: add one quarter of the midpoint-to-worst gap, floored at 5% and capped at 10% of the midpoint. Known rank inputs retain exact matching and the original thresholds. [JoSAA's 2026 rules](https://cdnbbsr.s3waas.gov.in/s313111c20aee51aeb480ecbd988cd8cc9/uploads/2026/06/20260601632081678.pdf#page=23) identify the rank lists.

## Official cohorts

Figures below are **unique registered / unique appeared**, both sessions combined, Paper 1. PwBD overlaps the other categories; it is not an extra category to add to the total. Neither NTA release publishes the PwBD split by vertical category. The separate eligibility table is not a participation table.

| Release | General | GEN-EWS | OBC-NCL | SC | ST | Total | PwBD |
|---|---:|---:|---:|---:|---:|---:|---:|
| [2025 NTA](https://nta.ac.in/Download/Notice/Notice_20250419125449.pdf#page=4) | 5,75,907 / 5,48,943 | 1,57,040 / 1,53,970 | 6,00,061 / 5,78,117 | 1,55,102 / 1,45,939 | 51,738 / 48,134 | 15,39,848 / 14,75,103 | 4,540 / 4,314 |
| [2026 NTA](https://www.nta.ac.in/Download/Notice/Notice_20260420194021.pdf#page=4) | 5,64,457 / 5,38,239 | 1,83,699 / 1,80,086 | 6,34,923 / 6,11,953 | 1,65,912 / 1,56,038 | 55,863 / 52,152 | 16,04,854 / 15,38,468 | 4,994 / 4,800 |

Projected tail counts, rounded. General is the residual so the five vertical totals add up to the scenario pool. Common PwD overlaps those totals. The 2027 pool size is the predictor's existing assumption, not a newly reported participation number.

| Scenario | All appeared | General | EWS | OBC-NCL | SC | ST | Common PwD |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| low | 15,80,000 | 5,87,979 | 1,64,919 | 6,19,228 | 1,56,317 | 51,557 | 4,621 |
| mid | 16,15,000 | 5,77,011 | 1,82,220 | 6,39,245 | 1,62,460 | 54,064 | 4,933 |
| high | 16,50,000 | 5,77,259 | 1,93,141 | 6,56,317 | 1,67,350 | 55,933 | 5,148 |

## Evidence and derivation

1. **2026:** [College Pravesh](https://www.collegepravesh.com/insights/jee-main-2026-rank-vs-percentile/) publishes 239 usable CRL/percentile rows and separate rank/percentile series. Use the midpoint of each truncated percentile bin to join a category observation to the same-year CRL bridge, interpolating between the published CRL points. Combine repeated coordinates; leave the ambiguous displayed 100-percentile ties out of the join. Join values are inferred CRLs, not same-person rank triples. [Resonance's 2026 results](https://www.resonance.ac.in/applyonline/downloads/2026/yccp-resofast-leaflet-2027.pdf#page=23) supply paired checks used near the top: OBC-NCL 181 → 28 and SC 358 → 7.
2. **2025:** [Resonance's 2025 results](https://www.resonance.ac.in/results/jee-main-2025-rank.aspx) supply exact published CRL/category pairs from 40 sampled result pages. Two institution-hosted copies of final scorecards add OBC-NCL [278,157 → 97,401](https://cdnbbsr.s3waas.gov.in/s3kv05bce026efd1ab268088ebccd3afe3/uploads/2025/06/2025060194.pdf#page=1) at 81.1933956 percentile, and EWS [4,32,011 → 59,082](https://gtb4cec.org/uploads/documents/1752851538_JEE_Main_2025-S2P1_FINAL_RESULT.pdf#page=1) at 71.3770578. Each usable observation carries its own year. A weighted longest consistent subsequence excludes rank inversions and impossible count increments; duplicates count once. For example, EWS 3,021 → 698 is inconsistent with the surrounding 2025 sequence, so it was not used. [College Pravesh 2025](https://www.collegepravesh.com/insights/jee-main-2025-rank-vs-percentile/) publishes a CRL series only, so it is not a second category table.
3. **Fit and normalize:** Fit the cleaned 2026 cumulative ranks between observations in log-rank coordinates with a 0.1% uniform component to avoid flat real-valued ranks at sparse top-tail intervals. Transfer that shape to 2025 using the different 2025 total and category sizes; then pin the transferred CDF to the accepted 2025 pairs. Between sparse 2025 pairs, use the transferred shape rather than pretending every bracket is separately measured. For both years rescale rank positions by `1 + (rank - 1) × (target size - 1) / (source size - 1)`. Pin the last knot to the projected unique appeared count; the midpoint weights 2026 twice as much as 2025.
4. **Bands:** At reference CRL `x`, use the lower of the two historical shapes at `x − δ` and the higher at `x + δ`, where `δ = width × (x − 1) × (1 − (x − 1)/(1,650,000 − 1))`. Widths are 0.08 EWS, 0.06 OBC-NCL, 0.12 SC, 0.20 ST, and 0.35 common PwD. These are sensitivity choices for coverage and sample uncertainty, not confidence levels. They taper at the endpoints, leaving the two-year participation envelope at the tail. Evaluate lower and upper against the corresponding lower and upper **input CRL** and population scenarios before rounding. This combines CRL uncertainty and category density uncertainty rather than assuming one fixed ratio.
5. **Reserved PwD:** NTA supplies 4,314 and 4,800 unique common PwBD appearances in 2025 and 2026; College Pravesh supplies 17 usable 2026 interior common PwD samples. There is no verified subgroup series or exact subgroup ceiling in those releases. Allocate each common-PwD midpoint increment using the regular category's *marginal* share over that CRL bracket. Widen the subgroup planning bands using a 2.25× odds sensitivity in either direction and the outer common-PwD increments. Subgroup endpoints are projected sensitivity caps, not NTA subgroup counts. The subgroup midpoints and implied General-PwD residual fit inside the common total; individual low and high subgroup limits are not joint demographic scenarios.
6. **Cubic evaluation:** The website uses cubic Hermite interpolation in CRL coordinates. All three ordered bands share tangents at each knot. Therefore the difference between bands is the increasing cubic blend of the two knot gaps, with no crossing. For a segment of secant `d`, the derivative's three Bernstein controls are `s_left, 3d − s_left − s_right, s_right`. The loader and the builder require every control to be strictly between 0 and 1. The derivative is continuous across the knots, and no category rank can exceed CRL since the curves start at 1. Subgroup caps and ordered bands are checked in [the runnable verification script](../scripts/verify_jee_main_category_ranks.cjs). Displayed integer ranks can repeat; the derivative check applies before rounding.

| List | Accepted / usable candidates, 2025 | CRL span of retained 2025 observations | Accepted / joined or paired, 2026 | CRL span of retained 2026 observations |
|---|---:|---:|---:|---:|
| EWS | 98 / 100 | 789–12,84,162 | 123 / 123 | 29–14,48,794 |
| OBC-NCL | 249 / 255 | 578–13,10,354 | 148 / 148 | 29–15,13,063 |
| SC | 54 / 56 | 1,743–13,04,368 | 102 / 102 | 29–15,16,957 |
| ST | 31 / 31 | 43,368–13,03,424 | 89 / 89 | 146–15,31,698 |
| OPEN-PwD | 0 / 0 | — | 17 / 17 | 1,269–12,77,798 |

The lower and upper endpoints outside these observation spans are inferred. In particular, ST's earliest direct 2025 pair is around CRL 43,000, and the common PwD shape only has usable 2026 observations. At low ranks, use the planning band rather than treating any midpoint as an exact scorecard value.

The guardrails were not used as knots. For example, at CRL 4,00,000 the two normalized historical SC shapes give roughly 25,314 and 26,577, not 39,000–43,500. For ST they give roughly 6,667 and 7,256, not 11,800–13,500. These brackets sit inside both retained observation spans; the figures follow the observed shapes rather than an assumed seat share.

Sample two-year fits **2025 / 2026**, both rescaled to the 1.65M reference coordinate, before sensitivity widening. These inputs show the observed demographic shift, the borrowed shapes where evidence is sparse, and why the sanity-check ratios are not calibration targets.

| Reference CRL | EWS | OBC-NCL | SC | ST | Common PwD |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 75 / 108 | 161 / 173 | 15 / 20 | 7 / 9 | 1 / 1 |
| 15,000 | 1,955 / 1,992 | 3,555 / 3,799 | 361 / 395 | 97 / 119 | 14 / 15 |
| 1,00,000 | 14,234 / 15,044 | 31,606 / 32,362 | 3,694 / 3,994 | 818 / 969 | 140 / 150 |
| 4,00,000 | 55,886 / 59,984 | 1,42,589 / 1,44,656 | 25,314 / 26,577 | 6,667 / 7,256 | 749 / 799 |
| 13,00,000 | 1,46,415 / 1,61,767 | 5,00,880 / 5,07,819 | 1,20,300 / 1,24,443 | 38,826 / 40,727 | 3,555 / 3,792 |
| 16,50,000 | 1,72,225 / 1,93,141 | 6,46,662 / 6,56,317 | 1,63,242 / 1,67,350 | 53,841 / 55,933 | 4,825 / 5,148 |

### External cross-checks

Comparisons below were **not fitted as paired inputs**. Midpoints are back-scaled to the stated cohort size so ranks have the same denominator. Public uploads have not been authenticated with NTA; self-reports and rounded posts carry lower weight. The sample is small and nonrandom and does not establish expected 2027 error.

| Source | Year and list | Percentile if reported | CRL → category rank | Prior midpoint | Revised low / mid / high |
|---|---|---:|---:|---:|---:|
| [Public copy of final NTA scorecard](https://p.urbanpro.com/tv-prod/documents/187539-JEE-Main-2025-S2P1.pdf#page=1) | 2025 OBC-NCL | 96.8688211 | 47,585 → 13,856 | 14,695 | 12,959 / 14,088 / 15,182 |
| [Public copy of final NTA scorecard](https://www.scribd.com/document/1054598752/JEE-Main-2026-Scorecard) | 2026 OBC-NCL | 78.3676486 | 3,41,181 → 1,22,677 | 1,23,744 | 1,14,920 / 1,22,222 / 1,28,920 |
| [Public scorecard scan; rank values visible in transcription](https://www.scribd.com/document/1029365416/Jee-main-sc-rank-general-rank-score-card) | 2026 SC | — | 1,86,972 → 9,666 | 17,856 | 7,708 / 9,502 / 11,061 |
| [Coaching result pair; no percentile on result row](https://www.enjoywithsubject.in/results/) | 2026 EWS | — | 12,515 → 1,654 | 1,701 | 1,461 / 1,636 / 1,785 |
| [Self-report, percentile rounded; not authenticated](https://www.reddit.com/r/JEE/comments/1ss1f5f/hey_seniors_need_advice/) | 2026 EWS | 92.88 | 1,10,504 → 16,719 | 17,047 | 14,624 / 16,466 / 18,077 |
| [Public scorecard scan; OCR, corroborative only](https://www.scribd.com/document/1029338981/Resilt) | 2026 OBC-NCL | 35.3280165 | 10,43,511 → 4,03,117 | 4,16,451 | 3,89,758 / 4,01,720 / 4,11,518 |
| [Rounded low-percentile self-report; not authenticated](https://www.reddit.com/r/JEENEETards/comments/1tw38z1/tell_me_guys_what_to_do_and_please_jo_help_kar/) | 2026 EWS | — | 6,80,000 → 98,000 | 92,200 | 84,362 / 92,103 / 98,243 |

Among the first four external examples, mean absolute percentage error was 23.6% with the previous midpoint and 1.2% with the revised midpoint. The largest old miss in this small set was the SC scorecard at CRL 1,86,972. This is a local comparison against the selected examples, not a population accuracy claim.

Additional source checks: [ALLEN's rank FAQ](https://allen.in/jee-main/faqs), [Competishun's shift analysis](https://competishun.com/jee-main-2026-final-cutoff-marks-vs-percentile-shift-wise-analysis/), [MathonGo's score calculator](https://jee-main-score-calculator.mathongo.com/), [Motion's result overview](https://motion.ac.in/examinfo/jee-main-rank-list/), [Careers360's result coverage](https://news.careers360.com/jee-main-result-2026-session-2-out-live-jeemain-nta-nic-in-april-scorecard-link-cutoff-marks-percentile-air-rank-predictor-updates/amp), [Shiksha's marks/percentile guide](https://www.shiksha.com/engineering/articles/jee-main-marks-vs-percentile-blogId-28413), [Vedantu's rank guide](https://www.vedantu.com/jee-main/rank-vs-percentile), and [PW's CRL guide](https://www.pw.live/iit-jee/exams/crl-rank-in-jee-main). These explain scores, eligibility or broad CRL bands but did not provide another independently verifiable full CRL-to-category crosswalk. [Reddit examples](https://www.reddit.com/r/JEENEETards/comments/1vs93o7/seniors_plz_tell_me_your_crl_rank_vs_obc_rank_in/) are rounded self-reports; YouTube search yielded explanations rather than verified full lists, and Quora blocked access. An ST figure reported secondhand was not treated as a verified scorecard. CampusKit stores no names, application numbers or scorecard identifiers in the model.

## Full 28-knot grid

All entries are **low / midpoint / high** at the canonical CRL, before compounding with the user's CRL band and pool. Numbers in these tables are rounded for reading; the [dataset](../data/jee-main-category-ranks.json) preserves the real-valued knots.

| Reference CRL | EWS | OBC-NCL | SC | ST |
|---:|---:|---:|---:|---:|
| 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 |
| 100 | 6 / 8 / 10 | 11 / 13 / 14 | 2 / 2 / 3 | 1 / 1 / 1 |
| 250 | 16 / 22 / 27 | 33 / 38 / 42 | 3 / 4 / 5 | 1 / 2 / 2 |
| 500 | 33 / 46 / 56 | 69 / 80 / 88 | 7 / 9 / 11 | 3 / 4 / 5 |
| 1,000 | 68 / 97 / 117 | 149 / 169 / 184 | 13 / 18 / 22 | 6 / 8 / 10 |
| 2,500 | 194 / 262 / 310 | 415 / 457 / 496 | 34 / 47 / 57 | 14 / 20 / 25 |
| 5,000 | 477 / 578 / 654 | 928 / 1,024 / 1,111 | 82 / 103 / 121 | 27 / 39 / 49 |
| 7,500 | 788 / 910 / 1,012 | 1,481 / 1,655 / 1,812 | 143 / 171 / 198 | 40 / 57 / 72 |
| 10,000 | 1,107 / 1,254 / 1,357 | 2,037 / 2,314 / 2,537 | 203 / 241 / 281 | 53 / 75 / 96 |
| 15,000 | 1,780 / 1,980 / 2,158 | 3,274 / 3,717 / 4,019 | 316 / 383 / 449 | 79 / 112 / 142 |
| 20,000 | 2,442 / 2,706 / 2,960 | 4,589 / 5,145 / 5,616 | 428 / 530 / 628 | 104 / 148 / 187 |
| 30,000 | 3,765 / 4,168 / 4,575 | 7,409 / 8,202 / 8,856 | 671 / 851 / 1,006 | 154 / 219 / 277 |
| 40,000 | 5,114 / 5,696 / 6,212 | 10,431 / 11,455 / 12,368 | 951 / 1,193 / 1,408 | 204 / 289 / 369 |
| 50,000 | 6,408 / 7,138 / 7,860 | 13,496 / 14,710 / 15,892 | 1,275 / 1,576 / 1,856 | 253 / 368 / 494 |
| 65,000 | 8,449 / 9,482 / 10,335 | 18,224 / 19,845 / 21,382 | 1,795 / 2,207 / 2,590 | 343 / 521 / 696 |
| 80,000 | 10,553 / 11,730 / 12,890 | 23,033 / 25,097 / 26,893 | 2,350 / 2,858 / 3,423 | 456 / 686 / 910 |
| 1,00,000 | 13,165 / 14,774 / 16,201 | 29,625 / 32,110 / 34,350 | 3,127 / 3,894 / 4,603 | 619 / 919 / 1,210 |
| 1,25,000 | 16,576 / 18,625 / 20,413 | 37,988 / 41,086 / 43,935 | 4,287 / 5,277 / 6,243 | 840 / 1,234 / 1,639 |
| 1,50,000 | 20,062 / 22,508 / 24,656 | 46,572 / 50,245 / 53,619 | 5,561 / 6,765 / 7,947 | 1,089 / 1,602 / 2,129 |
| 2,00,000 | 26,925 / 30,266 / 32,958 | 63,874 / 68,622 / 72,946 | 8,238 / 10,163 / 11,834 | 1,687 / 2,443 / 3,260 |
| 2,50,000 | 33,799 / 37,691 / 40,956 | 81,474 / 87,158 / 92,400 | 11,410 / 13,734 / 15,942 | 2,380 / 3,450 / 4,523 |
| 3,00,000 | 40,366 / 44,928 / 48,652 | 99,296 / 1,06,029 / 1,12,140 | 14,814 / 17,683 / 20,454 | 3,218 / 4,564 / 5,918 |
| 4,00,000 | 52,941 / 58,618 / 63,357 | 1,35,730 / 1,43,967 / 1,51,546 | 22,222 / 26,156 / 29,939 | 5,197 / 7,060 / 9,063 |
| 5,50,000 | 70,396 / 77,801 / 83,796 | 1,91,779 / 2,01,728 / 2,11,547 | 34,838 / 40,182 / 45,416 | 8,817 / 11,582 / 14,334 |
| 7,50,000 | 92,564 / 1,00,894 / 1,07,497 | 2,68,727 / 2,81,011 / 2,92,622 | 54,179 / 60,682 / 67,030 | 14,970 / 18,409 / 21,970 |
| 10,00,000 | 1,17,147 / 1,28,125 / 1,34,979 | 3,68,777 / 3,82,100 / 3,93,370 | 80,876 / 87,867 / 94,747 | 24,141 / 27,959 / 31,654 |
| 13,00,000 | 1,44,775 / 1,56,650 / 1,63,900 | 4,93,602 / 5,05,506 / 5,14,589 | 1,16,091 / 1,23,062 / 1,28,601 | 36,636 / 40,093 / 43,092 |
| 16,50,000 | 1,72,225 / 1,86,169 / 1,93,141 | 6,46,662 / 6,53,099 / 6,56,317 | 1,63,242 / 1,65,981 / 1,67,350 | 53,841 / 55,235 / 55,933 |

### PwD planning bands

| Reference CRL | OPEN-PwD | EWS-PwD | OBC-NCL-PwD | SC-PwD | ST-PwD |
|---:|---:|---:|---:|---:|---:|
| 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 |
| 100 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 |
| 250 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 |
| 500 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 |
| 1,000 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 |
| 2,500 | 1 / 2 / 2 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 | 1 / 1 / 1 |
| 5,000 | 2 / 5 / 6 | 1 / 1 / 2 | 1 / 2 / 3 | 1 / 1 / 1 | 1 / 1 / 1 |
| 7,500 | 4 / 6 / 9 | 1 / 2 / 3 | 1 / 2 / 4 | 1 / 1 / 1 | 1 / 1 / 1 |
| 10,000 | 5 / 9 / 13 | 1 / 2 / 4 | 1 / 3 / 6 | 1 / 1 / 2 | 1 / 1 / 1 |
| 15,000 | 8 / 15 / 22 | 1 / 3 / 6 | 2 / 5 / 10 | 1 / 1 / 2 | 1 / 1 / 1 |
| 20,000 | 12 / 21 / 31 | 2 / 4 / 9 | 2 / 6 / 14 | 1 / 2 / 3 | 1 / 1 / 1 |
| 30,000 | 20 / 34 / 50 | 2 / 6 / 14 | 4 / 10 / 24 | 1 / 2 / 4 | 1 / 1 / 2 |
| 40,000 | 28 / 48 / 71 | 3 / 8 / 20 | 5 / 15 / 35 | 1 / 2 / 6 | 1 / 1 / 2 |
| 50,000 | 37 / 63 / 92 | 3 / 10 / 26 | 7 / 20 / 46 | 2 / 3 / 7 | 1 / 1 / 2 |
| 65,000 | 51 / 87 / 126 | 5 / 14 / 36 | 9 / 28 / 64 | 2 / 4 / 10 | 1 / 2 / 3 |
| 80,000 | 66 / 112 / 162 | 6 / 17 / 46 | 12 / 37 / 84 | 2 / 5 / 14 | 1 / 2 / 4 |
| 1,00,000 | 87 / 147 / 211 | 7 / 23 / 60 | 16 / 49 / 111 | 3 / 7 / 19 | 1 / 2 / 5 |
| 1,25,000 | 115 / 192 / 275 | 9 / 30 / 79 | 22 / 65 / 146 | 3 / 9 / 27 | 2 / 3 / 7 |
| 1,50,000 | 144 / 239 / 341 | 11 / 37 / 98 | 28 / 82 / 184 | 4 / 12 / 35 | 2 / 4 / 9 |
| 2,00,000 | 208 / 339 / 478 | 16 / 53 / 139 | 41 / 119 / 262 | 6 / 19 / 54 | 2 / 5 / 14 |
| 2,50,000 | 277 / 444 / 620 | 21 / 68 / 178 | 55 / 158 / 342 | 8 / 26 / 75 | 3 / 7 / 21 |
| 3,00,000 | 352 / 553 / 765 | 27 / 84 / 219 | 71 / 199 / 426 | 11 / 35 / 99 | 4 / 10 / 28 |
| 4,00,000 | 516 / 783 / 1,068 | 37 / 115 / 298 | 106 / 286 / 601 | 18 / 55 / 151 | 5 / 16 / 44 |
| 5,50,000 | 800 / 1,162 / 1,608 | 55 / 164 / 432 | 168 / 432 / 917 | 30 / 90 / 253 | 9 / 27 / 80 |
| 7,50,000 | 1,279 / 1,788 / 2,303 | 81 / 236 / 590 | 276 / 680 / 1,332 | 53 / 154 / 394 | 17 / 48 / 131 |
| 10,00,000 | 2,058 / 2,632 / 3,185 | 121 / 328 / 780 | 457 / 1,022 / 1,865 | 93 / 246 / 584 | 30 / 81 / 203 |
| 13,00,000 | 3,213 / 3,713 / 4,160 | 169 / 431 / 987 | 713 / 1,466 / 2,525 | 154 / 373 / 833 | 50 / 124 / 297 |
| 16,50,000 | 4,825 / 5,040 / 5,148 | 222 / 543 / 1,215 | 1,038 / 2,026 / 3,350 | 231 / 536 / 1,151 | 76 / 182 / 419 |
