import { useMemo } from 'react';
import {
  CONTRACT_META,
  ContractParams,
  ContractType,
  DemandConfig,
  MarketEconomics,
  simulateContract,
  solveCoordinatingParams,
} from '../engine/contractMath';
import { runMonteCarloSimulation } from '../engine/monteCarlo';

interface ContractMatrixProps {
  econ: MarketEconomics;
  demand: DemandConfig;
  params: ContractParams;
  activeContract: ContractType;
  targetSplit: number;
  onSelectAndApply: (ct: ContractType, calibratedParams: ContractParams) => void;
  currencyUnit: string;
  unitLabel: string;
}

const ALL_TYPES: ContractType[] = [
  'wholesale',
  'buyback',
  'revenue_sharing',
  'quantity_flexibility',
  'sales_rebate',
  'option',
];

export function ContractMatrix({
  econ,
  demand,
  params,
  activeContract,
  targetSplit,
  onSelectAndApply,
  currencyUnit,
  unitLabel,
}: ContractMatrixProps) {
  const rows = useMemo(() => {
    return ALL_TYPES.map((ct) => {
      const calibrated =
        ct === activeContract
          ? params
          : solveCoordinatingParams(ct, econ, demand, params, targetSplit);
      const sim = simulateContract(ct, econ, demand, calibrated);
      const mc = runMonteCarloSimulation(ct, econ, demand, calibrated, 1500, 991);
      return {
        type: ct,
        meta: CONTRACT_META[ct],
        calibrated,
        sim,
        cvar5: mc.retailerCVaR5,
      };
    });
  }, [activeContract, demand, econ, params, targetSplit]);

  return (
    <section id="contract-matrix" className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="text-xs text-slate-500">模块 06 · 多契约横向对比与协调效率矩阵</div>
          <h2 className="text-xl font-semibold text-slate-900 font-serif-academic mt-0.5">
            六大契约机制同屏效能对比（目标零售商切分比 {(targetSplit * 100).toFixed(0)}%）
          </h2>
        </div>
        <div className="text-xs text-slate-500">
          除当前活跃契约外，其余契约均按当前目标切分比自动对齐均衡参数进行同台比测
        </div>
      </div>

      {/* Horizontal Efficiency Visual Bar Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {rows.map((row) => {
          const isCurrent = row.type === activeContract;
          const effPct = Math.min(100, row.sim.coordinationEfficiency * 100);
          return (
            <button
              key={row.type}
              type="button"
              onClick={() => onSelectAndApply(row.type, row.calibrated)}
              className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-teal-50/60 border-teal-700'
                  : 'bg-slate-50/60 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">{row.meta.shortName}</span>
                <span className="font-mono-num text-teal-800 font-semibold">{effPct.toFixed(1)}%</span>
              </div>
              <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden mt-2">
                <div
                  className={`h-full rounded-full ${effPct > 97 ? 'bg-teal-700' : effPct > 90 ? 'bg-teal-500' : 'bg-amber-600'}`}
                  style={{ width: `${effPct}%` }}
                />
              </div>
              <div className="mt-2 text-[11px] font-mono-num text-slate-600">
                Q={Math.round(row.sim.contractQ)} {unitLabel}
              </div>
            </button>
          );
        })}
      </div>

      {/* Detailed Comparison Matrix Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-y border-slate-200 bg-slate-50/70 text-slate-600">
              <th className="py-2.5 px-3 text-left font-medium">契约机制</th>
              <th className="py-2.5 px-3 text-right font-medium">订货量 ({unitLabel})</th>
              <th className="py-2.5 px-3 text-right font-medium">协调效率 η</th>
              <th className="py-2.5 px-3 text-right font-medium">零售期望利润</th>
              <th className="py-2.5 px-3 text-right font-medium">供应期望利润</th>
              <th className="py-2.5 px-3 text-right font-medium">零售 5% CVaR</th>
              <th className="py-2.5 px-3 text-left font-medium">供应商垫资压力</th>
              <th className="py-2.5 px-3 text-left font-medium">POS 审计与逆向物流成本</th>
              <th className="py-2.5 px-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const isCurrent = row.type === activeContract;
              return (
                <tr
                  key={row.type}
                  className={isCurrent ? 'bg-teal-50/35' : 'hover:bg-slate-50/60'}
                >
                  <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                    {row.meta.name}
                    {isCurrent && (
                      <span className="ml-2 text-[11px] text-teal-800 font-normal">· 当前</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-slate-800">
                    {Math.round(row.sim.contractQ).toLocaleString()}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num font-semibold text-teal-800">
                    {(row.sim.coordinationEfficiency * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-slate-900">
                    {row.sim.retailerProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-slate-900">
                    {row.sim.supplierProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono-num ${
                      row.cvar5 >= 0 ? 'text-slate-700' : 'text-rose-700'
                    }`}
                  >
                    {row.cvar5.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
                  </td>
                  <td className="py-3 px-3 text-slate-600">{row.meta.supplierCapitalPressure}</td>
                  <td className="py-3 px-3 text-slate-600">
                    {row.meta.posAuditCost} / {row.meta.reverseLogisticsCost}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectAndApply(row.type, row.calibrated)}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                    >
                      {isCurrent ? '已载入' : '切换至此方案'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
