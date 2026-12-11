import { spawn } from 'child_process';
import {
  PythonRunResult,
  assertPythonCodeAllowed,
  buildPythonBootstrap,
  parsePythonResult,
} from './src/engine/pythonHarness.ts';

export type {
  PythonFigure,
  PythonPlotLine,
  PythonPlotSeries,
  PythonRunResult,
} from './src/engine/pythonHarness.ts';

export async function runPythonScript(code: string): Promise<PythonRunResult> {
  const start = Date.now();
  assertPythonCodeAllowed(code);

  const bootstrap = buildPythonBootstrap(code);

  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-c', bootstrap], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdoutRaw = '';
    let stderrRaw = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Python 脚本执行超时（> 6 秒）。'));
    }, 6000);

    child.stdout.on('data', (chunk) => {
      stdoutRaw += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderrRaw += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`无法启动 python3 运行时：${err.message}`));
    });

    child.on('close', (exitCode) => {
      clearTimeout(timer);
      const durationMs = Date.now() - start;
      const result = parsePythonResult(stdoutRaw, stderrRaw, durationMs, 'server');
      if (result.figures.length === 0 && !result.stdout && exitCode !== 0) {
        result.stderr = stderrRaw || `Python exited with code ${exitCode}`;
      }
      resolve(result);
    });
  });
}
