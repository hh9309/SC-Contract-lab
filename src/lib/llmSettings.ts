export type LlmProvider = 'gemini' | 'deepseek';

export const GEMINI_MODEL_ID = 'gemini-3-flash-preview';
export const DEEPSEEK_MODEL_ID = 'deepseek-v4-pro';

export type ModelChoiceId = typeof GEMINI_MODEL_ID | typeof DEEPSEEK_MODEL_ID;

export interface LlmModelOption {
  id: ModelChoiceId;
  provider: LlmProvider;
  label: string;
  endpoint: string;
  keyPlaceholder: string;
}

export const LLM_MODELS: LlmModelOption[] = [
  {
    id: GEMINI_MODEL_ID,
    provider: 'gemini',
    label: 'Gemini 3 Flash',
    endpoint: 'generativelanguage.googleapis.com/v1beta',
    keyPlaceholder: '输入 Google Gemini API-Key（AIza...）',
  },
  {
    id: DEEPSEEK_MODEL_ID,
    provider: 'deepseek',
    label: 'DeepSeek-V4-Pro',
    endpoint: 'api.deepseek.com/chat/completions',
    keyPlaceholder: '输入 DeepSeek API-Key（sk-...）',
  },
];

export type ApiKeys = Record<LlmProvider, string>;

export const EMPTY_API_KEYS: ApiKeys = { gemini: '', deepseek: '' };

const API_KEYS_STORAGE_KEY = 'contractlab.llm.apiKeys';
const MODEL_STORAGE_KEY = 'contractlab.llm.selectedModel';

export function getModelOption(id: ModelChoiceId): LlmModelOption {
  return LLM_MODELS.find((m) => m.id === id) || LLM_MODELS[0];
}

export function getProviderLabel(provider: LlmProvider): string {
  return provider === 'gemini' ? 'Gemini' : 'DeepSeek';
}

export function loadApiKeys(): ApiKeys {
  try {
    // 清理旧版本写入 localStorage 的密钥，统一改为会话级存储
    window.localStorage.removeItem(API_KEYS_STORAGE_KEY);
    const raw = window.sessionStorage.getItem(API_KEYS_STORAGE_KEY);
    if (!raw) return { ...EMPTY_API_KEYS };
    const parsed = JSON.parse(raw) as Partial<Record<LlmProvider, unknown>>;
    return {
      gemini: typeof parsed.gemini === 'string' ? parsed.gemini : '',
      deepseek: typeof parsed.deepseek === 'string' ? parsed.deepseek : '',
    };
  } catch {
    return { ...EMPTY_API_KEYS };
  }
}

export function saveApiKeys(keys: ApiKeys): void {
  try {
    window.sessionStorage.setItem(
      API_KEYS_STORAGE_KEY,
      JSON.stringify({ gemini: keys.gemini.trim(), deepseek: keys.deepseek.trim() })
    );
  } catch {
    /* sessionStorage 不可用时静默降级，本次会话内仍可直接使用 */
  }
}

export function loadSelectedModel(): ModelChoiceId {
  try {
    const stored = window.localStorage.getItem(MODEL_STORAGE_KEY);
    if (stored && LLM_MODELS.some((m) => m.id === stored)) {
      return stored as ModelChoiceId;
    }
  } catch {
    /* ignore */
  }
  return GEMINI_MODEL_ID;
}

export function saveSelectedModel(id: ModelChoiceId): void {
  try {
    window.localStorage.setItem(MODEL_STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
}

export interface DiagnosisPayload {
  headline: string;
  criticalFractileAnalysis: string;
  profitSplitAssessment: string;
  riskAndExecutionWarning: string;
  tuningRecommendations: Array<{
    parameter: string;
    suggestedRange: string;
    rationale: string;
  }>;
}

const DIAGNOSIS_SYSTEM_INSTRUCTION = `你是 ContractLab SCM 供应链契约设计与博弈论高级顾问。
你的任务是基于用户当前仿真的精确数学快照（包括零售价 p、生产成本 c、残值 v、缺货惩罚 g、需求分布、集中式最优订货量 Q*、临界分位数、契约参数、供需双方期望利润、5% CVaR 风险值及双重边际效应损失），用简洁、专业、可落地的中文简体提供谈判诊断与参数调优建议。
请严格基于输入数值进行分析，避免空泛套话。`;

const DIAGNOSIS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    headline: {
      type: 'STRING',
      description: '一句简明扼要的核心诊断结论（不超过35字）',
    },
    criticalFractileAnalysis: {
      type: 'STRING',
      description: '临界分位数与订货量偏差诊断（2-3句话，引用具体数值）',
    },
    profitSplitAssessment: {
      type: 'STRING',
      description: '双方利润切分与帕累托改进评估（2-3句话）',
    },
    riskAndExecutionWarning: {
      type: 'STRING',
      description: '5% CVaR 风险敞口与落地执行风控提示（道德风险、监督成本或窜货风险）',
    },
    tuningRecommendations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          parameter: { type: 'STRING', description: '参数名称，例如 批发价 w' },
          suggestedRange: { type: 'STRING', description: '建议区间或目标值' },
          rationale: { type: 'STRING', description: '调优依据' },
        },
        required: ['parameter', 'suggestedRange', 'rationale'],
      },
      description: '2-3条可执行的契约参数调优建议',
    },
  },
  required: [
    'headline',
    'criticalFractileAnalysis',
    'profitSplitAssessment',
    'riskAndExecutionWarning',
    'tuningRecommendations',
  ],
};

function buildChatSystemInstruction(snapshot: Record<string, unknown>): string {
  return `你是 ContractLab SCM 的供应链契约谈判顾问，精通报童模型、回购、收益共享、数量柔性、销售回扣与期权契约。
当前沙盘数学参数如下：\n${JSON.stringify(snapshot, null, 2)}\n
请用简体中文、逻辑清晰地回答用户的谈判策略或数学推导问题。回复控制在 250 字以内，优先给出定量计算与具体话术建议。`;
}

function buildDiagnosisPrompt(snapshot: Record<string, unknown>): string {
  return `当前仿真状态 JSON：\n${JSON.stringify(
    snapshot,
    null,
    2
  )}\n\n请诊断当前契约的临界分位数偏差、双重边际效应消除情况、供需双方利益切分与风险敞口，并给出具体的参数调优目标值。`;
}

export function requireApiKey(provider: LlmProvider): string {
  const key = loadApiKeys()[provider];
  if (!key) {
    throw new Error(`未填写 ${getProviderLabel(provider)} API-Key，请先在大模型设置中完成配置。`);
  }
  return key;
}

interface GeminiPart {
  text?: string;
}

interface GeminiCandidate {
  content?: { parts?: GeminiPart[] };
  finishReason?: string;
}

interface GeminiResponse {
  candidates?: GeminiCandidate[];
  error?: { message?: string };
}

async function callGemini(
  apiKey: string,
  modelId: string,
  body: Record<string, unknown>
): Promise<string> {
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    }
  );

  const data = (await resp.json().catch(() => ({}))) as GeminiResponse;

  if (!resp.ok) {
    throw new Error(`Gemini 接口错误 (${resp.status})：${data.error?.message || '未知错误'}`);
  }

  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    const reason = candidate?.finishReason ? `（finishReason: ${candidate.finishReason}）` : '';
    throw new Error(`Gemini 模型未返回有效内容${reason}，请稍后重试。`);
  }

  return text;
}

interface DeepSeekResponse {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
}

async function callDeepSeek(
  apiKey: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  jsonMode = false
): Promise<string> {
  const resp = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL_ID,
      messages,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as DeepSeekResponse;

  if (!resp.ok) {
    throw new Error(`DeepSeek 接口错误 (${resp.status})：${data.error?.message || '未知错误'}`);
  }

  return data.choices?.[0]?.message?.content?.trim() || '';
}

function parseDiagnosis(rawText: string): DiagnosisPayload {
  if (!rawText) {
    throw new Error('模型未返回有效内容，请稍后重试。');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('模型返回内容不是合法 JSON，请重试或更换模型。');
  }
  const payload = parsed as Partial<DiagnosisPayload>;
  if (
    typeof payload.headline !== 'string' ||
    !Array.isArray(payload.tuningRecommendations) ||
    typeof payload.criticalFractileAnalysis !== 'string' ||
    typeof payload.profitSplitAssessment !== 'string' ||
    typeof payload.riskAndExecutionWarning !== 'string'
  ) {
    throw new Error('模型返回的诊断结构不完整，请重试或更换模型。');
  }
  return payload as DiagnosisPayload;
}

export async function requestDiagnosis(
  modelId: ModelChoiceId,
  apiKey: string,
  snapshot: Record<string, unknown>
): Promise<DiagnosisPayload> {
  if (!apiKey) {
    throw new Error('未填写 API-Key，请先在大模型设置中完成配置。');
  }

  const prompt = buildDiagnosisPrompt(snapshot);

  if (modelId === DEEPSEEK_MODEL_ID) {
    const rawText = await callDeepSeek(
      apiKey,
      [
        { role: 'system', content: DIAGNOSIS_SYSTEM_INSTRUCTION },
        {
          role: 'user',
          content: `${prompt}\n\n严格返回以下 JSON 字段：headline, criticalFractileAnalysis, profitSplitAssessment, riskAndExecutionWarning, tuningRecommendations (数组，每项包含 parameter, suggestedRange, rationale)。`,
        },
      ],
      true
    );
    return parseDiagnosis(rawText);
  }

  const rawText = await callGemini(apiKey, modelId, {
    systemInstruction: { parts: [{ text: DIAGNOSIS_SYSTEM_INSTRUCTION }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: DIAGNOSIS_RESPONSE_SCHEMA,
    },
  });
  return parseDiagnosis(rawText);
}

export async function requestNegotiationChat(
  modelId: ModelChoiceId,
  apiKey: string,
  snapshot: Record<string, unknown>,
  history: Array<{ role: 'user' | 'model'; text: string }>,
  message: string
): Promise<string> {
  if (!apiKey) {
    throw new Error('未填写 API-Key，请先在大模型设置中完成配置。');
  }

  const systemInstruction = buildChatSystemInstruction(snapshot);

  if (modelId === DEEPSEEK_MODEL_ID) {
    const reply = await callDeepSeek(apiKey, [
      { role: 'system', content: systemInstruction },
      ...history.map((item) => ({
        role: (item.role === 'model' ? 'assistant' : 'user') as 'assistant' | 'user',
        content: item.text,
      })),
      { role: 'user', content: message },
    ]);
    return reply || '未生成有效回复。';
  }

  const reply = await callGemini(apiKey, modelId, {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [
      ...history.map((item) => ({
        role: item.role === 'model' ? 'model' : 'user',
        parts: [{ text: item.text }],
      })),
      { role: 'user', parts: [{ text: message }] },
    ],
  });
  return reply || '未生成有效回复。';
}
