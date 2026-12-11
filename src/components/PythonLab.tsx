import { useEffect, useMemo, useState } from 'react';
import { ContractParams, ContractType, DemandConfig, MarketEconomics } from '../engine/contractMath';
import { PythonMode, generatePythonScript } from '../engine/pythonGenerator';
import { PythonRunResult } from '../engine/pythonHarness';
import { PythonRuntimeUnavailableError, runPythonInBrowser } from '../engine/browserPythonRunner';
import { Check, Copy, Download, Loader2, Play, RotateCcw } from 'lucide-react';

interface PythonLabProps {
  contractType: ContractType;
  econ: MarketEconomics;
  demand: DemandConfig;
  params: ContractParams;
}

interface PlotSeries {
  kind: 'line' | 'hist';
  x: number[];
  y: number[];
  bins?: Array<{ x0: number; x1: number; count: number }>;
  label?: string;
  color?: string;
  linestyle?: string;
}

interface PlotRefLine {
  axis: 'x' | 'y';
  value: number;
  label?: string;
  color?: string;
  linestyle?: string;
}

interface PythonFigureData {
  title: string;
  xlabel: string;
  ylabel: string;
  series: PlotSeries[];
  refLines: PlotRefLine[];
}

const MODE_OPTIONS: Array<{ id: PythonMode; label: string }> = [
  { id: 'exact', label: 'SciPy 精确积分求解' },
  { id: 'sweep', label: '批量均衡参数扫描' },
  { id: 'risk_averse', label: '均值-CVaR 风险厌恶扩展' },
];

function parseStdoutTable(stdout: string): { headers: string[]; rows: string[][] } | null {
  const lines = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|') && !/^[-\s|]+$/.test(l));
  if (lines.length < 2) return null;
  const splitRow = (line: string) =>
    line
      .split('|')
      .map((cell) => cell.trim())
      .filter((_, idx, arr) => !(idx === 0 && arr[0] === '') && !(idx === arr.length - 1 && arr[arr.length - 1] === ''));
  const headers = splitRow(lines[0]);
  if (headers.length < 2) return null;
  const rows = lines.slice(1).map(splitRow).filter((r) => r.length === headers.length);
  if (rows.length === 0) return null;
  return { headers, rows };
}

const PYTHON_API_ENDPOINT = '/api/run-python';
const PYTHON_API_TIMEOUT_MS = 15000;

/**
 * 优先调用项目内置的服务端 Python 沙箱接口。
 * 纯静态部署（如 GitHub Pages）或本地缺少 python3 时返回 null，
 * 由调用方切换到浏览器内 Python 运行时，避免把 HTML 404 页面当成 JSON 解析。
 */
async function runOnServer(code: string): Promise<PythonRunResult | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), PYTHON_API_TIMEOUT_MS);
  try {
    const resp = await fetch(PYTHON_API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
      signal: controller.signal,
    });
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok || !contentType.includes('application/json')) {
      return null;
    }
    const data = (await resp.json()) as PythonRunResult | null;
    if (!data || typeof data !== 'object') {
      return null;
    }
    return { ...data, runtime: 'server' };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function PythonSvgFigure({ figure }: { figure: PythonFigureData }) {
  const w = 560;
  const h = 270;
  const padL = 62;
  const padR = 20;
  const padT = 36;
  const padB = 44;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const isHist = figure.series.some((s) => s.kind === 'hist');

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = isHist ? 0 : Infinity;
  let maxY = -Infinity;

  for (const s of figure.series) {
    if (s.kind === 'hist' && s.bins) {
      for (const b of s.bins) {
        if (b.x0 < minX) minX = b.x0;
        if (b.x1 > maxX) maxX = b.x1;
        if (b.count > maxY) maxY = b.count;
      }
    } else {
      for (let i = 0; i < s.x.length; i++) {
        if (s.x[i] < minX) minX = s.x[i];
        if (s.x[i] > maxX) maxX = s.x[i];
        if (s.y[i] < minY) minY = s.y[i];
        if (s.y[i] > maxY) maxY = s.y[i];
      }
    }
  }

  for (const rl of figure.refLines) {
    if (rl.axis === 'x') {
      if (rl.value < minX) minX = rl.value;
      if (rl.value > maxX) maxX = rl.value;
    } else {
      if (rl.value < minY) minY = rl.value;
      if (rl.value > maxY) maxY = rl.value;
    }
  }

  if (!Number.isFinite(minX) || maxX <= minX) {
    minX = 0;
    maxX = 100;
  }
  if (!Number.isFinite(minY) || maxY <= minY) {
    minY = 0;
    maxY = 100;
  }
  if (!isHist) {
    const padY = (maxY - minY) * 0.08;
    minY -= padY;
    maxY += padY;
  } else {
    maxY *= 1.1;
  }

  const toX = (val: number) => padL + ((val - minX) / (maxX - minX)) * plotW;
  const toY = (val: number) => padT + plotH - ((val - minY) / (maxY - minY)) * plotH;

  const dashForStyle = (st?: string) => {
    if (st === '--') return '5 4';
    if (st === ':') return '2 3';
    if (st === '-.') return '6 3 2 3';
    return undefined;
  };

  const formatTick = (val: number) => {
    if (Math.abs(val) >= 10000) return `${(val / 1000).toFixed(0)}k`;
    if (Math.abs(val) < 10 && val !== 0) return val.toFixed(2);
    return Math.round(val).toLocaleString('en-US');
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto">
        {/* Title (English) */}
        <text x={w / 2} y="18" textAnchor="middle" className="fill-slate-900 text-[12px] font-semibold">
          {figure.title || 'Simulation Figure'}
        </text>

        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const yVal = minY + (maxY - minY) * t;
          const py = toY(yVal);
          return (
            <g key={`gy-${t}`}>
              <line x1={padL} y1={py} x2={w - padR} y2={py} stroke="#E2E8F0" strokeDasharray="2 2" />
              <text x={padL - 6} y={py + 3} textAnchor="end" className="fill-slate-500 text-[9px] font-mono">
                {formatTick(yVal)}
              </text>
            </g>
          );
        })}

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const xVal = minX + (maxX - minX) * t;
          const px = toX(xVal);
          return (
            <g key={`gx-${t}`}>
              <line x1={px} y1={padT} x2={px} y2={padT + plotH} stroke="#F1F5F9" />
              <text x={px} y={padT + plotH + 14} textAnchor="middle" className="fill-slate-500 text-[9px] font-mono">
                {formatTick(xVal)}
              </text>
            </g>
          );
        })}

        {/* Plot Border */}
        <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#CBD5E1" strokeWidth="1" />

        {/* Series */}
        {figure.series.map((s, idx) => {
          if (s.kind === 'hist' && s.bins) {
            return (
              <g key={idx}>
                {s.bins.map((b, bIdx) => {
                  const bx = toX(b.x0);
                  const bw = Math.max(1, toX(b.x1) - bx - 1);
                  const by = toY(b.count);
                  const bh = Math.max(0, padT + plotH - by);
                  return (
                    <rect
                      key={bIdx}
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      fill={s.color || '#0F766E'}
                      opacity="0.75"
                      rx="1"
                    />
                  );
                })}
              </g>
            );
          }
          const d = s.x
            .map((xv, i) => `${i === 0 ? 'M' : 'L'} ${toX(xv).toFixed(1)} ${toY(s.y[i]).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke={s.color || '#0F766E'}
              strokeWidth="2"
              strokeDasharray={dashForStyle(s.linestyle)}
            />
          );
        })}

        {/* Reference Lines */}
        {figure.refLines.map((rl, idx) => {
          if (rl.axis === 'x') {
            const px = toX(rl.value);
            return (
              <line
                key={`rl-${idx}`}
                x1={px}
                y1={padT}
                x2={px}
                y2={padT + plotH}
                stroke={rl.color || '#64748B'}
                strokeWidth="1.6"
                strokeDasharray={dashForStyle(rl.linestyle) || '4 3'}
              />
            );
          }
          const py = toY(rl.value);
          return (
            <line
              key={`rl-${idx}`}
              x1={padL}
              y1={py}
              x2={w - padR}
              y2={py}
              stroke={rl.color || '#64748B'}
              strokeWidth="1.4"
              strokeDasharray={dashForStyle(rl.linestyle) || '4 3'}
            />
          );
        })}

        {/* Axis Labels (English) */}
        <text x={padL + plotW / 2} y={h - 8} textAnchor="middle" className="fill-slate-700 text-[10px] font-medium">
          {figure.xlabel || 'X'}
        </text>
        <text
          x="14"
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${padT + plotH / 2})`}
          className="fill-slate-700 text-[10px] font-medium"
        >
          {figure.ylabel || 'Y'}
        </text>
      </svg>

      {/* English Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 pt-1 border-t border-slate-100 text-[11px] text-slate-700">
        {figure.series
          .filter((s) => s.label)
          .map((s, idx) => (
            <span key={`ls-${idx}`} className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-1.5 inline-block rounded-xs"
                style={{ backgroundColor: s.color || '#0F766E' }}
              />
              <span>{s.label}</span>
            </span>
          ))}
        {figure.refLines
          .filter((r) => r.label)
          .map((r, idx) => (
            <span key={`lr-${idx}`} className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-0.5 inline-block border-t-2 border-dashed"
                style={{ borderColor: r.color || '#64748B' }}
              />
              <span>{r.label}</span>
            </span>
          ))}
      </div>
    </div>
  );
}

export function PythonLab({ contractType, econ, demand, params }: PythonLabProps) {
  const [mode, setMode] = useState<PythonMode>('exact');
  const generatedCode = useMemo(
    () => generatePythonScript(mode, contractType, econ, demand, params),
    [contractType, demand, econ, mode, params]
  );

  const [codeText, setCodeText] = useState<string>(generatedCode);
  const [isEdited, setIsEdited] = useState<boolean>(false);
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const [runPhase, setRunPhase] = useState('');
  const [runError, setRunError] = useState('');
  const [output, setOutput] = useState<PythonRunResult | null>(null);

  useEffect(() => {
    if (!isEdited) {
      setCodeText(generatedCode);
    }
  }, [generatedCode, isEdited]);

  const handleModeSwitch = (nextMode: PythonMode) => {
    setMode(nextMode);
    setIsEdited(false);
  };

  const handleReset = () => {
    setIsEdited(false);
    setCodeText(generatedCode);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(codeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([codeText], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contractlab_${contractType}_${mode}.py`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRun = async () => {
    setRunning(true);
    setRunError('');
    setRunPhase('正在提交数值脚本…');
    try {
      const serverResult = await runOnServer(codeText);
      if (serverResult) {
        setOutput(serverResult);
        return;
      }
      // 静态部署（如 GitHub Pages）没有 /api/run-python 接口，改为在浏览器内直接执行
      const browserResult = await runPythonInBrowser(codeText, setRunPhase);
      setOutput(browserResult);
    } catch (err: unknown) {
      if (err instanceof PythonRuntimeUnavailableError) {
        setRunError(
          `${err.message} 可先执行 npm run dev 在本地以服务端模式运行，或确认当前网络可访问 CDN 后重试。`
        );
      } else {
        setRunError(err instanceof Error ? err.message : 'Python 脚本执行失败');
      }
    } finally {
      setRunPhase('');
      setRunning(false);
    }
  };

  const parsedTable = useMemo(() => {
    if (!output?.stdout) return null;
    return parseStdoutTable(output.stdout);
  }, [output?.stdout]);

  return (
    <section id="python-lab" className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="text-xs text-slate-500">模块 08 · Python 契约求解与博弈仿真引擎</div>
          <h3 className="text-xl font-semibold text-slate-900 font-serif-academic mt-0.5">
            实时同步的 NumPy / SciPy 数值验证源码
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleModeSwitch(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  mode === opt.id
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? '运行中...' : '运行代码'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? '已复制' : '复制代码'}</span>
          </button>

          {isEdited && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置源码</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>下载 .py</span>
          </button>
        </div>
      </div>

      {/* Split Layout: Editable Code Editor + Output Window */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: Editable Python Source */}
        <div className="xl:col-span-6 flex flex-col space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Python 源码编辑器（可修改参数后直接点击「运行代码」）</span>
            <span>{isEdited ? '已手动修改' : '已与沙盘同步'}</span>
          </div>
          <textarea
            value={codeText}
            onChange={(e) => {
              setIsEdited(true);
              setCodeText(e.target.value);
            }}
            spellCheck={false}
            className="flex-1 min-h-[420px] w-full bg-slate-950 text-slate-100 rounded-lg p-4 text-xs font-mono-num leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-700 resize-y"
          />
        </div>

        {/* Right: Execution Output Window */}
        <div className="xl:col-span-6 flex flex-col space-y-3 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 gap-3">
            <span className="text-xs font-semibold text-slate-900">
              运行输出窗口（图表 · 数据表 · 控制台）
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {output?.runtime && (
                <span className="text-[10px] px-2 py-0.5 rounded-full border border-teal-200 bg-teal-50 text-teal-800">
                  {output.runtime === 'server' ? '服务端 Python 沙箱' : '浏览器内 Python 内核'}
                </span>
              )}
              {output && (
                <span className="text-[11px] font-mono-num text-slate-500">
                  耗时 {output.durationMs} ms
                </span>
              )}
            </span>
          </div>

          {running && runPhase && (
            <div className="p-3 text-xs bg-sky-50 border border-sky-200 text-sky-800 rounded-md">
              {runPhase}
            </div>
          )}

          {runError && (
            <div className="p-3 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded-md">
              {runError}
            </div>
          )}

          {!output && !runError && !running && (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-14 px-4 space-y-2">
              <div className="text-sm font-medium text-slate-700">点击上方「运行代码」执行数值验证</div>
              <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                项目内将直接运行当前 Python 脚本并渲染英文坐标轴图表、结构化结果表与标准输出；静态部署时自动切换到浏览器内 Python 内核执行，无需后端接口。
              </p>
            </div>
          )}

          {output && (
            <div className="space-y-4">
              {/* Plot Output */}
              {output.imageBase64 ? (
                <div className="bg-white border border-slate-200 rounded-lg p-2">
                  <img
                    src={`data:image/png;base64,${output.imageBase64}`}
                    alt="Matplotlib simulation output"
                    className="w-full h-auto rounded"
                  />
                </div>
              ) : (
                output.figures.map((fig, idx) => <PythonSvgFigure key={idx} figure={fig} />)
              )}

              {/* Structured Table Output */}
              {parsedTable && (
                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        {parsedTable.headers.map((h, i) => (
                          <th
                            key={i}
                            className={`py-2 px-3 font-medium ${i === 0 ? 'text-left' : 'text-right'}`}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono-num">
                      {parsedTable.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/70">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`py-1.5 px-3 ${
                                cIdx === 0 ? 'text-left font-sans text-slate-800' : 'text-right text-slate-900'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Console Stdout */}
              {output.stdout && (
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500">控制台输出 (stdout)</div>
                  <pre className="bg-slate-950 text-slate-100 rounded-lg p-3 text-[11px] font-mono-num overflow-x-auto max-h-48 leading-relaxed">
                    {output.stdout}
                  </pre>
                </div>
              )}

              {output.stderr && (
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-rose-700">错误输出 (stderr)</div>
                  <pre className="bg-rose-950 text-rose-100 rounded-lg p-3 text-[11px] font-mono-num overflow-x-auto max-h-36">
                    {output.stderr}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
