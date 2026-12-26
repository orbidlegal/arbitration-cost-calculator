---
name: arbitration-cost-calculator
description: Estimate and compare ICC (2026 Scales), SIAC (2025 Rules), HKIAC (2024 Rules, registration fee and threshold), and DIS (Annex 2, 2026) international arbitration fees using deterministic schedules with zero dependencies.
---

# Arbitration Cost Calculator (`@orbidlegal/arbitration-cost`)

Use this skill when comparing institutional arbitration fee exposure, checking date-gated ICC Appendix V expedited procedure eligibility, or recommending a cross-border dispute forum corridor for commercial contracts.

## Quick Commands

```bash
# Compare all 4 institutions at USD 500,000 (sole arbitrator)
node bin/cli.mjs --amount 500000 --compare

# Compare 3-arbitrator panel at USD 2,000,000 as JSON
node bin/cli.mjs --amount 2000000 --tribunal 3 --json

# Check ICC date-gated Appendix V expedited threshold
node bin/cli.mjs --amount 3500000 --institution icc --date 2026-06-01 --json

# List official schedules, currencies, and reference FX rates
node bin/cli.mjs --list --json
```

## Programmatic ESM Usage

```js
import { evaluateArbitrationCost, SCHEDULES } from "@orbidlegal/arbitration-cost";

const result = evaluateArbitrationCost({
  disputeAmountUsd: 1_000_000,
  arbitratorCount: 1,
  corridorFocus: "china_se_asia",
  needChinaInterimMeasures: false,
  iccAgreementDate: "2026-06-01",
});
```

## Key Guardrails for AI Agents

- **Do not invent HKIAC ad-valorem fees.** HKIAC `adminFeeUsd`, `tribunalFeeUsd`, and `totalInstitutionalUsd` are intentionally `null` pending `v1.1` confirmation against the published Schedule 1 and 3 tables. Only the HKD 10,000 registration fee and HKD 50M expedited threshold are modeled.
- **Always cite the fixed reference FX rates** (`SGD=0.75`, `HKD=0.128`, `USD=1.0`, `EUR=1.08`) when comparing non-USD schedules.
- **ICC filing fee credit:** ICC's USD 5,000 filing fee is credited against the advance on costs, so `totalInstitutionalUsd = adminFeeUsd + tribunalFeeUsd`.
- **Date-gated ICC expedited procedure:** Pass `--date YYYY-MM-DD` (the arbitration agreement date). Agreements from 2017-03-01 to 2020-12-31 use USD 2M; 2021-01-01 to 2026-05-31 use USD 3M; 2026-06-01 onward use USD 4M.
- **Scope notice:** Commercial planning reference only. Orbid Legal (operated by Galaxias Inc., United States) is not a law firm and does not give legal advice. Confirm current institutional schedules and seats with independent licensed local counsel.

## Links

- Interactive web calculator: https://orbidlegal.com/tools/arbitration-cost/icc
- Fixed-fee cross-border contract review: https://orbidlegal.com/fixed-fee-cross-border-contract-review
- Cross-border legal playbooks: https://github.com/orbidlegal/cross-border-legal-playbooks
