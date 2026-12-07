import { ContractParams, ContractType, DemandConfig, MarketEconomics } from '../engine/contractMath';

export interface CaseStudy {
  id: string;
  title: string;
  industry: string;
  contractType: ContractType;
  summary: string;
  painPoint: string;
  mechanismHighlight: string;
  unitLabel: string;
  currencyUnit: string;
  econ: MarketEconomics;
  demand: DemandConfig;
  params: ContractParams;
}

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'fast-fashion-buyback',
    title: '快时尚服饰季末回购',
    industry: '服装零售 · 快时尚',
    contractType: 'buyback',
    summary: '高毛利季节性女装上新，需求不确定性极高，品牌商通过设定季末余货回购价分担门店滞销风险。',
    painPoint: '常规批发价 w=118 时，门店因畏惧滞销残值仅订货 1,085 件，错失旺季 24% 潜在销量。',
    mechanismHighlight: '设定回购价 b=82 分担残值损失，引导门店将备货提升至集中最优解 Q*≈1,368 件。',
    unitLabel: '件',
    currencyUnit: '元',
    econ: { p: 220, c: 55, v: 20, g: 18, w0: 118 },
    demand: { type: 'normal', mean: 1200, std: 320 },
    params: { w: 148, b: 82, phi: 0.65, alpha: 0.2, beta: 0.25, T: 1050, r: 35, o: 28, e: 95 },
  },
  {
    id: 'ecommerce-revshare',
    title: '电商代运营收益共享',
    industry: '消费品牌 · 直播电商',
    contractType: 'revenue_sharing',
    summary: '品牌方大幅压低供货批发价至成本线附近，换取线上渠道实时 POS 销售额分成，消除备货保守倾向。',
    painPoint: '渠道商仅愿承担较低资金垫付风险，传统买断批发导致直播间频繁断货。',
    mechanismHighlight: '批发价降至 w=42（低于生产成本 c=50），品牌方抽取 38% 终端销售额（留存比 φ=0.62）。',
    unitLabel: '套',
    currencyUnit: '元',
    econ: { p: 180, c: 50, v: 15, g: 12, w0: 102 },
    demand: { type: 'lognormal', mean: 2000, std: 580 },
    params: { w: 42, b: 65, phi: 0.62, alpha: 0.2, beta: 0.25, T: 1650, r: 28, o: 22, e: 80 },
  },
  {
    id: 'electronics-flexibility',
    title: '消费电子数量柔性备货',
    industry: '智能硬件 · 元器件',
    contractType: 'quantity_flexibility',
    summary: '新机发布前锁定核心模组基准订单 Q₀，允许终端厂在预售信号明朗后于 [-22%, +30%] 区间弹性提货。',
    painPoint: '产品迭代快、呆滞料残值极低，单一买断订单极易引发牛鞭效应与产能闲置。',
    mechanismHighlight: '双向柔性带宽分担预测偏差，供应商以较高单价补偿产能预留，提升渠道整体响应度。',
    unitLabel: '台',
    currencyUnit: '元',
    econ: { p: 450, c: 160, v: 40, g: 35, w0: 275 },
    demand: { type: 'normal', mean: 800, std: 190 },
    params: { w: 288, b: 140, phi: 0.65, alpha: 0.22, beta: 0.30, T: 700, r: 65, o: 55, e: 210 },
  },
  {
    id: 'auto-sales-rebate',
    title: '汽车渠道阶梯销售回扣',
    industry: '汽车制造 · 4S 经销网络',
    contractType: 'sales_rebate',
    summary: '整车厂维持基准批零价差，同时设定季度销量阈值 T=360 台，超额部分每台返利 r=1.8 万元。',
    painPoint: '大宗商品单价高、资金占用重，经销商倾向保守提车以规避库存跌价。',
    mechanismHighlight: '门槛返利激励经销商主动突破保守订货量，需配合 VIN 码终端核验防范跨区窜货。',
    unitLabel: '台',
    currencyUnit: '万元',
    econ: { p: 28, c: 14, v: 9, g: 2, w0: 21 },
    demand: { type: 'normal', mean: 420, std: 85 },
    params: { w: 21.5, b: 15, phi: 0.72, alpha: 0.15, beta: 0.2, T: 360, r: 2.2, o: 3.5, e: 16 },
  },
  {
    id: 'semiconductor-option',
    title: '半导体晶圆产能期权预订',
    industry: '半导体 · 晶圆代工',
    contractType: 'option',
    summary: 'IC 设计公司期初支付期权费 o=1,800 元锁定晶圆产能上限，流片旺季按执行价 e=5,200 元按需提货。',
    painPoint: '晶圆扩产周期长达半年以上，下游订单波动剧烈，常规长协锁死双方现金流。',
    mechanismHighlight: '期权费提前覆盖 Fab 厂折旧成本，下游获得上行期权，实现重资产产能高效协调。',
    unitLabel: '片',
    currencyUnit: '元',
    econ: { p: 12000, c: 4200, v: 800, g: 1500, w0: 7600 },
    demand: { type: 'uniform', mean: 500, std: 145, min: 250, max: 750 },
    params: { w: 7600, b: 3600, phi: 0.65, alpha: 0.2, beta: 0.25, T: 420, r: 1500, o: 1850, e: 5200 },
  },
  {
    id: 'fmcg-wholesale-benchmark',
    title: '常规快消品批发价基准',
    industry: '快消日化 · 基准对照',
    contractType: 'wholesale',
    summary: '传统卖断制批发价契约作为基准对照组，直观暴露“供应商加价 + 零售商独担残值”导致的效率塌陷。',
    painPoint: '零售商临界分位数显著低于一体化基准，系统总利润损失达双重边际效应理论上限。',
    mechanismHighlight: '零POS审计成本与零逆向物流成本，仅适用于需求极其平稳的日用标品。',
    unitLabel: '箱',
    currencyUnit: '元',
    econ: { p: 100, c: 30, v: 10, g: 5, w0: 62 },
    demand: { type: 'normal', mean: 1500, std: 350 },
    params: { w: 62, b: 35, phi: 0.6, alpha: 0.2, beta: 0.2, T: 1300, r: 15, o: 14, e: 45 },
  },
];

export const SAMPLE_HISTORICAL_CSV = `期数,历史实际需求量
2025-W01,1040
2025-W02,1180
2025-W03,950
2025-W04,1320
2025-W05,1460
2025-W06,1120
2025-W07,890
2025-W08,1250
2025-W09,1540
2025-W10,1380
2025-W11,1090
2025-W12,1210
2025-W13,1620
2025-W14,980
2025-W15,1275
2025-W16,1410
2025-W17,1150
2025-W18,1340
2025-W19,1020
2025-W20,1490`;
