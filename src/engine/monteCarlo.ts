import {
  ContractParams,
  ContractType,
  DemandConfig,
  MarketEconomics,
  findOptimalRetailerQ,
  getLognormalParams,
  getUniformBounds,
} from './contractMath';

export interface MonteCarloSummary {
  trials: number;
  orderQuantity: number;
  retailerMean: number;
  retailerStd: number;
  retailerCVaR5: number;
  retailerWinProb: number;
  supplierMean: number;
  supplierStd: number;
  supplierCVaR5: number;
  supplierWinProb: number;
  retailerBins: Array<{ x0: number; x1: number; count: number }>;
  supplierBins: Array<{ x0: number; x1: number; count: number }>;
  stressScenarios: Array<{
    label: string;
    shockFactor: number;
    demandValue: number;
    retailerProfit: number;
    supplierProfit: number;
    wholesaleRetailerProfit: number;
    wholesaleSupplierProfit: number;
  }>;
}

// Fast deterministic PRNG (Mulberry32) so simulations are reproducible
function createRng(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleDemand(demand: DemandConfig, rng: () => number): number {
  if (demand.type === 'empirical' && demand.empiricalSamples && demand.empiricalSamples.length > 0) {
    const idx = Math.floor(rng() * demand.empiricalSamples.length);
    return demand.empiricalSamples[idx];
  }
  if (demand.type === 'uniform') {
    const [a, b] = getUniformBounds(demand);
    return a + rng() * (b - a);
  }
  // Box-Muller for Normal / Lognormal
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

  if (demand.type === 'lognormal') {
    const [muLn, sigmaLn] = getLognormalParams(demand);
    return Math.exp(muLn + sigmaLn * z);
  }
  return Math.max(0, demand.mean + demand.std * z);
}

export function realizeSingleDemandProfit(
  d: number,
  q: number,
  contractType: ContractType,
  econ: MarketEconomics,
  params: ContractParams
): { retailer: number; supplier: number } {
  const { p, c, v, g } = econ;

  if (contractType === 'quantity_flexibility') {
    const L = (1 - params.alpha) * q;
    const U = (1 + params.beta) * q;
    const qActual = Math.min(U, Math.max(L, d));
    const sold = Math.min(d, qActual);
    const leftover = Math.max(0, qActual - d);
    const lost = Math.max(0, d - qActual);
    const retailer = p * sold + v * leftover - params.w * qActual - g * lost;
    const supplier = params.w * qActual + v * (U - qActual) - c * U;
    return { retailer, supplier };
  }

  const sold = Math.min(d, q);
  const leftover = Math.max(0, q - d);
  const lost = Math.max(0, d - q);

  if (contractType === 'wholesale') {
    return {
      retailer: p * sold + v * leftover - params.w * q - g * lost,
      supplier: (params.w - c) * q,
    };
  }
  if (contractType === 'buyback') {
    return {
      retailer: p * sold + params.b * leftover - params.w * q - g * lost,
      supplier: (params.w - c) * q - (params.b - v) * leftover,
    };
  }
  if (contractType === 'revenue_sharing') {
    return {
      retailer: params.phi * p * sold + v * leftover - params.w * q - g * lost,
      supplier: (1 - params.phi) * p * sold + (params.w - c) * q,
    };
  }
  if (contractType === 'sales_rebate') {
    const rebateUnits = Math.max(0, sold - params.T);
    return {
      retailer: p * sold + params.r * rebateUnits + v * leftover - params.w * q - g * lost,
      supplier: (params.w - c) * q - params.r * rebateUnits,
    };
  }
  // option
  return {
    retailer: (p - params.e) * sold - params.o * q - g * lost,
    supplier: (params.e - v) * sold + (params.o - c + v) * q,
  };
}

function buildHistogram(values: number[], binCount = 24, minVal?: number, maxVal?: number) {
  let min = minVal ?? Infinity;
  let max = maxVal ?? -Infinity;
  if (minVal === undefined || maxVal === undefined) {
    for (let i = 0; i < values.length; i++) {
      if (values[i] < min) min = values[i];
      if (values[i] > max) max = values[i];
    }
  }
  if (max <= min) {
    max = min + 100;
  }
  const width = (max - min) / binCount;
  const bins = Array.from({ length: binCount }, (_, idx) => ({
    x0: min + idx * width,
    x1: min + (idx + 1) * width,
    count: 0,
  }));
  for (let i = 0; i < values.length; i++) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((values[i] - min) / width)));
    bins[idx].count += 1;
  }
  return bins;
}

function computeStats(arr: number[]) {
  const n = arr.length;
  let sum = 0;
  let posCount = 0;
  for (let i = 0; i < n; i++) {
    sum += arr[i];
    if (arr[i] > 0) posCount += 1;
  }
  const mean = sum / n;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    sq += (arr[i] - mean) ** 2;
  }
  const std = Math.sqrt(sq / n);
  const sorted = [...arr].sort((a, b) => a - b);
  const tailCount = Math.max(1, Math.floor(n * 0.05));
  let tailSum = 0;
  for (let i = 0; i < tailCount; i++) {
    tailSum += sorted[i];
  }
  const cvar5 = tailSum / tailCount;
  return { mean, std, cvar5, winProb: posCount / n };
}

export function runMonteCarloSimulation(
  contractType: ContractType,
  econ: MarketEconomics,
  demand: DemandConfig,
  params: ContractParams,
  trials = 10000,
  seed = 202612
): MonteCarloSummary {
  const { qOpt } = findOptimalRetailerQ(contractType, econ, demand, params);
  const wholesaleOpt = findOptimalRetailerQ('wholesale', econ, demand, {
    ...params,
    w: econ.w0,
  }).qOpt;

  const rng = createRng(seed);
  const retailerProfits = new Array<number>(trials);
  const supplierProfits = new Array<number>(trials);

  for (let i = 0; i < trials; i++) {
    const d = sampleDemand(demand, rng);
    const res = realizeSingleDemandProfit(d, qOpt, contractType, econ, params);
    retailerProfits[i] = res.retailer;
    supplierProfits[i] = res.supplier;
  }

  const rStats = computeStats(retailerProfits);
  const sStats = computeStats(supplierProfits);

  let globalMin = Infinity;
  let globalMax = -Infinity;
  for (let i = 0; i < trials; i++) {
    if (retailerProfits[i] < globalMin) globalMin = retailerProfits[i];
    if (supplierProfits[i] < globalMin) globalMin = supplierProfits[i];
    if (retailerProfits[i] > globalMax) globalMax = retailerProfits[i];
    if (supplierProfits[i] > globalMax) globalMax = supplierProfits[i];
  }

  const retailerBins = buildHistogram(retailerProfits, 24, globalMin, globalMax);
  const supplierBins = buildHistogram(supplierProfits, 24, globalMin, globalMax);

  const shocks = [
    { label: '需求暴跌 (-35%)', shockFactor: 0.65 },
    { label: '市场偏弱 (-15%)', shockFactor: 0.85 },
    { label: '均值基准 (100%)', shockFactor: 1.0 },
    { label: '旺季激增 (+25%)', shockFactor: 1.25 },
    { label: '极端爆单 (+50%)', shockFactor: 1.5 },
  ];

  const stressScenarios = shocks.map((s) => {
    const dVal = demand.mean * s.shockFactor;
    const curr = realizeSingleDemandProfit(dVal, qOpt, contractType, econ, params);
    const base = realizeSingleDemandProfit(dVal, wholesaleOpt, 'wholesale', econ, {
      ...params,
      w: econ.w0,
    });
    return {
      label: s.label,
      shockFactor: s.shockFactor,
      demandValue: dVal,
      retailerProfit: curr.retailer,
      supplierProfit: curr.supplier,
      wholesaleRetailerProfit: base.retailer,
      wholesaleSupplierProfit: base.supplier,
    };
  });

  return {
    trials,
    orderQuantity: qOpt,
    retailerMean: rStats.mean,
    retailerStd: rStats.std,
    retailerCVaR5: rStats.cvar5,
    retailerWinProb: rStats.winProb,
    supplierMean: sStats.mean,
    supplierStd: sStats.std,
    supplierCVaR5: sStats.cvar5,
    supplierWinProb: sStats.winProb,
    retailerBins,
    supplierBins,
    stressScenarios,
  };
}
