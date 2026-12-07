import { ChangeEvent, useMemo, useState } from 'react';
import {
  DemandConfig,
  DistributionType,
  MarketEconomics,
  SimulationResult,
  demandInv,
  demandPdf,
  getEffectiveMean,
  getEffectiveStd,
  getUniformBounds,
} from '../engine/contractMath';
import { SAMPLE_HISTORICAL_CSV } from '../data/caseStudies';
import { MathFormula } from './MathFormula';
import { Upload, FileSpreadsheet } from 'lucide-react';

interface DemandWorkbenchProps {
  econ: MarketEconomics;
  onChangeEcon: (next: MarketEconomics) => void;
  demand: DemandConfig;
  onChangeDemand: (next: DemandConfig) => void;
  simResult: SimulationResult;
  unitLabel: string;
  currencyUnit: string;
}

const DIST_OPTIONS: Array<{ type: DistributionType; label: string }> = [
  { type: 'normal', label: '正态分布 N(μ,σ²)' },
  { type: 'uniform', label: '均匀分布 U(a,b)' },
  { type: 'lognormal', label: '对数正态 LogN' },
  { type: 'empirical', label: 'CSV 历史经验分布' },
];

export function DemandWorkbench({
  econ,
  onChangeEcon,
  demand,
  onChangeDemand,
  simResult,
  unitLabel,
  currencyUnit,
}: DemandWorkbenchProps) {
  const [csvText, setCsvText] = useState<string>(SAMPLE_HISTORICAL_CSV);
  const [csvError, setCsvError] = useState<string>('');

  const parseCsvSamples = (raw: string) => {
    const nums: number[] = [];
    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
      const cells = line.split(/[,;\t\s]+/);
      for (const cell of cells) {
        const cleaned = cell.trim();
        if (!cleaned) continue;
        // Skip header tokens or dates like 2025-W01
        if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
          const val = Number(cleaned);
          if (Number.isFinite(val) && val >= 0) {
            nums.push(val);
          }
        }
      }
    }
    if (nums.length < 3) {
      setCsvError('至少需要 3 个有效非负历史需求数值（支持单列或“日期,需求量”格式）。');
      return;
    }
    setCsvError('');
    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length;
    onChangeDemand({
      type: 'empirical',
      mean: Math.round(mean),
      std: Math.max(1, Math.round(Math.sqrt(variance))),
      empiricalSamples: nums,
    });
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCsvText(text);
      parseCsvSamples(text);
    };
    reader.readAsText(file);
  };

  const effMean = getEffectiveMean(demand);
  const effStd = getEffectiveStd(demand);

  // Build PDF curve SVG geometry
  const pdfPlot = useMemo(() => {
    const xMin = Math.max(0, Math.min(demandInv(0.005, demand), simResult.wholesaleQ * 0.6) - effStd * 0.4);
    const xMax = Math.max(demandInv(0.995, demand), simResult.centralizedQ * 1.15) + effStd * 0.4;
    const width = 640;
    const height = 220;
    const padL = 44;
    const padR = 20;
    const padT = 22;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const steps = 100;
    const pts: Array<{ x: number; y: number }> = [];
    let maxY = 1e-6;
    for (let i = 0; i <= steps; i++) {
      const xVal = xMin + ((xMax - xMin) * i) / steps;
      const yVal = demandPdf(xVal, demand);
      if (yVal > maxY) maxY = yVal;
      pts.push({ x: xVal, y: yVal });
    }

    const toSvgX = (xVal: number) =>
      padL + ((xVal - xMin) / Math.max(1, xMax - xMin)) * plotW;
    const toSvgY = (yVal: number) => padT + plotH - (yVal / maxY) * plotH;

    const linePath = pts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toSvgX(pt.x).toFixed(1)} ${toSvgY(pt.y).toFixed(1)}`)
      .join(' ');

    // Shaded area under PDF up to contractQ (In-Stock Service Level)
    const servicePts = pts.filter((pt) => pt.x <= simResult.contractQ);
    const contractX = Math.min(Math.max(simResult.contractQ, xMin), xMax);
    const contractY = demandPdf(contractX, demand);
    const areaPath =
      servicePts.length > 0
        ? `M ${toSvgX(servicePts[0].x).toFixed(1)} ${padT + plotH} ` +
          servicePts.map((pt) => `L ${toSvgX(pt.x).toFixed(1)} ${toSvgY(pt.y).toFixed(1)}`).join(' ') +
          ` L ${toSvgX(contractX).toFixed(1)} ${toSvgY(contractY).toFixed(1)} L ${toSvgX(contractX).toFixed(1)} ${padT + plotH} Z`
        : '';

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      xMin,
      xMax,
      linePath,
      areaPath,
      toSvgX,
    };
  }, [demand, effStd, simResult.centralizedQ, simResult.contractQ, simResult.wholesaleQ]);

  const [uMin, uMax] = getUniformBounds(demand);

  return (
    <section id="demand-workbench" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: Module 3 Economics & Distribution Controls */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <div className="text-xs text-slate-500">模块 03 · 场景参数与多分布需求工作台</div>
          <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
            成本收益结构与随机需求拟合
          </h3>
        </div>

        {/* Economics Sliders */}
        <div className="space-y-3.5">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-700 font-medium">终端零售单价 p</span>
              <span className="font-mono-num text-slate-900 font-semibold">
                {econ.p} {currencyUnit}/{unitLabel}
              </span>
            </div>
            <input
              type="range"
              className="w-full lab-slider"
              min={Math.max(10, Math.round(econ.c * 1.15))}
              max={Math.max(econ.p * 1.5, econ.c * 6)}
              step={econ.p < 50 ? 0.5 : 1}
              value={econ.p}
              onChange={(e) => onChangeEcon({ ...econ, p: Number(e.target.value) })}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">单位生产成本 c</span>
                <span className="font-mono-num text-slate-900 font-semibold">
                  {econ.c} {currencyUnit}
                </span>
              </div>
              <input
                type="range"
                className="w-full lab-slider"
                min={Math.max(1, econ.v + 1)}
                max={Math.max(econ.v + 2, econ.p - 1)}
                step={econ.p < 50 ? 0.5 : 1}
                value={econ.c}
                onChange={(e) => onChangeEcon({ ...econ, c: Number(e.target.value) })}
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">期末单位残值 v</span>
                <span className="font-mono-num text-slate-900 font-semibold">
                  {econ.v} {currencyUnit}
                </span>
              </div>
              <input
                type="range"
                className="w-full lab-slider"
                min={0}
                max={Math.max(0, econ.c - 1)}
                step={econ.p < 50 ? 0.5 : 1}
                value={econ.v}
                onChange={(e) => onChangeEcon({ ...econ, v: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">分散基准批发价 w₀</span>
                <span className="font-mono-num text-slate-900 font-semibold">
                  {econ.w0} {currencyUnit}
                </span>
              </div>
              <input
                type="range"
                className="w-full lab-slider"
                min={econ.c + 1}
                max={Math.max(econ.c + 2, econ.p - 1)}
                step={econ.p < 50 ? 0.5 : 1}
                value={econ.w0}
                onChange={(e) => onChangeEcon({ ...econ, w0: Number(e.target.value) })}
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 font-medium">缺货商誉惩罚 g</span>
                <span className="font-mono-num text-slate-900 font-semibold">
                  {econ.g} {currencyUnit}
                </span>
              </div>
              <input
                type="range"
                className="w-full lab-slider"
                min={0}
                max={Math.round(econ.p * 0.5)}
                step={econ.p < 50 ? 0.5 : 1}
                value={econ.g}
                onChange={(e) => onChangeEcon({ ...econ, g: Number(e.target.value) })}
              />
            </div>
          </div>
        </div>

        {/* Distribution Selector */}
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div className="text-xs font-medium text-slate-500">市场需求分布模型</div>
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
            {DIST_OPTIONS.map((opt) => (
              <button
                key={opt.type}
                type="button"
                onClick={() => {
                  if (opt.type === 'empirical' && (!demand.empiricalSamples || demand.empiricalSamples.length === 0)) {
                    parseCsvSamples(csvText);
                  } else {
                    onChangeDemand({ ...demand, type: opt.type });
                  }
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                  demand.type === opt.type
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {demand.type !== 'empirical' ? (
            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">需求均值 μ</span>
                  <span className="font-mono-num text-slate-900 font-semibold">
                    {Math.round(demand.mean)} {unitLabel}
                  </span>
                </div>
                <input
                  type="range"
                  className="w-full lab-slider"
                  min={100}
                  max={4000}
                  step={20}
                  value={demand.mean}
                  onChange={(e) => {
                    const nextMean = Number(e.target.value);
                    onChangeDemand({
                      ...demand,
                      mean: nextMean,
                      min: demand.type === 'uniform' ? Math.max(0, Math.round(nextMean - Math.sqrt(3) * demand.std)) : undefined,
                      max: demand.type === 'uniform' ? Math.round(nextMean + Math.sqrt(3) * demand.std) : undefined,
                    });
                  }}
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">需求标准差 σ</span>
                  <span className="font-mono-num text-slate-900 font-semibold">
                    {Math.round(demand.std)} {unitLabel}
                  </span>
                </div>
                <input
                  type="range"
                  className="w-full lab-slider"
                  min={20}
                  max={Math.round(demand.mean * 0.65)}
                  step={10}
                  value={demand.std}
                  onChange={(e) => {
                    const nextStd = Number(e.target.value);
                    onChangeDemand({
                      ...demand,
                      std: nextStd,
                      min: demand.type === 'uniform' ? Math.max(0, Math.round(demand.mean - Math.sqrt(3) * nextStd)) : undefined,
                      max: demand.type === 'uniform' ? Math.round(demand.mean + Math.sqrt(3) * nextStd) : undefined,
                    });
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                  <span>经验样本数：{demand.empiricalSamples?.length || 0} 期</span>
                </span>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>上传 CSV</span>
                  <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
              <textarea
                rows={3}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full text-xs font-mono-num bg-white border border-slate-200 rounded-md p-2 text-slate-700 focus:outline-none focus:border-teal-600"
                placeholder="粘贴历史需求数值或 CSV 行..."
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-rose-700">{csvError}</span>
                <button
                  type="button"
                  onClick={() => parseCsvSamples(csvText)}
                  className="px-3 py-1 text-xs font-medium bg-slate-800 text-white rounded-md hover:bg-slate-900 cursor-pointer whitespace-nowrap shrink-0"
                >
                  拟合经验分布
                </button>
              </div>
            </div>
          )}

          {demand.type === 'uniform' && (
            <div className="text-xs text-slate-500 font-mono-num">
              均匀支撑区间：[{Math.round(uMin)}, {Math.round(uMax)}] {unitLabel}
            </div>
          )}
        </div>
      </div>

      {/* Right: Module 1 Analytical Newsvendor Benchmark & PDF Visualization */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-xs text-slate-500">报童模型解析基准与服务水平覆盖</div>
            <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
              需求密度曲线与临界分位数标尺
            </h3>
          </div>
          <div className="text-xs text-slate-500 font-mono-num">
            μ={effMean.toFixed(0)} · σ={effStd.toFixed(0)} · CV={(effStd / effMean).toFixed(2)}
          </div>
        </div>

        {/* SVG PDF Chart */}
        <div className="bg-slate-50/60 border border-slate-200/80 rounded-lg p-3">
          <svg viewBox={`0 0 ${pdfPlot.width} ${pdfPlot.height}`} className="w-full h-auto">
            {/* Horizontal baseline */}
            <line
              x1={pdfPlot.padL}
              y1={pdfPlot.padT + pdfPlot.plotH}
              x2={pdfPlot.width - pdfPlot.padR}
              y2={pdfPlot.padT + pdfPlot.plotH}
              stroke="#CBD5E1"
              strokeWidth="1"
            />
            {/* Service Level Shaded Area */}
            {pdfPlot.areaPath && <path d={pdfPlot.areaPath} fill="#CCFBF1" opacity="0.75" />}
            {/* PDF Curve */}
            <path d={pdfPlot.linePath} fill="none" stroke="#0F172A" strokeWidth="2" />

            {/* Marker: Wholesale Qw */}
            {(() => {
              const xw = pdfPlot.toSvgX(simResult.wholesaleQ);
              return (
                <g>
                  <line
                    x1={xw}
                    y1={pdfPlot.padT}
                    x2={xw}
                    y2={pdfPlot.padT + pdfPlot.plotH}
                    stroke="#D97706"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                  />
                  <text x={xw - 4} y={pdfPlot.padT + 12} textAnchor="end" className="fill-amber-700 text-[10px] font-mono font-medium">
                    Qw={Math.round(simResult.wholesaleQ)}
                  </text>
                </g>
              );
            })()}

            {/* Marker: Contract Q */}
            {(() => {
              const xc = pdfPlot.toSvgX(simResult.contractQ);
              return (
                <g>
                  <line
                    x1={xc}
                    y1={pdfPlot.padT}
                    x2={xc}
                    y2={pdfPlot.padT + pdfPlot.plotH}
                    stroke="#0F766E"
                    strokeWidth="2"
                  />
                  <text x={xc} y={pdfPlot.padT - 5} textAnchor="middle" className="fill-teal-800 text-[10px] font-mono font-semibold">
                    当前契约 Q={Math.round(simResult.contractQ)}
                  </text>
                </g>
              );
            })()}

            {/* Marker: Centralized Q* */}
            {(() => {
              const xs = pdfPlot.toSvgX(simResult.centralizedQ);
              return (
                <g>
                  <line
                    x1={xs}
                    y1={pdfPlot.padT}
                    x2={xs}
                    y2={pdfPlot.padT + pdfPlot.plotH}
                    stroke="#1E293B"
                    strokeWidth="1.5"
                    strokeDasharray="2 2"
                  />
                  <text x={xs + 5} y={pdfPlot.padT + 26} textAnchor="start" className="fill-slate-800 text-[10px] font-mono font-semibold">
                    Q*={Math.round(simResult.centralizedQ)}
                  </text>
                </g>
              );
            })()}

            {/* X-axis ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const val = pdfPlot.xMin + (pdfPlot.xMax - pdfPlot.xMin) * t;
              const px = pdfPlot.toSvgX(val);
              return (
                <g key={t}>
                  <line
                    x1={px}
                    y1={pdfPlot.padT + pdfPlot.plotH}
                    x2={px}
                    y2={pdfPlot.padT + pdfPlot.plotH + 4}
                    stroke="#94A3B8"
                    strokeWidth="1"
                  />
                  <text
                    x={px}
                    y={pdfPlot.padT + pdfPlot.plotH + 17}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {Math.round(val)}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-1 text-[11px] text-slate-600">
            <span>浅青阴影面积 = 当前契约现货满足率 {(simResult.contractCF * 100).toFixed(1)}%</span>
            <span>虚线 Qw 为分散批发决策 · 实线 Q 为当前契约最优反应</span>
          </div>
        </div>

        {/* Formula & Algebraic Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
            <div className="text-[11px] text-slate-500">集中临界分位数 CF*</div>
            <div className="font-mono-num text-base font-semibold text-slate-900 mt-1">
              {(simResult.centralizedCF * 100).toFixed(1)}%
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              <MathFormula latex="\frac{p-c+g}{p-v+g}" />
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
            <div className="text-[11px] text-slate-500">一体化最优订货 Q*</div>
            <div className="font-mono-num text-base font-semibold text-slate-900 mt-1">
              {Math.round(simResult.centralizedQ).toLocaleString()} {unitLabel}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              理论上限 Π* = {simResult.centralizedProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
            <div className="text-[11px] text-slate-500">分散批发订货 Qw</div>
            <div className="font-mono-num text-base font-semibold text-amber-700 mt-1">
              {Math.round(simResult.wholesaleQ).toLocaleString()} {unitLabel}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              边际损失 {simResult.doubleMarginalizationLoss.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
            </div>
          </div>

          <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-3">
            <div className="text-[11px] text-teal-800">期望销量 / 预期余货</div>
            <div className="font-mono-num text-base font-semibold text-teal-900 mt-1">
              {Math.round(simResult.expectedSales).toLocaleString()} / {Math.round(simResult.expectedLeftover).toLocaleString()}
            </div>
            <div className="text-[11px] text-teal-700 mt-0.5">
              预期缺货 {Math.round(simResult.expectedLostSales).toLocaleString()} {unitLabel}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
