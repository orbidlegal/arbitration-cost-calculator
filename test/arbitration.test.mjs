import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  ARBITRATION_INSTITUTIONS,
  FX_TO_USD,
  SCHEDULES,
  calculateInstitutionCost,
  eurToUsd,
  evaluateArbitrationCost,
  parseDateParam,
  usdToEur,
} from "../src/index.mjs";

const CLI_PATH = fileURLToPath(new URL("../bin/cli.mjs", import.meta.url));
const SCHEDULES_JSON = JSON.parse(
  readFileSync(new URL("../data/schedules.json", import.meta.url), "utf8"),
);

function runCli(args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: "utf8",
  });
}

describe("Tool 11: SIAC / HKIAC / ICC / DIS Arbitration Cost Comparator", () => {
  it("estimates standard SIAC fees without asserting procedural eligibility", () => {
    const { rows } = evaluateArbitrationCost({
      disputeAmountUsd: 1_000_000,
      arbitratorCount: 1,
      corridorFocus: "china_se_asia",
      needChinaInterimMeasures: false,
    });
    const siac = rows.find((row) => row.institution === "siac");

    assert.ok(siac);
    assert.ok(siac.totalInstitutionalUsd && siac.totalInstitutionalUsd > 0);
    assert.equal(siac.expeditedEligible, null);
    assert.equal(siac.expeditedThresholdLabel, "");
  });

  it("computes USD-normalized totals across all 4 institutions and scales 3 arbitrators > 1 arbitrator", () => {
    const one = evaluateArbitrationCost({
      disputeAmountUsd: 1_000_000,
      arbitratorCount: 1,
      corridorFocus: "china_se_asia",
      needChinaInterimMeasures: false,
    });
    const three = evaluateArbitrationCost({
      disputeAmountUsd: 1_000_000,
      arbitratorCount: 3,
      corridorFocus: "china_se_asia",
      needChinaInterimMeasures: false,
    });

    assert.equal(one.rows.length, 4);
    assert.equal(one.recommendedInstitution, "siac");

    for (const q1 of one.rows) {
      const q3 = three.rows.find((q) => q.institution === q1.institution);
      assert.ok(q3);
      if (q1.institution === "hkiac") {
        assert.equal(q1.filingFeeUsd, 1_280);
        assert.equal(q1.totalInstitutionalUsd, null);
        continue;
      }
      assert.ok(q1.totalInstitutionalUsd !== null && q1.totalInstitutionalUsd > 0);
      assert.ok(
        q3.totalInstitutionalUsd !== null && q3.totalInstitutionalUsd > q1.totalInstitutionalUsd,
        `${q1.institution} 3-arbitrator cost must exceed 1-arbitrator cost`,
      );
    }
  });

  it("recommends HKIAC when China interim asset-preservation is required and DIS for Germany/EU deals", () => {
    const hk = evaluateArbitrationCost({
      disputeAmountUsd: 2_500_000,
      arbitratorCount: 3,
      corridorFocus: "china_se_asia",
      needChinaInterimMeasures: true,
    });
    assert.equal(hk.recommendedInstitution, "hkiac");
    const hkiacRow = hk.rows.find((q) => q.institution === "hkiac");
    assert.ok(hkiacRow);
    assert.equal(hkiacRow.chinaInterimMeasuresEligible, true);

    const eu = evaluateArbitrationCost({
      disputeAmountUsd: 1_500_000,
      arbitratorCount: 1,
      corridorFocus: "china_europe",
      needChinaInterimMeasures: false,
    });
    assert.equal(eu.recommendedInstitution, "dis");

    const largeEu = evaluateArbitrationCost({
      disputeAmountUsd: 12_000_000,
      arbitratorCount: 3,
      corridorFocus: "china_europe",
      needChinaInterimMeasures: false,
    });
    assert.equal(largeEu.recommendedInstitution, "icc");
  });
});

describe("ICC 2026 standard USD expedited procedure screen", () => {
  const icc = (disputeAmountUsd, iccAgreementDate) =>
    evaluateArbitrationCost({
      disputeAmountUsd,
      arbitratorCount: 1,
      corridorFocus: "china_se_asia",
      needChinaInterimMeasures: false,
      iccAgreementDate,
    }).rows.find((row) => row.institution === "icc");

  it("uses the agreement date and includes the exact monetary boundaries", () => {
    for (const [date, threshold] of [
      ["2017-03-01", 2_000_000],
      ["2020-12-31", 2_000_000],
      ["2021-01-01", 3_000_000],
      ["2026-05-31", 3_000_000],
      ["2026-06-01", 4_000_000],
    ]) {
      assert.equal(icc(threshold, date).expeditedEligible, true, date);
      assert.equal(icc(threshold + 0.01, date).expeditedEligible, false, date);
    }
  });

  it("leaves the threshold unset for missing, invalid or pre-2017 agreements", () => {
    for (const date of [undefined, "2026-02-29", "2017-02-28"]) {
      assert.equal(icc(50_000, date).expeditedEligible, null, String(date));
      assert.equal(icc(50_000, date).expeditedThresholdLabel, "", String(date));
    }
  });
});

describe("Published arbitration schedule checks", () => {
  const rowAt = (institution, disputeAmountUsd, arbitratorCount = 1) =>
    evaluateArbitrationCost({
      disputeAmountUsd,
      arbitratorCount,
      corridorFocus: "china_se_asia",
      needChinaInterimMeasures: false,
    }).rows.find((row) => row.institution === institution);

  it("uses SIAC standard administration and per-arbitrator caps at multiple tiers", () => {
    assert.equal(rowAt("siac", 75_000).totalInstitutionalUsd, 13_500);
    assert.equal(rowAt("siac", 750_000).totalInstitutionalUsd, 58_500);
    assert.equal(rowAt("siac", 3_750_000, 3).tribunalFeeUsd, 292_500);
  });

  it("uses progressive ICC USD standard fees and credits the filing fee", () => {
    assert.equal(rowAt("icc", 50_000).totalInstitutionalUsd, 14_010);
    assert.equal(rowAt("icc", 1_000_000).totalInstitutionalUsd, 86_548);
    assert.equal(rowAt("icc", 1_000_000, 3).tribunalFeeUsd, 192_390);
  });

  it("uses separate DIS president and co-arbitrator columns with no filing surcharge", () => {
    assert.equal(rowAt("dis", 54_000).totalInstitutionalUsd, 5_022);
    assert.equal(rowAt("dis", 54_000, 3).totalInstitutionalUsd, 11_070);
    assert.equal(rowAt("dis", 1_080_000).tribunalFeeUsd, 39_312);
    assert.equal(rowAt("dis", 10_800_000).tribunalFeeUsd, 127_062);
  });

  it("applies the amended HKIAC monetary screen and recognizes the ICC Asia Office", () => {
    assert.equal(rowAt("hkiac", 3_200_001).expeditedEligible, true);
    assert.equal(rowAt("hkiac", 6_400_001).expeditedEligible, false);
    assert.equal(rowAt("icc", 1_000_000).chinaInterimMeasuresEligible, true);
  });
});

describe("API helpers and data/schedules.json integrity", () => {
  it("converts EUR/USD using the fixed reference FX rate and validates dates strictly", () => {
    assert.equal(eurToUsd(1_000), 1_080);
    assert.equal(usdToEur(1_080), 1_000);
    assert.equal(parseDateParam("2024-02-29"), "2024-02-29");
    assert.equal(parseDateParam("2026-02-29"), null);
    assert.equal(parseDateParam("2026-6-1"), null);
    assert.equal(parseDateParam("not-a-date"), null);
  });

  it("keeps SCHEDULES synchronized with data/schedules.json and leaves HKIAC ad-valorem tiers null", () => {
    assert.deepEqual(SCHEDULES_JSON.referenceFxToUsd.rates, FX_TO_USD);
    for (const id of ARBITRATION_INSTITUTIONS) {
      const jsonEntry = SCHEDULES_JSON.institutions[id];
      const runtimeEntry = SCHEDULES[id];
      assert.equal(jsonEntry.officialUrl, runtimeEntry.officialUrl);
      assert.equal(jsonEntry.nativeCurrency, runtimeEntry.nativeCurrency);
      assert.equal(jsonEntry.filingFeeNative, runtimeEntry.filingFeeNative);
      assert.equal(jsonEntry.adValoremStatus, runtimeEntry.adValoremStatus);
      assert.equal(jsonEntry.chinaInterimMeasuresEligible, runtimeEntry.chinaInterimMeasuresEligible);
    }
    assert.equal(SCHEDULES_JSON.institutions.hkiac.adminFeeTiers, null);
    assert.equal(SCHEDULES_JSON.institutions.hkiac.tribunalFeeTiers, null);
    assert.equal(SCHEDULES_JSON.institutions.hkiac.adValoremStatus, "pending_v1_1");
  });

  it("supports calculateInstitutionCost and clamps out-of-range amounts", () => {
    const row = calculateInstitutionCost("icc", {
      disputeAmountUsd: 1_000_000,
      arbitratorCount: 1,
      corridorFocus: "us_apac_saas",
      needChinaInterimMeasures: false,
      iccAgreementDate: "2026-06-01",
    });
    assert.equal(row.institution, "icc");
    assert.equal(row.totalInstitutionalUsd, 86_548);
    assert.equal(row.expeditedEligible, true);

    const low = evaluateArbitrationCost({
      disputeAmountUsd: 100,
      arbitratorCount: 1,
      corridorFocus: "china_se_asia",
      needChinaInterimMeasures: false,
    });
    assert.equal(low.input.disputeAmountUsd, 50_000);

    const largeSaas = evaluateArbitrationCost({
      disputeAmountUsd: 10_000_000,
      arbitratorCount: 3,
      corridorFocus: "us_apac_saas",
      needChinaInterimMeasures: false,
    });
    assert.equal(largeSaas.recommendedInstitution, "icc");

    assert.throws(
      () =>
        calculateInstitutionCost("invalid", {
          disputeAmountUsd: 500_000,
          arbitratorCount: 1,
          corridorFocus: "china_se_asia",
          needChinaInterimMeasures: false,
        }),
      RangeError,
    );
  });
});

describe("CLI (bin/cli.mjs)", () => {
  it("prints a side-by-side comparison table with --compare", () => {
    const res = runCli(["--amount", "500000", "--compare"]);
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /SIAC/);
    assert.match(res.stdout, /HKIAC/);
    assert.match(res.stdout, /ICC/);
    assert.match(res.stdout, /DIS/);
    assert.match(res.stdout, /Pending v1\.1/);
  });

  it("emits valid JSON with --json and respects --institution icc and --date", () => {
    const post = runCli([
      "--amount",
      "3500000",
      "--institution",
      "icc",
      "--date",
      "2026-06-01",
      "--json",
    ]);
    assert.equal(post.status, 0, post.stderr);
    const postData = JSON.parse(post.stdout);
    assert.equal(postData.rows.length, 1);
    assert.equal(postData.rows[0].institution, "icc");
    assert.equal(postData.rows[0].expeditedEligible, true);
    assert.equal(postData.rows[0].expeditedThresholdLabel, "<= USD 4M");

    const pre = runCli([
      "--amount",
      "3500000",
      "--institution",
      "icc",
      "--date",
      "2026-05-31",
      "--json",
    ]);
    assert.equal(pre.status, 0, pre.stderr);
    const preData = JSON.parse(pre.stdout);
    assert.equal(preData.rows[0].expeditedEligible, false);
    assert.equal(preData.rows[0].expeditedThresholdLabel, "<= USD 3M");
  });

  it("lists schedules with --list and --list --json", () => {
    const text = runCli(["--list"]);
    assert.equal(text.status, 0, text.stderr);
    assert.match(text.stdout, /https:\/\/siac\.org\.sg\/siac-rules-2025/);
    assert.match(text.stdout, /pending_v1_1/);

    const json = runCli(["--list", "--json"]);
    assert.equal(json.status, 0, json.stderr);
    const parsed = JSON.parse(json.stdout);
    assert.equal(parsed.institutions.length, 4);
    assert.equal(parsed.fxToUsd.EUR, 1.08);
  });

  it("rejects invalid CLI inputs with non-zero exit code", () => {
    const badCases = [
      [],
      ["--amount", "abc"],
      ["--amount", "-50000"],
      ["--amount", "500000", "--institution", "lcia"],
      ["--amount", "500000", "--tribunal", "2"],
      ["--amount", "500000", "--date", "2026-02-29"],
      ["--amount", "500000", "--compare", "--institution", "icc"],
      ["--amount", "500000", "--unknown"],
    ];
    for (const args of badCases) {
      const res = runCli(args);
      assert.notEqual(res.status, 0, `Expected non-zero exit for args: ${args.join(" ")}`);
      assert.ok(res.stderr.length > 0, `Expected stderr error for args: ${args.join(" ")}`);
    }
  });
});
