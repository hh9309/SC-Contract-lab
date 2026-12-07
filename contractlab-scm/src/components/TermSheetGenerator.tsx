import { useMemo, useState } from 'react';
import {
  CONTRACT_META,
  ContractParams,
  ContractType,
  MarketEconomics,
  SimulationResult,
} from '../engine/contractMath';
import { Copy, Check, FileText } from 'lucide-react';

interface TermSheetGeneratorProps {
  contractType: ContractType;
  econ: MarketEconomics;
  params: ContractParams;
  simResult: SimulationResult;
  unitLabel: string;
  currencyUnit: string;
  caseTitle: string;
}

export function TermSheetGenerator({
  contractType,
  econ,
  params,
  simResult,
  unitLabel,
  currencyUnit,
  caseTitle,
}: TermSheetGeneratorProps) {
  const [supplierName, setSupplierName] = useState('华东智造供应链有限公司（甲方）');
  const [retailerName, setRetailerName] = useState('新锐全渠道零售集团（乙方）');
  const [periodText, setPeriodText] = useState('2027 Q1 — 销售季（90 天履约周期）');
  const [copied, setCopied] = useState(false);

  const meta = CONTRACT_META[contractType];

  const settlementClause = useMemo(() => {
    if (contractType === 'buyback') {
      return `乙方按批发价 w = ${params.w} ${currencyUnit}/${unitLabel} 向甲方采购约 ${Math.round(simResult.contractQ)} ${unitLabel}。销售季末未售出之完好余货，甲方承诺以回购价 b = ${params.b} ${currencyUnit}/${unitLabel} 全额回收（高于基准残值 v = ${econ.v} ${currencyUnit}），逆向物流运费由双方按 50%:50% 分摊。`;
    }
    if (contractType === 'revenue_sharing') {
      return `甲方以低批发价 w = ${params.w} ${currencyUnit}/${unitLabel} 向乙方供货（建议订货量 ${Math.round(simResult.contractQ)} ${unitLabel}）。乙方保留终端零售额的 φ = ${(params.phi * 100).toFixed(1)}%，并将每售出 1 ${unitLabel} 对应营收的 ${((1 - params.phi) * 100).toFixed(1)}%（即 ${((1 - params.phi) * econ.p).toFixed(2)} ${currencyUnit}）实时结算给甲方；余货由乙方就地按残值 v = ${econ.v} ${currencyUnit} 处理。`;
    }
    if (contractType === 'quantity_flexibility') {
      return `乙方期初提交基准预测订单 Q₀ = ${Math.round(simResult.contractQ)} ${unitLabel}，甲方预留上限产能 ${(1 + params.beta).toFixed(2)}·Q₀（约 ${Math.round((1 + params.beta) * simResult.contractQ)} ${unitLabel}）。乙方获知初期动销信号后，有权在 [-${(params.alpha * 100).toFixed(0)}%, +${(params.beta * 100).toFixed(0)}%] 区间内调整最终提货量，结算单价 w = ${params.w} ${currencyUnit}/${unitLabel}。`;
    }
    if (contractType === 'sales_rebate') {
      return `乙方按批发价 w = ${params.w} ${currencyUnit}/${unitLabel} 采购备货（建议订货量 ${Math.round(simResult.contractQ)} ${unitLabel}）。季度累计终端核销销量达到门槛阈值 T = ${Math.round(params.T)} ${unitLabel} 后，超出部分每 ${unitLabel} 由甲方给予渠道返利 r = ${params.r} ${currencyUnit}（以货款抵扣或季度返现形式兑现）。`;
    }
    if (contractType === 'option') {
      return `乙方期初向甲方支付单位期权预订费 o = ${params.o} ${currencyUnit}/${unitLabel}，锁定 M = ${Math.round(simResult.contractQ)} ${unitLabel} 产能上限；履约期内乙方根据真实需求按执行价 e = ${params.e} ${currencyUnit}/${unitLabel} 分批行权提货，未行权产能之期权费不予退还，以补偿甲方产能留存成本。`;
    }
    return `双方采用标准卖断式批发价契约，结算单价 w = ${params.w} ${currencyUnit}/${unitLabel}，建议采购量 ${Math.round(simResult.contractQ)} ${unitLabel}。所有库存滞销残值（v = ${econ.v} ${currencyUnit}）与缺货机会成本由乙方独立承担。`;
  }, [contractType, currencyUnit, econ.p, econ.v, params, simResult.contractQ, unitLabel]);

  const auditClause = useMemo(() => {
    if (contractType === 'revenue_sharing') {
      return '乙方须开放 POS / ERP 每日脱敏销售流水接口，每月 5 日完成对账审计；如发现线下现金隐瞒销量，甲方有权追溯违约金并恢复全额批发价。';
    }
    if (contractType === 'buyback') {
      return '季末回购数量不得超过总采购量的 35%，退回商品须保持原厂吊牌与包装完好；甲方保留 7 个工作日内的抽检核销权。';
    }
    if (contractType === 'sales_rebate') {
      return '返利核算严格以终端消费者扫码激活/开票记录为准，禁止跨区域低价倾销窜货；一经核实跨区窜货，取消当季全部返利资格。';
    }
    if (contractType === 'quantity_flexibility' || contractType === 'option') {
      return '乙方须在约定锁定窗口前提交不可撤销的最终行权/提货指令；若市场实际需求超出上限，甲方优先保障加急排产但不承担违约惩罚。';
    }
    return '双方按出库验收单据对账结算，账期 30 天，无额外终端 POS 数据审计义务。';
  }, [contractType]);

  const fullMarkdown = `# 供应链商业合作条款备忘录 (Term Sheet)

- **关联业务场景**：${caseTitle}
- **契约机制类型**：${meta.name} (${meta.englishName})
- **供方主体**：${supplierName}
- **需方主体**：${retailerName}
- **适用周期**：${periodText}

## 一、基准经济假设与协调指标
- 终端零售参考价 $p = ${econ.p}\\text{ ${currencyUnit}}$，生产成本 $c = ${econ.c}\\text{ ${currencyUnit}}$，残值 $v = ${econ.v}\\text{ ${currencyUnit}}$
- 系统一体化理论最优订货量 $Q^* = ${Math.round(simResult.centralizedQ)}\\text{ ${unitLabel}}$，当前契约诱导订货量 $Q = ${Math.round(simResult.contractQ)}\\text{ ${unitLabel}}$
- 供应链协调效率 $\\eta = ${(simResult.coordinationEfficiency * 100).toFixed(2)}\\%$
- 预期利润切分：零售商 ${(simResult.retailerShareOfTotal * 100).toFixed(1)}%（${simResult.retailerProfit.toFixed(0)} ${currencyUnit}） / 供应商 ${((1 - simResult.retailerShareOfTotal) * 100).toFixed(1)}%（${simResult.supplierProfit.toFixed(0)} ${currencyUnit}）

## 二、核心定价与结算公式
${settlementClause}

## 三、履约风控与审计考核细则
${auditClause}
`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fullMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section id="term-sheet" className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="text-xs text-slate-500">模块 07 · 商业条款备忘录 (Term Sheet) 生成器</div>
          <h3 className="text-xl font-semibold text-slate-900 font-serif-academic mt-0.5">
            结构化商业谈判草案
          </h3>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? '已复制 Markdown 草案' : '复制条款备忘录'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs text-slate-500 mb-1">供应商主体</label>
          <input
            type="text"
            value={supplierName}
            onChange={(e) => setSupplierName(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">零售商 / 渠道方主体</label>
          <input
            type="text"
            value={retailerName}
            onChange={(e) => setRetailerName(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">契约适用履约周期</label>
          <input
            type="text"
            value={periodText}
            onChange={(e) => setPeriodText(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
          />
        </div>
      </div>

      <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-5 space-y-4 text-sm text-slate-700">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <FileText className="w-4 h-4 text-teal-700" />
            <span>{meta.name} · 谈判条款要点预览</span>
          </div>
          <div className="text-xs font-mono-num text-teal-800">
            利润切分比 {(simResult.retailerShareOfTotal * 100).toFixed(1)}% : {((1 - simResult.retailerShareOfTotal) * 100).toFixed(1)}% · 协调效率 {(simResult.coordinationEfficiency * 100).toFixed(1)}%
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-900">1. 核心定价与对账结算机制</div>
          <p className="text-xs leading-relaxed text-slate-700">{settlementClause}</p>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-semibold text-slate-900">2. 风险分担边界与考核审计细则</div>
          <p className="text-xs leading-relaxed text-slate-700">{auditClause}</p>
        </div>
      </div>
    </section>
  );
}
