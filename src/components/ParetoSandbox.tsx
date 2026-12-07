import { useMemo, useState } from 'react';
import {
  CONTRACT_META,
  ContractParams,
  ContractType,
  DemandConfig,
  MarketEconomics,
  SimulationResult,
  computeProfitsAtQ,
  simulateContract,
  solveCoordinatingParams,
} from '../engine/contractMath';
import { MathFormula } from './MathFormula';
import { Sparkles } from 'lucide-react';

interface ParetoSandboxProps {
  contractType: ContractType;
  onChangeContractType: (ct: ContractType) => void;
  econ: MarketEconomics;
  demand: DemandConfig;
  params: ContractParams;
  onChangeParams: (next: ContractParams) => void;
  simResult: SimulationResult;
  targetSplit: number;
  onChangeTargetSplit: (val: number) => void;
  unitLabel: string;
  currencyUnit: string;
}

const CONTRACT_TABS: Array<{ type: ContractType; label: string }> = [
  { type: 'buyback', label: '回购契约' },
  { type: 'revenue_sharing', label: '收益共享' },
  { type: 'quantity_flexibility', label: '数量柔性' },
  { type: 'sales_rebate', label: '销售回扣' },
  { type: 'option', label: '期权契约' },
  { type: 'wholesale', label: '批发价基准' },
];

export function ParetoSandbox({
  contractType,
  onChangeContractType,
  econ,
  demand,
  params,
  onChangeParams,
  simResult,
  targetSplit,
  onChangeTargetSplit,
  unitLabel,
  currencyUnit,
}: ParetoSandboxProps) {
  const [hoverCell, setHoverCell] = useState<{
    xLabel: string;
    yLabel: string;
    eff: number;
    winWin: boolean;
    rGain: number;
    sGain: number;
  } | null>(null);

  const meta = CONTRACT_META[contractType];

  // Profit Response Curve Pi(Q) for Q around [0.4 Q*, 1.5 Q*]
  const responseCurve = useMemo(() => {
    const qMin = Math.max(10, simResult.centralizedQ * 0.45);
    const qMax = Math.max(qMin + 50, simResult.centralizedQ * 1.45);
    const steps = 48;
    const rows: Array<{ q: number; r: number; s: number; total: number }> = [];
    let minY = 0;
    let maxY = Math.max(simResult.centralizedProfit, 100);

    for (let i = 0; i <= steps; i++) {
      const q = qMin + ((qMax - qMin) * i) / steps;
      const res = computeProfitsAtQ(q, contractType, econ, demand, params);
      rows.push({ q, r: res.retailer, s: res.supplier, total: res.total });
      if (res.retailer < minY) minY = res.retailer;
      if (res.supplier < minY) minY = res.supplier;
      if (res.total > maxY) maxY = res.total;
    }

    const w = 520;
    const h = 230;
    const padL = 52;
    const padR = 16;
    const padT = 20;
    const padB = 32;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const ySpan = Math.max(1, maxY - minY);

    const toX = (q: number) => padL + ((q - qMin) / (qMax - qMin)) * plotW;
    const toY = (val: number) => padT + plotH - ((val - minY) / ySpan) * plotH;

    const pathTotal = rows
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${toX(r.q).toFixed(1)} ${toY(r.total).toFixed(1)}`)
      .join(' ');
    const pathRetailer = rows
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${toX(r.q).toFixed(1)} ${toY(r.r).toFixed(1)}`)
      .join(' ');
    const pathSupplier = rows
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${toX(r.q).toFixed(1)} ${toY(r.s).toFixed(1)}`)
      .join(' ');

    return { w, h, padL, padR, padT, padB, plotW, plotH, qMin, qMax, minY, maxY, toX, toY, pathTotal, pathRetailer, pathSupplier };
  }, [contractType, demand, econ, params, simResult.centralizedProfit, simResult.centralizedQ]);

  // 2D Pareto Parameter Plane Heatmap (16 x 16 grid)
  const heatmapData = useMemo(() => {
    const N = 14;
    const cells: Array<{
      ix: number;
      iy: number;
      xVal: number;
      yVal: number;
      xLabel: string;
      yLabel: string;
      eff: number;
      winWin: boolean;
      rGain: number;
      sGain: number;
    }> = [];

    // Axis ranges depend on contractType
    let xMin = econ.c;
    let xMax = econ.p * 0.95;
    let yMin = econ.v;
    let yMax = econ.p * 0.85;
    let xName = 'w';
    let yName = 'b';

    if (contractType === 'revenue_sharing') {
      xName = 'w';
      yName = 'φ';
      xMin = Math.max(1, econ.v * 0.5);
      xMax = econ.c * 1.35;
      yMin = 0.25;
      yMax = 0.9;
    } else if (contractType === 'option') {
      xName = 'o';
      yName = 'e';
      xMin = Math.max(1, (econ.c - econ.v) * 0.2);
      xMax = (econ.p - econ.v) * 0.45;
      yMin = econ.c * 0.6;
      yMax = econ.p * 0.85;
    } else if (contractType === 'quantity_flexibility') {
      xName = 'α';
      yName = 'β';
      xMin = 0.05;
      xMax = 0.45;
      yMin = 0.05;
      yMax = 0.45;
    } else if (contractType === 'sales_rebate') {
      xName = 'w';
      yName = 'r';
      xMin = econ.c * 1.05;
      xMax = econ.p * 0.9;
      yMin = (econ.p - econ.c) * 0.05;
      yMax = (econ.p - econ.c) * 0.55;
    } else if (contractType === 'wholesale') {
      xName = 'w';
      yName = 'g';
      xMin = econ.c;
      xMax = econ.p * 0.92;
      yMin = 0;
      yMax = econ.p * 0.35;
    }

    for (let iy = 0; iy < N; iy++) {
      // y goes bottom-to-top
      const yVal = yMin + ((yMax - yMin) * iy) / (N - 1);
      for (let ix = 0; ix < N; ix++) {
        const xVal = xMin + ((xMax - xMin) * ix) / (N - 1);
        const testParams: ContractParams = { ...params };
        let testEcon = econ;
        if (contractType === 'buyback') {
          testParams.w = xVal;
          testParams.b = Math.min(xVal - 0.5, yVal);
        } else if (contractType === 'revenue_sharing') {
          testParams.w = xVal;
          testParams.phi = yVal;
        } else if (contractType === 'option') {
          testParams.o = xVal;
          testParams.e = yVal;
        } else if (contractType === 'quantity_flexibility') {
          testParams.alpha = xVal;
          testParams.beta = yVal;
        } else if (contractType === 'sales_rebate') {
          testParams.w = xVal;
          testParams.r = yVal;
        } else {
          testParams.w = xVal;
          testEcon = { ...econ, g: yVal };
        }
        const res = simulateContract(contractType, testEcon, demand, testParams);
        cells.push({
          ix,
          iy,
          xVal,
          yVal,
          xLabel: `${xName}=${xVal < 1 ? xVal.toFixed(2) : xVal.toFixed(1)}`,
          yLabel: `${yName}=${yVal < 1 ? yVal.toFixed(2) : yVal.toFixed(1)}`,
          eff: res.coordinationEfficiency,
          winWin: res.isParetoImproved,
          rGain: res.retailerGain,
          sGain: res.supplierGain,
        });
      }
    }

    // Current operating point normalized coords
    const currX =
      contractType === 'option'
        ? params.o
        : contractType === 'quantity_flexibility'
        ? params.alpha
        : params.w;
    const currY =
      contractType === 'buyback'
        ? params.b
        : contractType === 'revenue_sharing'
        ? params.phi
        : contractType === 'option'
        ? params.e
        : contractType === 'quantity_flexibility'
        ? params.beta
        : contractType === 'sales_rebate'
        ? params.r
        : econ.g;

    const normX = Math.min(1, Math.max(0, (currX - xMin) / Math.max(1e-6, xMax - xMin)));
    const normY = Math.min(1, Math.max(0, (currY - yMin) / Math.max(1e-6, yMax - yMin)));

    return { N, cells, xName, yName, xMin, xMax, yMin, yMax, normX, normY };
  }, [contractType, demand, econ, params]);

  const applyCellClick = (xVal: number, yVal: number) => {
    const next = { ...params };
    if (contractType === 'buyback') {
      next.w = Number(xVal.toFixed(2));
      next.b = Number(Math.min(xVal - 0.5, yVal).toFixed(2));
    } else if (contractType === 'revenue_sharing') {
      next.w = Number(xVal.toFixed(2));
      next.phi = Number(yVal.toFixed(3));
    } else if (contractType === 'option') {
      next.o = Number(xVal.toFixed(2));
      next.e = Number(yVal.toFixed(2));
    } else if (contractType === 'quantity_flexibility') {
      next.alpha = Number(xVal.toFixed(2));
      next.beta = Number(yVal.toFixed(2));
    } else if (contractType === 'sales_rebate') {
      next.w = Number(xVal.toFixed(2));
      next.r = Number(yVal.toFixed(2));
    } else {
      next.w = Number(xVal.toFixed(2));
    }
    onChangeParams(next);
  };

  return (
    <section id="pareto-sandbox" className="space-y-5">
      {/* Header & Contract Type Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="text-xs text-slate-500">模块 04 · 交互式契约参数与帕累托博弈沙盘</div>
          <h2 className="text-2xl font-semibold text-slate-900 font-serif-academic mt-0.5">
            {meta.name}双边博弈与共赢域推演
          </h2>
        </div>

        <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          {CONTRACT_TABS.map((tab) => (
            <button
              key={tab.type}
              type="button"
              onClick={() => onChangeContractType(tab.type)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                contractType === tab.type
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Sandbox Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Contract Parameter Sliders & Auto-Coordinator */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">双边契约参数调控</span>
              <span className="text-xs text-slate-500 font-mono-num">
                η={(simResult.coordinationEfficiency * 100).toFixed(1)}%
              </span>
            </div>

            {/* Dynamic sliders per contractType */}
            {(contractType === 'wholesale' ||
              contractType === 'buyback' ||
              contractType === 'revenue_sharing' ||
              contractType === 'quantity_flexibility' ||
              contractType === 'sales_rebate') && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">契约批发价 w</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {params.w} {currencyUnit}/{unitLabel}
                  </span>
                </div>
                <input
                  type="range"
                  className="w-full lab-slider"
                  min={contractType === 'revenue_sharing' ? Math.max(1, Math.round(econ.v * 0.5)) : econ.c}
                  max={Math.max(econ.c + 5, econ.p - 1)}
                  step={econ.p < 50 ? 0.5 : 1}
                  value={params.w}
                  onChange={(e) => onChangeParams({ ...params, w: Number(e.target.value) })}
                />
              </div>
            )}

            {contractType === 'buyback' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">期末单位回购价 b</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {params.b} {currencyUnit}/{unitLabel}
                  </span>
                </div>
                <input
                  type="range"
                  className="w-full lab-slider"
                  min={econ.v}
                  max={Math.max(econ.v + 1, params.w - 0.5)}
                  step={econ.p < 50 ? 0.5 : 1}
                  value={params.b}
                  onChange={(e) => onChangeParams({ ...params, b: Number(e.target.value) })}
                />
              </div>
            )}

            {contractType === 'revenue_sharing' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">零售商营收留存比例 φ</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {(params.phi * 100).toFixed(1)}%
                  </span>
                </div>
                <input
                  type="range"
                  className="w-full lab-slider"
                  min={0.2}
                  max={0.95}
                  step={0.01}
                  value={params.phi}
                  onChange={(e) => onChangeParams({ ...params, phi: Number(e.target.value) })}
                />
                <div className="text-[11px] text-slate-500 mt-1">
                  供应商分成比例 (1-φ) = {((1 - params.phi) * 100).toFixed(1)}%
                </div>
              </div>
            )}

            {contractType === 'quantity_flexibility' && (
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-700 font-medium">向下减量柔性 -α</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      -{(params.alpha * 100).toFixed(0)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="w-full lab-slider"
                    min={0.05}
                    max={0.5}
                    step={0.01}
                    value={params.alpha}
                    onChange={(e) => onChangeParams({ ...params, alpha: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-700 font-medium">向上增量柔性 +β</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      +{(params.beta * 100).toFixed(0)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="w-full lab-slider"
                    min={0.05}
                    max={0.5}
                    step={0.01}
                    value={params.beta}
                    onChange={(e) => onChangeParams({ ...params, beta: Number(e.target.value) })}
                  />
                </div>
              </div>
            )}

            {contractType === 'sales_rebate' && (
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-700 font-medium">达标返利销量阈值 T</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {Math.round(params.T)} {unitLabel}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="w-full lab-slider"
                    min={Math.round(demand.mean * 0.4)}
                    max={Math.round(demand.mean * 1.3)}
                    step={10}
                    value={params.T}
                    onChange={(e) => onChangeParams({ ...params, T: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-700 font-medium">超额单位回扣 r</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {params.r} {currencyUnit}/{unitLabel}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="w-full lab-slider"
                    min={1}
                    max={Math.round((econ.p - econ.c) * 0.7)}
                    step={econ.p < 50 ? 0.2 : 1}
                    value={params.r}
                    onChange={(e) => onChangeParams({ ...params, r: Number(e.target.value) })}
                  />
                </div>
              </div>
            )}

            {contractType === 'option' && (
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-700 font-medium">单位期权预订费 o</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {params.o} {currencyUnit}/{unitLabel}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="w-full lab-slider"
                    min={1}
                    max={Math.round((econ.p - econ.v) * 0.5)}
                    step={econ.p < 50 ? 0.5 : 1}
                    value={params.o}
                    onChange={(e) => onChangeParams({ ...params, o: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-700 font-medium">期权执行行权价 e</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {params.e} {currencyUnit}/{unitLabel}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="w-full lab-slider"
                    min={econ.v}
                    max={Math.max(econ.v + 5, econ.p - params.o - 1)}
                    step={econ.p < 50 ? 0.5 : 1}
                    value={params.e}
                    onChange={(e) => onChangeParams({ ...params, e: Number(e.target.value) })}
                  />
                </div>
              </div>
            )}

            {/* Coordination Formula Callout */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="text-[11px] text-slate-500">解析协调条件</div>
              <div className="text-xs text-slate-800 mt-1">
                <MathFormula latex={meta.coordinationConditionLatex} block />
              </div>
            </div>
          </div>

          {/* Target Profit Split Auto-Coordinator */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700">目标利润切分比（零售商占 λ）</span>
              <span className="font-mono-num font-semibold text-teal-800">
                {(targetSplit * 100).toFixed(0)}% : {((1 - targetSplit) * 100).toFixed(0)}%
              </span>
            </div>
            <input
              type="range"
              className="w-full lab-slider"
              min={0.2}
              max={0.85}
              step={0.01}
              value={targetSplit}
              onChange={(e) => onChangeTargetSplit(Number(e.target.value))}
            />
            <button
              type="button"
              onClick={() =>
                onChangeParams(
                  solveCoordinatingParams(contractType, econ, demand, params, targetSplit)
                )
              }
              className="w-full py-2 px-4 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>一键求解完全协调与帕累托最优参数</span>
            </button>
          </div>
        </div>

        {/* Center: 2D Parameter Plane Win-Win Zone Heatmap */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div>
            <div className="text-xs text-slate-500">二维参数平面可行域</div>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              帕累托共赢区间 (Win-Win Zone) 热力图
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              深青/翠绿格点表示供需双方利润均严格优于批发基准；点击格点可直接跳转参数。
            </p>
          </div>

          <div className="relative">
            <svg viewBox="0 0 320 270" className="w-full h-auto">
              {/* Plot area: x=[42..292], y=[16..236] */}
              {heatmapData.cells.map((cell) => {
                const cellW = 240 / heatmapData.N;
                const cellH = 210 / heatmapData.N;
                const px = 44 + cell.ix * cellW;
                const py = 16 + (heatmapData.N - 1 - cell.iy) * cellH;
                let fill = '#F1F5F9';
                if (cell.winWin) {
                  fill = cell.eff > 0.96 ? '#0F766E' : cell.eff > 0.88 ? '#14B8A6' : '#5EEAD4';
                } else if (cell.eff > 0.9) {
                  fill = '#CBD5E1';
                } else {
                  fill = '#E2E8F0';
                }
                return (
                  <rect
                    key={`${cell.ix}-${cell.iy}`}
                    x={px}
                    y={py}
                    width={cellW - 1}
                    height={cellH - 1}
                    rx={2}
                    fill={fill}
                    className="cursor-pointer transition-opacity hover:opacity-80"
                    onMouseEnter={() => setHoverCell(cell)}
                    onMouseLeave={() => setHoverCell(null)}
                    onClick={() => applyCellClick(cell.xVal, cell.yVal)}
                  />
                );
              })}

              {/* Operating point crosshair */}
              <circle
                cx={44 + heatmapData.normX * 240}
                cy={16 + (1 - heatmapData.normY) * 210}
                r={5.5}
                fill="#FFFFFF"
                stroke="#0F172A"
                strokeWidth="2.5"
              />

              {/* Axis labels */}
              <text x="164" y="252" textAnchor="middle" className="fill-slate-600 text-[11px] font-mono">
                横轴参数：{heatmapData.xName} [{heatmapData.xMin < 1 ? heatmapData.xMin.toFixed(2) : Math.round(heatmapData.xMin)} ~ {heatmapData.xMax < 1 ? heatmapData.xMax.toFixed(2) : Math.round(heatmapData.xMax)}]
              </text>
              <text
                x="14"
                y="122"
                textAnchor="middle"
                transform="rotate(-90 14 122)"
                className="fill-slate-600 text-[11px] font-mono"
              >
                纵轴参数：{heatmapData.yName}
              </text>
            </svg>

            <div className="min-h-[36px] text-xs bg-slate-50 border border-slate-200/80 rounded-md px-3 py-1.5 flex items-center justify-between">
              {hoverCell ? (
                <>
                  <span className="font-mono-num text-slate-800">
                    {hoverCell.xLabel} · {hoverCell.yLabel}
                  </span>
                  <span className={`font-medium ${hoverCell.winWin ? 'text-teal-700' : 'text-slate-600'}`}>
                    {hoverCell.winWin ? '双赢可行域' : '单方受损'} · η={(hoverCell.eff * 100).toFixed(1)}%
                  </span>
                </>
              ) : (
                <>
                  <span className="text-slate-500">当前状态：</span>
                  <span className={`font-medium ${simResult.isParetoImproved ? 'text-teal-700' : 'text-amber-700'}`}>
                    {simResult.isParetoImproved ? '已落入帕累托共赢区间' : '待调优至共赢区间'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Profit Response Curve & Live KPI Summary */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div>
            <div className="text-xs text-slate-500">利润响应函数</div>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              订货量 Q 与供需期望利润曲线
            </h3>
          </div>

          <div>
            <svg viewBox={`0 0 ${responseCurve.w} ${responseCurve.h}`} className="w-full h-auto">
              {/* Zero profit line if minY < 0 */}
              {responseCurve.minY < 0 && (
                <line
                  x1={responseCurve.padL}
                  y1={responseCurve.toY(0)}
                  x2={responseCurve.w - responseCurve.padR}
                  y2={responseCurve.toY(0)}
                  stroke="#CBD5E1"
                  strokeDasharray="3 3"
                />
              )}

              {/* Curves */}
              <path d={responseCurve.pathTotal} fill="none" stroke="#0F172A" strokeWidth="2.2" />
              <path d={responseCurve.pathRetailer} fill="none" stroke="#0F766E" strokeWidth="2" />
              <path d={responseCurve.pathSupplier} fill="none" stroke="#64748B" strokeWidth="1.8" strokeDasharray="5 3" />

              {/* Optimal Q* line */}
              <line
                x1={responseCurve.toX(simResult.centralizedQ)}
                y1={responseCurve.padT}
                x2={responseCurve.toX(simResult.centralizedQ)}
                y2={responseCurve.padT + responseCurve.plotH}
                stroke="#94A3B8"
                strokeDasharray="2 2"
              />

              {/* Current Contract Q marker */}
              <line
                x1={responseCurve.toX(simResult.contractQ)}
                y1={responseCurve.padT}
                x2={responseCurve.toX(simResult.contractQ)}
                y2={responseCurve.padT + responseCurve.plotH}
                stroke="#0F766E"
                strokeWidth="1.5"
              />
              <circle
                cx={responseCurve.toX(simResult.contractQ)}
                cy={responseCurve.toY(simResult.retailerProfit)}
                r="4"
                fill="#0F766E"
              />
              <circle
                cx={responseCurve.toX(simResult.contractQ)}
                cy={responseCurve.toY(simResult.totalProfit)}
                r="4"
                fill="#0F172A"
              />

              {/* Axes */}
              <line
                x1={responseCurve.padL}
                y1={responseCurve.padT + responseCurve.plotH}
                x2={responseCurve.w - responseCurve.padR}
                y2={responseCurve.padT + responseCurve.plotH}
                stroke="#CBD5E1"
              />
              <text x={responseCurve.padL + 6} y={responseCurve.padT + 12} className="fill-slate-800 text-[10px] font-medium">
                — 系统总利润 Π_sc
              </text>
              <text x={responseCurve.padL + 110} y={responseCurve.padT + 12} className="fill-teal-800 text-[10px] font-medium">
                — 零售商 Π_r
              </text>
              <text x={responseCurve.padL + 190} y={responseCurve.padT + 12} className="fill-slate-600 text-[10px] font-medium">
                -- 供应商 Π_s
              </text>
              <text
                x={responseCurve.toX(simResult.contractQ)}
                y={responseCurve.h - 8}
                textAnchor="middle"
                className="fill-teal-800 text-[10px] font-mono font-semibold"
              >
                Q={Math.round(simResult.contractQ)}
              </text>
            </svg>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
            <div>
              <div className="text-slate-500">零售商期望利润 Π_r</div>
              <div className="font-mono-num text-base font-semibold text-teal-800 mt-0.5">
                {simResult.retailerProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
              </div>
              <div className="text-[11px] text-slate-500 font-mono-num">
                较批发 {simResult.retailerGain >= 0 ? '+' : ''}
                {simResult.retailerGain.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div>
              <div className="text-slate-500">供应商期望利润 Π_s</div>
              <div className="font-mono-num text-base font-semibold text-slate-900 mt-0.5">
                {simResult.supplierProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
              </div>
              <div className="text-[11px] text-slate-500 font-mono-num">
                较批发 {simResult.supplierGain >= 0 ? '+' : ''}
                {simResult.supplierGain.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
