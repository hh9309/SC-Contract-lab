import { useMemo, useState } from 'react';
import { CASE_STUDIES, CaseStudy } from './data/caseStudies';
import {
  CONTRACT_META,
  ContractParams,
  ContractType,
  DemandConfig,
  MarketEconomics,
  simulateContract,
} from './engine/contractMath';
import { runMonteCarloSimulation } from './engine/monteCarlo';
import { AlgebraEngine } from './components/AlgebraEngine';
import { CaseLibraryBar } from './components/CaseLibraryBar';
import { DemandWorkbench } from './components/DemandWorkbench';
import { ParetoSandbox } from './components/ParetoSandbox';
import { MonteCarloLab } from './components/MonteCarloLab';
import { ContractMatrix } from './components/ContractMatrix';
import { TermSheetGenerator } from './components/TermSheetGenerator';
import { PythonLab } from './components/PythonLab';
import { AiNegotiationAssistant } from './components/AiNegotiationAssistant';
import { ExportCenter } from './components/ExportCenter';
import { KnowledgeGraph } from './components/KnowledgeGraph';
import { MODULE_ITEMS, ModuleId, ModuleItem, SidebarNav } from './components/SidebarNav';
import { ChevronLeft, ChevronRight, Menu } from 'lucide-react';

type ViewMode = 'focused' | 'panorama';

export default function App() {
  const initialCase = CASE_STUDIES[0];

  const [activeModule, setActiveModule] = useState<ModuleId>('m04');
  const [viewMode, setViewMode] = useState<ViewMode>('focused');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [activeCaseId, setActiveCaseId] = useState<string>(initialCase.id);
  const [caseTitle, setCaseTitle] = useState<string>(initialCase.title);
  const [unitLabel, setUnitLabel] = useState<string>(initialCase.unitLabel);
  const [currencyUnit, setCurrencyUnit] = useState<string>(initialCase.currencyUnit);
  const [contractType, setContractType] = useState<ContractType>(initialCase.contractType);
  const [econ, setEcon] = useState<MarketEconomics>(initialCase.econ);
  const [demand, setDemand] = useState<DemandConfig>(initialCase.demand);
  const [params, setParams] = useState<ContractParams>(initialCase.params);
  const [targetSplit, setTargetSplit] = useState<number>(0.55);
  const [mcSeed, setMcSeed] = useState<number>(202612);

  const handleSelectCase = (cs: CaseStudy) => {
    setActiveCaseId(cs.id);
    setCaseTitle(cs.title);
    setUnitLabel(cs.unitLabel);
    setCurrencyUnit(cs.currencyUnit);
    setContractType(cs.contractType);
    setEcon({ ...cs.econ });
    setDemand({ ...cs.demand });
    setParams({ ...cs.params });
  };

  const simResult = useMemo(
    () => simulateContract(contractType, econ, demand, params),
    [contractType, econ, demand, params]
  );

  const mcSummary = useMemo(
    () => runMonteCarloSimulation(contractType, econ, demand, params, 10000, mcSeed),
    [contractType, econ, demand, params, mcSeed]
  );

  const activeMeta = CONTRACT_META[contractType];
  const currentModuleIndex = MODULE_ITEMS.findIndex((m) => m.id === activeModule);
  const currentModuleObj = MODULE_ITEMS[currentModuleIndex] || MODULE_ITEMS[0];

  const handleSelectModule = (item: ModuleItem) => {
    setActiveModule(item.id);
    if (viewMode === 'panorama') {
      setTimeout(() => {
        const el = document.getElementById(item.sectionDomId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 20);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const jumpToModuleId = (id: ModuleId) => {
    const found = MODULE_ITEMS.find((m) => m.id === id);
    if (found) handleSelectModule(found);
  };

  const renderModuleContent = (modId: ModuleId) => {
    switch (modId) {
      case 'm01':
        return (
          <AlgebraEngine
            contractType={contractType}
            econ={econ}
            params={params}
            simResult={simResult}
            unitLabel={unitLabel}
            currencyUnit={currencyUnit}
            onSelectContract={setContractType}
          />
        );
      case 'm02':
        return <CaseLibraryBar activeCaseId={activeCaseId} onSelectCase={handleSelectCase} />;
      case 'm03':
        return (
          <DemandWorkbench
            econ={econ}
            onChangeEcon={setEcon}
            demand={demand}
            onChangeDemand={setDemand}
            simResult={simResult}
            unitLabel={unitLabel}
            currencyUnit={currencyUnit}
          />
        );
      case 'm04':
        return (
          <ParetoSandbox
            contractType={contractType}
            onChangeContractType={setContractType}
            econ={econ}
            demand={demand}
            params={params}
            onChangeParams={setParams}
            simResult={simResult}
            targetSplit={targetSplit}
            onChangeTargetSplit={setTargetSplit}
            unitLabel={unitLabel}
            currencyUnit={currencyUnit}
          />
        );
      case 'm05':
        return (
          <MonteCarloLab
            mcSummary={mcSummary}
            onReseed={() => setMcSeed((s) => s + 17)}
            currencyUnit={currencyUnit}
            unitLabel={unitLabel}
          />
        );
      case 'm06':
        return (
          <ContractMatrix
            econ={econ}
            demand={demand}
            params={params}
            activeContract={contractType}
            targetSplit={targetSplit}
            onSelectAndApply={(ct, calibrated) => {
              setContractType(ct);
              setParams(calibrated);
            }}
            currencyUnit={currencyUnit}
            unitLabel={unitLabel}
          />
        );
      case 'm07':
        return (
          <TermSheetGenerator
            contractType={contractType}
            econ={econ}
            params={params}
            simResult={simResult}
            unitLabel={unitLabel}
            currencyUnit={currencyUnit}
            caseTitle={caseTitle}
          />
        );
      case 'm08':
        return (
          <PythonLab
            contractType={contractType}
            econ={econ}
            demand={demand}
            params={params}
          />
        );
      case 'm09':
        return (
          <AiNegotiationAssistant
            contractType={contractType}
            econ={econ}
            demand={demand}
            params={params}
            simResult={simResult}
            mcSummary={mcSummary}
            caseTitle={caseTitle}
          />
        );
      case 'm10':
        return (
          <ExportCenter
            activeCaseId={activeCaseId}
            caseTitle={caseTitle}
            contractType={contractType}
            econ={econ}
            demand={demand}
            params={params}
            simResult={simResult}
            mcSummary={mcSummary}
            unitLabel={unitLabel}
            currencyUnit={currencyUnit}
          />
        );
      case 'm11':
        return (
          <KnowledgeGraph
            simResult={simResult}
            activeContract={contractType}
            onSelectContract={(ct) => {
              setContractType(ct);
              jumpToModuleId('m04');
            }}
            currencyUnit={currencyUnit}
            unitLabel={unitLabel}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FA] text-slate-900 flex">
      {/* Persistent Left 11-Module Sidebar */}
      <SidebarNav
        activeModule={activeModule}
        onSelectModule={handleSelectModule}
        caseTitle={caseTitle}
        contractName={activeMeta.name}
        efficiencyPct={simResult.coordinationEfficiency * 100}
        isParetoImproved={simResult.isParetoImproved}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Right Workspace Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Workspace Header */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-5 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="打开 11 模块导航"
              className="lg:hidden p-1.5 -ml-1 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="hidden sm:inline text-slate-400">模块导航</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {viewMode === 'focused'
                  ? `${currentModuleObj.code}. ${currentModuleObj.title}`
                  : '全部 11 个模块全景平铺'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* View Mode Segmented Switch */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('focused')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'focused'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                单模块聚焦
              </button>
              <button
                type="button"
                onClick={() => setViewMode('panorama')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'panorama'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                全景平铺
              </button>
            </div>

            <button
              type="button"
              onClick={() => jumpToModuleId('m10')}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              导出报告
            </button>
          </div>
        </header>

        {/* Main Content Container */}
        <main className="flex-1 w-full max-w-[1180px] mx-auto px-5 sm:px-8 py-6 space-y-6">
          {/* Compact Persistent 4-Column Live KPI Strip */}
          <section className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
              <div className="text-[11px] text-slate-500">系统协调效率 η</div>
              <div className="font-mono-num text-xl font-semibold text-teal-800 mt-0.5">
                {(simResult.coordinationEfficiency * 100).toFixed(2)}%
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num truncate">
                总利 {simResult.totalProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} / 上限{' '}
                {simResult.centralizedProfit.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
              <div className="text-[11px] text-slate-500">诱导订货量 Q vs 最优 Q*</div>
              <div className="font-mono-num text-xl font-semibold text-slate-900 mt-0.5">
                {Math.round(simResult.contractQ).toLocaleString()} {unitLabel}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num truncate">
                Q*={Math.round(simResult.centralizedQ).toLocaleString()} · 批发基准 Qw=
                {Math.round(simResult.wholesaleQ).toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
              <div className="text-[11px] text-slate-500">供需利润切分 (零售 : 供应)</div>
              <div className="font-mono-num text-xl font-semibold text-slate-900 mt-0.5">
                {(simResult.retailerShareOfTotal * 100).toFixed(1)}% :{' '}
                {((1 - simResult.retailerShareOfTotal) * 100).toFixed(1)}%
              </div>
              <div className="text-[11px] mt-0.5 font-medium text-teal-800 truncate">
                {simResult.isParetoImproved
                  ? '● 已实现帕累托改进（双方共赢）'
                  : '▲ 当前未落入双赢区间（需调优）'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
              <div className="text-[11px] text-slate-500">零售端 5% CVaR 尾部风险</div>
              <div
                className={`font-mono-num text-xl font-semibold mt-0.5 ${
                  mcSummary.retailerCVaR5 >= 0 ? 'text-slate-900' : 'text-rose-700'
                }`}
              >
                {mcSummary.retailerCVaR5.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} {currencyUnit}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num truncate">
                盈利概率 {(mcSummary.retailerWinProb * 100).toFixed(1)}% · 万次抽样
              </div>
            </div>
          </section>

          {/* Module Canvas */}
          {viewMode === 'focused' ? (
            <div className="space-y-6">
              {renderModuleContent(activeModule)}

              {/* Sequential Previous / Next Module Switcher */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 no-print">
                {currentModuleIndex > 0 ? (
                  <button
                    type="button"
                    onClick={() => handleSelectModule(MODULE_ITEMS[currentModuleIndex - 1])}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>
                      上一模块：{MODULE_ITEMS[currentModuleIndex - 1].code}.{' '}
                      {MODULE_ITEMS[currentModuleIndex - 1].title}
                    </span>
                  </button>
                ) : (
                  <div />
                )}

                {currentModuleIndex < MODULE_ITEMS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => handleSelectModule(MODULE_ITEMS[currentModuleIndex + 1])}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span>
                      下一模块：{MODULE_ITEMS[currentModuleIndex + 1].code}.{' '}
                      {MODULE_ITEMS[currentModuleIndex + 1].title}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <div />
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-10">
              {MODULE_ITEMS.map((item) => (
                <div key={item.id}>{renderModuleContent(item.id)}</div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
