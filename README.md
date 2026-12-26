# Arbitration Cost Calculator (`@orbidlegal/arbitration-cost`)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25657812.svg)](https://doi.org/10.5281/zenodo.25657812)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)
[![Node.js >=18](https://img.shields.io/badge/node-%3E%3D18-339933.svg)](package.json)

Zero-dependency deterministic international arbitration cost engine, CLI, and machine-readable fee schedule dataset covering **SIAC (2025 Rules)**, **HKIAC (2024 Rules, registration fee and threshold)**, **ICC (2026 Scales with date-gated Appendix V thresholds)**, and **DIS (2018 Rules / Annex 2 effective 1 March 2026)**.

Try the interactive web version at [orbidlegal.com/tools/arbitration-cost/icc](https://orbidlegal.com/tools/arbitration-cost/icc).

## Highlights

- **Zero runtime dependencies**: Pure Node.js `>=18` ESM package (`src/index.mjs`) with full TypeScript definitions (`src/index.d.ts`).
- **Date-gated ICC 2026 expedited procedure check**: Evaluates Appendix V Art. 1(3)-(4) thresholds strictly against the arbitration agreement date (`2017-03-01` to `2020-12-31`: USD 2M; `2021-01-01` to `2026-05-31`: USD 3M; `2026-06-01` onward: USD 4M).
- **No invented numbers**: HKIAC Schedule 1 and 3 ad-valorem admin and tribunal fee tiers are intentionally `null` (`pending_v1_1`) until line-by-line confirmation against the published fee table. Only the confirmed HKD 10,000 registration fee and HKD 50M expedited procedure threshold are emitted.
- **Machine-readable for AI agents and CI**: Includes `--json`, `data/schedules.json`, and `SKILL.md` with YAML frontmatter.
- **Citable and reproducible**: Includes `CITATION.cff` and `.zenodo.json` ready for DOI archival.

## Quick Start (CLI)

```bash
# Run directly from a cloned checkout
node bin/cli.mjs --amount 500000 --compare

# Or after npm install (global or npx once published)
arbitration-cost --amount 2000000 --tribunal 3 --compare

# Single institution with date-gated ICC expedited procedure check (JSON output)
arbitration-cost --amount 3500000 --institution icc --date 2026-06-01 --json

# Flag Mainland China interim asset-preservation eligibility
arbitration-cost --amount 2500000 --corridor china_hk_mainland_assets --china-interim

# List official schedules, native currencies, fixed reference FX rates, and URLs
arbitration-cost --list --json
```

### CLI Options

| Flag | Description | Default |
| --- | --- | --- |
| `--amount <usd>` | Dispute amount in USD (modeled range: `50,000` to `50,000,000`) | Required (unless `--list`) |
| `--institution <id>` | Show one institution (`siac`, `hkiac`, `icc`, `dis`) | All 4 (`--compare`) |
| `--compare` | Side-by-side comparison across all 4 institutions | Default |
| `--tribunal <1\|3>` | Arbitrator count (`1` sole, `3` panel) | `1` |
| `--corridor <id>` | Corridor (`china_se_asia`, `china_europe`, `china_hk_mainland_assets`, `us_apac_saas`) | `china_se_asia` |
| `--china-interim` | Require Mainland China interim asset-preservation eligibility | `false` |
| `--date <YYYY-MM-DD>` | ICC arbitration agreement date for Appendix V expedited screen | Unset |
| `--json` | Emit machine-readable JSON output | `false` |
| `--list` | List supported schedules, FX rates, and official rule URLs | `false` |
| `-h`, `--help` | Show help | |
| `-v`, `--version` | Show package version | |

## Sample Comparison Tables

All values below are generated directly by running `node bin/cli.mjs --amount <usd> --tribunal <1|3> --compare` (two-party dispute, excluding taxes, counsel fees, and hearing expenses).

### USD $500,000 Dispute

| Institution | Currency | Filing | Admin (1 / 3 arb) | Tribunal (1 arb) | Total (1 arb) | Tribunal (3 arb) | Total (3 arb) | Expedited |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| SIAC | SGD | $2,250 | $8,750 | $32,500 | $43,500 | $97,500 | $108,500 | N/A |
| HKIAC | HKD | $1,280 | Pending v1.1 | Pending v1.1 | Pending v1.1 | Pending v1.1 | Pending v1.1 | Eligible (HKD 50M (EP)) |
| ICC | USD | $5,000 | $14,723 | $43,990 | $58,713 | $131,970 | $146,693 | N/A |
| DIS | EUR | $0 | $5,540 | $20,462 | $26,002 | $51,942 | $57,482 | Annex 4 |

### USD $2,000,000 Dispute

| Institution | Currency | Filing | Admin (1 / 3 arb) | Tribunal (1 arb) | Total (1 arb) | Tribunal (3 arb) | Total (3 arb) | Expedited |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| SIAC | SGD | $2,250 | $20,000 | $71,250 | $93,500 | $213,750 | $236,000 | N/A |
| HKIAC | HKD | $1,280 | Pending v1.1 | Pending v1.1 | Pending v1.1 | Pending v1.1 | Pending v1.1 | Eligible (HKD 50M (EP)) |
| ICC | USD | $5,000 | $29,904 | $100,170 | $130,074 | $300,510 | $330,414 | N/A |
| DIS | EUR | $0 | $15,940 | $51,272 | $67,212 | $130,152 | $146,092 | Annex 4 |

Notes:
- **ICC filing fee credit**: ICC's USD 5,000 filing fee is credited against the advance on costs, so `totalInstitutionalUsd = adminFeeUsd + tribunalFeeUsd`.
- **ICC expedited threshold**: Shown as `N/A` above because `--date` was omitted. Pass `--date YYYY-MM-DD` to evaluate Appendix V Art. 1(3)-(4).
- **HKIAC ad-valorem tiers**: Intentionally `null` (`Pending v1.1`). See [`data/schedules.json`](data/schedules.json).

## JavaScript / TypeScript API

```ts
import {
  evaluateArbitrationCost,
  calculateInstitutionCost,
  eurToUsd,
  usdToEur,
  SCHEDULES,
  FX_TO_USD,
} from "@orbidlegal/arbitration-cost";

const comparison = evaluateArbitrationCost({
  disputeAmountUsd: 1_000_000,
  arbitratorCount: 1,
  corridorFocus: "china_se_asia",
  needChinaInterimMeasures: false,
  iccAgreementDate: "2026-06-01",
});

console.log(comparison.recommendedInstitution); // "siac"
console.log(comparison.lowestInstitutionalUsd, comparison.highestInstitutionalUsd);

const iccOnly = calculateInstitutionCost("icc", comparison.input);
console.log(iccOnly.totalInstitutionalUsd, iccOnly.expeditedEligible);
```

You can also import the machine-readable fee schedules directly:

```js
import schedules from "@orbidlegal/arbitration-cost/schedules.json" with { type: "json" };
```

## Official Fee Schedules & Reference FX

Fixed planning reference exchange rates (`USD` per 1 unit of native currency, not live market quotes):

| Institution | Schedule | Native Currency | Fixed FX to USD | Ad-Valorem Status | Official Source |
| --- | --- | --- | ---: | --- | --- |
| SIAC | SIAC Rules 2025 (effective 2025-01-01) | SGD | `0.75` | Modeled | [siac.org.sg/siac-rules-2025](https://siac.org.sg/siac-rules-2025) |
| HKIAC | HKIAC 2024 Rules (monetary updates 2026-01-01) | HKD | `0.128` | `pending_v1_1` (`null` tiers) | [hkiac.org/.../hkiac-administered-2024](https://www.hkiac.org/arbitration/rules-practice-notes/hkiac-administered-2024) |
| ICC | ICC 2026 Scales (Appendix V update 2026-06-01) | USD | `1.0` | Modeled | [iccwbo.org/.../2026-arbitration-rules](https://iccwbo.org/dispute-resolution/dispute-resolution-services/arbitration/rules-procedure/2026-arbitration-rules/) |
| DIS | DIS 2018 Rules / Annex 2 (effective 2026-03-01) | EUR | `1.08` | Modeled | [disarb.org/.../dis-rules](https://www.disarb.org/en/tools-for-dis-proceedings/dis-rules) |

## Development & Testing

```bash
node --test
```

The test suite runs on Node.js 18, 20, and 22 via GitHub Actions with zero dev dependencies.

## Related Resources

- Interactive web calculator: [orbidlegal.com/tools/arbitration-cost/icc](https://orbidlegal.com/tools/arbitration-cost/icc)
- Fixed-fee cross-border contract review: [orbidlegal.com/fixed-fee-cross-border-contract-review](https://orbidlegal.com/fixed-fee-cross-border-contract-review)
- Open-source cross-border contract templates, checklists, benchmark, and MCP server: [github.com/orbidlegal/cross-border-legal-playbooks](https://github.com/orbidlegal/cross-border-legal-playbooks)

## Scope Notice

Commercial planning reference only. Orbid Legal (operated by Galaxias Inc., United States) is not a law firm and does not give legal advice. Confirm current institutional schedules and seats with independent licensed local counsel.

## License

MIT License. Copyright (c) 2026 Galaxias Inc. / Orbid Legal.
