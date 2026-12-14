"""Evaluation harness (proposal section 5.3).

6 fault scenarios x 100 seeded runs, three baselines, ablation of each innovation,
paired t-tests, plus the memory (C2), predictive-sentinel (I3), chaos (I1) and
confidence-calibration experiments. Writes results/results.json and results/figs/*.png.
"""
from __future__ import annotations

import json
import os
import random
import time
from collections import Counter, defaultdict

import numpy as np
import pandas as pd
from scipy import stats

from .agents import (AgenticOrchestrator, ChaosMonkeyAgent, PredictiveSentinel, baseline_observe_only,
                     baseline_retry)
from .pipeline import EXPECTED_SCHEMA, SCENARIOS, DataPipeline, make_source

random.seed(42)
np.random.seed(42)
RUNS = 100
OUT = os.path.join(os.path.dirname(os.path.dirname(__file__)), "results")
NUM = ["quantity", "unit_price", "amount"]


def semantically_correct(df: pd.DataFrame, truth: pd.DataFrame) -> bool:
    """A heal is correct only if >=95% of rows match ground truth within 1% and <=10% rows are lost."""
    if set(df.columns) != set(EXPECTED_SCHEMA) or len(df) < 0.9 * len(truth):
        return False
    m = truth.merge(df, on="order_id", suffixes=("_t", ""))
    if len(m) < 0.9 * len(truth):
        return False
    ok = np.ones(len(m), bool)
    for c in NUM:
        a, b = pd.to_numeric(m[c], errors="coerce"), m[c + "_t"]
        ok &= ((a - b).abs() <= 0.01 * b.abs() + 0.05).fillna(False).to_numpy()
    return ok.mean() >= 0.95


FIXED = dict(memory=False, sentinel=False, trust=False, debate=False, sla=False, causal=False,
             ledger=False, cost=False, narrator=False)


def run_system(name: str, config: dict | None = None, runs: int = RUNS) -> list[dict]:
    rows = []
    for sc in SCENARIOS:
        orch = AgenticOrchestrator(**config) if config is not None else None
        for k in range(runs):
            seed = 10_000 * (SCENARIOS.index(sc) + 1) + k
            b = DataPipeline.generate(sc, seed)
            src = make_source(b, seed)
            if name == "observe_only":
                r = baseline_observe_only(b.data, src, seed)
            elif name == "retry_only":
                r = baseline_retry(b.data, src, seed)
            else:
                r = orch.run(b.data, src, seed)
            healed = r["status"] == "HEALED"
            rows.append({
                "system": name, "scenario": sc, "seed": seed, "status": r["status"], "healed": healed,
                "correct": healed and semantically_correct(r["df"], b.truth),
                "mttr_ms": r["mttr_ms"], "cost": r["cost"], "memory_hit": r.get("memory_hit", False),
                "confs": [a["confidence"] for a in r["actions"] if a.get("status") == "applied" and "confidence" in a],
                "has_report": bool(r.get("report")), "ledger": len(r["ledger"].snapshots) if r.get("ledger") else 0,
            })
    return rows


def summarise(rows: list[dict]) -> dict:
    df = pd.DataFrame(rows)
    def agg(d):
        healed = d[d.healed]
        return {
            "n": int(len(d)),
            "AHR": float(d.healed.mean()),
            "correct_heal_rate": float(d.correct.mean()),
            "FRR": float((~healed.correct).mean()) if len(healed) else 0.0,
            "escalation_rate": float((d.status == "ESCALATED").mean()),
            "degraded_rate": float((d.status == "DEGRADED").mean()),
            "MTTR_mean_ms": float(healed.mttr_ms.mean()) if len(healed) else None,
            "MTTR_std_ms": float(healed.mttr_ms.std()) if len(healed) > 1 else None,
            "cost_per_100": float(d.cost.mean() * 100),
            "cost_per_repair": float(d.cost.sum() / max(1, len(healed))),
        }
    out = {"overall": agg(df)}
    for sc, d in df.groupby("scenario"):
        out[sc] = agg(d)
    return out


def paired_test(a: list[dict], b: list[dict], key: str = "correct") -> dict:
    x = np.array([r[key] for r in a], float)
    y = np.array([r[key] for r in b], float)
    if np.allclose(x, y):
        return {"t": 0.0, "p": 1.0, "mean_diff": 0.0}
    t, p = stats.ttest_rel(x, y)
    return {"t": float(t), "p": float(p), "mean_diff": float((x - y).mean())}


# ------------------------------------------------------------------ extra experiments
def memory_stream(n: int = 400) -> dict:
    """C2 + I1: chaos-monkey stream with recurring incidents; MTTR first-seen vs recalled."""
    chaos = ChaosMonkeyAgent(rate=0.4, seed=7)
    orch = AgenticOrchestrator()
    rows = []
    for k in range(n):
        seed = 900_000 + k
        b = chaos.inject(seed)
        r = orch.run(b.data, make_source(b, seed), seed)
        rows.append({"k": k, "scenario": b.scenario, "status": r["status"], "hit": r["memory_hit"],
                     "mttr": r["mttr_ms"], "correct": r["status"] == "HEALED" and semantically_correct(r["df"], b.truth)})
    d = pd.DataFrame(rows)
    faults = d[d.scenario != "clean"]
    healed = faults[faults.status == "HEALED"]
    full = healed[~healed.hit].mttr
    fast = healed[healed.hit].mttr
    per_sc = {}
    for sc, g in healed.groupby("scenario"):
        if g.hit.any() and (~g.hit).any():
            per_sc[sc] = {"full_ms": float(g[~g.hit].mttr.mean()), "memory_ms": float(g[g.hit].mttr.mean())}
    clean = d[d.scenario == "clean"]
    return {
        "batches": n, "injected": int(len(faults)), "injection_rate": float(len(faults) / n),
        "clean_false_alarms": int((clean.status != "HEALTHY").sum()),
        "detected": int((faults.status != "HEALTHY").sum()),
        "AHR": float((faults.status == "HEALED").mean()),
        "memory_hit_rate": float(faults.hit.mean()),
        "mttr_full_ms": float(full.mean()), "mttr_memory_ms": float(fast.mean()),
        "mttr_reduction": float(1 - fast.mean() / full.mean()),
        "per_scenario": per_sc,
        "welch_p": float(stats.ttest_ind(full, fast, equal_var=False).pvalue),
    }


def sentinel_experiment(trials: int = 100, batches: int = 60) -> dict:
    """I3: lead time on drifting streams, false alarms on stable ones."""
    rng = np.random.default_rng(3)
    leads, missed, false_alarm = [], 0, 0
    for _ in range(trials):
        s = PredictiveSentinel()
        slope = rng.uniform(0.001, 0.003)
        warn_at, breach_at = None, None
        for t in range(batches):
            rate = max(0.0, 0.005 + slope * t + rng.normal(0, 0.003))
            if breach_at is None and rate > 0.05:
                breach_at = t
                break
            if s.observe({"null_rate": rate}) and warn_at is None:
                warn_at = t
        if breach_at is not None:
            if warn_at is None:
                missed += 1
            else:
                leads.append(breach_at - warn_at)
        s2 = PredictiveSentinel()
        for t in range(batches):
            if s2.observe({"null_rate": max(0.0, 0.01 + rng.normal(0, 0.003))}):
                false_alarm += 1
                break
    return {"trials": trials, "warned_before_breach": len(leads), "missed": missed,
            "lead_mean": float(np.mean(leads)), "lead_std": float(np.std(leads)),
            "lead_min": int(np.min(leads)), "lead_max": int(np.max(leads)),
            "false_alarm_streams": false_alarm}


def calibration(rows: list[dict]) -> list[dict]:
    """I4: lowest action confidence in a run vs whether the run ended correctly healed.
    Measured on the trust-gate-off variant so that low-confidence fixes are actually applied."""
    pts = [(min(r["confs"]), r["correct"]) for r in rows if r["confs"]]
    bins = [(0.0, 0.6), (0.6, 0.8), (0.8, 0.9), (0.9, 0.95), (0.95, 1.01)]
    out = []
    for lo, hi in bins:
        sel = [c for m, c in pts if lo <= m < hi]
        out.append({"bin": f"{lo:.2f}-{min(hi, 1.0):.2f}", "n": len(sel),
                    "success": float(np.mean(sel)) if sel else None})
    return out


def threshold_sweep() -> list[dict]:
    """Trade-off between correct heals and false repairs as the trust threshold moves."""
    out = []
    for th in [0.0, 0.3, 0.5, 0.6, 0.7, 0.8, 0.9]:
        s = summarise(run_system("sweep", {"trust_threshold": th}))["overall"]
        out.append({"threshold": th, **{k: s[k] for k in ("AHR", "correct_heal_rate", "FRR", "escalation_rate")}})
    return out


ABLATIONS = {
    "I2 Memory": {"memory": False},
    "I3 Sentinel": {"sentinel": False},
    "I4 Trust": {"trust": False},
    "I5 Debate (balanced only)": {"debate": False, "single_strategy": "balanced"},
    "I5 Debate (conservative only)": {"debate": False, "single_strategy": "conservative"},
    "I6 SLA": {"sla": False},
    "I7 Causal DAG": {"causal": False},
    "I8 Ledger": {"ledger": False},
    "I9 Cost-aware": {"cost": False},
    "I10 Narrator": {"narrator": False},
}


def main():
    os.makedirs(os.path.join(OUT, "figs"), exist_ok=True)
    t0 = time.time()
    systems = {
        "AURA-Pipe (proposed)": run_system("proposed", {}),
        "Rule-based retry": run_system("retry_only"),
        "Observe-only": run_system("observe_only"),
        "Fixed repairer": run_system("fixed", FIXED),
    }
    res = {"systems": {k: summarise(v) for k, v in systems.items()}}
    prop = systems["AURA-Pipe (proposed)"]
    res["ttests"] = {k: {"correct": paired_test(prop, v, "correct"), "healed": paired_test(prop, v, "healed")}
                     for k, v in systems.items() if k != "AURA-Pipe (proposed)"}
    abl = {}
    for name, cfg in ABLATIONS.items():
        rows = run_system("ablate", cfg)
        s = summarise(rows)["overall"]
        s["p_correct"] = paired_test(prop, rows, "correct")["p"]
        abl[name] = s
    res["ablation"] = abl
    res["memory_stream"] = memory_stream()
    res["sentinel"] = sentinel_experiment()
    res["calibration"] = calibration(run_system("no_trust", {"trust": False}))
    res["threshold_sweep"] = threshold_sweep()
    res["audit"] = {"reports": int(sum(r["has_report"] for r in prop)),
                    "mean_snapshots": float(np.mean([r["ledger"] for r in prop]))}
    res["runtime_s"] = time.time() - t0
    with open(os.path.join(OUT, "results.json"), "w") as f:
        json.dump(res, f, indent=2)
    pd.DataFrame([r | {"confs": ";".join(map(str, r["confs"]))} for v in systems.values() for r in v]).to_csv(
        os.path.join(OUT, "runs.csv"), index=False)
    print(json.dumps(res["systems"]["AURA-Pipe (proposed)"]["overall"], indent=1))
    print(f"done in {res['runtime_s']:.0f}s")


if __name__ == "__main__":
    main()
