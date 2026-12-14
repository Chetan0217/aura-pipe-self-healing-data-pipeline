"""AURA-Pipe agents.

Each agent owns one cognitive function and exposes one primary method
(guideline 13.1). The AgenticOrchestrator wires them into the loop
Perceive -> Detect -> Remember -> Diagnose -> Deliberate -> Act -> Verify -> Learn.
"""
from __future__ import annotations

import difflib
import hashlib
import time
from dataclasses import dataclass, field
from typing import Callable, Optional

import networkx as nx
import numpy as np
import pandas as pd

from .pipeline import EXPECTED_ROWS, EXPECTED_SCHEMA, RENAMES, Source

# Notional cost model (USD) per agent action: compute / LLM-call equivalents.
COST = {
    "detect": 0.0002,
    "memory": 0.0001,
    "diagnose": 0.0005,
    "repair": 0.0010,
    "judge": 0.0005,
    "refetch": 0.0100,
    "narrate": 0.0002,
}
TRUST_THRESHOLD = 0.60
BASE_BUDGET = 0.030
SLA_BUDGET = {"P0": 2.0, "P1": 1.5, "P2": 1.0, "P3": 0.75}
NUMERIC = ["quantity", "unit_price", "amount"]


@dataclass
class Issue:
    kind: str                 # empty | volume | schema_missing | schema_type | schema_extra | nulls | outliers
    column: Optional[str]
    severity: float
    detail: dict = field(default_factory=dict)

    @property
    def key(self) -> tuple:
        return (self.kind, self.column)


# =============================================================== DETECT
class DetectorAgent:
    """Scans a batch against five rule families: empty, volume, schema, nulls, outliers."""

    name = "Detector"

    def detect(self, df: pd.DataFrame) -> list[Issue]:
        issues: list[Issue] = []
        if len(df) == 0:
            return [Issue("empty", None, 1.0)]
        # column-level expectations first (the order a flat rule table runs them)
        for col in EXPECTED_SCHEMA:
            if col in df.columns:
                rate = float(df[col].isna().mean())
                if rate > 0.01:
                    issues.append(Issue("nulls", col, rate))
        for col in ("amount", "unit_price"):
            if col in df.columns and pd.api.types.is_numeric_dtype(df[col]):
                mask = outlier_mask(df[col])
                if mask.sum() > 0:
                    issues.append(Issue("outliers", col, float(mask.mean()), {"n": int(mask.sum())}))
        if len(df) < 0.6 * EXPECTED_ROWS:
            issues.append(Issue("volume", None, 1 - len(df) / EXPECTED_ROWS))
        extra = [c for c in df.columns if c not in EXPECTED_SCHEMA]
        for col, kind in EXPECTED_SCHEMA.items():
            if col not in df.columns:
                issues.append(Issue("schema_missing", col, 1.0, {"candidates": extra}))
            elif kind in ("int", "float") and not pd.api.types.is_numeric_dtype(df[col]):
                issues.append(Issue("schema_type", col, 1.0))
        missing = [c for c in EXPECTED_SCHEMA if c not in df.columns]
        if extra and not missing:
            issues.append(Issue("schema_extra", None, 0.2, {"columns": extra}))
        return issues


def outlier_mask(s: pd.Series, z: float = 5.0) -> pd.Series:
    """Robust z-score on log scale (median / MAD)."""
    x = np.log1p(s.astype(float).clip(lower=0))
    med = x.median()
    mad = (x - med).abs().median() * 1.4826
    if not mad or np.isnan(mad):
        return pd.Series(False, index=s.index)
    return ((x - med) / mad > z).fillna(False)


# =============================================================== PREDICT
class PredictiveSentinel:
    """I3: forecasts an imminent threshold breach from a rolling-window trend."""

    name = "PredictiveSentinel"

    def __init__(self, window: int = 8, horizon: int = 5, threshold: float = 0.05):
        self.window, self.horizon, self.threshold = window, horizon, threshold
        self.history: dict[str, list[float]] = {}

    def observe(self, metrics: dict[str, float]) -> list[str]:
        warnings = []
        for k, v in metrics.items():
            h = self.history.setdefault(k, [])
            h.append(v)
            if len(h) >= self.window and v < self.threshold:
                y = np.array(h[-self.window:])
                slope, intercept = np.polyfit(np.arange(self.window), y, 1)
                forecast = intercept + slope * (self.window - 1 + self.horizon)
                if slope > 0 and forecast >= self.threshold:
                    warnings.append(k)
        return warnings


# =============================================================== MEMORY
class MemoryAgent:
    """I2: hashes the incident signature and replays a proven plan once it has
    succeeded twice (i.e. from the 3rd recurrence on)."""

    name = "Memory"

    def __init__(self, min_successes: int = 2):
        self.min_successes = min_successes
        self.store: dict[str, dict] = {}

    @staticmethod
    def signature(issues: list[Issue]) -> str:
        keys = sorted(f"{i.kind}:{i.column}" for i in issues)
        return hashlib.sha1("|".join(keys).encode()).hexdigest()[:12]

    def recall(self, sig: str) -> Optional[list[tuple]]:
        rec = self.store.get(sig)
        if rec and rec["successes"] >= self.min_successes:
            return rec["plan"]
        return None

    def remember(self, sig: str, plan: list[tuple], success: bool) -> None:
        rec = self.store.setdefault(sig, {"plan": plan, "successes": 0, "failures": 0})
        if success:
            rec["plan"], rec["successes"] = plan, rec["successes"] + 1
        else:
            rec["failures"] += 1
            rec["successes"] = max(0, rec["successes"] - 1)


# =============================================================== DIAGNOSE
FLAT_RCA = {
    "empty": "source delivered no rows",
    "volume": "partial load from source",
    "schema_missing": "upstream schema change",
    "schema_type": "upstream type change",
    "schema_extra": "upstream added columns",
    "nulls": "missing values in column",
    "outliers": "out-of-range values",
}


class Diagnoser:
    """Flat rule-table RCA: one cause per issue, repaired in detection order."""

    name = "Diagnoser"

    def diagnose(self, issues: list[Issue]) -> tuple[list[Issue], dict]:
        return list(issues), {f"{i.kind}:{i.column}": FLAT_RCA[i.kind] for i in issues}


class CausalDiagnoser:
    """I7: maps issues onto a causal DAG of the pipeline and walks upstream to find
    root causes; returns issues in causal (topological) repair order."""

    name = "CausalDiagnoser"

    def __init__(self):
        g = nx.DiGraph()
        g.add_edges_from([
            ("source", "ingest"), ("ingest", "schema"),
            ("schema", "col:quantity"), ("schema", "col:unit_price"), ("schema", "col:amount"),
            ("schema", "col:order_id"), ("schema", "col:customer_id"), ("schema", "col:region"),
            ("col:quantity", "col:amount"), ("col:unit_price", "col:amount"),
        ])
        self.dag = g
        self.order = {n: i for i, n in enumerate(nx.topological_sort(g))}

    @staticmethod
    def node_of(issue: Issue) -> str:
        if issue.kind in ("empty", "volume"):
            return "ingest"
        if issue.kind.startswith("schema"):
            return "schema"
        return f"col:{issue.column}"

    def diagnose(self, issues: list[Issue]) -> tuple[list[Issue], dict]:
        faulty = {self.node_of(i) for i in issues}
        causes = {}
        for i in issues:
            n = self.node_of(i)
            roots = [a for a in nx.ancestors(self.dag, n) if a in faulty]
            if roots:
                root = min(roots, key=self.order.get)
                path = nx.shortest_path(self.dag, root, n)
                causes[f"{i.kind}:{i.column}"] = "cascade: " + " -> ".join(path)
            else:
                causes[f"{i.kind}:{i.column}"] = f"root cause at {n}"
        kind_rank = {"empty": 0, "volume": 1, "schema_missing": 2, "schema_type": 3,
                     "schema_extra": 4, "nulls": 5, "outliers": 6}
        ordered = sorted(issues, key=lambda i: (self.order[self.node_of(i)], kind_rank[i.kind]))
        return ordered, causes


# =============================================================== REPAIR STRATEGIES
# Each returns (new_df, confidence, description). Strategies never mutate the input.

def _similarity(a: str, b: str) -> float:
    r = difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio()
    tokens = a.lower().replace("-", "_").split("_")
    if b.lower() in tokens or b.lower().replace("_", "") == a.lower().replace("_", ""):
        r = max(r, 0.9)
    return r


def fix_schema_missing(df, issue, source):
    cands = [c for c in df.columns if c not in EXPECTED_SCHEMA]
    if not cands:
        return df, 0.0, "no candidate column to map"
    best = max(cands, key=lambda c: _similarity(c, issue.column))
    conf = _similarity(best, issue.column)
    return df.rename(columns={best: issue.column}), conf, f"mapped '{best}' -> '{issue.column}'"


def fix_schema_type(df, issue, source):
    out = df.copy()
    before = out[issue.column].notna().mean()
    out[issue.column] = pd.to_numeric(out[issue.column], errors="coerce")
    lost = before - out[issue.column].notna().mean()
    return out, 0.97 - lost, f"cast '{issue.column}' to numeric"


def fix_schema_extra(df, issue, source):
    cols = issue.detail.get("columns", [])
    return df.drop(columns=cols), 0.9, f"dropped unexpected columns {cols}"


def fix_refetch(df, issue, source: Source, attempts: int = 1):
    fresh = source.refetch()
    if fresh is None:
        return df, 0.9, "source replay unavailable"
    return fresh, 0.9, "re-pulled batch from source replay"


def _derive(out: pd.DataFrame, col: str) -> pd.Series:
    have = all(c in out.columns for c in NUMERIC)
    if not have:
        return out[col]
    q, p, a = out["quantity"], out["unit_price"], out["amount"]
    # never derive a parent value from a child that is itself suspect
    a = a.where(~outlier_mask(a))
    if col == "amount":
        return out[col].fillna((q * p).round(2))
    if col == "unit_price":
        return out[col].fillna((a / q).round(2))
    if col == "quantity":
        return out[col].fillna((a / p).round())
    return out[col]


def nulls_balanced(df, issue, source):
    """Derive from lineage (amount = quantity x unit_price), then region-median impute the rest."""
    out = df.copy()
    col = issue.column
    if col in NUMERIC:
        out[col] = _derive(out, col)
    remaining = float(out[col].isna().mean())
    if remaining > 0:
        if pd.api.types.is_numeric_dtype(out[col]):
            med = out.groupby("region")[col].transform("median") if "region" in out else out[col].median()
            out[col] = out[col].fillna(med).fillna(out[col].median())
        else:
            out[col] = out[col].fillna(out[col].mode().iloc[0])
    conf = max(0.0, 0.97 - 6 * remaining)
    return out, conf, f"derived/imputed nulls in '{col}' ({remaining:.1%} imputed by median)"


def nulls_conservative(df, issue, source):
    """Drop the affected rows."""
    rate = float(df[issue.column].isna().mean())
    return df.dropna(subset=[issue.column]), max(0.0, 1 - 3 * rate), f"dropped {rate:.1%} rows with null '{issue.column}'"


def outliers_balanced(df, issue, source):
    """Recompute the flagged values from lineage where possible."""
    out = df.copy()
    col = issue.column
    mask = outlier_mask(out[col])
    fixable = mask.copy()
    if col == "amount" and {"quantity", "unit_price"} <= set(out.columns):
        rec = (out["quantity"] * out["unit_price"]).round(2)
        # lineage check also catches corrupted values too small for the z-score to see
        mask = mask | ((out[col] - rec).abs() > 0.01 * rec.abs() + 0.05)
        fixable = mask & rec.notna()
        out.loc[fixable, col] = rec[fixable]
    elif col == "unit_price" and {"quantity", "amount"} <= set(out.columns):
        rec = (out["amount"] / out["quantity"]).round(2)
        fixable = mask & rec.notna()
        out.loc[fixable, col] = rec[fixable]
    else:
        fixable[:] = False
    rest = mask & ~fixable & outlier_mask(out[col])
    out.loc[rest, col] = out.loc[~mask, col].median()
    frac_rest = float(rest.mean())
    return out, max(0.0, 0.95 - 10 * frac_rest), f"recomputed {int(fixable.sum())} outliers in '{col}' from lineage"


def outliers_conservative(df, issue, source):
    """Winsorise to the robust fence."""
    out = df.copy()
    col = issue.column
    x = np.log1p(out[col].astype(float))
    med, mad = x.median(), (x - x.median()).abs().median() * 1.4826
    fence = float(np.expm1(med + 4 * mad))
    n = int((out[col] > fence).sum())
    out[col] = out[col].clip(upper=fence)
    return out, 0.8, f"clipped {n} values in '{col}' at {fence:.2f}"


STRATEGIES: dict[str, dict[str, Callable]] = {
    "empty": {"refetch": fix_refetch},
    "volume": {"refetch": fix_refetch},
    "schema_missing": {"map_by_similarity": fix_schema_missing},
    "schema_type": {"cast_numeric": fix_schema_type},
    "schema_extra": {"drop_extra": fix_schema_extra},
    "nulls": {"balanced": nulls_balanced, "conservative": nulls_conservative},
    "outliers": {"balanced": outliers_balanced, "conservative": outliers_conservative},
}


# =============================================================== DELIBERATE
def dq_score(df: pd.DataFrame) -> float:
    """Objective data-quality score in [0, 1] used by the Judge."""
    if len(df) == 0:
        return 0.0
    present = [c for c in EXPECTED_SCHEMA if c in df.columns]
    conformance = len(present) / len(EXPECTED_SCHEMA)
    completeness = 1 - float(np.mean([df[c].isna().mean() for c in present])) if present else 0
    volume = min(1.0, len(df) / EXPECTED_ROWS)
    if set(NUMERIC) <= set(df.columns) and all(pd.api.types.is_numeric_dtype(df[c]) for c in NUMERIC):
        diff = (df["amount"] - df["quantity"] * df["unit_price"]).abs()
        consistency = float((diff <= 0.01 * df["amount"].abs() + 0.05).mean())
    else:
        consistency = 0.0
    return 0.25 * conformance + 0.25 * completeness + 0.25 * volume + 0.25 * consistency


class JudgeAgent:
    """I5: adjudicates competing repair candidates by objective DQ score."""

    name = "Judge"

    def judge(self, candidates: dict[str, tuple]) -> str:
        return max(candidates, key=lambda k: (dq_score(candidates[k][0]), candidates[k][1]))


# =============================================================== ACT
class TrustScoredRepairer:
    """I4 + I9: applies a repair only if confidence >= threshold and it fits the budget."""

    name = "TrustScoredRepairer"

    def __init__(self, use_trust=True, use_budget=True, threshold=TRUST_THRESHOLD):
        self.use_trust, self.use_budget, self.threshold = use_trust, use_budget, threshold

    def repair(self, df, issue, strategy, source, spent, budget):
        """Returns (df, action_record, cost)."""
        est = COST["refetch"] if strategy == "refetch" else COST["repair"]
        if self.use_budget and spent + est > budget:
            return df, {"issue": issue.key, "strategy": strategy, "status": "blocked_budget"}, 0.0
        try:
            new, conf, desc = STRATEGIES[issue.kind][strategy](df, issue, source)
        except Exception as exc:  # fail-safe: never crash the pipeline
            return df, {"issue": issue.key, "strategy": strategy, "status": "error", "desc": repr(exc)}, est
        rec = {"issue": issue.key, "strategy": strategy, "confidence": round(conf, 3), "desc": desc}
        if self.use_trust and conf < self.threshold:
            rec["status"] = "escalated"
            return df, rec, est
        rec["status"] = "applied"
        return new, rec, est


# =============================================================== LEARN / AUDIT
class ReplayLedger:
    """I8: full state snapshots for time-travel debugging."""

    name = "ReplayLedger"

    def __init__(self):
        self.snapshots: list[dict] = []

    def capture(self, stage: str, df: pd.DataFrame, note: str = "") -> None:
        h = hashlib.sha1(pd.util.hash_pandas_object(df, index=True).values.tobytes()).hexdigest()[:10] if len(df) else "empty"
        self.snapshots.append({"stage": stage, "rows": len(df), "cols": list(df.columns),
                               "hash": h, "note": note, "frame": df.copy()})

    def replay(self, stage: str) -> Optional[pd.DataFrame]:
        for s in self.snapshots:
            if s["stage"] == stage:
                return s["frame"].copy()
        return None


class IncidentNarrator:
    """I10: writes a Markdown post-mortem for every run."""

    name = "IncidentNarrator"

    def narrate(self, r: dict) -> str:
        lines = [f"# Incident report: run {r['run_id']}",
                 f"**Status:** {r['status']}  |  **Priority:** {r['priority']}  |  "
                 f"**MTTR:** {r['mttr_ms']:.1f} ms  |  **Cost:** ${r['cost']:.4f}",
                 f"**Memory fast-path:** {'yes' if r['memory_hit'] else 'no'}", "", "## Detected issues"]
        lines += [f"- `{k}` - {v}" for k, v in r["causes"].items()] or ["- none"]
        lines += ["", "## Actions"]
        lines += [f"- {a.get('status')}: {a.get('strategy')} on `{a.get('issue')}`"
                  f" (confidence {a.get('confidence', '-')}) {a.get('desc', '')}" for a in r["actions"]] or ["- none"]
        if r.get("warnings"):
            lines += ["", "## Predictive warnings", *[f"- trend on `{w}` will breach threshold" for w in r["warnings"]]]
        return "\n".join(lines)


class ChaosMonkeyAgent:
    """I1: injects a random fault into healthy batches for continuous self-test."""

    name = "ChaosMonkey"

    def __init__(self, rate: float = 0.3, seed: int = 0):
        self.rate = rate
        self.rng = np.random.default_rng(seed)

    def inject(self, seed: int):
        from .pipeline import DataPipeline, SCENARIOS
        if self.rng.random() < self.rate:
            return DataPipeline.generate(str(self.rng.choice(SCENARIOS[:-1])), seed)
        return DataPipeline.generate("clean", seed)


# =============================================================== ORCHESTRATE
def priority_of(issues: list[Issue]) -> str:
    """I6: business-impact weighted priority."""
    p = "P3"
    rank = {"P0": 0, "P1": 1, "P2": 2, "P3": 3}
    for i in issues:
        if i.kind in ("empty", "schema_missing", "schema_type"):
            q = "P0"
        elif i.kind == "volume" or (i.kind == "nulls" and i.severity > 0.2):
            q = "P1"
        elif i.kind in ("nulls", "outliers"):
            q = "P2"
        else:
            q = "P3"
        p = q if rank[q] < rank[p] else p
    return p


DEFAULT_CONFIG = dict(memory=True, sentinel=True, trust=True, debate=True, sla=True,
                      causal=True, ledger=True, cost=True, narrator=True, single_strategy="balanced")


class AgenticOrchestrator:
    """Runs the full agentic loop on one batch and returns an auditable result dict."""

    def __init__(self, **config):
        self.cfg = {**DEFAULT_CONFIG, **config}
        c = self.cfg
        self.detector = DetectorAgent()
        self.memory = MemoryAgent() if c["memory"] else None
        self.sentinel = PredictiveSentinel() if c["sentinel"] else None
        self.diagnoser = CausalDiagnoser() if c["causal"] else Diagnoser()
        self.judge = JudgeAgent()
        self.repairer = TrustScoredRepairer(use_trust=c["trust"], use_budget=c["cost"],
                                            threshold=c.get("trust_threshold", TRUST_THRESHOLD))
        self.narrator = IncidentNarrator() if c["narrator"] else None
        self.runs = 0

    def _choose(self, df, issue, source, spent, budget):
        """Debate (I5) between strategies, or a single fixed strategy."""
        strategies = list(STRATEGIES[issue.kind])
        if len(strategies) == 1:
            return strategies[0], COST["repair"] * 0
        if not self.cfg["debate"]:
            return self.cfg["single_strategy"], 0.0
        cands = {}
        for s in strategies:
            try:
                cands[s] = STRATEGIES[issue.kind][s](df, issue, source)
            except Exception:
                continue
        cost = COST["repair"] * len(cands) + COST["judge"]
        return (self.judge.judge(cands) if cands else strategies[0]), cost

    def run(self, df: pd.DataFrame, source: Source, run_id: int = 0) -> dict:
        t0 = time.perf_counter()
        self.runs += 1
        ledger = ReplayLedger() if self.cfg["ledger"] else None
        cost = COST["detect"]
        if ledger:
            ledger.capture("perceive", df)
        issues = self.detector.detect(df)
        warnings = []
        if self.sentinel:
            metrics = {f"null_rate:{c}": float(df[c].isna().mean()) for c in EXPECTED_SCHEMA if c in df.columns and len(df)}
            warnings = self.sentinel.observe(metrics)
        result = {"run_id": run_id, "issues": [i.key for i in issues], "actions": [], "causes": {},
                  "warnings": warnings, "memory_hit": False, "priority": priority_of(issues) if issues else "-"}
        if not issues:
            result.update(status="HEALTHY", mttr_ms=0.0, cost=cost, df=df)
            return result

        sig = MemoryAgent.signature(issues)
        budget = BASE_BUDGET * (SLA_BUDGET[result["priority"]] if self.cfg["sla"] else 1.0)
        plan = self.memory.recall(sig) if self.memory else None
        if self.memory:
            cost += COST["memory"]
        executed_plan: list[tuple] = []
        work = df

        def apply(issue: Issue, strategy: str):
            nonlocal work, cost
            work, rec, c = self.repairer.repair(work, issue, strategy, source, cost, budget)
            cost += c
            result["actions"].append(rec)
            if rec["status"] == "applied":
                executed_plan.append((issue.kind, issue.column, strategy))
            return rec

        if plan is not None:
            # ---- fast path: replay the proven plan, no diagnosis or debate
            result["memory_hit"] = True
            result["causes"] = {f"{k}:{c}": "recalled from memory" for k, c, _ in plan}
            for kind, col, strategy in plan:
                live = [i for i in self.detector.detect(work) if i.key == (kind, col)]
                if live:
                    apply(live[0], strategy)
            # a recalled plan that leaves anything unresolved falls back to the full path
            pending = [i for i in self.detector.detect(work) if i.kind not in ("empty", "volume")]
            tried = {(k, c) for k, c, _ in plan}
            pending = [i for i in pending if i.key not in tried]
        else:
            pending = issues
        if pending:
            # ---- full path: diagnose -> deliberate -> act, re-detecting after upstream fixes
            seen: set = set()
            passes = 5 if self.cfg["causal"] else 1
            for _ in range(passes):
                ordered, causes = self.diagnoser.diagnose(pending)
                cost += COST["diagnose"]
                result["causes"].update(causes)
                for issue in ordered:
                    if issue.key in seen:
                        continue
                    seen.add(issue.key)
                    # re-read the live issue so severity/candidates reflect current state
                    live = [i for i in self.detector.detect(work) if i.key == issue.key]
                    if not live:
                        continue
                    strategy, dcost = self._choose(work, live[0], source, cost, budget)
                    cost += dcost
                    rec = apply(live[0], strategy)
                    if self.cfg["causal"] and rec["status"] == "applied" and issue.kind in (
                            "empty", "volume", "schema_missing", "schema_type"):
                        break  # upstream walk: re-detect issues the upstream fault was masking
                if ledger:
                    ledger.capture("act", work)
                pending = [i for i in self.detector.detect(work) if i.key not in seen]
                cost += COST["detect"]
                if not self.cfg["causal"] or not pending:
                    break

        # bounded retries for transient source faults (budget-gated)
        for _ in range(2):
            rem = [i for i in self.detector.detect(work) if i.kind in ("empty", "volume")]
            if not rem:
                break
            apply(rem[0], "refetch")

        # ---- verify
        final = self.detector.detect(work)
        cost += COST["detect"]
        if ledger:
            ledger.capture("verify", work)
        if not final:
            status = "HEALED"
        elif any(a["status"] == "escalated" for a in result["actions"]):
            status = "ESCALATED"
        else:
            status = "DEGRADED"
        if self.memory:
            self.memory.remember(sig, executed_plan, status == "HEALED")
        result.update(status=status, df=work, remaining=[i.key for i in final],
                      mttr_ms=(time.perf_counter() - t0) * 1000, ledger=ledger)
        if self.narrator:
            cost += COST["narrate"]
        result["cost"] = cost
        if self.narrator:
            result["report"] = self.narrator.narrate(result)
        return result


# =============================================================== BASELINES
def baseline_observe_only(df, source, run_id=0):
    t0 = time.perf_counter()
    issues = DetectorAgent().detect(df)
    return {"run_id": run_id, "status": "ESCALATED" if issues else "HEALTHY", "df": df,
            "mttr_ms": (time.perf_counter() - t0) * 1000, "cost": COST["detect"], "actions": []}


def baseline_retry(df, source, run_id=0, retries=3):
    """Rule-based retry-only (orchestrator style): re-run the load on any failure."""
    t0 = time.perf_counter()
    det = DetectorAgent()
    cost = COST["detect"]
    if not det.detect(df):
        return {"run_id": run_id, "status": "HEALTHY", "df": df, "mttr_ms": 0.0, "cost": cost, "actions": []}
    work = df
    for _ in range(retries):
        fresh = source.refetch()
        cost += COST["refetch"]
        if fresh is not None:
            work = fresh
            if not det.detect(work):
                break
    status = "HEALED" if not det.detect(work) else "DEGRADED"
    return {"run_id": run_id, "status": status, "df": work, "mttr_ms": (time.perf_counter() - t0) * 1000,
            "cost": cost, "actions": []}
