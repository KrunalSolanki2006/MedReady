export interface ConsumptionRecordInput {
  date: Date;
  quantityDispensed: number;
  isOutlier?: boolean;
}

export interface ForecastingConfig {
  shortWindowDays: number;
  longWindowDays: number;
  shortWeight: number;
  longWeight: number;
  spikeStdDevThreshold: number;
  minValidDaysForWeighted: number;
  fallbackDailyDemand: number;
}

export const DEFAULT_FORECASTING_CONFIG: ForecastingConfig = {
  shortWindowDays: 7,
  longWindowDays: 30,
  shortWeight: 0.65,
  longWeight: 0.35,
  spikeStdDevThreshold: 2.0,
  minValidDaysForWeighted: 3,
  fallbackDailyDemand: 1,
};

export interface DemandForecastResult {
  forecastDailyDemand: number;
  avg7d: number;
  avg30d: number;
  validDaysInShortWindow: number;
  validDaysInLongWindow: number;
  dataCompletenessRatio: number;
  incompleteDataDetected: boolean;
  spikeAlerts: string[];
  confidence: 'high' | 'medium' | 'low';
  forecastMethod: string;
  drivers: string[];
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function stdDev(values: number[], avg: number): number {
  if (values.length < 2) return 0;
  const variance = values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Weighted moving-average demand forecasting engine.
 * - Never treats missing consumption days as zero consumption.
 * - Detects incomplete data and unusual demand spikes.
 * - Provides a documented fallback when historical data is insufficient.
 */
export function computeDemandForecast(
  records: ConsumptionRecordInput[],
  referenceDate: Date = new Date(),
  partialConfig: Partial<ForecastingConfig> = {}
): DemandForecastResult {
  const config: ForecastingConfig = { ...DEFAULT_FORECASTING_CONFIG, ...partialConfig };

  const refMs = referenceDate.getTime();
  const msPerDay = 86_400_000;
  const longCutoffMs = refMs - config.longWindowDays * msPerDay;
  const shortCutoffMs = refMs - config.shortWindowDays * msPerDay;

  const validLongRecords = records
    .filter((r) => {
      const t = r.date.getTime();
      return t <= refMs && t >= longCutoffMs && Number.isFinite(r.quantityDispensed) && r.quantityDispensed >= 0;
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  const validShortRecords = validLongRecords.filter((r) => r.date.getTime() >= shortCutoffMs);

  const longValuesAll = validLongRecords.map((r) => r.quantityDispensed);
  const baseMean = mean(longValuesAll);
  const baseStd = stdDev(longValuesAll, baseMean);

  const spikeAlerts: string[] = [];
  const cleanLongValues: number[] = [];
  const cleanShortValues: number[] = [];

  for (const rec of validLongRecords) {
    const isStatisticalSpike =
      baseStd > 0 && rec.quantityDispensed > baseMean + config.spikeStdDevThreshold * baseStd;
    if (rec.isOutlier || isStatisticalSpike) {
      spikeAlerts.push(
        `Spike on ${rec.date.toISOString().slice(0, 10)}: ${rec.quantityDispensed} units (30d mean ${baseMean.toFixed(1)})`
      );
    } else {
      cleanLongValues.push(rec.quantityDispensed);
      if (rec.date.getTime() >= shortCutoffMs) {
        cleanShortValues.push(rec.quantityDispensed);
      }
    }
  }

  // If all records were flagged as spikes, keep raw values so we don't zero out demand
  const effectiveLong = cleanLongValues.length > 0 ? cleanLongValues : longValuesAll;
  const effectiveShort =
    cleanShortValues.length > 0
      ? cleanShortValues
      : validShortRecords.map((r) => r.quantityDispensed);

  const avg30d = Number(mean(effectiveLong).toFixed(2));
  const avg7d = Number((effectiveShort.length > 0 ? mean(effectiveShort) : avg30d).toFixed(2));

  const validDaysInLongWindow = validLongRecords.length;
  const validDaysInShortWindow = validShortRecords.length;
  const dataCompletenessRatio = Number(
    Math.min(1, validDaysInLongWindow / config.longWindowDays).toFixed(2)
  );
  const incompleteDataDetected = dataCompletenessRatio < 0.7;

  const drivers: string[] = [];

  if (validDaysInLongWindow < config.minValidDaysForWeighted) {
    const fallbackDemand =
      validDaysInLongWindow > 0 ? Math.max(avg30d, 0.1) : config.fallbackDailyDemand;
    drivers.push(
      `Insufficient history (${validDaysInLongWindow} valid days); using fallback baseline of ${fallbackDemand.toFixed(2)} units/day`
    );
    return {
      forecastDailyDemand: Number(fallbackDemand.toFixed(2)),
      avg7d,
      avg30d,
      validDaysInShortWindow,
      validDaysInLongWindow,
      dataCompletenessRatio,
      incompleteDataDetected: true,
      spikeAlerts,
      confidence: 'low',
      forecastMethod: 'insufficient_history_fallback',
      drivers,
    };
  }

  const weightSum = config.shortWeight + config.longWeight;
  const normShort = config.shortWeight / weightSum;
  const normLong = config.longWeight / weightSum;

  const forecastDailyDemand = Number((normShort * avg7d + normLong * avg30d).toFixed(2));

  if (avg30d > 0) {
    const deltaPct = ((avg7d - avg30d) / avg30d) * 100;
    if (Math.abs(deltaPct) >= 15) {
      drivers.push(
        `7d demand (${avg7d}/day) is ${deltaPct > 0 ? '+' : ''}${deltaPct.toFixed(0)}% vs 30d baseline (${avg30d}/day)`
      );
    }
  }

  if (incompleteDataDetected) {
    drivers.push(
      `Incomplete consumption history (${validDaysInLongWindow}/${config.longWindowDays} days recorded; missing days excluded from average)`
    );
  }
  if (spikeAlerts.length > 0) {
    drivers.push(`${spikeAlerts.length} demand spike(s) isolated from baseline`);
  }

  let confidence: 'high' | 'medium' | 'low' = 'medium';
  if (dataCompletenessRatio >= 0.8 && validDaysInShortWindow >= 5) {
    confidence = 'high';
  } else if (dataCompletenessRatio < 0.4 || validDaysInShortWindow < 2) {
    confidence = 'low';
  }

  return {
    forecastDailyDemand,
    avg7d,
    avg30d,
    validDaysInShortWindow,
    validDaysInLongWindow,
    dataCompletenessRatio,
    incompleteDataDetected,
    spikeAlerts,
    confidence,
    forecastMethod: `weighted_moving_average_${config.shortWindowDays}d_${config.longWindowDays}d`,
    drivers,
  };
}
