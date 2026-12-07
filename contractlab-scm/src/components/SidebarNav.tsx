import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Code2,
  Compass,
  Download,
  FileText,
  Sigma,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';

export type ModuleId =
  | 'm01'
  | 'm02'
  | 'm03'
  | 'm04'
  | 'm05'
  | 'm06'
  | 'm07'
  | 'm08'
  | 'm09'
  | 'm10'
  | 'm11';

export interface ModuleItem {
  id: ModuleId;
  code: string;
  title: string;
  shortDesc: string;
  group: '建模与基准' | '沙盘与风险' | '条款与智能' | '导出与图谱';
  sectionDomId: string;
  icon: ComponentType<{ className?: string }>;
}

export const MODULE_ITEMS: ModuleItem[] = [
  {
    id: 'm01',
    code: '01',
    title: '契约代数与报童引擎',
    shortDesc: '临界分位数与双重边际损失',
    group: '建模与基准',
    sectionDomId: 'algebra-engine',
    icon: Sigma,
  },
  {
    id: 'm02',
    code: '02',
    title: '六大行业实战案例库',
    shortDesc: '服饰、电商、晶圆等基准场景',
    group: '建模与基准',
    sectionDomId: 'case-library',
    icon: Briefcase,
  },
  {
    id: 'm03',
    code: '03',
    title: '场景参数与需求拟合',
    shortDesc: '多分布与历史 CSV 经验分布',
    group: '建模与基准',
    sectionDomId: 'demand-workbench',
    icon: SlidersHorizontal,
  },
  {
    id: 'm04',
    code: '04',
    title: '帕累托博弈共赢沙盘',
    shortDesc: '双边滑块与 Win-Win 热力域',
    group: '沙盘与风险',
    sectionDomId: 'pareto-sandbox',
    icon: Compass,
  },
  {
    id: 'm05',
    code: '05',
    title: '蒙特卡洛风险压测',
    shortDesc: '万次抽样与 5% CVaR 抗压',
    group: '沙盘与风险',
    sectionDomId: 'monte-carlo',
    icon: Activity,
  },
  {
    id: 'm06',
    code: '06',
    title: '多契约协调效率矩阵',
    shortDesc: '六大机制同屏比测与审计成本',
    group: '沙盘与风险',
    sectionDomId: 'contract-matrix',
    icon: BarChart3,
  },
  {
    id: 'm07',
    code: '07',
    title: '商业条款 Term Sheet',
    shortDesc: '结算公式与考核风控草案',
    group: '条款与智能',
    sectionDomId: 'term-sheet',
    icon: FileText,
  },
  {
    id: 'm08',
    code: '08',
    title: 'Python 契约求解引擎',
    shortDesc: 'NumPy / SciPy 精确数值脚本',
    group: '条款与智能',
    sectionDomId: 'python-lab',
    icon: Code2,
  },
  {
    id: 'm09',
    code: '09',
    title: 'AI 谈判诊断与调优',
    shortDesc: '智能分位数诊断与话术顾问',
    group: '条款与智能',
    sectionDomId: 'ai-assistant',
    icon: Bot,
  },
  {
    id: 'm10',
    code: '10',
    title: '图表与报告导出中心',
    shortDesc: 'CSV 台账、Markdown 与 PDF',
    group: '导出与图谱',
    sectionDomId: 'export-center',
    icon: Download,
  },
  {
    id: 'm11',
    code: '11',
    title: '契约与博弈知识图谱',
    shortDesc: '四大理论切片与决策矩阵',
    group: '导出与图谱',
    sectionDomId: 'knowledge-module',
    icon: BookOpen,
  },
];

interface SidebarNavProps {
  activeModule: ModuleId;
  onSelectModule: (item: ModuleItem) => void;
  caseTitle: string;
  contractName: string;
  efficiencyPct: number;
  isParetoImproved: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const GROUPS: Array<ModuleItem['group']> = [
  '建模与基准',
  '沙盘与风险',
  '条款与智能',
  '导出与图谱',
];

export function SidebarNav({
  activeModule,
  onSelectModule,
  caseTitle,
  contractName,
  efficiencyPct,
  isParetoImproved,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 select-none">
      {/* Brand Wordmark */}
      <div className="px-5 h-14 flex items-center justify-between border-b border-slate-200 shrink-0">
        <div>
          <div className="text-base font-bold tracking-tight text-slate-900 font-serif-academic whitespace-nowrap">
            ContractLab SCM
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="关闭导航菜单"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Active Scenario Summary */}
      <div className="px-4 py-3.5 border-b border-slate-100 bg-slate-50/70 shrink-0 space-y-1">
        <div className="text-[11px] text-slate-500 truncate">{caseTitle}</div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900 truncate">{contractName}</span>
          <span className="font-mono-num font-semibold text-teal-800 shrink-0">
            η={efficiencyPct.toFixed(1)}%
          </span>
        </div>
        <div className="text-[11px] text-slate-600">
          {isParetoImproved ? '● 已落入帕累托共赢域' : '▲ 待调优至共赢区间'}
        </div>
      </div>

      {/* 11-Module Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4" aria-label="11个核心功能模块导航">
        {GROUPS.map((groupName) => {
          const items = MODULE_ITEMS.filter((m) => m.group === groupName);
          return (
            <div key={groupName} className="space-y-1">
              <div className="px-2.5 text-[11px] font-medium text-slate-400">
                {groupName}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectModule(item);
                        onCloseMobile();
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center gap-2.5 cursor-pointer border ${
                        active
                          ? 'bg-teal-50/80 text-teal-900 border-teal-200 font-medium'
                          : 'bg-transparent text-slate-700 border-transparent hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span
                        className={`font-mono-num text-[11px] w-5 shrink-0 ${
                          active ? 'text-teal-800 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {item.code}
                      </span>
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-teal-700' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs leading-tight truncate">{item.title}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Quiet Footer Info */}
      <div className="px-4 py-3 border-t border-slate-100 text-[11px] text-slate-400 shrink-0">
        共 11 个联动仿真与知识模块
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:block w-[268px] shrink-0 sticky top-0 h-screen no-print">
        {sidebarBody}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative w-[276px] max-w-[82vw] h-full z-10 shadow-xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
