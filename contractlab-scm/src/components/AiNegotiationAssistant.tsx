import { useState } from 'react';
import {
  CONTRACT_META,
  ContractParams,
  ContractType,
  DemandConfig,
  MarketEconomics,
  SimulationResult,
} from '../engine/contractMath';
import { MonteCarloSummary } from '../engine/monteCarlo';
import {
  ApiKeys,
  DiagnosisPayload,
  EMPTY_API_KEYS,
  LLM_MODELS,
  ModelChoiceId,
  getModelOption,
  getProviderLabel,
  loadApiKeys,
  loadSelectedModel,
  requestDiagnosis,
  requestNegotiationChat,
  saveApiKeys,
  saveSelectedModel,
} from '../lib/llmSettings';
import {
  Bot,
  Check,
  Eye,
  EyeOff,
  Loader2,
  MessageSquare,
  Send,
  Settings,
  X,
} from 'lucide-react';

interface AiNegotiationAssistantProps {
  contractType: ContractType;
  econ: MarketEconomics;
  demand: DemandConfig;
  params: ContractParams;
  simResult: SimulationResult;
  mcSummary: MonteCarloSummary;
  caseTitle: string;
}

export function AiNegotiationAssistant({
  contractType,
  econ,
  demand,
  params,
  simResult,
  mcSummary,
  caseTitle,
}: AiNegotiationAssistantProps) {
  const [selectedModel, setSelectedModel] = useState<ModelChoiceId>(() => loadSelectedModel());
  const [draftModel, setDraftModel] = useState<ModelChoiceId>(selectedModel);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftKeys, setDraftKeys] = useState<ApiKeys>(EMPTY_API_KEYS);
  const [keyVisible, setKeyVisible] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [diagnosis, setDiagnosis] = useState<DiagnosisPayload | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'model'; text: string }>>([]);

  const activeModelMeta = getModelOption(selectedModel);
  const draftModelMeta = getModelOption(draftModel);

  const openSettings = () => {
    setDraftKeys(loadApiKeys());
    setDraftModel(selectedModel);
    setKeyVisible(false);
    setSettingsError('');
    setSettingsOpen(true);
  };

  const closeSettings = () => {
    setSettingsOpen(false);
    setSettingsError('');
  };

  const buildSnapshot = () => ({
    caseTitle,
    contractName: CONTRACT_META[contractType].name,
    contractType,
    economics: econ,
    demand: { type: demand.type, mean: demand.mean, std: demand.std },
    contractParameters: params,
    metrics: {
      centralizedQ: Number(simResult.centralizedQ.toFixed(1)),
      centralizedCF: Number(simResult.centralizedCF.toFixed(3)),
      centralizedProfit: Number(simResult.centralizedProfit.toFixed(1)),
      wholesaleQ: Number(simResult.wholesaleQ.toFixed(1)),
      wholesaleCF: Number(simResult.wholesaleCF.toFixed(3)),
      doubleMarginalizationLoss: Number(simResult.doubleMarginalizationLoss.toFixed(1)),
      contractQ: Number(simResult.contractQ.toFixed(1)),
      contractCF: Number(simResult.contractCF.toFixed(3)),
      retailerProfit: Number(simResult.retailerProfit.toFixed(1)),
      supplierProfit: Number(simResult.supplierProfit.toFixed(1)),
      coordinationEfficiencyPct: Number((simResult.coordinationEfficiency * 100).toFixed(2)),
      isParetoImproved: simResult.isParetoImproved,
      retailerSharePct: Number((simResult.retailerShareOfTotal * 100).toFixed(1)),
      retailerCVaR5: Number(mcSummary.retailerCVaR5.toFixed(1)),
    },
  });

  const resolveApiKey = (): string | null => {
    const key = loadApiKeys()[activeModelMeta.provider];
    if (!key) {
      setError(
        `未填写 ${getProviderLabel(
          activeModelMeta.provider
        )} API-Key，请先在「大模型设置」中完成配置。`
      );
      openSettings();
      return null;
    }
    return key;
  };

  const runDiagnosis = async () => {
    const apiKey = resolveApiKey();
    if (!apiKey) return;

    setLoading(true);
    setError('');
    try {
      const result = await requestDiagnosis(selectedModel, apiKey, buildSnapshot());
      setDiagnosis(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '网络请求异常');
    } finally {
      setLoading(false);
    }
  };

  const sendChat = async (preset?: string) => {
    const query = (preset ?? chatInput).trim();
    if (!query || chatLoading) return;
    const apiKey = resolveApiKey();
    if (!apiKey) return;

    if (!preset) setChatInput('');
    const nextHistory = [...messages, { role: 'user' as const, text: query }];
    setMessages(nextHistory);
    setChatLoading(true);
    setError('');

    try {
      const reply = await requestNegotiationChat(
        selectedModel,
        apiKey,
        buildSnapshot(),
        messages,
        query
      );
      setMessages([...nextHistory, { role: 'model', text: reply }]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '网络请求异常');
    } finally {
      setChatLoading(false);
    }
  };

  const handleConfirmModel = () => {
    if (!draftKeys[draftModelMeta.provider].trim()) {
      setSettingsError(
        `请输入 ${getProviderLabel(
          draftModelMeta.provider
        )} API-Key 后再确认。`
      );
      return;
    }

    saveApiKeys(draftKeys);
    saveSelectedModel(draftModel);
    setSelectedModel(draftModel);
    setError('');
    closeSettings();
  };

  return (
    <section id="ai-assistant" className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      {/* Header with Gear Model Settings Button on the Far Right */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="text-xs text-slate-500">
            模块 09 · AI 谈判诊断与参数调优助手 · 当前模型：{activeModelMeta.label}
          </div>
          <h3 className="text-xl font-semibold text-slate-900 font-serif-academic mt-0.5">
            智能临界分位数诊断与谈判策略建议
          </h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={runDiagnosis}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
            <span>{loading ? '正在诊断当前沙盘...' : '生成当前方案 AI 诊断'}</span>
          </button>

          <button
            type="button"
            onClick={openSettings}
            title="设置大模型"
            aria-label="设置大模型"
            className="p-2 border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
          {error}
        </div>
      )}

      {/* Structured Diagnosis Cards */}
      {diagnosis ? (
        <div className="space-y-4">
          <div className="bg-teal-50/60 border border-teal-200 rounded-lg p-4">
            <div className="text-xs text-teal-800 font-medium">核心诊断结论</div>
            <div className="text-base font-semibold text-slate-900 mt-1">{diagnosis.headline}</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-slate-900">临界分位数与订货量偏差</div>
              <p className="text-slate-600 leading-relaxed">{diagnosis.criticalFractileAnalysis}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-slate-900">利润切分与帕累托评估</div>
              <p className="text-slate-600 leading-relaxed">{diagnosis.profitSplitAssessment}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
              <div className="font-semibold text-slate-900">CVaR 风险与落地风控</div>
              <p className="text-slate-600 leading-relaxed">{diagnosis.riskAndExecutionWarning}</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-900">可执行参数调优建议</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {diagnosis.tuningRecommendations.map((rec, idx) => (
                <div key={idx} className="border border-slate-200 rounded-lg p-3.5 bg-white">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{rec.parameter}</span>
                    <span className="font-mono-num text-teal-800 font-medium">{rec.suggestedRange}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{rec.rationale}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-50/70 border border-slate-200/80 rounded-lg p-5 text-xs text-slate-600 leading-relaxed">
          点击「生成当前方案 AI 诊断」，系统将基于当前临界分位数（CF*={(simResult.centralizedCF * 100).toFixed(1)}%、CF={(simResult.contractCF * 100).toFixed(1)}%）、协调效率（{(simResult.coordinationEfficiency * 100).toFixed(1)}%）与 5% CVaR 风险敞口生成实战调优报告；也可点击右侧齿轮切换大模型并在下方对话框直接追问。
        </div>
      )}

      {/* Large Model Q&A Dialog Panel */}
      <div className="border border-slate-200 rounded-xl bg-slate-50/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <MessageSquare className="w-4 h-4 text-teal-700" />
            <span>大模型回答问题对话框（{activeModelMeta.id}）</span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {[
              '若零售商嫌风险太高，如何调整参数说服签约？',
              '本方案与收益共享契约在 POS 审计成本上如何取舍？',
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendChat(q)}
                className="text-[11px] text-teal-800 hover:underline cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 min-h-[140px] max-h-72 overflow-y-auto bg-white border border-slate-200 rounded-lg p-3.5">
          {messages.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              暂无对话记录。请在下方输入关于当前契约参数、谈判话术或风险分担的问题。
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`text-xs leading-relaxed p-3 rounded-lg ${
                  m.role === 'user'
                    ? 'bg-slate-100 text-slate-900 font-medium ml-8'
                    : 'bg-teal-50/60 border border-teal-200/70 text-slate-800 mr-8'
                }`}
              >
                <div className="text-[11px] text-slate-500 mb-1">
                  {m.role === 'user' ? '我的提问' : `${activeModelMeta.id} 回答`}
                </div>
                <div className="whitespace-pre-wrap">{m.text}</div>
              </div>
            ))
          )}
          {chatLoading && (
            <div className="text-xs text-slate-500 flex items-center gap-2 p-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
              <span>{activeModelMeta.id} 正在生成回复...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendChat();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="向大模型提问，例如：如何防范此方案下的道德风险或窜货？"
            className="flex-1 px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
          />
          <button
            type="submit"
            disabled={chatLoading || !chatInput.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>发送</span>
          </button>
        </form>
      </div>

      {/* Model Settings Modal: single-page API-Key + model selection */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]">
          <div className="w-full max-w-[700px] max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-slate-700" />
                <h4 className="text-xl font-semibold text-slate-900">
                  大模型设置（浏览器直连调用）
                </h4>
              </div>
              <button
                type="button"
                onClick={closeSettings}
                aria-label="关闭设置窗口"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-5">
              <div className="space-y-5">
                <div className="space-y-2.5">
                  <div className="text-[15px] font-semibold text-slate-900">
                    1. 手工输入 API-Key（必填，未配置前禁止调用）
                  </div>
                  <div className="relative">
                    <input
                      id="llm-api-key"
                      type={keyVisible ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      value={draftKeys[draftModelMeta.provider]}
                      onChange={(e) =>
                        setDraftKeys((prev) => ({
                          ...prev,
                          [draftModelMeta.provider]: e.target.value,
                        }))
                      }
                      placeholder={draftModelMeta.keyPlaceholder}
                      aria-label={draftModelMeta.keyPlaceholder}
                      className="w-full h-12 pl-4 pr-12 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                    />
                    <button
                      type="button"
                      onClick={() => setKeyVisible((prev) => !prev)}
                      aria-label={keyVisible ? '隐藏 API-Key' : '显示 API-Key'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                    >
                      {keyVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-[15px] font-semibold text-slate-900">2. 选择大模型</div>
                  <div className="space-y-3">
                    {LLM_MODELS.map((opt) => {
                      const active = draftModel === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setDraftModel(opt.id);
                            setSettingsError('');
                          }}
                          className={`w-full text-left px-4 py-3.5 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-teal-700 bg-teal-50/60'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-[15px] font-semibold text-slate-900">
                                {opt.label}
                              </div>
                              <div className="text-xs text-slate-500 mt-1 font-mono-num break-all">
                                {opt.id} · {opt.endpoint}
                              </div>
                            </div>
                            {active && (
                              <Check className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 text-xs leading-relaxed text-slate-500">
                  安全提示：API-Key 仅保存于当前浏览器会话（sessionStorage），由浏览器直接向所选模型官方接口发起 HTTPS 请求，不会经过或存储于第三方服务器。
                </div>

                {settingsError && (
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {settingsError}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100">
              <button
                type="button"
                onClick={closeSettings}
                className="inline-flex items-center justify-center h-11 px-5 text-sm font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmModel}
                className="inline-flex items-center gap-1.5 h-11 px-5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors cursor-pointer"
              >
                <span>3. 确认大模型</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
