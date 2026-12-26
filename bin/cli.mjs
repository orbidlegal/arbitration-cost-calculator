#!/usr/bin/env node
import { readFileSync } from "node:fs";
import {
  ARBITRATION_INSTITUTIONS,
  DISPUTE_CORRIDOR_FOCUSES,
  FX_TO_USD,
  MAX_DISPUTE_AMOUNT_USD,
  MIN_DISPUTE_AMOUNT_USD,
  SCHEDULES,
  evaluateArbitrationCost,
  parseDateParam,
} from "../src/index.mjs";

const PKG = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

const HELP_TEXT = `arbitration-cost v${PKG.version}
Zero-dependency SIAC, HKIAC, ICC, and DIS arbitration cost comparator.

Usage:
  arbitration-cost --amount <usd> [options]
  arbitration-cost --list [--json]

Options:
  --amount <usd>            Dispute amount in USD (modeled range: 50,000 to 50,000,000)
  --institution <id>        Filter to one institution: siac | hkiac | icc | dis
  --compare                 Compare all 4 institutions side by side (default)
  --tribunal <1|3>          Number of arbitrators: 1 (sole) or 3 (panel). Default: 1
  --corridor <id>           Corridor focus: ${DISPUTE_CORRIDOR_FOCUSES.join(" | ")}
                            Default: china_se_asia
  --china-interim           Require Mainland China interim asset-preservation eligibility
  --date <YYYY-MM-DD>       Arbitration agreement date for ICC Appendix V expedited threshold
  --json                    Emit machine-readable JSON output
  --list                    List supported institutions, native currencies, FX rates, and URLs
  -h, --help                Show this help text
  -v, --version             Show version

Notice:
  Commercial planning reference only. Orbid Legal (operated by Galaxias Inc.,
  United States) is not a law firm and does not give legal advice.
`;

function parseArgs(argv) {
  const opts = {
    amount: undefined,
    institution: undefined,
    compare: false,
    tribunal: "1",
    corridor: "china_se_asia",
    chinaInterim: false,
    date: undefined,
    json: false,
    list: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length || argv[i + 1].startsWith("--")) {
        throw new Error(`Option ${arg} requires a value.`);
      }
      i += 1;
      return argv[i];
    };

    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--version" || arg === "-v") {
      opts.version = true;
    } else if (arg === "--list") {
      opts.list = true;
    } else if (arg === "--compare") {
      opts.compare = true;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--china-interim") {
      opts.chinaInterim = true;
    } else if (arg === "--amount") {
      opts.amount = nextValue();
    } else if (arg.startsWith("--amount=")) {
      opts.amount = arg.slice("--amount=".length);
    } else if (arg === "--institution") {
      opts.institution = nextValue().toLowerCase();
    } else if (arg.startsWith("--institution=")) {
      opts.institution = arg.slice("--institution=".length).toLowerCase();
    } else if (arg === "--tribunal") {
      opts.tribunal = nextValue();
    } else if (arg.startsWith("--tribunal=")) {
      opts.tribunal = arg.slice("--tribunal=".length);
    } else if (arg === "--corridor") {
      opts.corridor = nextValue();
    } else if (arg.startsWith("--corridor=")) {
      opts.corridor = arg.slice("--corridor=".length);
    } else if (arg === "--date") {
      opts.date = nextValue();
    } else if (arg.startsWith("--date=")) {
      opts.date = arg.slice("--date=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return opts;
}

function parseUsdAmount(raw) {
  const cleaned = String(raw).trim().replace(/[$,_]/g, "");
  if (!cleaned || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) {
    throw new Error(`Invalid --amount value "${raw}". Provide a positive USD number (e.g., 500000).`);
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid --amount value "${raw}". Amount must be a finite positive number.`);
  }
  return value;
}

function formatUsd(amount) {
  if (amount === null || amount === undefined) return "Pending v1.1";
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function formatExpedited(row) {
  if (row.expeditedEligible === true) {
    return row.expeditedThresholdLabel ? `Eligible (${row.expeditedThresholdLabel})` : "Eligible";
  }
  if (row.expeditedEligible === false) {
    return row.expeditedThresholdLabel ? `Not eligible (${row.expeditedThresholdLabel})` : "Not eligible";
  }
  return row.expeditedThresholdLabel || "N/A";
}

function printTable(rows, columns) {
  const widths = columns.map((col) =>
    Math.max(
      col.header.length,
      ...rows.map((row) => String(col.value(row)).length),
    ),
  );
  const pad = (text, width, align) =>
    align === "right" ? String(text).padStart(width) : String(text).padEnd(width);
  const line = (cells) => cells.join("  ");

  console.log(line(columns.map((col, idx) => pad(col.header, widths[idx], col.align))));
  console.log(line(widths.map((w) => "-".repeat(w))));
  for (const row of rows) {
    console.log(line(columns.map((col, idx) => pad(col.value(row), widths[idx], col.align))));
  }
}

function runList(asJson) {
  const items = ARBITRATION_INSTITUTIONS.map((id) => SCHEDULES[id]);
  if (asJson) {
    console.log(
      JSON.stringify(
        {
          fxToUsd: FX_TO_USD,
          fxDisclaimer:
            "Fixed reference exchange rates (USD per 1 unit) for planning comparison only.",
          disputeAmountBoundsUsd: {
            min: MIN_DISPUTE_AMOUNT_USD,
            max: MAX_DISPUTE_AMOUNT_USD,
          },
          institutions: items,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log("Supported Arbitration Fee Schedules\n");
  printTable(items, [
    { header: "ID", value: (r) => r.id },
    { header: "Schedule", value: (r) => r.scheduleLabel },
    { header: "Currency", value: (r) => r.nativeCurrency },
    { header: "FX->USD", value: (r) => r.fxToUsd, align: "right" },
    { header: "Ad Valorem", value: (r) => r.adValoremStatus },
    { header: "Official URL", value: (r) => r.officialUrl },
  ]);
  console.log("\nNote: Fixed reference FX rates are used for planning comparison (SGD=0.75, HKD=0.128, USD=1.0, EUR=1.08).");
  console.log("Note: HKIAC ad-valorem admin/tribunal fee tiers are currently pending v1.1 verification (filing fee and threshold included).");
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}\nRun "arbitration-cost --help" for usage.`);
    process.exit(1);
  }

  if (opts.help) {
    console.log(HELP_TEXT);
    return;
  }
  if (opts.version) {
    console.log(PKG.version);
    return;
  }
  if (opts.list) {
    runList(opts.json);
    return;
  }

  if (opts.amount === undefined) {
    console.error("Error: Missing required --amount <usd> option.\nRun \"arbitration-cost --help\" for usage.");
    process.exit(1);
  }

  let rawAmountUsd;
  try {
    rawAmountUsd = parseUsdAmount(opts.amount);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  if (opts.tribunal !== "1" && opts.tribunal !== "3") {
    console.error(`Error: Invalid --tribunal value "${opts.tribunal}". Expected 1 or 3.`);
    process.exit(1);
  }
  const arbitratorCount = Number(opts.tribunal);

  if (opts.institution && !ARBITRATION_INSTITUTIONS.includes(opts.institution)) {
    console.error(
      `Error: Invalid --institution value "${opts.institution}". Expected one of: ${ARBITRATION_INSTITUTIONS.join(", ")}.`,
    );
    process.exit(1);
  }

  if (opts.compare && opts.institution) {
    console.error("Error: Cannot combine --compare with --institution.");
    process.exit(1);
  }

  if (!DISPUTE_CORRIDOR_FOCUSES.includes(opts.corridor)) {
    console.error(
      `Error: Invalid --corridor value "${opts.corridor}". Expected one of: ${DISPUTE_CORRIDOR_FOCUSES.join(", ")}.`,
    );
    process.exit(1);
  }

  let iccAgreementDate;
  if (opts.date !== undefined) {
    const parsedDate = parseDateParam(opts.date);
    if (!parsedDate) {
      console.error(`Error: Invalid --date value "${opts.date}". Expected a valid YYYY-MM-DD calendar date.`);
      process.exit(1);
    }
    iccAgreementDate = parsedDate;
  }

  const clamped = rawAmountUsd < MIN_DISPUTE_AMOUNT_USD || rawAmountUsd > MAX_DISPUTE_AMOUNT_USD;
  const result = evaluateArbitrationCost({
    disputeAmountUsd: rawAmountUsd,
    arbitratorCount,
    corridorFocus: opts.corridor,
    needChinaInterimMeasures: opts.chinaInterim,
    iccAgreementDate,
  });

  const rows = opts.institution
    ? result.rows.filter((row) => row.institution === opts.institution)
    : result.rows;

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          ...result,
          rows,
          clamped,
          rawDisputeAmountUsd: rawAmountUsd,
          fxToUsd: FX_TO_USD,
          disclaimer:
            "Commercial planning reference only. Orbid Legal (operated by Galaxias Inc., United States) is not a law firm and does not give legal advice.",
        },
        null,
        2,
      ),
    );
    return;
  }

  if (clamped) {
    console.error(
      `Note: Amount $${rawAmountUsd.toLocaleString("en-US")} clamped to modeled range [$${MIN_DISPUTE_AMOUNT_USD.toLocaleString("en-US")}, $${MAX_DISPUTE_AMOUNT_USD.toLocaleString("en-US")}].`,
    );
  }

  console.log(
    `Arbitration Cost Estimate (USD $${result.input.disputeAmountUsd.toLocaleString("en-US")} | ${arbitratorCount} arbitrator${arbitratorCount === 3 ? "s" : ""} | corridor: ${result.input.corridorFocus}${result.input.needChinaInterimMeasures ? " | China interim measures" : ""}${result.input.iccAgreementDate ? ` | ICC agreement date: ${result.input.iccAgreementDate}` : ""})`,
  );
  console.log("");

  printTable(rows, [
    { header: "Institution", value: (r) => `${r.institution.toUpperCase()}${r.isRecommended ? " *" : ""}` },
    { header: "Currency", value: (r) => r.nativeCurrency },
    { header: "Filing", value: (r) => formatUsd(r.filingFeeUsd), align: "right" },
    { header: "Admin", value: (r) => formatUsd(r.adminFeeUsd), align: "right" },
    { header: "Tribunal", value: (r) => formatUsd(r.tribunalFeeUsd), align: "right" },
    { header: "Total (USD)", value: (r) => formatUsd(r.totalInstitutionalUsd), align: "right" },
    { header: "Expedited", value: (r) => formatExpedited(r) },
  ]);

  console.log("");
  console.log(`Recommended corridor fit (*): ${result.recommendedInstitution.toUpperCase()}`);
  if (!opts.institution) {
    console.log(
      `Modeled total range (excl. HKIAC ad-valorem): ${formatUsd(result.lowestInstitutionalUsd)} to ${formatUsd(result.highestInstitutionalUsd)}`,
    );
  }
  console.log("Note: ICC filing fee ($5,000) is credited against the advance on costs; HKIAC ad-valorem tiers are pending v1.1.");
  console.log("Scope: Commercial planning reference only; excludes taxes, counsel fees, and hearing expenses.");
}

main();
