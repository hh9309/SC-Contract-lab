import { CASE_STUDIES, CaseStudy } from '../data/caseStudies';
import { CONTRACT_META } from '../engine/contractMath';
import { ArrowUpRight } from 'lucide-react';

interface CaseLibraryBarProps {
  activeCaseId: string;
  onSelectCase: (cs: CaseStudy) => void;
}

export function CaseLibraryBar({ activeCaseId, onSelectCase }: CaseLibraryBarProps) {
  return (
    <section id="case-library" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="text-xs text-slate-500">模块 02 · 六大供应链契约实战案例库</div>
          <h2 className="text-xl font-semibold text-slate-900 font-serif-academic mt-0.5">
            行业标杆场景一键载入
          </h2>
        </div>
        <div className="text-xs text-slate-500">
          点击任意行业案例，自动装载成本结构、需求分布及对应经典契约参数
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CASE_STUDIES.map((cs) => {
          const active = cs.id === activeCaseId;
          const meta = CONTRACT_META[cs.contractType];
          return (
            <button
              key={cs.id}
              type="button"
              onClick={() => onSelectCase(cs)}
              className={`group text-left p-5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                active
                  ? 'bg-white border-teal-700 shadow-xs'
                  : 'bg-white/80 border-slate-200 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{cs.industry}</span>
                  <span className="font-medium text-teal-800 whitespace-nowrap shrink-0">
                    {meta.name}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-1.5 flex items-center justify-between">
                  <span>{cs.title}</span>
                  <ArrowUpRight
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      active ? 'text-teal-700' : 'text-slate-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5'
                    }`}
                  />
                </h3>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed line-clamp-2">
                  {cs.summary}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-mono-num text-slate-600">
                <span>
                  p={cs.econ.p} / c={cs.econ.c} / v={cs.econ.v}
                </span>
                <span>
                  μ={cs.demand.mean} {cs.unitLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
