#!/usr/bin/env python3
"""Audit matched NEET closing AIRs. For the MCC cross-check, pass --mcc-dir
with the six final PDFs listed in reports/neet_predictor_audit.md (PyMuPDF).
"""

from __future__ import annotations

import argparse
from bisect import bisect_right
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
from statistics import median, quantiles

from rebuild_neet_clean import AIR, DATASET, RESERVED_CATEGORIES, SCORE_DATASET


TIERS = {"MBBS": (1, 6_000, 12_000, 18_000, 26_000, 40_000),
         "BDS": (1, 28_000, 35_000, 40_000, 55_000)}

# Each PDF has a stable table grid. x-coordinates are in displayed page points
# after rotation, not character offsets; this retains multiline PwD cells.
ROUND_1_LAYOUT = ((44.9, 89.8), (89.8, 179.6, 538.9, 651.2, 696.1, 752.2, 842))
ROUND_3_LAYOUT = ((0, 53.1), (697.9, 743.4, 872.4, 971.0, 1024.1, 1084.8, 1130.3, 1191))
MCC_EDITIONS = {
    "25r1": ("2025/08/20250813289226788.pdf", 2, ROUND_1_LAYOUT),
    "25r2": ("2025/09/202509182057444522.pdf", 2,
             ((33.2, 79.6), (377.9, 437.6, 530.4, 623.2, 676.2, 729.3, 782.3, 842))),
    "25r3": ("2025/10/202510231856675154.pdf", 1, ROUND_3_LAYOUT),
    "26r1": ("2026/08/20260824606525705.pdf", 2, ROUND_1_LAYOUT),
    "26r2": ("2026/09/20260912351980769.pdf", 2,
             ((0, 46.4), (358.0, 417.7, 550.3, 636.5, 689.5, 735.9, 782.3, 842))),
    "26r3": ("2026/10/202610011801857474.pdf", 2, ROUND_3_LAYOUT),
}
MCC_DOWNLOAD = "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/"
SEAT_CATEGORIES = ("UR", *RESERVED_CATEGORIES)
FOOTER_DATE = re.compile(r"\d{2}-\d{2}-20\d{2}")


def local_rounds(records):
    counts = Counter()
    rounds = defaultdict(lambda: defaultdict(dict))
    for college in records:
        for row in college.get("historicalCutoffs", []):
            counts["history"] += 1
            if row.get("rankBasis") != AIR:
                continue
            counts["AIR"] += 1
            if row.get("quota") != "AIQ" or row.get("seatQuota") != "All India":
                continue
            category = row["category"]
            if row.get("seatCategory", category) != category:
                counts["seatLabelMismatch"] += 1
                continue
            if category not in SEAT_CATEGORIES or not row.get("closingRank"):
                continue
            edition = f'{row["year"]} {row["round"]}'
            group = rounds[edition][college["college"], college["course"]]
            group[category] = max(group.get(category, 0), row["closingRank"])
            counts["allIndiaAIRUsed"] += 1
            if "seatCategory" not in row:
                counts["withoutExplicitSeatLabel"] += 1
    return counts, rounds


def allotment_cells(page, rank_column, bounds, pdf):
    words = []
    starts = []
    footer_y = page.rect.height
    rotation = page.rotation_matrix
    for *coordinates, value, _, _, _ in page.get_text("words"):
        box = pdf.Rect(coordinates) * rotation
        x, y = (box.x0 + box.x1) / 2, round(box.y0, 1)
        if FOOTER_DATE.fullmatch(value) and y > page.rect.height - 23:
            footer_y = min(footer_y, y)
        if rank_column[0] < x < rank_column[1] and value.isascii() and value.isdigit() and len(value) <= 7:
            starts.append((y - .2, int(value)))
        elif bounds[0] < x < bounds[-1]:
            words.append((y, x, value))
    starts.sort()
    row_offsets = [y for y, _ in starts]
    cells = defaultdict(list)
    for y, x, value in sorted(words):
        row = bisect_right(row_offsets, y) - 1
        if row >= 0 and y < footer_y:
            cells[row, bisect_right(bounds, x) - 1].append(value)
    for row, (_, rank) in enumerate(starts):
        yield rank, [" ".join(cells[row, column]) for column in range(len(bounds) - 1)]


def mcc_round(path, skip_pages, layout):
    import pymupdf

    groups = defaultdict(dict)
    count = 0
    with pymupdf.open(path) as document:
        for page_number in range(skip_pages, len(document)):
            for rank, cells in allotment_cells(document[page_number], *layout, pymupdf):
                quota, college, course, category = cells[:4]
                seat = "UR" if category == "Open" else category
                # Round 2/3 reports include previous-round results, and
                # rows for retained/no-upgrade seats. Use new offers only.
                if quota != "All India" or course not in TIERS or seat not in SEAT_CATEGORIES or not college:
                    continue
                if not cells[-1].lower().startswith(("allotted", "alloted", "fresh allotted", "fresh alloted", "upgraded")):
                    continue
                college = re.sub(r"\s*([,.()&])\s*", r"\1", college).casefold()
                group = groups[college, course]
                group[seat] = max(group.get(seat, 0), rank)
                count += 1
    if not groups:
        raise ValueError(f"No All India MBBS/BDS seats read from {path}; check the PDF edition")
    return count, groups


def summarize(groups):
    summary = {}
    for course, boundaries in TIERS.items():
        rows = [ranks for (_, program), ranks in groups.items() if program == course]
        tiers = []
        for start, end in zip(boundaries, boundaries[1:]):
            matched = [r for r in rows if start <= r.get("UR", 0) < end and len(r) > 1]
            samples = {}
            for category in RESERVED_CATEGORIES:
                values = [r[category] / r["UR"] for r in matched if category in r]
                if not values:
                    continue
                stats = {"pairs": len(values), "median": round(median(values), 3)}
                if len(values) >= 4:
                    stats["iqr"] = [round(x, 3) for x in quantiles(values, n=4, method="inclusive")[::2]]
                samples[category] = stats
            tiers.append({"range": [start, end], "ur": round(median(r["UR"] for r in matched)) if matched else None,
                          "categories": samples})
        summary[course] = {
            "maxClosingAIR": {cat: max((r.get(cat, 0) for r in rows), default=0) for cat in SEAT_CATEGORIES},
            "tiers": tiers,
        }
    return summary


def category_model(pooled, scores):
    courses = {}
    for course, info in pooled.items():
        courses[course] = []
        for tier in info["tiers"]:
            paired = tier["categories"]
            if any(paired.get(cat, {}).get("pairs", 0) < 10 for cat in RESERVED_CATEGORIES):
                raise ValueError(f"Insufficient paired {course} evidence for tier {tier['range']}")
            courses[course].append({
                "urTier": tier["range"], "ur": tier["ur"],
                "multipliers": {cat: item["median"] for cat, item in paired.items()},
                "pairs": {cat: item["pairs"] for cat, item in paired.items()},
            })
    pool = scores["candidatePool"]["low"]
    percentiles = scores["qualificationPercentiles"]
    return {
        "method": "Median of same-college, same-course, same-round AIR ratios by allotted-seat category. "
                  "Fit to MCC All India 2025/2026 Rounds 1–3; compare with the local historical archive, "
                  "which partly overlaps and is not counted twice. Interpolate reserved closing AIR at "
                  "each median UR anchor; beyond the last tier hold the additive gap constant.",
        "scope": "Unsourced reserved government AIQ and supported government-quota SQ rows only. SQ "
                 "borrows the MCC pattern as a planning proxy, not a fit to state data. Open management "
                 "and unreserved deemed scenarios use UR × 1.0. Exact sourced ranks are unchanged.",
        "ceilingBasis": "Planning brakes at the low pool (23.2L) × (1 − qualifying percentile). "
                        "This is not a legal AIR cutoff; qualification is score/percentile based.",
        "maxAIR": {cat: round(pool * (100 - percentiles["open" if cat == "EWS" else "reserved"]) / 100)
                   for cat in RESERVED_CATEGORIES},
        "tiers": courses,
        "audit": "reports/neet_predictor_audit.md",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=DATASET)
    parser.add_argument("--mcc-dir", type=Path, help="directory with neet-mcc-25r1.pdf through neet-mcc-26r3.pdf")
    parser.add_argument("--write-model", type=Path, help="write audited tier config (requires --mcc-dir)")
    args = parser.parse_args()
    if args.write_model and not args.mcc_dir:
        parser.error("--write-model requires all six final MCC PDFs in --mcc-dir")

    dataset = json.loads(args.dataset.read_bytes())
    counts, local = local_rounds(dataset["records"])
    report = {"localRows": dict(counts), "localByRound": {k: summarize(rows) for k, rows in local.items()}}
    if args.mcc_dir:
        if not all((args.mcc_dir / f"neet-mcc-{edition}.pdf").is_file() for edition in MCC_EDITIONS):
            parser.error("--mcc-dir must contain all six final MCC PDFs listed in the audit")
        by_round, sources = {}, {}
        for edition, (url, skip_pages, layout) in MCC_EDITIONS.items():
            count, groups = mcc_round(args.mcc_dir / f"neet-mcc-{edition}.pdf", skip_pages, layout)
            by_round[edition] = groups
            sources[edition] = {"source": MCC_DOWNLOAD + url, "allotments": count, "byCourse": summarize(groups)}
        pooled = {(f"{edition}|{college}", course): ranks for edition, rows in by_round.items()
                  for (college, course), ranks in rows.items()}
        report.update(mccByRound=sources, mccPooled=summarize(pooled))
        if args.write_model:
            scores = json.loads(SCORE_DATASET.read_bytes())
            model = category_model(report["mccPooled"], scores)
            args.write_model.write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
