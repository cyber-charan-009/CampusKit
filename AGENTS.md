# CampusKit repository notes

## NEET UG predictor

- The browser reads [neet-score-ranks.json](data/neet-score-ranks.json) for the Tough (2025), Moderate (2026), and Easy (2024) score-to-AIR bands. The legacy `scoreToRank` table is retained for compatibility but is not the live curve. Separate published results, modeled tails, and the assumed 2027 turnout.
- Use [rebuild_neet_clean.py](scripts/rebuild_neet_clean.py) with `--refresh-proxies` to update the published NEET catalog. Do not replace the published roster with the legacy TXT initializer or the generic source-ingestion output. Preserve `historicalCutoffs`, exact active AIR rows, unmatched evidence, all fee schedules, stipends, and bonds. Reserved proxies use comparable AIR tiers; open management and unreserved deemed seats get no caste advantage. Do not convert state merit ranks into AIR.
- Keep the qualification gate separate from the AIR estimate. Below-band marks still yield an AIR but no matches; borderline rows are reference only. Known AIR does not certify qualification.
- Run `node scripts/verify_neet_predictor.cjs` after changing NEET scores, qualification, or match logic. See the [NEET audit](reports/neet_predictor_audit.md) for sources and how to reproduce the official round cross-check. Keep NEET-only updates from changing JEE or KCET/COMEDK data or behavior, SEO/analytics/ads, or theme tokens.
