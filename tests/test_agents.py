import pandas as pd

from aura_pipe.agents import (AgenticOrchestrator, CausalDiagnoser, DetectorAgent, Issue, MemoryAgent,
                              PredictiveSentinel, TrustScoredRepairer, nulls_balanced, outliers_balanced)
from aura_pipe.evaluate import semantically_correct
from aura_pipe.pipeline import SCENARIOS, DataPipeline, make_source


def test_clean_batches_raise_no_issues():
    assert all(not DetectorAgent().detect(DataPipeline.generate("clean", s).data) for s in range(100))


def test_every_scenario_is_detected():
    for sc in SCENARIOS:
        assert DetectorAgent().detect(DataPipeline.generate(sc, 1).data), sc


def test_generation_is_deterministic():
    a, b = DataPipeline.generate("compound", 5), DataPipeline.generate("compound", 5)
    pd.testing.assert_frame_equal(a.data, b.data)


def test_repairs_are_idempotent():
    b = DataPipeline.generate("outliers", 3)
    issue = DetectorAgent().detect(b.data)[0]
    once, _, _ = outliers_balanced(b.data, issue, None)
    twice, _, _ = outliers_balanced(once, issue, None)
    pd.testing.assert_frame_equal(once, twice)


def test_lineage_repair_restores_truth():
    b = DataPipeline.generate("outliers", 4)
    r = AgenticOrchestrator().run(b.data, make_source(b, 4))
    assert r["status"] == "HEALED" and semantically_correct(r["df"], b.truth)


def test_trust_gate_escalates_low_confidence():
    df = DataPipeline.generate("clean", 1).data
    issue = Issue("nulls", "amount", 0.5)
    rep = TrustScoredRepairer()
    bad = lambda d, i, s: (d, 0.2, "low confidence")  # noqa: E731
    from aura_pipe import agents
    agents.STRATEGIES["nulls"]["test"] = bad
    _, rec, _ = rep.repair(df, issue, "test", None, 0, 1)
    del agents.STRATEGIES["nulls"]["test"]
    assert rec["status"] == "escalated"


def test_fail_safe_on_exception():
    df = DataPipeline.generate("clean", 1).data
    from aura_pipe import agents
    def boom(d, i, s):
        raise ValueError("boom")
    agents.STRATEGIES["nulls"]["boom"] = boom
    out, rec, _ = TrustScoredRepairer().repair(df, Issue("nulls", "amount", 0.1), "boom", None, 0, 1)
    del agents.STRATEGIES["nulls"]["boom"]
    assert rec["status"] == "error" and out is df


def test_budget_blocks_repairs():
    df = DataPipeline.generate("clean", 1).data
    _, rec, c = TrustScoredRepairer().repair(df, Issue("empty", None, 1), "refetch", None, 0.029, 0.03)
    assert rec["status"] == "blocked_budget" and c == 0


def test_causal_order_fixes_schema_first():
    issues = [Issue("nulls", "amount", 0.2), Issue("outliers", "amount", 0.05), Issue("schema_missing", "unit_price", 1)]
    ordered, causes = CausalDiagnoser().diagnose(issues)
    assert ordered[0].kind == "schema_missing"
    assert causes["nulls:amount"].startswith("cascade")


def test_memory_replays_after_two_successes():
    m = MemoryAgent()
    sig = m.signature([Issue("nulls", "amount", 0.1)])
    m.remember(sig, [("nulls", "amount", "balanced")], True)
    assert m.recall(sig) is None
    m.remember(sig, [("nulls", "amount", "balanced")], True)
    assert m.recall(sig) == [("nulls", "amount", "balanced")]


def test_sentinel_warns_on_rising_trend():
    s = PredictiveSentinel()
    warned = [s.observe({"x": 0.005 * t}) for t in range(10)]
    assert any(warned)


def test_derivation_fills_nulls_from_lineage():
    b = DataPipeline.generate("clean", 2)
    df = b.data.copy()
    df.loc[:99, "amount"] = None
    out, conf, _ = nulls_balanced(df, Issue("nulls", "amount", 0.1), None)
    assert out["amount"].isna().sum() == 0 and conf > 0.9 and semantically_correct(out, b.truth)


def test_every_run_emits_report():
    b = DataPipeline.generate("nulls", 9)
    assert AgenticOrchestrator().run(b.data, make_source(b, 9))["report"].startswith("# Incident report")
