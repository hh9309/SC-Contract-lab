import { useState } from 'react';
import {
  CONTRACT_META,
  ContractType,
  SimulationResult,
} from '../engine/contractMath';
import { MathFormula } from './MathFormula';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  GitBranch,
  Layers,
  ShieldAlert,
} from 'lucide-react';

interface KnowledgeGraphProps {
  simResult: SimulationResult;
  activeContract: ContractType;
  onSelectContract: (ct: ContractType) => void;
  currencyUnit: string;
  unitLabel: string;
}

type SliceId = 'slice1' | 'slice2' | 'slice3' | 'slice4';

const SLICE_TABS: Array<{ id: SliceId; label: string; sub: string }> = [
  { id: 'slice1', label: '切片一 · 核心病灶与基准标尺', sub: '双重边际效应与帕累托改进' },
  { id: 'slice2', label: '切片二 · 六大经典契约机制', sub: '参数结构、风险流向与协调条件' },
  { id: 'slice3', label: '切片三 · 契约等价性与决策矩阵', sub: '数学同构定理与场景选型' },
  { id: 'slice4', label: '切片四 · 三大落地陷阱与风控', sub: '道德风险、窜货与预测虚报' },
];

const CONTRACT_KNOWLEDGE_DETAILS: Array<{
  type: ContractType;
  paramsLabel: string;
  riskFlow: string;
  mechanism: string;
  fit: string;
  supplierBurden: number; // 0..100
  retailerBurden: number; // 0..100
  auditNeed: number; // 0..100
}> = [
  {
    type: 'wholesale',
    paramsLabel: '批发价 w',
    riskFlow: '零售商承担 100% 库存残值风险，供应商旱涝保收。',
    mechanism: '零售商仅按自身边际收益 (p-w) 决定订货，必然少于系统最优 Q*（除非 w=c）。',
    fit: '结构最简、零监督成本，仅适合需求极度稳定的日用标品。',
    supplierBurden: 10,
    retailerBurden: 90,
    auditNeed: 5,
  },
  {
    type: 'buyback',
    paramsLabel: '批发价 w · 回购价 b',
    riskFlow: '供应商通过期末以 b (v < b < w) 回收余货，分担滞销风险。',
    mechanism: '当 (p-w)/(p-b) = (p-c)/(p-v) 时，零售商临界分位数与一体化基准完全重合。',
    fit: '图书、快时尚服饰；需承担逆向物流运输与余货清点成本。',
    supplierBurden: 55,
    retailerBurden: 45,
    auditNeed: 35,
  },
  {
    type: 'revenue_sharing',
    paramsLabel: '低批发价 w · 留存比 φ',
    riskFlow: '供应商压低期初批发价，换取终端销售收入 (1-φ) 分成，共担市场波动。',
    mechanism: '当 (φp-w)/(φp-v) = (p-c)/(p-v) 时完全协调，消除期初资金垫付压抑。',
    fit: '数字产品、电商联营；高度依赖 POS 销售数据透明实时审计。',
    supplierBurden: 60,
    retailerBurden: 40,
    auditNeed: 90,
  },
  {
    type: 'quantity_flexibility',
    paramsLabel: '批发价 w · 浮动区间 [-α, +β]',
    riskFlow: '零售商在观察部分市场信号后按比例增减提货量，双向分担预测偏差。',
    mechanism: '抑制“需求夸大-产能闲置”与“保守下单-缺货损失”的牛鞭效应。',
    fit: '电子元器件、消费硬件；要求上游工厂具备高弹性柔性产能。',
    supplierBurden: 65,
    retailerBurden: 35,
    auditNeed: 55,
  },
  {
    type: 'sales_rebate',
    paramsLabel: '批发价 w · 阈值 T · 回扣 r',
    riskFlow: '销量突破目标阈值 T 后给予单位返利 r，拉高边际收益刺激冲量。',
    mechanism: '对超过 T 的区间将边际收益推升至 p+r，激励零售商主动越过保守订货量。',
    fit: '汽车 4S 店、家电渠道冲量；需严防渠道商季末低价倾销窜货套利。',
    supplierBurden: 45,
    retailerBurden: 55,
    auditNeed: 75,
  },
  {
    type: 'option',
    paramsLabel: '期权费 o · 执行价 e',
    riskFlow: '期初支付期权费 o 锁定产能上限，期末按 e 灵活行权提货 (o+e > w)。',
    mechanism: '用期权费预先补偿供应商固定产能折旧，同时为零售商提供需求上行保护。',
    fit: '半导体晶圆、生鲜冷链与航空舱位等重资产、长周期预订场景。',
    supplierBurden: 50,
    retailerBurden: 50,
    auditNeed: 30,
  },
];

export function KnowledgeGraph({
  simResult,
  activeContract,
  onSelectContract,
  currencyUnit,
  unitLabel,
}: KnowledgeGraphProps) {
  const [activeSlice, setActiveSlice] = useState<SliceId>('slice1');
  const [selectedDetailContract, setSelectedDetailContract] = useState<ContractType>(activeContract);

  // Interactive decision matrix toggles (Slice 3)
  const [highReverseLogistics, setHighReverseLogistics] = useState(true);
  const [transparentPos, setTransparentPos] = useState(true);
  const [longLeadTime, setLongLeadTime] = useState(false);

  const recommendedContract: {
    primary: ContractType;
    secondary: ContractType;
    reason: string;
  } = (() => {
    if (longLeadTime) {
      return {
        primary: 'option',
        secondary: 'quantity_flexibility',
        reason:
          '上游扩产周期长且需求波动剧烈时，期权契约通过期初预订费 o 提前锁定物理产能并补偿折旧，同时赋予下游按 e 灵活提货的权利。',
      };
    }
    if (highReverseLogistics && transparentPos) {
      return {
        primary: 'revenue_sharing',
        secondary: 'sales_rebate',
        reason:
          '逆向物流成本高（如生鲜、定制品）但 POS 数据可审计时，优先采用收益共享契约：余货无需退运，以低批发价 + 营收分成实现数学等价协调。',
      };
    }
    if (!transparentPos && !highReverseLogistics) {
      return {
        primary: 'buyback',
        secondary: 'sales_rebate',
        reason:
          '终端 POS 数据不透明但实物退货易清点核验时，优先选用回购契约：通过退回实物核销，天然规避线下隐瞒销量的道德风险。',
      };
    }
    if (highReverseLogistics && !transparentPos) {
      return {
        primary: 'sales_rebate',
        secondary: 'option',
        reason:
          '既难做逆向退货、又缺乏高频 POS 审计条件时，可采用销售回扣契约，以出库/开票达标阈值 T 刺激渠道备货，并辅以防窜货追踪。',
      };
    }
    return {
      primary: 'buyback',
      secondary: 'revenue_sharing',
      reason:
        '常规可退运标品且核验成本可控时，回购与收益共享在对称信息下数学完全等价，均可实现 100% 利润协调。',
    };
  })();

  const detailCard =
    CONTRACT_KNOWLEDGE_DETAILS.find((item) => item.type === selectedDetailContract) ||
    CONTRACT_KNOWLEDGE_DETAILS[0];

  const dmGapPct =
    simResult.centralizedProfit > 0
      ? (simResult.doubleMarginalizationLoss / simResult.centralizedProfit) * 100
      : 0;

  return (
    <section id="knowledge-module" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>模块 11</span>
            <span aria-hidden="true">·</span>
            <span>供应链契约与协调博弈知识图谱</span>
          </div>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 font-serif-academic">
            理论切片与实战风控图谱
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
          {SLICE_TABS.map((tab) => {
            const active = activeSlice === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSlice(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-teal-800 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SLICE 1: Double Marginalization & Coordination */}
      {activeSlice === 'slice1' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">切片 01 · 核心病灶</p>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                  双重边际效应 (Double Marginalization) 与临界分位数塌陷
                </h3>
              </div>
              <BookOpen className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            <p className="text-sm leading-relaxed text-slate-600">
              在分散决策下，供应商在生产成本 <MathFormula latex="c" /> 上加价设定批发价{' '}
              <MathFormula latex="w" />，零售商再基于 <MathFormula latex="w" /> 独立决策订货量。由于零售商独担滞销残值损失，其边际利润缩水，导致零售商临界分位数严格低于集中决策标尺：
            </p>

            <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-sm text-slate-800">
                <MathFormula
                  latex="\text{CF}_w = \frac{p - w + g}{p - v + g} \;<\; \text{CF}^* = \frac{p - c + g}{p - v + g} \implies Q_w < Q^*"
                  block
                />
              </div>
              <div className="text-right shrink-0 border-t sm:border-t-0 sm:border-l border-slate-200 pt-3 sm:pt-0 sm:pl-4">
                <div className="text-xs text-slate-500">当前场景实测分位数</div>
                <div className="font-mono-num text-sm font-semibold text-slate-900 mt-1">
                  <span className="text-amber-700">{(simResult.wholesaleCF * 100).toFixed(1)}%</span>
                  <span className="mx-1.5 text-slate-400">&lt;</span>
                  <span className="text-teal-700">{(simResult.centralizedCF * 100).toFixed(1)}%</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">完全协调 (Coordination)</div>
                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                  契约诱导出零售商最优订货量恰好等于一体化基准 <MathFormula latex="Q^*" />，系统总利润触及理论上限{' '}
                  <MathFormula latex="\Pi^*" />。
                </p>
                <div className="mt-3 text-xs font-mono-num text-teal-800 font-medium">
                  当前契约协调率：{(simResult.coordinationEfficiency * 100).toFixed(2)}%
                </div>
              </div>
              <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">帕累托改进 (Pareto Improvement)</div>
                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                  在扩大系统蛋糕的基础上，要求供需双方期望利润严格高于传统批发价基准（Win-Win 双赢区间）。
                </p>
                <div className="mt-3 text-xs font-mono-num text-slate-700 font-medium">
                  当前双赢状态：{simResult.isParetoImproved ? '已达成帕累托改进' : '尚未实现双赢（可调优）'}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive SVG Visual: Profit Cake Expansion */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <div className="text-xs text-slate-500">实时机理映射图谱</div>
              <h4 className="text-base font-semibold text-slate-900 mt-0.5">
                系统利润蛋糕扩张与切分对比
              </h4>
            </div>

            <div className="my-4">
              <svg viewBox="0 0 420 230" className="w-full h-auto">
                <line x1="20" y1="195" x2="400" y2="195" stroke="#E2E8F0" strokeWidth="1" />
                {/* Bar 1: Wholesale Baseline */}
                {(() => {
                  const maxVal = Math.max(simResult.centralizedProfit, simResult.totalProfit, 1);
                  const scale = 135 / maxVal;
                  const hWr = Math.max(4, simResult.wholesaleRetailerProfit * scale);
                  const hWs = Math.max(4, simResult.wholesaleSupplierProfit * scale);
                  const hLoss = Math.max(2, simResult.doubleMarginalizationLoss * scale);
                  const hCr = Math.max(4, Math.max(0, simResult.retailerProfit) * scale);
                  const hCs = Math.max(4, Math.max(0, simResult.supplierProfit) * scale);
                  const hCent = Math.max(4, simResult.centralizedProfit * scale);

                  return (
                    <>
                      {/* Wholesale */}
                      <rect x="42" y={195 - hWr} width="68" height={hWr} fill="#94A3B8" rx="2" />
                      <rect x="42" y={195 - hWr - hWs} width="68" height={hWs} fill="#475569" rx="2" />
                      <rect
                        x="42"
                        y={195 - hWr - hWs - hLoss}
                        width="68"
                        height={hLoss}
                        fill="#FEF3C7"
                        stroke="#D97706"
                        strokeDasharray="3 2"
                        rx="2"
                      />
                      <text x="76" y={195 - hWr - hWs - hLoss - 7} textAnchor="middle" className="fill-amber-700 text-[10px] font-mono">
                        损失 -{dmGapPct.toFixed(1)}%
                      </text>
                      <text x="76" y="213" textAnchor="middle" className="fill-slate-700 text-[11px] font-medium">
                        分散批发价
                      </text>

                      {/* Active Contract */}
                      <rect x="176" y={195 - hCr} width="68" height={hCr} fill="#14B8A6" rx="2" />
                      <rect x="176" y={195 - hCr - hCs} width="68" height={hCs} fill="#0F766E" rx="2" />
                      <text x="210" y={195 - hCr - hCs - 8} textAnchor="middle" className="fill-teal-800 text-[10px] font-mono font-semibold">
                        η={(simResult.coordinationEfficiency * 100).toFixed(1)}%
                      </text>
                      <text x="210" y="213" textAnchor="middle" className="fill-slate-900 text-[11px] font-semibold">
                        当前契约方案
                      </text>

                      {/* Centralized Benchmark */}
                      <rect x="310" y={195 - hCent} width="68" height={hCent} fill="#1E293B" rx="2" />
                      <text x="344" y={195 - hCent - 8} textAnchor="middle" className="fill-slate-800 text-[10px] font-mono font-semibold">
                        Q*={Math.round(simResult.centralizedQ)} {unitLabel}
                      </text>
                      <text x="344" y="213" textAnchor="middle" className="fill-slate-700 text-[11px] font-medium">
                        一体化上限
                      </text>
                    </>
                  );
                })()}
              </svg>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs border-t border-slate-100 pt-3">
              <div>
                <span className="text-slate-500">批发基准损失</span>
                <div className="font-mono-num font-semibold text-amber-700 mt-0.5">
                  {simResult.doubleMarginalizationLoss.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
                </div>
              </div>
              <div>
                <span className="text-slate-500">零售商增量</span>
                <div className={`font-mono-num font-semibold mt-0.5 ${simResult.retailerGain >= 0 ? 'text-teal-700' : 'text-rose-700'}`}>
                  {simResult.retailerGain >= 0 ? '+' : ''}
                  {simResult.retailerGain.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
                </div>
              </div>
              <div>
                <span className="text-slate-500">供应商增量</span>
                <div className={`font-mono-num font-semibold mt-0.5 ${simResult.supplierGain >= 0 ? 'text-teal-700' : 'text-rose-700'}`}>
                  {simResult.supplierGain >= 0 ? '+' : ''}
                  {simResult.supplierGain.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SLICE 2: Six Classical Contract Mechanisms */}
      {activeSlice === 'slice2' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {CONTRACT_KNOWLEDGE_DETAILS.map((item) => {
              const meta = CONTRACT_META[item.type];
              const isSelected = selectedDetailContract === item.type;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setSelectedDetailContract(item.type)}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white border-teal-600 shadow-xs'
                      : 'bg-white/70 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{meta.name}</span>
                    <span className="text-xs text-slate-500 font-mono-num">{meta.englishName}</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">{item.paramsLabel}</div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="text-xs text-slate-500">
                  {CONTRACT_META[detailCard.type].englishName} · {detailCard.paramsLabel}
                </div>
                <h3 className="text-xl font-semibold text-slate-900 mt-0.5">
                  {CONTRACT_META[detailCard.type].name}机理剖析
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSelectContract(detailCard.type)}
                className="px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                载入此契约到沙盘推演
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500 mb-1">零售商期望利润函数</div>
                <div className="text-sm text-slate-900">
                  <MathFormula latex={CONTRACT_META[detailCard.type].formulaLatex} block />
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500 mb-1">完全协调解析条件</div>
                <div className="text-sm text-teal-900">
                  <MathFormula latex={CONTRACT_META[detailCard.type].coordinationConditionLatex} block />
                </div>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <Layers className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                <div>
                  <span className="font-medium text-slate-900">风险分担流向：</span>
                  <span className="text-slate-600">{detailCard.riskFlow}</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <GitBranch className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                <div>
                  <span className="font-medium text-slate-900">激励协调逻辑：</span>
                  <span className="text-slate-600">{detailCard.mechanism}</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                <div>
                  <span className="font-medium text-slate-900">适用场景与局限：</span>
                  <span className="text-slate-600">{detailCard.fit}</span>
                </div>
              </div>
            </div>

            {/* Visual Risk Split Meter */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="text-xs font-medium text-slate-500">供需风险分担与执行成本剖面</div>
              <div className="space-y-2.5">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>供应商风险与垫资分担度</span>
                    <span className="font-mono-num">{detailCard.supplierBurden}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded-full transition-all duration-300"
                      style={{ width: `${detailCard.supplierBurden}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>零售商库存残值风险敞口</span>
                    <span className="font-mono-num">{detailCard.retailerBurden}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-600 rounded-full transition-all duration-300"
                      style={{ width: `${detailCard.retailerBurden}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>POS 数据透明度与审计依赖度</span>
                    <span className="font-mono-num">{detailCard.auditNeed}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-600 rounded-full transition-all duration-300"
                      style={{ width: `${detailCard.auditNeed}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SLICE 3: Equivalence & Decision Matrix */}
      {activeSlice === 'slice3' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500">切片 03 · 数学同构定理</div>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                  回购契约与收益共享契约的经济等价性
                </h3>
              </div>
              <ArrowLeftRight className="w-5 h-5 text-teal-700 shrink-0" />
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              在无监督成本与对称信息前提下，<strong>回购契约</strong>与<strong>收益共享契约</strong>在数学上完全等价：两者均可通过调节参数组合在{' '}
              <MathFormula latex="(0, 1)" /> 之间任意切分系统总利润 <MathFormula latex="\Pi^*" />，且诱导相同的最优订货量 <MathFormula latex="Q^*" />。
            </p>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="text-xs font-medium text-slate-500">参数同构映射关系（当 g=0, v 归属零售商时）</div>
              <MathFormula
                latex="\frac{p - w_{bb}}{p - b} = \frac{\phi p - w_{rs}}{\phi p - v} = \frac{p - c}{p - v} \;\Longleftrightarrow\; \text{利润分配比 }\lambda \text{ 完全相同}"
                block
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50">
                <div className="font-semibold text-slate-900">回购契约优势边界</div>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  实物退回即可清点核销，不依赖终端零售商的 POS 现金流水审计，适合多级传统分销。
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50">
                <div className="font-semibold text-slate-900">收益共享优势边界</div>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  无需逆向物流回收余货，大幅减少生鲜损耗与退运运费，适合数字化联营与内容电商。
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
            <div>
              <div className="text-xs text-slate-500">交互式选型决策器</div>
              <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                输入真实履约约束，匹配最优契约路径
              </h3>
            </div>

            <div className="space-y-3">
              <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50/60 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-slate-900">逆向物流成本高（生鲜/易碎/跨境）</div>
                  <div className="text-xs text-slate-500">余货退回供应商将产生高额损耗或运费</div>
                </div>
                <input
                  type="checkbox"
                  checked={highReverseLogistics}
                  onChange={(e) => setHighReverseLogistics(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50/60 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-slate-900">终端 POS 销售数据可实时追踪审计</div>
                  <div className="text-xs text-slate-500">品牌方可获取透明准确的终端销额与库存流水</div>
                </div>
                <input
                  type="checkbox"
                  checked={transparentPos}
                  onChange={(e) => setTransparentPos(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50/60 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-slate-900">上游产能建设周期长且需求剧烈波动</div>
                  <div className="text-xs text-slate-500">如晶圆流片、航空舱位或季节性大型设备</div>
                </div>
                <input
                  type="checkbox"
                  checked={longLeadTime}
                  onChange={(e) => setLongLeadTime(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 cursor-pointer"
                />
              </label>
            </div>

            <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-teal-800">
                  首选推荐：{CONTRACT_META[recommendedContract.primary].name} · 备选：{CONTRACT_META[recommendedContract.secondary].name}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectContract(recommendedContract.primary)}
                  className="px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  应用至沙盘
                </button>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{recommendedContract.reason}</p>
            </div>
          </div>
        </div>
      )}

      {/* SLICE 4: Execution Traps & Risk Governance */}
      {activeSlice === 'slice4' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-amber-800">陷阱 01 · 道德风险</span>
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
            </div>
            <h4 className="text-base font-semibold text-slate-900">道德风险与虚假报损</h4>
            <p className="text-sm text-slate-600 leading-relaxed">
              在回购契约下，若回购价 <MathFormula latex="b" /> 过高，零售商边际清仓动力减弱，甚至故意减少陈列与促销；在收益共享下，线下门店可能隐瞒现金销量以逃避营收分成。
            </p>
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-700 space-y-1">
              <div className="font-medium text-slate-900">定量风控对策：</div>
              <p>设置最高回购比例上限（如 ≤ 订货量的 25%），或将收益共享绑定电子支付/ERP 自动分账。</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-rose-800">陷阱 02 · 激励扭曲</span>
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            </div>
            <h4 className="text-base font-semibold text-slate-900">激励扭曲与渠道窜货</h4>
            <p className="text-sm text-slate-600 leading-relaxed">
              销售回扣契约在接近目标阈值 <MathFormula latex="T" /> 时存在收益跃迁，极易诱发渠道商在季末以低于 <MathFormula latex="w-r" /> 的价格跨区低价倾销窜货，严重破坏品牌价格体系。
            </p>
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-700 space-y-1">
              <div className="font-medium text-slate-900">定量风控对策：</div>
              <p>以“终端核销/激活量”而非“出库提货量”计算阈值 <MathFormula latex="T" />，配合一物一码区域地理围栏考核。</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">陷阱 03 · 信息偏误</span>
              <ShieldAlert className="w-4 h-4 text-slate-600 shrink-0" />
            </div>
            <h4 className="text-base font-semibold text-slate-900">信息不对称与预测夸大</h4>
            <p className="text-sm text-slate-600 leading-relaxed">
              当下游零售商掌握私有市场预测信息时，在数量柔性 <MathFormula latex="[-\alpha,+\beta]" /> 或低定金期权下，零售商倾向故意夸大预测，诱使供应商过度扩产积压。
            </p>
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-700 space-y-1">
              <div className="font-medium text-slate-900">定量风控对策：</div>
              <p>引入期权费 <MathFormula latex="o" /> 或不可退预付款机制作为信号甄别成本（Screening），使虚报预测无利可图。</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
