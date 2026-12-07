import { spawn } from 'child_process';

export interface PythonPlotSeries {
  kind: 'line' | 'hist';
  x: number[];
  y: number[];
  bins?: Array<{ x0: number; x1: number; count: number }>;
  label?: string;
  color?: string;
  linestyle?: string;
}

export interface PythonPlotLine {
  axis: 'x' | 'y';
  value: number;
  label?: string;
  color?: string;
  linestyle?: string;
}

export interface PythonFigure {
  title: string;
  xlabel: string;
  ylabel: string;
  series: PythonPlotSeries[];
  refLines: PythonPlotLine[];
}

export interface PythonRunResult {
  stdout: string;
  stderr: string;
  figures: PythonFigure[];
  imageBase64?: string;
  durationMs: number;
}

const FORBIDDEN_PATTERNS = [
  /\bsubprocess\b/,
  /\bos\.system\b/,
  /\bos\.popen\b/,
  /\bshutil\b/,
  /\bsocket\b/,
  /\burllib\b/,
  /\brequests\b/,
  /\b__import__\b/,
  /\beval\s*\(/,
  /\bexec\s*\(/,
  /\bopen\s*\(/,
];

const PYTHON_HARNESS = `
import sys, io, json, math, random, types, time

_CAP_FIGURES = []
_CUR_FIG = None
_CAP_IMAGE_B64 = None

def _ensure_fig():
    global _CUR_FIG
    if _CUR_FIG is None:
        _CUR_FIG = {"title": "", "xlabel": "", "ylabel": "", "series": [], "refLines": []}
    return _CUR_FIG

_HAS_REAL_NUMPY = False
try:
    import numpy as _real_np
    import scipy as _real_sp
    import matplotlib as _real_mpl
    _real_mpl.use("Agg")
    import matplotlib.pyplot as _real_plt
    _HAS_REAL_NUMPY = True
except Exception:
    _HAS_REAL_NUMPY = False

if not _HAS_REAL_NUMPY:
    # Pure-Python Scientific Shim for NumPy / SciPy / Matplotlib
    class _Vec(list):
        def _binop(self, other, fn):
            if isinstance(other, (list, tuple)):
                return _Vec([fn(a, b) for a, b in zip(self, other)])
            return _Vec([fn(a, other) for a in self])
        def _rbinop(self, other, fn):
            if isinstance(other, (list, tuple)):
                return _Vec([fn(b, a) for a, b in zip(self, other)])
            return _Vec([fn(other, a) for a in self])
        def __add__(self, o): return self._binop(o, lambda a, b: a + b)
        def __radd__(self, o): return self._rbinop(o, lambda a, b: a + b)
        def __sub__(self, o): return self._binop(o, lambda a, b: a - b)
        def __rsub__(self, o): return self._rbinop(o, lambda a, b: a - b)
        def __mul__(self, o): return self._binop(o, lambda a, b: a * b)
        def __rmul__(self, o): return self._rbinop(o, lambda a, b: a * b)
        def __truediv__(self, o): return self._binop(o, lambda a, b: a / b)
        def __rtruediv__(self, o): return self._rbinop(o, lambda a, b: a / b)
        def __neg__(self): return _Vec([-a for a in self])
        def tolist(self): return list(self)

    np_mod = types.ModuleType("numpy")
    np_mod.ndarray = _Vec
    np_mod.array = lambda x: _Vec(x)
    np_mod.linspace = lambda a, b, n=50: _Vec([a + (b - a) * i / max(1, int(n) - 1) for i in range(int(n))])
    def _vec_fn(fn):
        def _wrapped(x):
            if isinstance(x, (list, tuple)):
                return _Vec([fn(v) for v in x])
            return fn(x)
        return _wrapped
    np_mod.sqrt = _vec_fn(math.sqrt)
    np_mod.log = _vec_fn(math.log)
    np_mod.exp = _vec_fn(math.exp)
    np_mod.mean = lambda x: sum(x) / max(1, len(x))
    np_mod.std = lambda x: math.sqrt(sum((v - (sum(x)/max(1,len(x))))**2 for v in x) / max(1, len(x)))
    np_mod.sort = lambda x: _Vec(sorted(x))
    def _minmax(a, b, is_min=True):
        fn = min if is_min else max
        if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
            return _Vec([fn(x, y) for x, y in zip(a, b)])
        if isinstance(a, (list, tuple)):
            return _Vec([fn(x, b) for x in a])
        if isinstance(b, (list, tuple)):
            return _Vec([fn(a, y) for y in b])
        return fn(a, b)
    np_mod.minimum = lambda a, b: _minmax(a, b, True)
    np_mod.maximum = lambda a, b: _minmax(a, b, False)

    class _RNG:
        def __init__(self, seed=None):
            self._r = random.Random(seed)
        def uniform(self, a=0.0, b=1.0, size=None):
            if size is None: return self._r.uniform(a, b)
            return _Vec([self._r.uniform(a, b) for _ in range(int(size))])
        def normal(self, loc=0.0, scale=1.0, size=None):
            if size is None: return self._r.gauss(loc, scale)
            return _Vec([self._r.gauss(loc, scale) for _ in range(int(size))])

    rand_mod = types.ModuleType("numpy.random")
    rand_mod.default_rng = lambda seed=None: _RNG(seed)
    np_mod.random = rand_mod

    def _std_norm_cdf(z):
        return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))

    def _std_norm_ppf(p):
        p = min(max(p, 1e-6), 1.0 - 1e-6)
        lo, hi = -8.0, 8.0
        for _ in range(50):
            mid = 0.5 * (lo + hi)
            if _std_norm_cdf(mid) < p:
                lo = mid
            else:
                hi = mid
        return 0.5 * (lo + hi)

    class _NormDist:
        def __init__(self, loc=0.0, scale=1.0):
            self.loc, self.scale = float(loc), float(scale)
        def mean(self): return self.loc
        def cdf(self, x): return _std_norm_cdf((x - self.loc) / self.scale)
        def ppf(self, q): return self.loc + self.scale * _std_norm_ppf(q)
        def rvs(self, size=1, random_state=None):
            r = random_state._r if hasattr(random_state, "_r") else random.Random(202612)
            return _Vec([r.gauss(self.loc, self.scale) for _ in range(int(size))])

    class _UniformDist:
        def __init__(self, loc=0.0, scale=1.0):
            self.loc, self.scale = float(loc), float(scale)
        def mean(self): return self.loc + 0.5 * self.scale
        def cdf(self, x):
            if x <= self.loc: return 0.0
            if x >= self.loc + self.scale: return 1.0
            return (x - self.loc) / self.scale
        def ppf(self, q): return self.loc + min(max(q, 0.0), 1.0) * self.scale
        def rvs(self, size=1, random_state=None):
            r = random_state._r if hasattr(random_state, "_r") else random.Random(202612)
            return _Vec([self.loc + r.random() * self.scale for _ in range(int(size))])

    class _LognormDist:
        def __init__(self, s=1.0, scale=1.0):
            self.s = float(s)
            self.mu = math.log(float(scale))
        def mean(self): return math.exp(self.mu + 0.5 * self.s * self.s)
        def cdf(self, x):
            if x <= 0: return 0.0
            return _std_norm_cdf((math.log(x) - self.mu) / self.s)
        def ppf(self, q): return math.exp(self.mu + self.s * _std_norm_ppf(q))
        def rvs(self, size=1, random_state=None):
            r = random_state._r if hasattr(random_state, "_r") else random.Random(202612)
            return _Vec([math.exp(self.mu + self.s * r.gauss(0.0, 1.0)) for _ in range(int(size))])

    stats_mod = types.ModuleType("scipy.stats")
    stats_mod.norm = lambda loc=0.0, scale=1.0: _NormDist(loc, scale)
    stats_mod.uniform = lambda loc=0.0, scale=1.0: _UniformDist(loc, scale)
    stats_mod.lognorm = lambda s=1.0, scale=1.0: _LognormDist(s, scale)

    def _quad(func, a, b, limit=100):
        n = 120
        if b <= a:
            return (0.0, 0.0)
        h = (b - a) / n
        total = func(a) + func(b)
        for i in range(1, n):
            total += (2.0 if i % 2 == 0 else 4.0) * func(a + i * h)
        return (total * h / 3.0, 1e-6)

    integrate_mod = types.ModuleType("scipy.integrate")
    integrate_mod.quad = _quad

    class _OptRes:
        def __init__(self, x, fun):
            self.x = x
            self.fun = fun

    def _minimize_scalar(func, bounds=(0.0, 1.0), method="bounded"):
        lo, hi = float(bounds[0]), float(bounds[1])
        # Coarse grid + golden section refinement
        grid_n = 48
        best_x, best_f = lo, func(lo)
        for i in range(1, grid_n + 1):
            x = lo + (hi - lo) * i / grid_n
            fx = func(x)
            if fx < best_f:
                best_f, best_x = fx, x
        step = (hi - lo) / grid_n
        a, b = max(lo, best_x - step), min(hi, best_x + step)
        gr = (math.sqrt(5.0) - 1.0) / 2.0
        c_pt = b - gr * (b - a)
        d_pt = a + gr * (b - a)
        fc, fd = func(c_pt), func(d_pt)
        for _ in range(28):
            if fc < fd:
                b = d_pt
                d_pt, fd = c_pt, fc
                c_pt = b - gr * (b - a)
                fc = func(c_pt)
            else:
                a = c_pt
                c_pt, fc = d_pt, fd
                d_pt = a + gr * (b - a)
                fd = func(d_pt)
        xm = 0.5 * (a + b)
        return _OptRes(xm, func(xm))

    opt_mod = types.ModuleType("scipy.optimize")
    opt_mod.minimize_scalar = _minimize_scalar

    scipy_mod = types.ModuleType("scipy")
    scipy_mod.stats = stats_mod
    scipy_mod.integrate = integrate_mod
    scipy_mod.optimize = opt_mod

    plt_mod = types.ModuleType("matplotlib.pyplot")
    def _plt_figure(*args, **kwargs):
        global _CUR_FIG
        _CUR_FIG = {"title": "", "xlabel": "", "ylabel": "", "series": [], "refLines": []}
    def _plt_plot(x, y, label=None, color=None, linestyle="-", linewidth=2.0, **kwargs):
        fig = _ensure_fig()
        fig["series"].append({
            "kind": "line",
            "x": [float(v) for v in x],
            "y": [float(v) for v in y],
            "label": str(label) if label is not None else "",
            "color": str(color) if color else "#0F766E",
            "linestyle": str(linestyle)
        })
    def _plt_hist(vals, bins=20, color=None, alpha=0.75, label=None, **kwargs):
        fig = _ensure_fig()
        arr = [float(v) for v in vals]
        mn, mx = min(arr), max(arr)
        if mx <= mn: mx = mn + 1.0
        n_bins = int(bins)
        w = (mx - mn) / n_bins
        counts = [0] * n_bins
        for v in arr:
            idx = min(n_bins - 1, max(0, int((v - mn) / w)))
            counts[idx] += 1
        b_list = [{"x0": mn + i * w, "x1": mn + (i + 1) * w, "count": counts[i]} for i in range(n_bins)]
        fig["series"].append({
            "kind": "hist",
            "x": [],
            "y": [],
            "bins": b_list,
            "label": str(label) if label is not None else "Histogram",
            "color": str(color) if color else "#0F766E"
        })
    def _plt_axvline(x, color="#64748B", linestyle="--", label=None, **kwargs):
        fig = _ensure_fig()
        fig["refLines"].append({
            "axis": "x", "value": float(x), "color": str(color), "linestyle": str(linestyle),
            "label": str(label) if label else ""
        })
    def _plt_axhline(y, color="#64748B", linestyle="--", label=None, **kwargs):
        fig = _ensure_fig()
        fig["refLines"].append({
            "axis": "y", "value": float(y), "color": str(color), "linestyle": str(linestyle),
            "label": str(label) if label else ""
        })
    def _plt_show():
        global _CUR_FIG
        if _CUR_FIG is not None:
            _CAP_FIGURES.append(_CUR_FIG)
            _CUR_FIG = None

    plt_mod.figure = _plt_figure
    plt_mod.plot = _plt_plot
    plt_mod.hist = _plt_hist
    plt_mod.axvline = _plt_axvline
    plt_mod.axhline = _plt_axhline
    plt_mod.title = lambda s: _ensure_fig().__setitem__("title", str(s))
    plt_mod.xlabel = lambda s: _ensure_fig().__setitem__("xlabel", str(s))
    plt_mod.ylabel = lambda s: _ensure_fig().__setitem__("ylabel", str(s))
    plt_mod.legend = lambda *a, **k: None
    plt_mod.grid = lambda *a, **k: None
    plt_mod.tight_layout = lambda *a, **k: None
    plt_mod.show = _plt_show

    mpl_mod = types.ModuleType("matplotlib")
    mpl_mod.pyplot = plt_mod

    sys.modules["numpy"] = np_mod
    sys.modules["numpy.random"] = rand_mod
    sys.modules["scipy"] = scipy_mod
    sys.modules["scipy.stats"] = stats_mod
    sys.modules["scipy.integrate"] = integrate_mod
    sys.modules["scipy.optimize"] = opt_mod
    sys.modules["matplotlib"] = mpl_mod
    sys.modules["matplotlib.pyplot"] = plt_mod
else:
    import base64 as _b64
    def _hook_show(*args, **kwargs):
        global _CAP_IMAGE_B64
        buf = io.BytesIO()
        _real_plt.savefig(buf, format="png", dpi=140, bbox_inches="tight")
        _CAP_IMAGE_B64 = _b64.b64encode(buf.getvalue()).decode("ascii")
        _real_plt.close("all")
    _real_plt.show = _hook_show

_stdout_buf = io.StringIO()
_orig_stdout = sys.stdout
sys.stdout = _stdout_buf

try:
    exec(compile(_USER_CODE, "<contractlab_user_script>", "exec"), {"__name__": "__main__"})
finally:
    sys.stdout = _orig_stdout

if _CUR_FIG is not None:
    _CAP_FIGURES.append(_CUR_FIG)

_PAYLOAD = {
    "stdout": _stdout_buf.getvalue(),
    "figures": _CAP_FIGURES,
    "imageBase64": _CAP_IMAGE_B64,
}
print("__CONTRACTLAB_RESULT__:" + json.dumps(_PAYLOAD))
`;

export async function runPythonScript(code: string): Promise<PythonRunResult> {
  const start = Date.now();
  if (!code || code.length > 20000) {
    throw new Error('代码长度超出安全限制（最大 20,000 字符）。');
  }
  for (const pat of FORBIDDEN_PATTERNS) {
    if (pat.test(code)) {
      throw new Error('检测到受限系统调用，沙箱仅允许数值计算与绘图库运行。');
    }
  }

  const bootstrap = `_USER_CODE = ${JSON.stringify(code)}\n${PYTHON_HARNESS}`;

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
      const marker = '__CONTRACTLAB_RESULT__:';
      const idx = stdoutRaw.lastIndexOf(marker);
      if (idx !== -1) {
        try {
          const jsonStr = stdoutRaw.slice(idx + marker.length).trim();
          const parsed = JSON.parse(jsonStr) as {
            stdout: string;
            figures: PythonFigure[];
            imageBase64?: string | null;
          };
          resolve({
            stdout: parsed.stdout || '',
            stderr: stderrRaw,
            figures: parsed.figures || [],
            imageBase64: parsed.imageBase64 || undefined,
            durationMs,
          });
          return;
        } catch {
          // fallback below
        }
      }
      if (exitCode !== 0) {
        resolve({
          stdout: stdoutRaw,
          stderr: stderrRaw || `Python exited with code ${exitCode}`,
          figures: [],
          durationMs,
        });
        return;
      }
      resolve({
        stdout: stdoutRaw,
        stderr: stderrRaw,
        figures: [],
        durationMs,
      });
    });
  });
}
