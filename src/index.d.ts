export type ArbitrationInstitutionId = "siac" | "hkiac" | "icc" | "dis";
export type ArbitratorCount = 1 | 3;
export type NativeCurrency = "SGD" | "HKD" | "USD" | "EUR";
export type DisputeCorridorFocus =
  | "china_se_asia"
  | "china_europe"
  | "china_hk_mainland_assets"
  | "us_apac_saas";

export interface ArbitrationCostInput {
  disputeAmountUsd: number;
  arbitratorCount: ArbitratorCount;
  corridorFocus: DisputeCorridorFocus;
  needChinaInterimMeasures: boolean;
  iccAgreementDate?: string;
}

export interface InstitutionCostRow {
  institution: ArbitrationInstitutionId;
  scheduleLabel: string;
  nativeCurrency: NativeCurrency;
  filingFeeUsd: number;
  adminFeeUsd: number | null;
  tribunalFeeUsd: number | null;
  totalInstitutionalUsd: number | null;
  expeditedEligible: boolean | null;
  expeditedThresholdLabel: string;
  chinaInterimMeasuresEligible: boolean;
  officialUrl: string;
  isRecommended: boolean;
}

export interface ArbitrationCostResult {
  input: ArbitrationCostInput;
  recommendedInstitution: ArbitrationInstitutionId;
  rows: InstitutionCostRow[];
  lowestInstitutionalUsd: number;
  highestInstitutionalUsd: number;
}

export interface ScheduleMetadata {
  readonly id: ArbitrationInstitutionId;
  readonly code: "SIAC" | "HKIAC" | "ICC" | "DIS";
  readonly name: string;
  readonly scheduleLabel: string;
  readonly rulesEdition: string;
  readonly effectiveDate: string;
  readonly nativeCurrency: NativeCurrency;
  readonly fxToUsd: number;
  readonly filingFeeNative: number;
  readonly filingFeeCredited: boolean;
  readonly adValoremStatus: "modeled" | "pending_v1_1";
  readonly chinaInterimMeasuresEligible: boolean;
  readonly expeditedThresholdLabel: string;
  readonly officialUrl: string;
}

export const ARBITRATION_INSTITUTIONS: readonly ArbitrationInstitutionId[];
export const DISPUTE_CORRIDOR_FOCUSES: readonly DisputeCorridorFocus[];
export const MIN_DISPUTE_AMOUNT_USD: 50000;
export const MAX_DISPUTE_AMOUNT_USD: 50000000;

export const FX_TO_USD: Readonly<Record<NativeCurrency, number>>;
export const SCHEDULES: Readonly<Record<ArbitrationInstitutionId, ScheduleMetadata>>;

export function parseDateParam(raw: string | null | undefined): string | null;
export function eurToUsd(eur: number): number;
export function usdToEur(usd: number): number;
export function evaluateArbitrationCost(
  rawInput: ArbitrationCostInput,
): ArbitrationCostResult;
export function calculateInstitutionCost(
  institution: ArbitrationInstitutionId,
  input: ArbitrationCostInput,
): InstitutionCostRow;
