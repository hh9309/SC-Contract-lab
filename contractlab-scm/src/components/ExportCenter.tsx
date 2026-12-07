import { useMemo, useState } from 'react';
import { CASE_STUDIES, CaseStudy } from '../data/caseStudies';
import {
  CONTRACT_META,
  ContractParams,
  ContractType,
  DemandConfig,
  MarketEconomics,
  SimulationResult,
  simulateContract,
} from '../engine/contractMath';
import { MonteCarloSummary, runMonteCarloSimulation } from '../engine/monteCarlo';
import { MathFormula } from './MathFormula';
import { Check, Copy, Download, Eye, FileSpreadsheet, Printer } from 'lucide-react';

interface ExportCenterProps {
  activeCaseId?: string;
  caseTitle: string;
  contractType: ContractType;
  econ: MarketEconomics;
  demand: DemandConfig;
  params: ContractParams;
  simResult: SimulationResult;
  mcSummary: MonteCarloSummary;
  unitLabel: string;
  currencyUnit: string;
}

function formatContractOriginalParams(cs: CaseStudy): Array<{ label: string; value: string }> {
  const { params, currencyUnit, unitLabel } = cs;
  const rows: Array<{ label: string; value: string }> = [];
  if (cs.contractType === 'wholesale') {
    rows.push({ label: '批发价 w', value: `${params.w} ${currencyUnit}/${unitLabel}` });
  } else if (cs.contractType === 'buyback') {
    rows.push({ label: '批发价 w', value: `${params.w} ${currencyUnit}/${unitLabel}` });
    rows.push({ label: '回购价 b', value: `${params.b} ${currencyUnit}/${unitLabel}` });
  } else if (cs.contractType === 'revenue_sharing') {
    rows.push({ label: '低批发价 w', value: `${params.w} ${currencyUnit}/${unitLabel}` });
    rows.push({ label: '零售商留存比 φ', value: `${(params.phi * 100).toFixed(1)}%` });
  } else if (cs.contractType === 'quantity_flexibility') {
    rows.push({ label: '批发价 w', value: `${params.w} ${currencyUnit}/${unitLabel}` });
    rows.push({ label: '向下柔性 -α', value: `-${(params.alpha * 100).toFixed(0)}%` });
    rows.push({ label: '向上柔性 +β', value: `+${(params.beta * 100).toFixed(0)}%` });
  } else if (cs.contractType === 'sales_rebate') {
    rows.push({ label: '批发价 w', value: `${params.w} ${currencyUnit}/${unitLabel}` });
    rows.push({ label: '销量阈值 T', value: `${params.T} ${unitLabel}` });
    rows.push({ label: '超额回扣 r', value: `${params.r} ${currencyUnit}/${unitLabel}` });
  } else if (cs.contractType === 'option') {
    rows.push({ label: '期权预订费 o', value: `${params.o} ${currencyUnit}/${unitLabel}` });
    rows.push({ label: '期权执行价 e', value: `${params.e} ${currencyUnit}/${unitLabel}` });
  }
  return rows;
}

function getRiskCountermeasure(ct: ContractType): {
  trap: string;
  control: string;
} {
  switch (ct) {
    case 'buyback':
      return {
        trap: '道德风险与促销懈怠：回购价过高时零售商清仓动力减弱，或将损坏残次品混入退货。',
        control: '约定最高回购比例上限（≤ 采购量 35%），退货须保留原厂包装并设定 7 日质检核销期。',
      };
    case 'revenue_sharing':
      return {
        trap: 'POS 隐瞒与审计摩擦：零售商存在隐瞒线下现金销量、压低分成基数的道德风险。',
        control: '强制对接脱敏 ERP/POS 实时流水并采用第三方电子支付自动分账机制。',
      };
    case 'quantity_flexibility':
      return {
        trap: '预测虚报与产能闲置：零售商倾向夸大期初预测 Q₀ 以无偿占用供应商柔性产能。',
        control: '对超出基准线的高弹性预留收取小额占产保证金，并提前锁定信号确认窗口。',
      };
    case 'sales_rebate':
      return {
        trap: '激励扭曲与跨区窜货：临近门槛 T 时经销商低价抛售套取单台返利 r，冲击价格体系。',
        control: '以终端实名激活/开票核销量替代出库量核算阈值 T，叠加一物一码跨区地理围栏。',
      };
    case 'option':
      return {
        trap: '期权费定价失衡与行权集中：若 o 过低无法覆盖扩产折旧，或极端旺季行权挤兑产能。',
        control: '期权费 o 须覆盖单位固定折旧比例，并分阶段设置行权截止期与阶梯排产缓冲。',
      };
    default:
      return {
        trap: '双重边际效应塌陷：卖断制下零售商独担残值风险，导致终端长期备货不足与缺货流失。',
        control: '仅适用于需求波动极低的标准化通货；若需求不确定性上升建议转向回购或收益共享。',
      };
  }
}

export function ExportCenter({
  activeCaseId,
  caseTitle,
  contractType,
  econ,
  demand,
  params,
  simResult,
  mcSummary,
  unitLabel,
  currencyUnit,
}: ExportCenterProps) {
  const [selectedSliceId, setSelectedSliceId] = useState<string>(
    activeCaseId || CASE_STUDIES[0].id
  );
  const [paramSource, setParamSource] = useState<'original' | 'sandbox'>('original');
  const [previewFormat, setPreviewFormat] = useState<'rich' | 'markdown'>('rich');
  const [copiedMd, setCopiedMd] = useState(false);

  const selectedCase =
    CASE_STUDIES.find((c) => c.id === selectedSliceId) || CASE_STUDIES[0];

  const isUsingSandbox =
    paramSource === 'sandbox' &&
    (selectedCase.id === activeCaseId || selectedCase.title === caseTitle);

  const reportData = useMemo(() => {
    const rContract = isUsingSandbox ? contractType : selectedCase.contractType;
    const rEcon = isUsingSandbox ? econ : selectedCase.econ;
    const rDemand = isUsingSandbox ? demand : selectedCase.demand;
    const rParams = isUsingSandbox ? params : selectedCase.params;
    const rSim = isUsingSandbox
      ? simResult
      : simulateContract(rContract, rEcon, rDemand, rParams);
    const rMc = isUsingSandbox
      ? mcSummary
      : runMonteCarloSimulation(rContract, rEcon, rDemand, rParams, 10000, 202612);
    const rUnit = isUsingSandbox ? unitLabel : selectedCase.unitLabel;
    const rCurrency = isUsingSandbox ? currencyUnit : selectedCase.currencyUnit;
    const meta = CONTRACT_META[rContract];
    const risk = getRiskCountermeasure(rContract);
    const contractParamRows = formatContractOriginalParams({
      ...selectedCase,
      contractType: rContract,
      params: rParams,
      unitLabel: rUnit,
      currencyUnit: rCurrency,
    });

    return {
      caseInfo: selectedCase,
      contractType: rContract,
      meta,
      econ: rEcon,
      demand: rDemand,
      params: rParams,
      sim: rSim,
      mc: rMc,
      unitLabel: rUnit,
      currencyUnit: rCurrency,
      risk,
      contractParamRows,
    };
  }, [
    contractType,
    currencyUnit,
    demand,
    econ,
    isUsingSandbox,
    mcSummary,
    params,
    selectedCase,
    simResult,
    unitLabel,
  ]);

  const markdownReport = useMemo(() => {
    const { caseInfo, meta, econ: e, demand: d, sim, mc, unitLabel: u, currencyUnit: cur, risk, contractParamRows } =
      reportData;
    const dmPct = sim.centralizedProfit > 0 ? (sim.doubleMarginalizationLoss / sim.centralizedProfit) * 100 : 0;

    return `# ${caseInfo.title} — 供应链契约博弈与协调仿真分析报告

- **所属行业**：${caseInfo.industry}
- **契约机制**：${meta.name} (${meta.englishName})
- **参数来源**：${isUsingSandbox ? '当前沙盘实时调优参数' : '案例原始基准参数'}

## 第一部分：案例背景、业务痛点与原始参数档案
- **场景概述**：${caseInfo.summary}
- **分散决策痛点**：${caseInfo.painPoint}
- **市场经济参数**：零售价 $p=${e.p}$ ${cur}/${u}，生产成本 $c=${e.c}$ ${cur}，残值 $v=${e.v}$ ${cur}，缺货惩罚 $g=${e.g}$ ${cur}，分散基准批发价 $w_0=${e.w0}$ ${cur}
- **随机需求分布**：\`${d.type}\`（均值 $\\mu=${d.mean}$ ${u}，标准差 $\\sigma=${d.std}$ ${u}）
- **契约核心参数**：${contractParamRows.map((r) => `${r.label}=${r.value}`).join('；')}

## 第二部分：集中式一体化基准与双重边际效应诊断
- **集中临界分位数**：$\\text{CF}^* = ${(sim.centralizedCF * 100).toFixed(2)}\\%$，对应一体化最优订货量 $Q^* = ${sim.centralizedQ.toFixed(1)}$ ${u}，系统利润上限 $\\Pi^* = ${sim.centralizedProfit.toFixed(1)}$ ${cur}
- **传统批发基准**：临界分位数 $\\text{CF}_{w_0} = ${(sim.wholesaleCF * 100).toFixed(2)}\\%$，保守订货量 $Q_{w_0} = ${sim.wholesaleQ.toFixed(1)}$ ${u}，渠道总利润 ${sim.wholesaleTotalProfit.toFixed(1)} ${cur}
- **双重边际损失**：$\\Delta\\Pi_{DM} = ${sim.doubleMarginalizationLoss.toFixed(1)}$ ${cur}（占系统理论上限的 ${dmPct.toFixed(2)}%）

## 第三部分：契约协调机制与解析数学条件
- **零售商收益函数**：\`${meta.formulaLatex}\`
- **完全协调解析条件**：\`${meta.coordinationConditionLatex}\`
- **契约诱导订货表现**：最优反应订货量 $Q = ${sim.contractQ.toFixed(1)}$ ${u}（临界分位数 ${(sim.contractCF * 100).toFixed(2)}%），期望销量 ${sim.expectedSales.toFixed(1)} ${u}，预期余货 ${sim.expectedLeftover.toFixed(1)} ${u}，预期缺货 ${sim.expectedLostSales.toFixed(1)} ${u}

## 第四部分：供需双边利润分配与帕累托改进评估
| 决策方案 | 订货量 (${u}) | 零售商期望利润 (${cur}) | 供应商期望利润 (${cur}) | 系统总利润 (${cur}) | 协调效率 η |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 一体化基准 ($Q^*$) | ${sim.centralizedQ.toFixed(1)} | - | - | ${sim.centralizedProfit.toFixed(1)} | 100.0% |
| 传统批发价 ($w_0=${e.w0}$) | ${sim.wholesaleQ.toFixed(1)} | ${sim.wholesaleRetailerProfit.toFixed(1)} | ${sim.wholesaleSupplierProfit.toFixed(1)} | ${sim.wholesaleTotalProfit.toFixed(1)} | ${((sim.wholesaleTotalProfit / sim.centralizedProfit) * 100).toFixed(1)}% |
| **${meta.name}** | **${sim.contractQ.toFixed(1)}** | **${sim.retailerProfit.toFixed(1)}** | **${sim.supplierProfit.toFixed(1)}** | **${sim.totalProfit.toFixed(1)}** | **${(sim.coordinationEfficiency * 100).toFixed(1)}%** |

- **双边增量评估**：零售商较批发基准 ${sim.retailerGain >= 0 ? '+' : ''}${sim.retailerGain.toFixed(1)} ${cur}；供应商较批发基准 ${sim.supplierGain >= 0 ? '+' : ''}${sim.supplierGain.toFixed(1)} ${cur}。
- **帕累托状态**：${sim.isParetoImproved ? '已实现帕累托改进（供需双方严格共赢）' : '尚未同时超越双边批发基准，建议微调分配参数'}（利润切分比：零售 ${(sim.retailerShareOfTotal * 100).toFixed(1)}% : 供应 ${((1 - sim.retailerShareOfTotal) * 100).toFixed(1)}%）。

## 第五部分：万次蒙特卡洛尾部风险与极端情景压力测试
- **零售商波动与尾部风险**：均值 ${mc.retailerMean.toFixed(1)} ± ${mc.retailerStd.toFixed(1)} ${cur}，**5% CVaR = ${mc.retailerCVaR5.toFixed(1)} ${cur}**，盈利概率 ${(mc.retailerWinProb * 100).toFixed(1)}%
- **供应商波动与尾部风险**：均值 ${mc.supplierMean.toFixed(1)} ± ${mc.supplierStd.toFixed(1)} ${cur}，**5% CVaR = ${mc.supplierCVaR5.toFixed(1)} ${cur}**
- **极端需求冲击矩阵**：
${mc.stressScenarios
  .map(
    (s) =>
      `  - ${s.label} ($D=${Math.round(s.demandValue)}$ ${u})：零售净利 ${s.retailerProfit.toFixed(0)} ${cur}（较批发 ${s.retailerProfit - s.wholesaleRetailerProfit >= 0 ? '+' : ''}${(s.retailerProfit - s.wholesaleRetailerProfit).toFixed(0)}），供应净利 ${s.supplierProfit.toFixed(0)} ${cur}`
  )
  .join('\n')}

## 第六部分：执行成本、道德风险与落地风控对策
- **POS 审计成本**：${meta.posAuditCost}
- **逆向物流成本**：${meta.reverseLogisticsCost}
- **供应商资金垫付压力**：${meta.supplierCapitalPressure}
- **核心风控陷阱**：${risk.trap}
- **定量治理对策**：${risk.control}

## 第七部分：商业谈判要点与建议结算条款摘要
- **协调机制要点**：${caseInfo.mechanismHighlight}
- **谈判签约建议**：建议以本方案参数为基准锚定利润切分比，并在合同附件中明确期末核销窗口、数据对账口径及异常需求冲击下的二次调价触发线。
`;
  }, [isUsingSandbox, reportData]);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const { caseInfo, meta, econ: e, demand: d, sim, mc, unitLabel: u, currencyUnit: cur, contractParamRows } =
      reportData;
    const lines = [
      ['部分', '指标名称', '数值', '单位'],
      ['原始参数', '行业案例', caseInfo.title, '-'],
      ['原始参数', '契约类型', meta.name, '-'],
      ['原始参数', '零售单价 p', e.p, cur],
      ['原始参数', '生产成本 c', e.c, cur],
      ['原始参数', '期末残值 v', e.v, cur],
      ['原始参数', '缺货惩罚 g', e.g, cur],
      ['原始参数', '基准批发价 w0', e.w0, cur],
      ['原始参数', '需求分布与均值/标准差', `${d.type} (${d.mean} / ${d.std})`, u],
      ...contractParamRows.map((r) => ['契约参数', r.label, r.value, '-']),
      ['协调指标', '一体化最优订货 Q*', sim.centralizedQ.toFixed(2), u],
      ['协调指标', '双重边际损失', sim.doubleMarginalizationLoss.toFixed(2), cur],
      ['协调指标', '契约订货量 Q', sim.contractQ.toFixed(2), u],
      ['协调指标', '协调效率 eta', (sim.coordinationEfficiency * 100).toFixed(2), '%'],
      ['利润分配', '零售商期望利润', sim.retailerProfit.toFixed(2), cur],
      ['利润分配', '供应商期望利润', sim.supplierProfit.toFixed(2), cur],
      ['风险压测', '零售商 5% CVaR', mc.retailerCVaR5.toFixed(2), cur],
      ['风险压测', '供应商 5% CVaR', mc.supplierCVaR5.toFixed(2), cur],
      ['风险压测', '零售商盈利概率', (mc.retailerWinProb * 100).toFixed(2), '%'],
    ];
    const csv = '\uFEFF' + lines.map((r) => r.join(',')).join('\n');
    downloadFile(csv, `${caseInfo.id}_report_ledger.csv`, 'text/csv;charset=utf-8');
  };

  const handleCopyMarkdown = async () => {
    await navigator.clipboard.writeText(markdownReport);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  const dmPct =
    reportData.sim.centralizedProfit > 0
      ? (reportData.sim.doubleMarginalizationLoss / reportData.sim.centralizedProfit) * 100
      : 0;

  return (
    <section id="export-center" className="space-y-6">
      {/* Top Toolbar: 6-Case Slice Selector & Export Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 no-print">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="text-xs text-slate-500">模块 10 · 仿真图表、对账公式与谈判报告导出中心</div>
            <h2 className="text-xl font-semibold text-slate-900 font-serif-academic mt-0.5">
              六大案例切片原始参数与 7 段式完整报告预览导出
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
              <span>导出 CSV 台账</span>
            </button>

            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedMd ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5 text-teal-700" />}
              <span>{copiedMd ? '已复制报告' : '复制 Markdown'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadFile(
                  markdownReport,
                  `${reportData.caseInfo.id}_negotiation_report.md`,
                  'text/markdown;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-teal-700" />
              <span>下载 .md 报告</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>打印 / 导出 PDF</span>
            </button>
          </div>
        </div>

        {/* 6-Case Slice Selector Grid */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700">选择案例切片生成专属报告：</span>
            <div className="flex items-center gap-3">
              <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setParamSource('original')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    paramSource === 'original'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  案例原始参数
                </button>
                <button
                  type="button"
                  onClick={() => setParamSource('sandbox')}
                  disabled={selectedCase.id !== activeCaseId && selectedCase.title !== caseTitle}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer disabled:opacity-45 ${
                    isUsingSandbox
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  当前沙盘实时参数
                </button>
              </div>

              <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPreviewFormat('rich')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    previewFormat === 'rich'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>排版预览</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFormat('markdown')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    previewFormat === 'markdown'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Markdown 源码
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {CASE_STUDIES.map((cs, idx) => {
              const active = cs.id === selectedSliceId;
              return (
                <button
                  key={cs.id}
                  type="button"
                  onClick={() => setSelectedSliceId(cs.id)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50/70 border-teal-700 text-teal-950'
                      : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="text-[11px] text-slate-500 font-mono-num">
                    案例 0{idx + 1} · {CONTRACT_META[cs.contractType].shortName}
                  </div>
                  <div className="text-xs font-semibold mt-0.5 truncate">{cs.title}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Report Preview Canvas */}
      {previewFormat === 'markdown' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <pre className="bg-slate-950 text-slate-100 rounded-lg p-5 text-xs font-mono-num leading-relaxed overflow-x-auto max-h-[720px]">
            {markdownReport}
          </pre>
        </div>
      ) : (
        <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-8">
          {/* Report Header */}
          <header className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">
                {reportData.caseInfo.industry} · {reportData.meta.name} ({reportData.meta.englishName})
              </div>
              <h3 className="text-2xl font-semibold text-slate-900 font-serif-academic mt-1">
                {reportData.caseInfo.title} — 供应链契约博弈与协调仿真报告
              </h3>
            </div>
            <div className="text-xs text-slate-500 font-mono-num shrink-0">
              {isUsingSandbox ? '数据源：沙盘实时调优参数' : '数据源：案例原始基准参数'}
            </div>
          </header>

          {/* Part 1: Original Parameters & Case Background */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              第一部分：案例背景、业务痛点与原始参数档案
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>业务背景：</strong>{reportData.caseInfo.summary}
              <span className="mx-2 text-slate-300">|</span>
              <strong>分散痛点：</strong>{reportData.caseInfo.painPoint}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                <div className="text-slate-500 text-[11px]">零售价 p</div>
                <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  {reportData.econ.p} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                <div className="text-slate-500 text-[11px]">生产成本 c</div>
                <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  {reportData.econ.c} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                <div className="text-slate-500 text-[11px]">期末残值 v</div>
                <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  {reportData.econ.v} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                <div className="text-slate-500 text-[11px]">缺货惩罚 g</div>
                <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  {reportData.econ.g} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                <div className="text-slate-500 text-[11px]">基准批发价 w₀</div>
                <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  {reportData.econ.w0} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
                <div className="text-slate-500 text-[11px]">需求均值 / 标准差</div>
                <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  {reportData.demand.mean} / {reportData.demand.std}
                </div>
              </div>
              <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-2.5">
                <div className="text-teal-800 text-[11px]">契约核心参数</div>
                <div className="font-mono-num font-semibold text-teal-950 mt-0.5 truncate">
                  {reportData.contractParamRows.map((r) => `${r.label.split(' ')[1] || r.label}=${r.value.split(' ')[0]}`).join(' · ')}
                </div>
              </div>
            </div>
          </section>

          {/* Part 2: Centralized Benchmark & Double Marginalization */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              第二部分：集中式一体化基准与双重边际效应诊断
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-3.5">
                <div className="text-slate-500">集中临界分位数 CF* 与最优订货 Q*</div>
                <div className="font-mono-num text-base font-semibold text-slate-900 mt-1">
                  {(reportData.sim.centralizedCF * 100).toFixed(2)}% · {reportData.sim.centralizedQ.toFixed(1)} {reportData.unitLabel}
                </div>
                <div className="text-slate-500 mt-1 font-mono-num">
                  系统利润理论上限 Π* = {reportData.sim.centralizedProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-3.5">
                <div className="text-slate-500">分散批发基准 CFw₀ 与保守订货 Qw₀</div>
                <div className="font-mono-num text-base font-semibold text-amber-800 mt-1">
                  {(reportData.sim.wholesaleCF * 100).toFixed(2)}% · {reportData.sim.wholesaleQ.toFixed(1)} {reportData.unitLabel}
                </div>
                <div className="text-slate-500 mt-1 font-mono-num">
                  批发基准系统利润 = {reportData.sim.wholesaleTotalProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5">
                <div className="text-amber-800">双重边际效应损失 ΔΠ_DM</div>
                <div className="font-mono-num text-base font-semibold text-amber-900 mt-1">
                  -{reportData.sim.doubleMarginalizationLoss.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {reportData.currencyUnit}
                </div>
                <div className="text-amber-800 mt-1 font-mono-num">
                  占一体化理论利润上限的 {dmPct.toFixed(2)}%
                </div>
              </div>
            </div>
          </section>

          {/* Part 3: Contract Coordination Mechanism & Formulas */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              第三部分：契约协调机制与解析数学条件
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3.5">
                <div className="text-slate-500 mb-1">零售商期望利润函数</div>
                <MathFormula latex={reportData.meta.formulaLatex} block />
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3.5">
                <div className="text-slate-500 mb-1">完全协调解析条件</div>
                <MathFormula latex={reportData.meta.coordinationConditionLatex} block />
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              在此契约参数下，零售商最优反应订货量被引导至{' '}
              <strong className="font-mono-num text-slate-900">
                {reportData.sim.contractQ.toFixed(1)} {reportData.unitLabel}
              </strong>
              （诱导分位数 {(reportData.sim.contractCF * 100).toFixed(2)}%），预期销量{' '}
              <span className="font-mono-num">{reportData.sim.expectedSales.toFixed(1)}</span> {reportData.unitLabel}，预期期末余货{' '}
              <span className="font-mono-num">{reportData.sim.expectedLeftover.toFixed(1)}</span> {reportData.unitLabel}，预期缺货{' '}
              <span className="font-mono-num">{reportData.sim.expectedLostSales.toFixed(1)}</span> {reportData.unitLabel}。
            </p>
          </section>

          {/* Part 4: Profit Allocation & Pareto Improvement */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              第四部分：供需双边利润分配与帕累托改进评估
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2 px-3 text-left font-medium">决策方案</th>
                    <th className="py-2 px-3 text-right font-medium">订货量 ({reportData.unitLabel})</th>
                    <th className="py-2 px-3 text-right font-medium">零售期望利润 ({reportData.currencyUnit})</th>
                    <th className="py-2 px-3 text-right font-medium">供应期望利润 ({reportData.currencyUnit})</th>
                    <th className="py-2 px-3 text-right font-medium">系统总利润 ({reportData.currencyUnit})</th>
                    <th className="py-2 px-3 text-right font-medium">协调效率 η</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-num">
                  <tr>
                    <td className="py-2.5 px-3 font-sans text-slate-700">一体化集中基准 (Q*)</td>
                    <td className="py-2.5 px-3 text-right">{reportData.sim.centralizedQ.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right text-slate-400">-</td>
                    <td className="py-2.5 px-3 text-right text-slate-400">-</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{reportData.sim.centralizedProfit.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right">100.0%</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans text-slate-700">分散批发价基准 (w₀={reportData.econ.w0})</td>
                    <td className="py-2.5 px-3 text-right">{reportData.sim.wholesaleQ.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right">{reportData.sim.wholesaleRetailerProfit.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right">{reportData.sim.wholesaleSupplierProfit.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right">{reportData.sim.wholesaleTotalProfit.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right">
                      {((reportData.sim.wholesaleTotalProfit / reportData.sim.centralizedProfit) * 100).toFixed(1)}%
                    </td>
                  </tr>
                  <tr className="bg-teal-50/45 font-semibold text-slate-900">
                    <td className="py-2.5 px-3 font-sans text-teal-900">当前报告方案 ({reportData.meta.name})</td>
                    <td className="py-2.5 px-3 text-right">{reportData.sim.contractQ.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right text-teal-900">{reportData.sim.retailerProfit.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right">{reportData.sim.supplierProfit.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right text-teal-900">{reportData.sim.totalProfit.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right text-teal-800">
                      {(reportData.sim.coordinationEfficiency * 100).toFixed(1)}%
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-4">
              <span>
                零售商利润增量：
                <strong className="font-mono-num text-teal-800">
                  {reportData.sim.retailerGain >= 0 ? '+' : ''}
                  {reportData.sim.retailerGain.toFixed(1)} {reportData.currencyUnit}
                </strong>
              </span>
              <span>
                供应商利润增量：
                <strong className="font-mono-num text-teal-800">
                  {reportData.sim.supplierGain >= 0 ? '+' : ''}
                  {reportData.sim.supplierGain.toFixed(1)} {reportData.currencyUnit}
                </strong>
              </span>
              <span>
                帕累托判定：
                <strong className={reportData.sim.isParetoImproved ? 'text-teal-800' : 'text-amber-700'}>
                  {reportData.sim.isParetoImproved ? '已达成双赢帕累托改进' : '尚未实现双边严格改进'}
                </strong>
              </span>
            </div>
          </section>

          {/* Part 5: Monte Carlo Tail Risk & Stress Matrix */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              第五部分：万次蒙特卡洛尾部风险与极端情景压力测试
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                <div className="text-slate-500">零售利润均值 ± 标准差</div>
                <div className="font-mono-num font-semibold text-slate-900 mt-1">
                  {reportData.mc.retailerMean.toFixed(0)} ± {reportData.mc.retailerStd.toFixed(0)}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                <div className="text-slate-500">零售端 5% CVaR</div>
                <div className={`font-mono-num font-semibold mt-1 ${reportData.mc.retailerCVaR5 >= 0 ? 'text-teal-800' : 'text-rose-700'}`}>
                  {reportData.mc.retailerCVaR5.toFixed(0)} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                <div className="text-slate-500">供应端 5% CVaR</div>
                <div className={`font-mono-num font-semibold mt-1 ${reportData.mc.supplierCVaR5 >= 0 ? 'text-slate-900' : 'text-rose-700'}`}>
                  {reportData.mc.supplierCVaR5.toFixed(0)} {reportData.currencyUnit}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                <div className="text-slate-500">零售端盈利概率</div>
                <div className="font-mono-num font-semibold text-teal-800 mt-1">
                  {(reportData.mc.retailerWinProb * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2 px-3 text-left font-medium">极端需求情景</th>
                    <th className="py-2 px-3 text-right font-medium">冲击需求 ({reportData.unitLabel})</th>
                    <th className="py-2 px-3 text-right font-medium">零售净利 ({reportData.currencyUnit})</th>
                    <th className="py-2 px-3 text-right font-medium">较批发抗压差</th>
                    <th className="py-2 px-3 text-right font-medium">供应净利 ({reportData.currencyUnit})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-num">
                  {reportData.mc.stressScenarios.map((s) => {
                    const diff = s.retailerProfit - s.wholesaleRetailerProfit;
                    return (
                      <tr key={s.label}>
                        <td className="py-2 px-3 font-sans text-slate-800">{s.label}</td>
                        <td className="py-2 px-3 text-right">{Math.round(s.demandValue)}</td>
                        <td className="py-2 px-3 text-right">{s.retailerProfit.toFixed(0)}</td>
                        <td className={`py-2 px-3 text-right ${diff >= 0 ? 'text-teal-700' : 'text-amber-700'}`}>
                          {diff >= 0 ? '+' : ''}{diff.toFixed(0)}
                        </td>
                        <td className="py-2 px-3 text-right">{s.supplierProfit.toFixed(0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Part 6: Execution Cost & Risk Governance */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              第六部分：执行成本、道德风险与落地风控对策
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                <div className="text-slate-500">POS 数据审计成本</div>
                <div className="font-medium text-slate-900 mt-1">{reportData.meta.posAuditCost}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                <div className="text-slate-500">逆向物流处理成本</div>
                <div className="font-medium text-slate-900 mt-1">{reportData.meta.reverseLogisticsCost}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                <div className="text-slate-500">供应商垫资与产能压力</div>
                <div className="font-medium text-slate-900 mt-1">{reportData.meta.supplierCapitalPressure}</div>
              </div>
            </div>
            <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-4 text-xs space-y-1.5 text-slate-700">
              <div><strong>核心道德与激励风险：</strong>{reportData.risk.trap}</div>
              <div><strong>建议风控对策：</strong>{reportData.risk.control}</div>
            </div>
          </section>

          {/* Part 7: Executive Negotiation Takeaways */}
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              第七部分：商业谈判要点与建议结算条款摘要
            </h4>
            <p className="text-xs text-slate-700 leading-relaxed">
              <strong>核心协调机制：</strong>{reportData.caseInfo.mechanismHighlight} 建议在正式签约文本中明确按{' '}
              <span className="font-mono-num">
                {(reportData.sim.retailerShareOfTotal * 100).toFixed(1)}% : {((1 - reportData.sim.retailerShareOfTotal) * 100).toFixed(1)}%
              </span>{' '}
              的目标切分比锁定核心契约参数，并约定季度末对账周期与异常波动复议条款。
            </p>
          </section>
        </article>
      )}
    </section>
  );
}
