import {
  PythonRunResult,
  assertPythonCodeAllowed,
  buildPythonBootstrap,
  parsePythonResult,
} from './pythonHarness';

const PYODIDE_VERSION = '0.27.7';
const PYODIDE_CDN_INDEX = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const PYODIDE_SCRIPT_FLAG = 'data-contractlab-pyodide';
const RUNTIME_LOAD_TIMEOUT_MS = 60000;

interface PyodideInstance {
  runPython: (code: string) => unknown;
  setStdout: (options: { batched: (text: string) => void }) => void;
  setStderr: (options: { batched: (text: string) => void }) => void;
  version?: string;
}

interface PyodideWindow extends Window {
  loadPyodide?: (options: { indexURL: string }) => Promise<PyodideInstance>;
  __CONTRACTLAB_PYODIDE_URL__?: string;
}

export class PythonRuntimeUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PythonRuntimeUnavailableError';
  }
}

let runtimePromise: Promise<PyodideInstance> | null = null;

function resolveIndexURL(): string {
  const win = window as PyodideWindow;
  const override = win.__CONTRACTLAB_PYODIDE_URL__ || import.meta.env.VITE_PYODIDE_INDEX_URL;
  if (typeof override === 'string' && override.trim()) {
    return override.trim().endsWith('/') ? override.trim() : `${override.trim()}/`;
  }
  return PYODIDE_CDN_INDEX;
}

function loadRuntimeScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[${PYODIDE_SCRIPT_FLAG}]`);
    if (existing) {
      if ((window as PyodideWindow).loadPyodide) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('运行时脚本加载失败')));
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.setAttribute(PYODIDE_SCRIPT_FLAG, 'true');
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('运行时脚本加载失败')));
    document.head.appendChild(script);
  });
}

function withTimeout<T>(task: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new PythonRuntimeUnavailableError(message)), ms);
    task.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function getPyodideRuntime(onStatus?: (text: string) => void): Promise<PyodideInstance> {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const indexURL = resolveIndexURL();
      onStatus?.('正在下载浏览器内 Python 运行时（首次运行约需数秒）…');
      try {
        await loadRuntimeScript(`${indexURL}pyodide.js`);
      } catch {
        throw new PythonRuntimeUnavailableError(
          '无法下载浏览器内 Python 运行时（当前网络无法访问 Pyodide CDN）。'
        );
      }
      const loader = (window as PyodideWindow).loadPyodide;
      if (typeof loader !== 'function') {
        throw new PythonRuntimeUnavailableError('浏览器内 Python 运行时初始化失败。');
      }
      onStatus?.('正在初始化 Python 数值计算内核…');
      return withTimeout(
        loader({ indexURL }),
        RUNTIME_LOAD_TIMEOUT_MS,
        '浏览器内 Python 运行时初始化超时，请检查网络后重试。'
      );
    })().catch((err: unknown) => {
      runtimePromise = null;
      throw err;
    });
  }
  return runtimePromise;
}

/**
 * 在浏览器内直接执行 Python 数值脚本（无需后端 /api/run-python 接口），
 * 适用于 GitHub Pages 等纯静态部署场景。
 */
export async function runPythonInBrowser(
  code: string,
  onStatus?: (text: string) => void
): Promise<PythonRunResult> {
  assertPythonCodeAllowed(code);

  const pyodide = await getPyodideRuntime(onStatus);
  onStatus?.('正在执行数值验证脚本…');

  let stdoutRaw = '';
  let stderrRaw = '';
  pyodide.setStdout({ batched: (text) => { stdoutRaw += `${text}\n`; } });
  pyodide.setStderr({ batched: (text) => { stderrRaw += `${text}\n`; } });

  const start = Date.now();
  try {
    pyodide.runPython(buildPythonBootstrap(code));
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    const traceback = raw.length > 4000 ? `${raw.slice(0, 4000)}\n...(输出已截断)` : raw;
    stderrRaw = stderrRaw ? `${stderrRaw}\n${traceback}` : traceback;
  }

  return parsePythonResult(stdoutRaw, stderrRaw, Date.now() - start, 'browser');
}
