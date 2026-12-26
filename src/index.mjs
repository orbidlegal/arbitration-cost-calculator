/**
 * Zero-dependency deterministic arbitration cost engine covering SIAC, HKIAC,
 * ICC, and DIS standard institutional fee schedules.
 *
 * Commercial planning reference only. Orbid Legal (operated by Galaxias Inc.,
 * United States) is not a law firm and does not give legal advice. Confirm
 * current institutional schedules and seats with independent licensed local
 * counsel.
 */

export const ARBITRATION_INSTITUTIONS = Object.freeze([
  "siac",
  "hkiac",
  "icc",
  "dis",
]);

export const DISPUTE_CORRIDOR_FOCUSES = Object.freeze([
  "china_se_asia",
  "china_europe",
  "china_hk_mainland_assets",
  "us_apac_saas",
]);

export const MIN_DISPUTE_AMOUNT_USD = 50_000;
export const MAX_DISPUTE_AMOUNT_USD = 50_000_000;

/** Reference FX planning rates (USD per 1 unit) for transparent multi-currency comparison. */
export const FX_TO_USD = Object.freeze({
  SGD: 0.75,
  HKD: 0.128,
  USD: 1.0,
  EUR: 1.08,
});

/** Verified institutional schedule metadata and official rule URLs. */
export const SCHEDULES = Object.freeze({
  siac: Object.freeze({
    id: "siac",
    code: "SIAC",
    name: "Singapore International Arbitration Centre",
    scheduleLabel: "SIAC Rules 2025",
    rulesEdition: "SIAC Rules, 7th edition, Schedule of Fees",
    effectiveDate: "2025-01-01",
    nativeCurrency: "SGD",
    fxToUsd: FX_TO_USD.SGD,
    filingFeeNative: 3_000,
    filingFeeCredited: false,
    adValoremStatus: "modeled",
    chinaInterimMeasuresEligible: false,
    expeditedThresholdLabel: "",
    officialUrl: "https://siac.org.sg/siac-rules-2025",
  }),
  hkiac: Object.freeze({
    id: "hkiac",
    code: "HKIAC",
    name: "Hong Kong International Arbitration Centre",
    scheduleLabel: "HKIAC 2024 Rules",
    rulesEdition: "HKIAC Administered Arbitration Rules 2024 (monetary changes effective 1 January 2026)",
    effectiveDate: "2026-01-01",
    nativeCurrency: "HKD",
    fxToUsd: FX_TO_USD.HKD,
    filingFeeNative: 10_000,
    filingFeeCredited: false,
    adValoremStatus: "pending_v1_1",
    chinaInterimMeasuresEligible: true,
    expeditedThresholdLabel: "HKD 50M (EP)",
    officialUrl: "https://www.hkiac.org/arbitration/rules-practice-notes/hkiac-administered-2024",
  }),
  icc: Object.freeze({
    id: "icc",
    code: "ICC",
    name: "ICC International Court of Arbitration",
    scheduleLabel: "ICC 2026 Scales",
    rulesEdition: "ICC Arbitration Rules 2026, Part II Arts. 1, 2 and 5, Appendix III Art. 1(1), and Appendix V Art. 1(3)-(4)",
    effectiveDate: "2026-06-01",
    nativeCurrency: "USD",
    fxToUsd: FX_TO_USD.USD,
    filingFeeNative: 5_000,
    filingFeeCredited: true,
    adValoremStatus: "modeled",
    chinaInterimMeasuresEligible: true,
    expeditedThresholdLabel: "Date-gated (USD 2M / 3M / 4M)",
    officialUrl: "https://iccwbo.org/dispute-resolution/dispute-resolution-services/arbitration/rules-procedure/2026-arbitration-rules/",
  }),
  dis: Object.freeze({
    id: "dis",
    code: "DIS",
    name: "German Arbitration Institute (DIS)",
    scheduleLabel: "DIS 2018 Rules / Annex 2 (2026)",
    rulesEdition: "DIS 2018 Arbitration Rules, Annex 2 (applicable from 1 March 2026)",
    effectiveDate: "2026-03-01",
    nativeCurrency: "EUR",
    fxToUsd: FX_TO_USD.EUR,
    filingFeeNative: 0,
    filingFeeCredited: false,
    adValoremStatus: "modeled",
    chinaInterimMeasuresEligible: false,
    expeditedThresholdLabel: "Annex 4",
    officialUrl: "https://www.disarb.org/en/tools-for-dis-proceedings/dis-rules",
  }),
});

/**
 * Validate a `YYYY-MM-DDTHH:mm` calendar timestamp strictly.
 * @param {string | null | undefined} raw
 * @returns {string | null}
 */
function parseDateTimeLocalParam(raw) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) || Number(raw.slice(0, 4)) < 100) {
    return null;
  }
  const date = new Date(`${raw}:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === raw
    ? raw
    : null;
}

/**
 * Validate a `YYYY-MM-DD` calendar date string strictly (rejects impossible dates such as 2026-02-29).
 * @param {string | null | undefined} raw
 * @returns {string | null}
 */
export function parseDateParam(raw) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  return parseDateTimeLocalParam(`${raw}T00:00`) ? raw : null;
}

/**
 * Planning conversion from EUR to USD using the fixed reference FX rate.
 * @param {number} eur
 * @returns {number}
 */
export function eurToUsd(eur) {
  return Math.round(eur * FX_TO_USD.EUR);
}

/**
 * Planning conversion from USD to EUR using the fixed reference FX rate.
 * @param {number} usd
 * @returns {number}
 */
export function usdToEur(usd) {
  return Math.round(usd / FX_TO_USD.EUR);
}

/**
 * Clamp a dispute amount in USD into the modeled range [50,000, 50,000,000].
 * @param {number} raw
 * @returns {number}
 */
function clampAmount(raw) {
  if (!Number.isFinite(raw)) return 1_000_000;
  return Math.min(MAX_DISPUTE_AMOUNT_USD, Math.max(MIN_DISPUTE_AMOUNT_USD, raw));
}

/**
 * Evaluate a bracketed fee schedule: `[upper, base, rate?]`.
 * @param {number} amount
 * @param {readonly (readonly [number, number] | readonly [number, number, number])[]} tiers
 * @returns {number}
 */
function tierFee(amount, tiers) {
  let lower = 0;
  for (const [upper, base, rate = 0] of tiers) {
    if (amount <= upper) return base + (amount - lower) * rate;
    lower = upper;
  }
  throw new RangeError("Dispute amount outside the modeled schedule");
}

/**
 * Evaluate a marginal/progressive fee schedule: `[upper, rate]`.
 * @param {number} amount
 * @param {number} base
 * @param {readonly (readonly [number, number])[]} tiers
 * @returns {number}
 */
function progressiveFee(amount, base, tiers) {
  let lower = 0;
  for (const [upper, rate] of tiers) {
    base += (Math.min(amount, upper) - lower) * rate;
    if (amount <= upper) break;
    lower = upper;
  }
  return base;
}

/**
 * Convert a USD dispute amount into the institution's native schedule currency.
 * @param {number} amountUsd
 * @param {keyof typeof FX_TO_USD} currency
 * @returns {number}
 */
function nativeAmount(amountUsd, currency) {
  return Math.round((amountUsd / FX_TO_USD[currency]) * 100) / 100;
}

/** SIAC Rules, 7th edition, Schedule of Fees effective 1 January 2025. */
function computeSiacUsd(amountUsd, arbitrators) {
  const sgd = nativeAmount(amountUsd, "SGD");
  const adminSgd = tierFee(sgd, [
    [100_000, 5_000],
    [500_000, 5_000, 0.0125],
    [1_000_000, 10_000, 0.01],
    [2_000_000, 15_000, 0.009],
    [5_000_000, 24_000, 0.004],
    [10_000_000, 36_000, 0.0024],
    [50_000_000, 48_000, 0.0008],
    [100_000_000, 80_000, 0.00036],
  ]);
  const perArbSgd = tierFee(sgd, [
    [50_000, 5_000],
    [100_000, 10_000],
    [500_000, 10_000, 0.0625],
    [1_000_000, 35_000, 0.05],
    [2_000_000, 60_000, 0.025],
    [5_000_000, 85_000, 0.015],
    [10_000_000, 130_000, 0.008],
    [50_000_000, 170_000, 0.003],
    [80_000_000, 290_000, 0.0015],
  ]);
  const filingFeeUsd = Math.round(3_000 * FX_TO_USD.SGD);
  const adminFeeUsd = Math.round(adminSgd * FX_TO_USD.SGD);
  const tribunalFeeUsd = Math.round(perArbSgd * arbitrators * FX_TO_USD.SGD);
  return {
    filingFeeUsd,
    adminFeeUsd,
    tribunalFeeUsd,
    totalInstitutionalUsd: filingFeeUsd + adminFeeUsd + tribunalFeeUsd,
    expeditedEligible: null,
    expeditedThresholdLabel: "",
  };
}

/** HKIAC 2024 Rules, monetary changes for notices filed from 1 January 2026. */
function computeHkiacUsd(amountUsd) {
  // HKIAC's announcement confirms the registration fee and threshold.
  // Ad-valorem Schedule 1 and 3 tiers are intentionally null pending v1.1 verification.
  return {
    filingFeeUsd: Math.round(10_000 * FX_TO_USD.HKD),
    adminFeeUsd: null,
    tribunalFeeUsd: null,
    totalInstitutionalUsd: null,
    expeditedEligible: nativeAmount(amountUsd, "HKD") <= 50_000_000,
    expeditedThresholdLabel: "HKD 50M (EP)",
  };
}

/** ICC Schedule of Fees, Part II Arts. 1, 2 and 5, and Appendix III Art. 1(1). */
function computeIccUsd(amountUsd, arbitrators, agreementDate) {
  const filingFeeUsd = 5_000;
  const adminFeeUsd = Math.round(progressiveFee(amountUsd, 5_000, [
    [50_000, 0],
    [100_000, 0.014535],
    [200_000, 0.02584],
    [500_000, 0.021375],
    [1_000_000, 0.01539],
    [2_000_000, 0.007486],
    [5_000_000, 0.00437],
    [30_000_000, 0.0025],
    [50_000_000, 0.0009],
  ]));
  const maxPerArbitrator = progressiveFee(amountUsd, 0, [
    [50_000, 0.1802],
    [100_000, 0.13568],
    [200_000, 0.07685],
    [500_000, 0.06837],
    [1_000_000, 0.04028],
    [2_000_000, 0.03604],
    [5_000_000, 0.01391],
    [10_000_000, 0.0091],
    [30_000_000, 0.00241],
    [50_000_000, 0.00228],
  ]);
  const tribunalFeeUsd = Math.round(maxPerArbitrator * arbitrators);
  // 2026 Rules, Appendix V Art. 1(3)-(4): standard USD amount-based route.
  let thresholdMillions = 0;
  if (agreementDate && agreementDate >= "2017-03-01") {
    thresholdMillions = agreementDate >= "2026-06-01" ? 4 : agreementDate >= "2021-01-01" ? 3 : 2;
  }
  return {
    filingFeeUsd,
    adminFeeUsd,
    tribunalFeeUsd,
    // The filing fee is credited against the advance, which covers these fees.
    totalInstitutionalUsd: adminFeeUsd + tribunalFeeUsd,
    expeditedEligible: thresholdMillions ? amountUsd <= thresholdMillions * 1_000_000 : null,
    expeditedThresholdLabel: thresholdMillions ? `<= USD ${thresholdMillions}M` : "",
  };
}

/** DIS 2018 Arbitration Rules, Annex 2, applicable from 1 March 2026. */
function computeDisUsd(amountUsd, arbitrators) {
  const eur = nativeAmount(amountUsd, "EUR");
  const adminEur = eur <= 50_000
    ? Math.max(750, eur * 0.02)
    : eur <= 1_000_000
      ? 1_000 + (eur - 50_000) * 0.01
      : Math.min(50_000, 10_500 + (eur - 1_000_000) * 0.005);

  const coArbitratorEur = tierFee(eur, [
    [5_000, 950],
    [20_000, 1_400],
    [50_000, 2_800],
    [70_000, 3_700],
    [100_000, 4_700],
    [1_000_000, 5_500, 0.025],
    [5_000_000, 28_000, 0.01],
    [10_000_000, 68_000, 0.0045],
    [50_000_000, 90_500, 0.00125],
  ]);
  const chairEur = eur <= 100_000
    ? tierFee(eur, [
      [5_000, 1_250],
      [20_000, 1_850],
      [50_000, 3_650],
      [70_000, 4_850],
      [100_000, 6_150],
    ])
    : coArbitratorEur * 1.3;
  const adminFeeUsd = Math.round(adminEur * FX_TO_USD.EUR);
  const tribunalFeeUsd = Math.round((chairEur + (arbitrators - 1) * coArbitratorEur) * FX_TO_USD.EUR);
  return {
    filingFeeUsd: 0,
    adminFeeUsd,
    tribunalFeeUsd,
    totalInstitutionalUsd: adminFeeUsd + tribunalFeeUsd,
    expeditedEligible: null,
    expeditedThresholdLabel: "Annex 4",
  };
}

/**
 * Evaluate and compare estimated institutional arbitration costs across SIAC,
 * HKIAC, ICC, and DIS for a two-party dispute (excluding taxes and counsel fees).
 *
 * @param {import('./index.d.ts').ArbitrationCostInput} rawInput
 * @returns {import('./index.d.ts').ArbitrationCostResult}
 */
export function evaluateArbitrationCost(rawInput) {
  const input = {
    disputeAmountUsd: clampAmount(rawInput.disputeAmountUsd),
    arbitratorCount: rawInput.arbitratorCount === 3 ? 3 : 1,
    corridorFocus: rawInput.corridorFocus,
    needChinaInterimMeasures: Boolean(rawInput.needChinaInterimMeasures),
    iccAgreementDate: parseDateParam(rawInput.iccAgreementDate ?? null) ?? undefined,
  };

  let recommendedInstitution = "siac";
  if (
    input.needChinaInterimMeasures ||
    input.corridorFocus === "china_hk_mainland_assets"
  ) {
    recommendedInstitution = "hkiac";
  } else if (input.corridorFocus === "china_europe") {
    recommendedInstitution = input.disputeAmountUsd >= 5_000_000 ? "icc" : "dis";
  } else if (input.corridorFocus === "us_apac_saas") {
    recommendedInstitution = input.disputeAmountUsd >= 10_000_000 ? "icc" : "siac";
  }

  const siac = computeSiacUsd(input.disputeAmountUsd, input.arbitratorCount);
  const hkiac = computeHkiacUsd(input.disputeAmountUsd);
  const icc = computeIccUsd(input.disputeAmountUsd, input.arbitratorCount, input.iccAgreementDate);
  const dis = computeDisUsd(input.disputeAmountUsd, input.arbitratorCount);

  const rows = [
    {
      institution: "siac",
      scheduleLabel: SCHEDULES.siac.scheduleLabel,
      nativeCurrency: SCHEDULES.siac.nativeCurrency,
      ...siac,
      chinaInterimMeasuresEligible: SCHEDULES.siac.chinaInterimMeasuresEligible,
      officialUrl: SCHEDULES.siac.officialUrl,
      isRecommended: recommendedInstitution === "siac",
    },
    {
      institution: "hkiac",
      scheduleLabel: SCHEDULES.hkiac.scheduleLabel,
      nativeCurrency: SCHEDULES.hkiac.nativeCurrency,
      ...hkiac,
      chinaInterimMeasuresEligible: SCHEDULES.hkiac.chinaInterimMeasuresEligible,
      officialUrl: SCHEDULES.hkiac.officialUrl,
      isRecommended: recommendedInstitution === "hkiac",
    },
    {
      institution: "icc",
      scheduleLabel: SCHEDULES.icc.scheduleLabel,
      nativeCurrency: SCHEDULES.icc.nativeCurrency,
      ...icc,
      chinaInterimMeasuresEligible: SCHEDULES.icc.chinaInterimMeasuresEligible,
      officialUrl: SCHEDULES.icc.officialUrl,
      isRecommended: recommendedInstitution === "icc",
    },
    {
      institution: "dis",
      scheduleLabel: SCHEDULES.dis.scheduleLabel,
      nativeCurrency: SCHEDULES.dis.nativeCurrency,
      ...dis,
      chinaInterimMeasuresEligible: SCHEDULES.dis.chinaInterimMeasuresEligible,
      officialUrl: SCHEDULES.dis.officialUrl,
      isRecommended: recommendedInstitution === "dis",
    },
  ];

  const totals = rows.flatMap(({ totalInstitutionalUsd }) =>
    totalInstitutionalUsd === null ? [] : [totalInstitutionalUsd],
  );
  const lowestInstitutionalUsd = Math.min(...totals);
  const highestInstitutionalUsd = Math.max(...totals);

  return {
    input,
    recommendedInstitution,
    rows,
    lowestInstitutionalUsd,
    highestInstitutionalUsd,
  };
}

/**
 * Convenience helper to fetch a single institution's estimated fee row.
 * @param {import('./index.d.ts').ArbitrationInstitutionId} institution
 * @param {import('./index.d.ts').ArbitrationCostInput} input
 * @returns {import('./index.d.ts').InstitutionCostRow}
 */
export function calculateInstitutionCost(institution, input) {
  if (!ARBITRATION_INSTITUTIONS.includes(institution)) {
    throw new RangeError(
      `Unsupported institution "${institution}". Expected one of: ${ARBITRATION_INSTITUTIONS.join(", ")}.`,
    );
  }
  const result = evaluateArbitrationCost(input);
  const row = result.rows.find((item) => item.institution === institution);
  return row;
}
