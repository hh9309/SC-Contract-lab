import {
  CONTRACT_META,
  ContractParams,
  ContractType,
  MarketEconomics,
  SimulationResult,
} from '../engine/contractMath';
import { MathFormula } from './MathFormula';

interface AlgebraEngineProps {
  contractType: ContractType;
  econ: MarketEconomics;
  params: ContractParams;
  simResult: SimulationResult;
  unitLabel: string;
  currencyUnit: string;
  onSelectContract: (ct: ContractType) => void;
}

const ALL_CONTRACTS: ContractType[] = [
  'wholesale',
  'buyback',
  'revenue_sharing',
  'quantity_flexibility',
  'sales_rebate',
  'option',
];

export function AlgebraEngine({
  contractType,
  econ,
  params,
  simResult,
  unitLabel,
  currencyUnit,
  onSelectContract,
}: AlgebraEngineProps) {
  const meta = CONTRACT_META[contractType];
  const dmPct =
    simResult.centralizedProfit > 0
      ? (simResult.doubleMarginalizationLoss / simResult.centralizedProfit) * 100
      : 0;

  return (
    <section id="algebra-engine" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-slate-500">模块 01 · 契约代数与报童协调模型引擎</div>
          <h2 className="text-xl font-semibold text-slate-900 font-serif-academic mt-0.5">
            报童最优订货解析解、临界分位数与双重边际损失测算
          </h2>
        </div>
        <div className="text-xs text-slate-500 font-mono-num">
          当前解析契约：{meta.name} · 协调效率 η={(simResult.coordinationEfficiency * 100).toFixed(2)}%
        </div>
      </div>

      {/* Top Row: Formal Newsvendor Math + Visual Critical Fractile Scale */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="text-xs font-medium text-slate-500">集中式一体化报童基准模型</div>
          <p className="text-sm text-slate-600 leading-relaxed">
            给定零售价 <MathFormula latex="p" />、生产成本 <MathFormula latex="c" />、期末残值{' '}
            <MathFormula latex="v" /> 与缺货商誉惩罚 <MathFormula latex="g" />，供应链系统期望总利润最大化的一阶必要条件导出唯一最优临界分位数：
          </p>

          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-4 space-y-2">
            <MathFormula
              latex="\Pi^*(Q) = (p-v+g)\mathbb{E}[\min(D,Q)] - (c-v)Q - g\mu"
              block
            />
            <MathFormula
              latex={`F(Q^*) = \\text{CF}^* = \\frac{p-c+g}{p-v+g} = \\frac{${econ.p}-${econ.c}+${econ.g}}{${econ.p}-${econ.v}+${econ.g}} = ${(simResult.centralizedCF * 100).toFixed(2)}\\%`}
              block
            />
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
            <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">一体化最优 Q*</div>
              <div className="font-mono-num text-base font-semibold text-slate-900 mt-1">
                {simResult.centralizedQ.toFixed(1)} {unitLabel}
              </div>
            </div>
            <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500">分散批发 Qw</div>
              <div className="font-mono-num text-base font-semibold text-amber-700 mt-1">
                {simResult.wholesaleQ.toFixed(1)} {unitLabel}
              </div>
            </div>
            <div className="bg-teal-50/60 border border-teal-200 rounded-lg p-3">
              <div className="text-teal-800">当前契约 Q</div>
              <div className="font-mono-num text-base font-semibold text-teal-900 mt-1">
                {simResult.contractQ.toFixed(1)} {unitLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Visual Critical Fractile Alignment & DM Loss */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="text-xs font-medium text-slate-500">临界分位数空间对齐标尺</div>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              CF_w（分散基准）→ CF_contract（当前）→ CF*（集中最优）
            </h3>
          </div>

          {/* SVG Probability Gauge */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-lg p-4">
            <svg viewBox="0 0 460 115" className="w-full h-auto">
              <line x1="24" y1="62" x2="436" y2="62" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
              {/* Gap highlight between CF_w and CF* */}
              {(() => {
                const toX = (cf: number) => 24 + Math.min(1, Math.max(0, cf)) * 412;
                const xW = toX(simResult.wholesaleCF);
                const xStar = toX(simResult.centralizedCF);
                const xC = toX(simResult.contractCF);
                const left = Math.min(xW, xStar);
                const width = Math.abs(xStar - xW);
                return (
                  <>
                    <rect x={left} y="58" width={width} height="8" fill="#FDE68A" rx="4" />
                    {/* Wholesale marker */}
                    <circle cx={xW} cy="62" r="6" fill="#D97706" stroke="#FFFFFF" strokeWidth="2" />
                    <text x={xW} y="92" textAnchor="middle" className="fill-amber-700 text-[10px] font-mono font-semibold">
                      CFw={(simResult.wholesaleCF * 100).toFixed(1)}%
                    </text>

                    {/* Centralized marker */}
                    <circle cx={xStar} cy="62" r="6" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2" />
                    <text x={xStar} y="92" textAnchor="middle" className="fill-slate-900 text-[10px] font-mono font-semibold">
                      CF*={(simResult.centralizedCF * 100).toFixed(1)}%
                    </text>

                    {/* Contract marker */}
                    <circle cx={xC} cy="62" r="7" fill="#0F766E" stroke="#FFFFFF" strokeWidth="2.5" />
                    <text x={xC} y="28" textAnchor="middle" className="fill-teal-800 text-[11px] font-mono font-semibold">
                      当前契约 CF={(simResult.contractCF * 100).toFixed(1)}%
                    </text>
                    <line x1={xC} y1="34" x2={xC} y2="54" stroke="#0F766E" strokeWidth="1.5" />
                  </>
                );
              })()}
              <text x="24" y="108" className="fill-slate-400 text-[9px] font-mono">0%</text>
              <text x="230" y="108" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">50%</text>
              <text x="436" y="108" textAnchor="end" className="fill-slate-400 text-[9px] font-mono">100%</text>
            </svg>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5">
              <div className="text-amber-800 font-medium">双重边际效应绝对损失 ΔΠ</div>
              <div className="font-mono-num text-lg font-semibold text-amber-900 mt-1">
                {simResult.doubleMarginalizationLoss.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
              </div>
              <div className="text-[11px] text-amber-700 mt-0.5">
                占系统理论上限 Π* 的 {dmPct.toFixed(2)}%
              </div>
            </div>

            <div className="bg-teal-50/60 border border-teal-200 rounded-lg p-3.5">
              <div className="text-teal-800 font-medium">当前契约挽回效率</div>
              <div className="font-mono-num text-lg font-semibold text-teal-900 mt-1">
                {(simResult.coordinationEfficiency * 100).toFixed(2)}%
              </div>
              <div className="text-[11px] text-teal-700 mt-0.5">
                当前参数：w={params.w} · b={params.b} · φ={params.phi}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: Six-Contract Analytical Coordination Conditions */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">六大经典契约数学定义对照</div>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              零售商响应目标函数与完全协调解析条件总览
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ALL_CONTRACTS.map((ct) => {
            const m = CONTRACT_META[ct];
            const active = ct === contractType;
            return (
              <div
                key={ct}
                className={`p-4 rounded-lg border transition-colors flex flex-col justify-between space-y-3 ${
                  active ? 'bg-teal-50/40 border-teal-700' : 'bg-slate-50/60 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">{m.name}</span>
                  <button
                    type="button"
                    onClick={() => onSelectContract(ct)}
                    className={`text-xs font-medium cursor-pointer ${
                      active ? 'text-teal-800' : 'text-slate-600 hover:text-teal-800'
                    }`}
                  >
                    {active ? '当前选中' : '切换至此'}
                  </button>
                </div>

                <div className="text-xs text-slate-700 space-y-1.5">
                  <div className="text-[11px] text-slate-500">零售商收益函数：</div>
                  <div className="bg-white border border-slate-200/80 rounded px-2.5 py-1.5 overflow-x-auto">
                    <MathFormula latex={m.formulaLatex} />
                  </div>
                  <div className="text-[11px] text-slate-500 pt-1">完全协调条件：</div>
                  <div className="bg-white border border-slate-200/80 rounded px-2.5 py-1.5 overflow-x-auto text-teal-900">
                    <MathFormula latex={m.coordinationConditionLatex} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
