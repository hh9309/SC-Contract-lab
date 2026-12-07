import { ContractParams, ContractType, DemandConfig, MarketEconomics } from './contractMath';

export type PythonMode = 'exact' | 'sweep' | 'risk_averse';

export function generatePythonScript(
  mode: PythonMode,
  contractType: ContractType,
  econ: MarketEconomics,
  demand: DemandConfig,
  params: ContractParams
): string {
  const distSnippet =
    demand.type === 'uniform'
      ? `a, b = ${Math.round(demand.min ?? Math.max(0, demand.mean - Math.sqrt(3) * demand.std))}, ${Math.round(demand.max ?? demand.mean + Math.sqrt(3) * demand.std)}
dist = stats.uniform(loc=a, scale=b - a)`
      : demand.type === 'lognormal'
      ? `sigma_ln = np.sqrt(np.log(1 + (${demand.std.toFixed(2)} / ${demand.mean.toFixed(2)}) ** 2))
mu_ln = np.log(${demand.mean.toFixed(2)}) - 0.5 * sigma_ln ** 2
dist = stats.lognorm(s=sigma_ln, scale=np.exp(mu_ln))`
      : `dist = stats.norm(loc=${demand.mean.toFixed(2)}, scale=${demand.std.toFixed(2)})`;

  const header = `"""
ContractLab SCM - Python Numerical Solver & Game Simulation
Contract: ${contractType} | Distribution: ${demand.type}
Runnable both inside ContractLab SCM and externally (NumPy + SciPy + Matplotlib)
"""
import numpy as np
from scipy import stats, integrate, optimize
import matplotlib.pyplot as plt

# 1. Market Economics & Demand Distribution
p = ${econ.p}       # Retail Price
c = ${econ.c}       # Production Cost
v = ${econ.v}       # Salvage Value
g = ${econ.g}       # Shortage Penalty
w0 = ${econ.w0}     # Wholesale Baseline

${distSnippet}

def expected_sales(Q):
    if Q <= 0:
        return 0.0
    val, _ = integrate.quad(lambda x: 1.0 - dist.cdf(x), 0.0, float(Q), limit=100)
    return float(val)

mean_D = float(dist.mean())
cf_star = (p - c + g) / (p - v + g)
Q_star = float(dist.ppf(cf_star))
Pi_star = (p - v + g) * expected_sales(Q_star) - (c - v) * Q_star - g * mean_D
`;

  if (mode === 'exact') {
    return (
      header +
      `
# 2. Contract Parameters & Best-Response Solver
params = {
    "w": ${params.w},
    "b": ${params.b},
    "phi": ${params.phi},
    "alpha": ${params.alpha},
    "beta": ${params.beta},
    "T": ${params.T},
    "r": ${params.r},
    "o": ${params.o},
    "e": ${params.e},
}

def eval_contract(Q, ctype="${contractType}"):
    S = expected_sales(Q)
    if ctype == "wholesale":
        pi_r = (p - v + g) * S - (params["w"] - v) * Q - g * mean_D
        pi_s = (params["w"] - c) * Q
    elif ctype == "buyback":
        pi_r = (p - params["b"] + g) * S - (params["w"] - params["b"]) * Q - g * mean_D
        pi_s = (params["w"] - c) * Q - (params["b"] - v) * (Q - S)
    elif ctype == "revenue_sharing":
        pi_r = (params["phi"] * p - v + g) * S - (params["w"] - v) * Q - g * mean_D
        pi_s = (1.0 - params["phi"]) * p * S + (params["w"] - c) * Q
    elif ctype == "option":
        pi_r = (p - params["e"] + g) * S - params["o"] * Q - g * mean_D
        pi_s = (params["e"] - v) * S + (params["o"] - c + v) * Q
    elif ctype == "sales_rebate":
        above_T = integrate.quad(lambda x: 1.0 - dist.cdf(x), params["T"], float(Q))[0] if Q > params["T"] else 0.0
        pi_r = (p - v + g) * S + params["r"] * above_T - (params["w"] - v) * Q - g * mean_D
        pi_s = (params["w"] - c) * Q - params["r"] * above_T
    else:  # quantity_flexibility
        L, U = (1.0 - params["alpha"]) * Q, (1.0 + params["beta"]) * Q
        e_clip = L + integrate.quad(lambda x: 1.0 - dist.cdf(x), L, U)[0]
        S_U, S_L = expected_sales(U), expected_sales(L)
        pi_r = p * S_U + v * (L - S_L) - params["w"] * e_clip - g * (mean_D - S_U)
        pi_s = params["w"] * e_clip + v * (U - e_clip) - c * U
    return float(pi_r), float(pi_s)

res = optimize.minimize_scalar(lambda q: -eval_contract(q)[0], bounds=(1.0, Q_star * 2.2), method="bounded")
Q_opt = float(res.x)
pi_r, pi_s = eval_contract(Q_opt)
eta = (pi_r + pi_s) / Pi_star * 100.0

print("=== Contract Exact Equilibrium Summary ===")
print(f"{'Metric':<26} | {'Value':>14}")
print("-" * 43)
print(f"{'Centralized Optimal Q*':<26} | {Q_star:>14.2f}")
print(f"{'Centralized Profit Pi*':<26} | {Pi_star:>14,.2f}")
print(f"{'Contract Best-Response Q':<26} | {Q_opt:>14.2f}")
print(f"{'Retailer Expected Profit':<26} | {pi_r:>14,.2f}")
print(f"{'Supplier Expected Profit':<26} | {pi_s:>14,.2f}")
print(f"{'Coordination Efficiency %':<26} | {eta:>13.2f}%")

# 3. English-Labeled Profit Response Plot
q_grid = np.linspace(max(10.0, Q_star * 0.45), Q_star * 1.45, 36)
r_vals, s_vals, tot_vals = [], [], []
for qv in q_grid:
    pr, ps = eval_contract(float(qv))
    r_vals.append(pr)
    s_vals.append(ps)
    tot_vals.append(pr + ps)

plt.figure(figsize=(8, 4.5))
plt.plot(q_grid, tot_vals, label="Channel Total Profit", color="#0F172A", linewidth=2.2)
plt.plot(q_grid, r_vals, label="Retailer Profit", color="#0F766E", linewidth=2.0)
plt.plot(q_grid, s_vals, label="Supplier Profit", color="#64748B", linestyle="--", linewidth=1.8)
plt.axvline(Q_star, color="#94A3B8", linestyle=":", label=f"Centralized Q* ({Q_star:.0f})")
plt.axvline(Q_opt, color="#0F766E", linestyle="-.", label=f"Contract Q ({Q_opt:.0f})")
plt.title("Profit Response Curve vs. Order Quantity (${contractType})")
plt.xlabel("Order Quantity Q (units)")
plt.ylabel("Expected Profit")
plt.legend()
plt.grid(True, alpha=0.3)
plt.tight_layout()
plt.show()
`
    );
  }

  if (mode === 'sweep') {
    return (
      header +
      `
# 2. Batch Sweep Across Pareto-Coordinating Split Ratios
cf_w0 = (p - w0 + g) / (p - v + g)
Q_w0 = float(dist.ppf(cf_w0))
S_w0 = expected_sales(Q_w0)
pi_r_base = (p - v + g) * S_w0 - (w0 - v) * Q_w0 - g * mean_D
pi_s_base = (w0 - c) * Q_w0

lambdas = np.linspace(0.20, 0.80, 13)
r_list, s_list, win_flags = [], [], []

print("=== Pareto Coordination Frontier Sweep ===")
print(f"Wholesale Baseline -> Retailer: {pi_r_base:,.1f} | Supplier: {pi_s_base:,.1f}")
print(f"{'Split':>6} | {'Phi':>6} | {'w':>7} | {'Retailer':>11} | {'Supplier':>11} | {'Win-Win':>7}")
print("-" * 62)

for lam in lambdas:
    phi = (lam * (p - v + g) + v - g) / p
    w_rs = phi * p + g - cf_star * (phi * p - v + g)
    pi_r = (phi * p - v + g) * expected_sales(Q_star) - (w_rs - v) * Q_star - g * mean_D
    pi_s = Pi_star - pi_r
    is_win = (pi_r > pi_r_base) and (pi_s > pi_s_base)
    r_list.append(float(pi_r))
    s_list.append(float(pi_s))
    win_flags.append(is_win)
    print(f"{lam:6.2f} | {phi:6.3f} | {w_rs:7.2f} | {pi_r:11,.1f} | {pi_s:11,.1f} | {str(is_win):>7}")

# 3. English-Labeled Pareto Frontier Plot
plt.figure(figsize=(8, 4.5))
plt.plot(lambdas, r_list, label="Retailer Coordinated Profit", color="#0F766E", linewidth=2.2)
plt.plot(lambdas, s_list, label="Supplier Coordinated Profit", color="#334155", linewidth=2.2)
plt.axhline(pi_r_base, color="#14B8A6", linestyle="--", label="Retailer Wholesale Baseline")
plt.axhline(pi_s_base, color="#94A3B8", linestyle=":", label="Supplier Wholesale Baseline")
plt.title("Pareto Profit Split Frontier Across Target Share (lambda)")
plt.xlabel("Target Retailer Profit Share (lambda)")
plt.ylabel("Expected Profit")
plt.legend()
plt.grid(True, alpha=0.3)
plt.tight_layout()
plt.show()
`
    );
  }

  return (
    header +
    `
# 2. Mean-CVaR Risk-Averse Utility Extension (10,000 Monte Carlo Trials)
rng = np.random.default_rng(202612)
N_TRIALS = 10000
D_samples = np.maximum(0.0, dist.rvs(size=N_TRIALS, random_state=rng))

def simulate_cvar_utility(Q, w=${params.w}, b=${params.b}, risk_aversion=0.35, alpha_cvar=0.05):
    sold = np.minimum(D_samples, Q)
    leftover = np.maximum(0.0, Q - D_samples)
    lost = np.maximum(0.0, D_samples - Q)
    pi_r_vec = p * sold + b * leftover - w * Q - g * lost
    mean_profit = float(np.mean(pi_r_vec))
    sorted_r = np.sort(pi_r_vec)
    tail_n = max(1, int(N_TRIALS * alpha_cvar))
    cvar_5 = float(np.mean(sorted_r[:tail_n]))
    utility = (1.0 - risk_aversion) * mean_profit + risk_aversion * cvar_5
    return utility, mean_profit, cvar_5, pi_r_vec

res_ra = optimize.minimize_scalar(
    lambda q: -simulate_cvar_utility(q)[0],
    bounds=(max(1.0, mean_D * 0.3), Q_star * 1.5),
    method="bounded"
)
Q_ra = float(res_ra.x)
u_opt, e_pi, cvar_val, pi_vec = simulate_cvar_utility(Q_ra)

print("=== Mean-CVaR Risk-Averse Optimization ===")
print(f"{'Metric':<28} | {'Value':>14}")
print("-" * 45)
print(f"{'Risk-Neutral Optimal Q*':<28} | {Q_star:>14.2f}")
print(f"{'Risk-Averse Optimal Q_ra*':<28} | {Q_ra:>14.2f}")
print(f"{'Expected Retailer Profit':<28} | {e_pi:>14,.2f}")
print(f"{'Tail Risk 5% CVaR':<28} | {cvar_val:>14,.2f}")
print(f"{'Risk-Adjusted Utility':<28} | {u_opt:>14,.2f}")

# 3. English-Labeled Histogram Plot
plt.figure(figsize=(8, 4.5))
plt.hist(pi_vec, bins=22, color="#0F766E", alpha=0.75, label="Retailer Profit Distribution")
plt.axvline(e_pi, color="#0F172A", linestyle="-", linewidth=1.8, label=f"Expected Profit ({e_pi:,.0f})")
plt.axvline(cvar_val, color="#BE123C", linestyle="--", linewidth=1.8, label=f"5% CVaR ({cvar_val:,.0f})")
plt.title("Monte Carlo Retailer Profit Distribution & 5% CVaR")
plt.xlabel("Realized Retailer Profit")
plt.ylabel("Trial Count (out of 10,000)")
plt.legend()
plt.grid(True, alpha=0.3)
plt.tight_layout()
plt.show()
`
  );
}
