export type DistributionType = 'normal' | 'uniform' | 'lognormal' | 'empirical';

export type ContractType =
  | 'wholesale'
  | 'buyback'
  | 'revenue_sharing'
  | 'quantity_flexibility'
  | 'sales_rebate'
  | 'option';

export interface MarketEconomics {
  p: number; // 零售单价
  c: number; // 单位生产成本
  v: number; // 期末残值
  g: number; // 单位缺货商誉惩罚
  w0: number; // 分散决策基准批发价
}

export interface DemandConfig {
  type: DistributionType;
  mean: number;
  std: number;
  min?: number; // For uniform
  max?: number; // For uniform
  empiricalSamples?: number[]; // For CSV empirical distribution
}

export interface ContractParams {
  w: number; // 批发价
  b: number; // 回购价 (Buyback)
  phi: number; // 零售商营收留存比例 (Revenue Sharing, 0~1)
  alpha: number; // 向下柔性比例 (Quantity Flexibility, 0~0.5)
  beta: number; // 向上柔性比例 (Quantity Flexibility, 0~0.5)
  T: number; // 销售回扣阈值 (Sales Rebate)
  r: number; // 单位超额回扣 (Sales Rebate)
  o: number; // 期权预订费 (Option)
  e: number; // 期权执行价 (Option)
}

export interface SimulationResult {
  contractType: ContractType;
  centralizedQ: number;
  centralizedCF: number;
  centralizedProfit: number;
  wholesaleQ: number;
  wholesaleCF: number;
  wholesaleRetailerProfit: number;
  wholesaleSupplierProfit: number;
  wholesaleTotalProfit: number;
  doubleMarginalizationLoss: number;
  contractQ: number;
  contractEffectiveOrder: number;
  contractCF: number;
  retailerProfit: number;
  supplierProfit: number;
  totalProfit: number;
  coordinationEfficiency: number; // totalProfit / centralizedProfit (0..1)
  isParetoImproved: boolean;
  retailerGain: number;
  supplierGain: number;
  expectedSales: number;
  expectedLeftover: number;
  expectedLostSales: number;
  retailerShareOfTotal: number;
}

export const CONTRACT_META: Record<
  ContractType,
  {
    name: string;
    shortName: string;
    englishName: string;
    formulaLatex: string;
    coordinationConditionLatex: string;
    posAuditCost: string;
    reverseLogisticsCost: string;
    supplierCapitalPressure: string;
  }
> = {
  wholesale: {
    name: '批发价契约',
    shortName: '批发价',
    englishName: 'Wholesale Price',
    formulaLatex: '\\Pi_r(Q) = (p-v+g)S(Q) - (w-v)Q - g\\mu',
    coordinationConditionLatex: 'w = c \\;(\\text{供应商零利润，无法双赢协调})',
    posAuditCost: '极低（无审计）',
    reverseLogisticsCost: '无（卖断制）',
    supplierCapitalPressure: '低（先款后货/卖断）',
  },
  buyback: {
    name: '回购契约',
    shortName: '回购',
    englishName: 'Buyback Contract',
    formulaLatex: '\\Pi_r(Q) = (p-b+g)S(Q) - (w-b)Q - g\\mu',
    coordinationConditionLatex: '\\frac{p-w+g}{p-b+g} = \\frac{p-c+g}{p-v+g}',
    posAuditCost: '低（清点退货实物）',
    reverseLogisticsCost: '较高（需逆向物流回收）',
    supplierCapitalPressure: '中高（期末回购现金流出）',
  },
  revenue_sharing: {
    name: '收益共享契约',
    shortName: '收益共享',
    englishName: 'Revenue Sharing',
    formulaLatex: '\\Pi_r(Q) = (\\phi p-v+g)S(Q) - (w-v)Q - g\\mu',
    coordinationConditionLatex: '\\frac{\\phi p-w+g}{\\phi p-v+g} = \\frac{p-c+g}{p-v+g}',
    posAuditCost: '高（依赖 POS 销售透明审计）',
    reverseLogisticsCost: '无（余货就地处理）',
    supplierCapitalPressure: '高（期初低批发价供货）',
  },
  quantity_flexibility: {
    name: '数量柔性契约',
    shortName: '数量柔性',
    englishName: 'Quantity Flexibility',
    formulaLatex: 'q(D) = \\text{clip}(D,\\,(1-\\alpha)Q_0,\\,(1+\\beta)Q_0)',
    coordinationConditionLatex: '(\\alpha, \\beta) \\text{ 双向分担偏差，逼近 } Q^*',
    posAuditCost: '中（需确认终端提货）',
    reverseLogisticsCost: '低（未提货留存上游）',
    supplierCapitalPressure: '高（需预留 (1+β)Q₀ 产能）',
  },
  sales_rebate: {
    name: '销售回扣契约',
    shortName: '销售回扣',
    englishName: 'Sales Rebate',
    formulaLatex: '\\Pi_r(Q) = \\Pi_r^w(Q) + r\\cdot\\mathbb{E}[(\\min(D,Q)-T)^+]',
    coordinationConditionLatex: 'F(Q) = \\frac{p+r+g-w}{p+r+g-v} \\;(\\text{对 } Q>T)',
    posAuditCost: '中高（核验终端销量防窜货）',
    reverseLogisticsCost: '无（卖断返利）',
    supplierCapitalPressure: '中（期末兑现达标返利）',
  },
  option: {
    name: '期权契约',
    shortName: '期权',
    englishName: 'Option Contract',
    formulaLatex: '\\Pi_r(M) = (p-e+g)S(M) - oM - g\\mu',
    coordinationConditionLatex: '\\frac{p-e-o+g}{p-e+g} = \\frac{p-c+g}{p-v+g}',
    posAuditCost: '低（按期权行权量结算）',
    reverseLogisticsCost: '无（未行权部分在工厂端）',
    supplierCapitalPressure: '低（期权费提前覆盖部分固定成本）',
  },
};

// Standard Normal PDF
export function stdNormalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

// Standard Normal CDF (Abramowitz and Stegun 7.1.26)
export function stdNormalCdf(z: number): number {
  if (z < -8) return 0;
  if (z > 8) return 1;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

// Inverse Standard Normal CDF (Peter J. Acklam's algorithm)
export function stdNormalInv(p: number): number {
  const clamped = Math.min(Math.max(p, 1e-6), 1 - 1e-6);
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const plow = 0.02425;
  const phigh = 1 - plow;

  if (clamped < plow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= phigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return (
    -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

export function getUniformBounds(demand: DemandConfig): [number, number] {
  if (demand.min !== undefined && demand.max !== undefined && demand.max > demand.min) {
    return [Math.max(0, demand.min), demand.max];
  }
  const halfWidth = Math.sqrt(3) * demand.std;
  const a = Math.max(0, demand.mean - halfWidth);
  const b = demand.mean + halfWidth;
  return [a, Math.max(a + 1, b)];
}

export function getLognormalParams(demand: DemandConfig): [number, number] {
  const mean = Math.max(1, demand.mean);
  const std = Math.max(0.1, demand.std);
  const sigma2 = Math.log(1 + (std / mean) ** 2);
  const sigmaLn = Math.sqrt(sigma2);
  const muLn = Math.log(mean) - 0.5 * sigma2;
  return [muLn, sigmaLn];
}

export function getEffectiveMean(demand: DemandConfig): number {
  if (demand.type === 'empirical' && demand.empiricalSamples && demand.empiricalSamples.length > 0) {
    const sum = demand.empiricalSamples.reduce((acc, val) => acc + val, 0);
    return sum / demand.empiricalSamples.length;
  }
  if (demand.type === 'uniform') {
    const [a, b] = getUniformBounds(demand);
    return 0.5 * (a + b);
  }
  return Math.max(1, demand.mean);
}

export function getEffectiveStd(demand: DemandConfig): number {
  if (demand.type === 'empirical' && demand.empiricalSamples && demand.empiricalSamples.length > 1) {
    const mean = getEffectiveMean(demand);
    const variance =
      demand.empiricalSamples.reduce((acc, v) => acc + (v - mean) ** 2, 0) /
      demand.empiricalSamples.length;
    return Math.max(1, Math.sqrt(variance));
  }
  if (demand.type === 'uniform') {
    const [a, b] = getUniformBounds(demand);
    return (b - a) / Math.sqrt(12);
  }
  return Math.max(1, demand.std);
}

export function demandPdf(x: number, demand: DemandConfig): number {
  if (x < 0) return 0;
  if (demand.type === 'normal') {
    const z = (x - demand.mean) / demand.std;
    const normFactor = 1 / (1 - stdNormalCdf(-demand.mean / demand.std));
    return (stdNormalPdf(z) / demand.std) * normFactor;
  }
  if (demand.type === 'uniform') {
    const [a, b] = getUniformBounds(demand);
    return x >= a && x <= b ? 1 / (b - a) : 0;
  }
  if (demand.type === 'lognormal') {
    if (x <= 0) return 0;
    const [muLn, sigmaLn] = getLognormalParams(demand);
    const z = (Math.log(x) - muLn) / sigmaLn;
    return stdNormalPdf(z) / (x * sigmaLn);
  }
  // Empirical KDE (Gaussian kernel with Silverman bandwidth)
  const samples = demand.empiricalSamples && demand.empiricalSamples.length > 0 ? demand.empiricalSamples : [demand.mean];
  const std = getEffectiveStd(demand);
  const bw = Math.max(1, 1.06 * std * Math.pow(samples.length, -0.2));
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += stdNormalPdf((x - samples[i]) / bw);
  }
  return sum / (samples.length * bw);
}

export function demandCdf(x: number, demand: DemandConfig): number {
  if (x <= 0) return 0;
  if (demand.type === 'normal') {
    const c0 = stdNormalCdf(-demand.mean / demand.std);
    const cx = stdNormalCdf((x - demand.mean) / demand.std);
    return Math.min(1, Math.max(0, (cx - c0) / (1 - c0)));
  }
  if (demand.type === 'uniform') {
    const [a, b] = getUniformBounds(demand);
    if (x <= a) return 0;
    if (x >= b) return 1;
    return (x - a) / (b - a);
  }
  if (demand.type === 'lognormal') {
    const [muLn, sigmaLn] = getLognormalParams(demand);
    return stdNormalCdf((Math.log(x) - muLn) / sigmaLn);
  }
  // Empirical smooth CDF
  const samples = demand.empiricalSamples && demand.empiricalSamples.length > 0 ? demand.empiricalSamples : [demand.mean];
  let count = 0;
  for (let i = 0; i < samples.length; i++) {
    if (samples[i] <= x) count += 1;
  }
  return count / samples.length;
}

export function demandInv(prob: number, demand: DemandConfig): number {
  const p = Math.min(Math.max(prob, 0.001), 0.999);
  if (demand.type === 'normal') {
    const c0 = stdNormalCdf(-demand.mean / demand.std);
    const adjP = c0 + p * (1 - c0);
    return Math.max(0, demand.mean + demand.std * stdNormalInv(adjP));
  }
  if (demand.type === 'uniform') {
    const [a, b] = getUniformBounds(demand);
    return a + p * (b - a);
  }
  if (demand.type === 'lognormal') {
    const [muLn, sigmaLn] = getLognormalParams(demand);
    return Math.exp(muLn + sigmaLn * stdNormalInv(p));
  }
  const samples = [...(demand.empiricalSamples || [demand.mean])].sort((a, b) => a - b);
  const idx = p * (samples.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return samples[lo];
  return samples[lo] + (samples[hi] - samples[lo]) * (idx - lo);
}

// Compute E[min(D, Q)] = integral_0^Q (1 - F(x)) dx using Simpson's rule
export function expectedSales(q: number, demand: DemandConfig): number {
  if (q <= 0) return 0;
  if (demand.type === 'empirical' && demand.empiricalSamples && demand.empiricalSamples.length > 0) {
    const samples = demand.empiricalSamples;
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      sum += Math.min(samples[i], q);
    }
    return sum / samples.length;
  }
  const steps = 120; // even number for Simpson's rule
  const h = q / steps;
  let sum = (1 - demandCdf(0, demand)) + (1 - demandCdf(q, demand));
  for (let i = 1; i < steps; i++) {
    const x = i * h;
    const weight = i % 2 === 0 ? 2 : 4;
    sum += weight * (1 - demandCdf(x, demand));
  }
  return Math.max(0, (h / 3) * sum);
}

// Compute E[(min(D, Q) - T)+] = integral_T^Q (1 - F(x)) dx for Sales Rebate
export function expectedSalesAboveThreshold(q: number, T: number, demand: DemandConfig): number {
  if (q <= T) return 0;
  if (demand.type === 'empirical' && demand.empiricalSamples && demand.empiricalSamples.length > 0) {
    const samples = demand.empiricalSamples;
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      sum += Math.max(0, Math.min(samples[i], q) - T);
    }
    return sum / samples.length;
  }
  const steps = 100;
  const h = (q - T) / steps;
  let sum = (1 - demandCdf(T, demand)) + (1 - demandCdf(q, demand));
  for (let i = 1; i < steps; i++) {
    const x = T + i * h;
    const weight = i % 2 === 0 ? 2 : 4;
    sum += weight * (1 - demandCdf(x, demand));
  }
  return Math.max(0, (h / 3) * sum);
}

// Helper: E[D | a <= D <= b] * P(a <= D <= b) + ... for Quantity Flexibility
// E[clip(D, L, U)] = L + integral_L^U (1 - F(x)) dx
export function expectedClippedDemand(L: number, U: number, demand: DemandConfig): number {
  if (U <= L) return L;
  if (demand.type === 'empirical' && demand.empiricalSamples && demand.empiricalSamples.length > 0) {
    const samples = demand.empiricalSamples;
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      sum += Math.min(U, Math.max(L, samples[i]));
    }
    return sum / samples.length;
  }
  const steps = 80;
  const h = (U - L) / steps;
  let sum = (1 - demandCdf(L, demand)) + (1 - demandCdf(U, demand));
  for (let i = 1; i < steps; i++) {
    const x = L + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * (1 - demandCdf(x, demand));
  }
  return L + (h / 3) * sum;
}

export function computeProfitsAtQ(
  q: number,
  contractType: ContractType,
  econ: MarketEconomics,
  demand: DemandConfig,
  params: ContractParams
): { retailer: number; supplier: number; total: number; sales: number; effectiveOrder: number } {
  const meanD = getEffectiveMean(demand);
  const { p, c, v, g } = econ;

  if (contractType === 'quantity_flexibility') {
    const L = (1 - params.alpha) * q;
    const U = (1 + params.beta) * q;
    const salesU = expectedSales(U, demand);
    const salesL = expectedSales(L, demand);
    const eClipped = expectedClippedDemand(L, U, demand);
    // Retailer purchases q(D) = clip(D, L, U), pays w, sells min(D, U), salvages leftover (L - min(D,L)) = L - salesL
    const retailer =
      p * salesU +
      v * (L - salesL) -
      params.w * eClipped -
      g * (meanD - salesU);
    // Supplier prepares capacity U at cost c, gets w * eClipped, salvages unpicked (U - eClipped) at v
    const supplier = params.w * eClipped + v * (U - eClipped) - c * U;
    return {
      retailer,
      supplier,
      total: retailer + supplier,
      sales: salesU,
      effectiveOrder: eClipped,
    };
  }

  const S = expectedSales(q, demand);
  const leftover = Math.max(0, q - S);

  if (contractType === 'wholesale') {
    const retailer = (p - v + g) * S - (params.w - v) * q - g * meanD;
    const supplier = (params.w - c) * q;
    return { retailer, supplier, total: retailer + supplier, sales: S, effectiveOrder: q };
  }

  if (contractType === 'buyback') {
    const retailer = (p - params.b + g) * S - (params.w - params.b) * q - g * meanD;
    const supplier = (params.w - c) * q - (params.b - v) * leftover;
    return { retailer, supplier, total: retailer + supplier, sales: S, effectiveOrder: q };
  }

  if (contractType === 'revenue_sharing') {
    const retailer = (params.phi * p - v + g) * S - (params.w - v) * q - g * meanD;
    const supplier = (1 - params.phi) * p * S + (params.w - c) * q;
    return { retailer, supplier, total: retailer + supplier, sales: S, effectiveOrder: q };
  }

  if (contractType === 'sales_rebate') {
    const aboveT = expectedSalesAboveThreshold(q, params.T, demand);
    const retailer = (p - v + g) * S + params.r * aboveT - (params.w - v) * q - g * meanD;
    const supplier = (params.w - c) * q - params.r * aboveT;
    return { retailer, supplier, total: retailer + supplier, sales: S, effectiveOrder: q };
  }

  // Option contract: q represents M (options purchased)
  const retailer = (p - params.e + g) * S - params.o * q - g * meanD;
  const supplier = (params.e - v) * S + (params.o - c + v) * q;
  return { retailer, supplier, total: retailer + supplier, sales: S, effectiveOrder: q };
}

export function findOptimalRetailerQ(
  contractType: ContractType,
  econ: MarketEconomics,
  demand: DemandConfig,
  params: ContractParams
): { qOpt: number; cf: number } {
  const { p, v, g } = econ;

  if (contractType === 'wholesale') {
    const cf = Math.min(0.999, Math.max(0.001, (p - params.w + g) / Math.max(0.01, p - v + g)));
    return { qOpt: demandInv(cf, demand), cf };
  }

  if (contractType === 'buyback') {
    const denom = Math.max(0.01, p - params.b + g);
    const cf = Math.min(0.999, Math.max(0.001, (p - params.w + g) / denom));
    return { qOpt: demandInv(cf, demand), cf };
  }

  if (contractType === 'revenue_sharing') {
    const denom = Math.max(0.01, params.phi * p - v + g);
    const cf = Math.min(0.999, Math.max(0.001, (params.phi * p - params.w + g) / denom));
    return { qOpt: demandInv(cf, demand), cf };
  }

  if (contractType === 'option') {
    const denom = Math.max(0.01, p - params.e + g);
    const cf = Math.min(0.999, Math.max(0.001, (p - params.e - params.o + g) / denom));
    return { qOpt: demandInv(cf, demand), cf };
  }

  // Numerical global maximization for sales_rebate & quantity_flexibility
  const mean = getEffectiveMean(demand);
  const std = getEffectiveStd(demand);
  const maxQ = Math.max(mean + 4.5 * std, demandInv(0.995, demand) * 1.15);
  const minQ = Math.max(1, mean - 3.5 * std);
  const steps = 80;
  let bestQ = mean;
  let bestProfit = -Infinity;

  for (let i = 0; i <= steps; i++) {
    const q = minQ + ((maxQ - minQ) * i) / steps;
    const { retailer } = computeProfitsAtQ(q, contractType, econ, demand, params);
    if (retailer > bestProfit) {
      bestProfit = retailer;
      bestQ = q;
    }
  }

  // Local refinement
  const stepWidth = (maxQ - minQ) / steps;
  let lo = Math.max(1, bestQ - stepWidth);
  let hi = bestQ + stepWidth;
  for (let iter = 0; iter < 18; iter++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    const p1 = computeProfitsAtQ(m1, contractType, econ, demand, params).retailer;
    const p2 = computeProfitsAtQ(m2, contractType, econ, demand, params).retailer;
    if (p1 < p2) lo = m1;
    else hi = m2;
  }
  const qOpt = 0.5 * (lo + hi);
  const cf = demandCdf(qOpt, demand);
  return { qOpt, cf };
}

export function simulateContract(
  contractType: ContractType,
  econ: MarketEconomics,
  demand: DemandConfig,
  params: ContractParams
): SimulationResult {
  const meanD = getEffectiveMean(demand);
  const { p, c, v, g, w0 } = econ;

  // Centralized benchmark
  const centralizedCF = Math.min(0.999, Math.max(0.001, (p - c + g) / Math.max(0.01, p - v + g)));
  const centralizedQ = demandInv(centralizedCF, demand);
  const centSales = expectedSales(centralizedQ, demand);
  const centralizedProfit = (p - v + g) * centSales - (c - v) * centralizedQ - g * meanD;

  // Wholesale baseline at w0
  const wholesaleCF = Math.min(0.999, Math.max(0.001, (p - w0 + g) / Math.max(0.01, p - v + g)));
  const wholesaleQ = demandInv(wholesaleCF, demand);
  const wSales = expectedSales(wholesaleQ, demand);
  const wholesaleRetailerProfit = (p - v + g) * wSales - (w0 - v) * wholesaleQ - g * meanD;
  const wholesaleSupplierProfit = (w0 - c) * wholesaleQ;
  const wholesaleTotalProfit = wholesaleRetailerProfit + wholesaleSupplierProfit;
  const doubleMarginalizationLoss = Math.max(0, centralizedProfit - wholesaleTotalProfit);

  // Selected Contract
  const { qOpt, cf } = findOptimalRetailerQ(contractType, econ, demand, params);
  const { retailer, supplier, total, sales, effectiveOrder } = computeProfitsAtQ(
    qOpt,
    contractType,
    econ,
    demand,
    params
  );

  const coordinationEfficiency =
    centralizedProfit > 0 ? Math.min(1.0001, Math.max(0, total / centralizedProfit)) : 0;

  const retailerGain = retailer - wholesaleRetailerProfit;
  const supplierGain = supplier - wholesaleSupplierProfit;
  const isParetoImproved = retailerGain > 0.5 && supplierGain > 0.5;

  return {
    contractType,
    centralizedQ,
    centralizedCF,
    centralizedProfit,
    wholesaleQ,
    wholesaleCF,
    wholesaleRetailerProfit,
    wholesaleSupplierProfit,
    wholesaleTotalProfit,
    doubleMarginalizationLoss,
    contractQ: qOpt,
    contractEffectiveOrder: effectiveOrder,
    contractCF: cf,
    retailerProfit: retailer,
    supplierProfit: supplier,
    totalProfit: total,
    coordinationEfficiency,
    isParetoImproved,
    retailerGain,
    supplierGain,
    expectedSales: sales,
    expectedLeftover: Math.max(0, effectiveOrder - sales),
    expectedLostSales: Math.max(0, meanD - sales),
    retailerShareOfTotal: total > 0 ? retailer / total : 0.5,
  };
}

// Solve exact Pareto-coordinating parameters for a given target retailer profit share lambda in (0, 1)
export function solveCoordinatingParams(
  contractType: ContractType,
  econ: MarketEconomics,
  demand: DemandConfig,
  currentParams: ContractParams,
  lambda: number // target retailer share of channel profit, e.g. 0.55
): ContractParams {
  const { p, c, v, g } = econ;
  const lam = Math.min(0.92, Math.max(0.08, lambda));
  const next = { ...currentParams };

  if (contractType === 'wholesale') {
    // Wholesale cannot coordinate unless w = c; pick fair w balancing around w0
    next.w = Number((c + (1 - lam) * (p - c) * 0.5).toFixed(2));
    return next;
  }

  if (contractType === 'buyback') {
    // p - b + g = lam * (p - v + g) => b = p + g - lam * (p - v + g)
    const rawB = p + g - lam * (p - v + g);
    const b = Math.min(p - 0.5, Math.max(v, rawB));
    const cfStar = (p - c + g) / (p - v + g);
    const w = Math.min(p - 0.2, Math.max(c, p + g - cfStar * (p - b + g)));
    next.b = Number(b.toFixed(2));
    next.w = Number(w.toFixed(2));
    return next;
  }

  if (contractType === 'revenue_sharing') {
    // phi * p - v + g ≈ lam * (p - v + g)
    const rawPhi = (lam * (p - v + g) + v - g) / p;
    const phi = Math.min(0.95, Math.max(0.15, rawPhi));
    const cfStar = (p - c + g) / (p - v + g);
    const w = Math.max(0.5, Math.min(phi * p - 0.2, phi * p + g - cfStar * (phi * p - v + g)));
    next.phi = Number(phi.toFixed(3));
    next.w = Number(w.toFixed(2));
    return next;
  }

  if (contractType === 'option') {
    // p - e + g = lam * (p - v + g) => e = p + g - lam * (p - v + g)
    const rawE = p + g - lam * (p - v + g);
    const e = Math.min(p - 1, Math.max(v, rawE));
    const cfStar = (p - c + g) / (p - v + g);
    // (p - e - o + g)/(p - e + g) = cfStar => o = (1 - cfStar)*(p - e + g)
    const o = Math.max(0.5, (1 - cfStar) * (p - e + g));
    next.e = Number(e.toFixed(2));
    next.o = Number(o.toFixed(2));
    return next;
  }

  if (contractType === 'sales_rebate') {
    const centCF = (p - c + g) / (p - v + g);
    const qStar = demandInv(centCF, demand);
    const w = Number((c + (1 - lam) * (p - c) * 0.72).toFixed(2));
    // Set T below qStar and solve r so (p + r + g - w) / (p + r + g - v) = centCF
    // => (w - c) = r * (1 - centCF) / centCF => r = (w - c) * (p - v + g) / (c - v)
    const r = Math.max(1, ((w - c) * (p - v + g)) / Math.max(0.5, c - v));
    next.w = w;
    next.r = Number(Math.min(p * 0.6, r).toFixed(2));
    next.T = Math.round(qStar * 0.72);
    return next;
  }

  if (contractType === 'quantity_flexibility') {
    const w = Number((c + (1 - lam) * (p - c) * 0.65).toFixed(2));
    next.w = w;
    next.alpha = 0.22;
    next.beta = 0.28;
    return next;
  }

  return next;
}
