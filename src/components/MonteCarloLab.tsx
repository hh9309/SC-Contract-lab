import { useMemo } from 'react';
import { MonteCarloSummary } from '../engine/monteCarlo';

interface MonteCarloLabProps {
  mcSummary: MonteCarloSummary;
  onReseed: () => void;
  currencyUnit: string;
  unitLabel: string;
}

export function MonteCarloLab({
  mcSummary,
  onReseed,
  currencyUnit,
  unitLabel,
}: MonteCarloLabProps) {
  const chart = useMemo(() => {
    const binsR = mcSummary.retailerBins;
    const binsS = mcSummary.supplierBins;
    const w = 560;
    const h = 230;
    const padL = 42;
    const padR = 16;
    const padT = 22;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    let maxCount = 1;
    for (let i = 0; i < binsR.length; i++) {
      if (binsR[i].count > maxCount) maxCount = binsR[i].count;
      if (binsS[i].count > maxCount) maxCount = binsS[i].count;
    }

    const minX = binsR[0]?.x0 ?? 0;
    const maxX = binsR[binsR.length - 1]?.x1 ?? 100;
    const toX = (val: number) =>
      padL + ((val - minX) / Math.max(1, maxX - minX)) * plotW;

    return { w, h, padL, padR, padT, padB, plotW, plotH, maxCount, minX, maxX, toX, binsR, binsS };
  }, [mcSummary]);

  return (
    <section id="monte-carlo" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: 10,000-trial Histogram & CVaR */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500">模块 05 · 蒙特卡洛风险与极端情景压力测试</div>
            <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
              10,000 次随机需求利润分布与 5% CVaR 尾部风险
            </h3>
          </div>
          <button
            type="button"
            onClick={onReseed}
            className="px-3.5 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            重抽样 10,000 次
          </button>
        </div>

        <div className="bg-slate-50/70 border border-slate-200/80 rounded-lg p-3">
          <svg viewBox={`0 0 ${chart.w} ${chart.h}`} className="w-full h-auto">
            <line
              x1={chart.padL}
              y1={chart.padT + chart.plotH}
              x2={chart.w - chart.padR}
              y2={chart.padT + chart.plotH}
              stroke="#CBD5E1"
            />

            {/* Zero breakeven line */}
            {chart.minX < 0 && chart.maxX > 0 && (
              <line
                x1={chart.toX(0)}
                y1={chart.padT}
                x2={chart.toX(0)}
                y2={chart.padT + chart.plotH}
                stroke="#94A3B8"
                strokeDasharray="3 3"
              />
            )}

            {/* Supplier Bars */}
            {chart.binsS.map((b, idx) => {
              const barW = Math.max(2, chart.plotW / chart.binsS.length - 2);
              const x = chart.toX(b.x0) + 1;
              const barH = (b.count / chart.maxCount) * chart.plotH;
              return (
                <rect
                  key={`s-${idx}`}
                  x={x}
                  y={chart.padT + chart.plotH - barH}
                  width={barW * 0.65}
                  height={barH}
                  fill="#64748B"
                  opacity="0.45"
                  rx="1"
                />
              );
            })}

            {/* Retailer Bars */}
            {chart.binsR.map((b, idx) => {
              const barW = Math.max(2, chart.plotW / chart.binsR.length - 2);
              const x = chart.toX(b.x0) + barW * 0.3;
              const barH = (b.count / chart.maxCount) * chart.plotH;
              return (
                <rect
                  key={`r-${idx}`}
                  x={x}
                  y={chart.padT + chart.plotH - barH}
                  width={barW * 0.65}
                  height={barH}
                  fill="#0F766E"
                  opacity="0.72"
                  rx="1"
                />
              );
            })}

            {/* Retailer 5% CVaR Marker */}
            {(() => {
              const cx = Math.min(Math.max(chart.toX(mcSummary.retailerCVaR5), chart.padL), chart.w - chart.padR);
              return (
                <g>
                  <line
                    x1={cx}
                    y1={chart.padT}
                    x2={cx}
                    y2={chart.padT + chart.plotH}
                    stroke="#BE123C"
                    strokeWidth="1.6"
                    strokeDasharray="3 2"
                  />
                  <text x={cx + 4} y={chart.padT + 12} className="fill-rose-700 text-[10px] font-mono font-semibold">
                    零售 5% CVaR={mcSummary.retailerCVaR5.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
                  </text>
                </g>
              );
            })()}

            {/* X axis labels */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = chart.minX + (chart.maxX - chart.minX) * t;
              const x = chart.toX(v);
              return (
                <text
                  key={t}
                  x={x}
                  y={chart.padT + chart.plotH + 18}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  {v.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
                </text>
              );
            })}
          </svg>
          <div className="flex flex-wrap items-center gap-4 px-2 pt-1 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-teal-700/80 inline-block rounded-xs" /> 零售商利润直方图
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-500/50 inline-block rounded-xs" /> 供应商利润直方图
            </span>
            <span className="text-rose-700 font-medium">虚线：最坏 5% 情景均值 (CVaR)</span>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
            <div className="text-slate-500">零售商利润均值 / 标准差</div>
            <div className="font-mono-num text-sm font-semibold text-slate-900 mt-1">
              {mcSummary.retailerMean.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} ±{' '}
              {mcSummary.retailerStd.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
            <div className="text-slate-500">零售商 5% CVaR</div>
            <div className={`font-mono-num text-sm font-semibold mt-1 ${mcSummary.retailerCVaR5 >= 0 ? 'text-teal-800' : 'text-rose-700'}`}>
              {mcSummary.retailerCVaR5.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
            <div className="text-slate-500">供应商利润均值 / 标准差</div>
            <div className="font-mono-num text-sm font-semibold text-slate-900 mt-1">
              {mcSummary.supplierMean.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} ±{' '}
              {mcSummary.supplierStd.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
            <div className="text-slate-500">零售商盈利概率</div>
            <div className="font-mono-num text-sm font-semibold text-teal-800 mt-1">
              {(mcSummary.retailerWinProb * 100).toFixed(1)}%
            </div>
          </div>
        </div>
      </div>

      {/* Right: Extreme Scenario Stress Test Table */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
        <div>
          <div className="text-xs text-slate-500">现金流抗压矩阵</div>
          <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
            需求暴跌与爆单极端情景压测
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            对比当前契约与传统批发价基准在极端需求冲击下的现金流净表现（单位：{currencyUnit}）
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left font-medium">压力情景</th>
                <th className="py-2 text-right font-medium">需求量 ({unitLabel})</th>
                <th className="py-2 text-right font-medium">零售净利</th>
                <th className="py-2 text-right font-medium">较批发抗压差</th>
                <th className="py-2 text-right font-medium">供应净利</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {mcSummary.stressScenarios.map((row) => {
                const diff = row.retailerProfit - row.wholesaleRetailerProfit;
                return (
                  <tr key={row.label} className="hover:bg-slate-50/70">
                    <td className="py-2.5 font-sans font-medium text-slate-800">{row.label}</td>
                    <td className="py-2.5 text-right text-slate-600">{Math.round(row.demandValue)}</td>
                    <td
                      className={`py-2.5 text-right font-semibold ${
                        row.retailerProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
                      }`}
                    >
                      {row.retailerProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
                    </td>
                    <td
                      className={`py-2.5 text-right ${
                        diff >= 0 ? 'text-teal-700' : 'text-amber-700'
                      }`}
                    >
                      {diff >= 0 ? '+' : ''}
                      {diff.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
                    </td>
                    <td
                      className={`py-2.5 text-right font-semibold ${
                        row.supplierProfit >= 0 ? 'text-slate-800' : 'text-rose-700'
                      }`}
                    >
                      {row.supplierProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-xs text-slate-600 leading-relaxed">
          压力测试揭示了尾部风险转移机制：在 -35% 需求暴跌情景下，协调契约通过余货回购、低供货价或期权行权保护，显著缓冲了零售商的单边亏损敞口。
        </div>
      </div>
    </section>
  );
}
