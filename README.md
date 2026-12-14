# AURA-Pipe: Self-Healing Data Pipeline Using Agentic AI

Reference implementation and evaluation harness for the project
*Autonomic Unified Remediation Agent for Self-Healing Data Pipelines*.

## Layout

| Path | What it is |
|---|---|
| `aura_pipe/pipeline.py` | Synthetic order data, six fault scenarios, simulated upstream source |
| `aura_pipe/agents.py` | The agents (Detector, PredictiveSentinel, Memory, Diagnoser / CausalDiagnoser, Judge, TrustScoredRepairer, ReplayLedger, IncidentNarrator, ChaosMonkey) and the `AgenticOrchestrator`, plus the retry-only and observe-only baselines |
| `aura_pipe/evaluate.py` | 6 scenarios x 100 runs, baselines, ablation, paired t-tests, memory / sentinel / calibration / threshold experiments |
| `aura_pipe/figures.py` | Renders the figures in `results/figs/` |
| `tests/` | 13 pytest unit tests |
| `results/results.json`, `results/runs.csv` | Measured results used in the report and slides |
| `deliverables/` | Presentation (.pptx) and project report (.docx) |

## Run

```powershell
python -m pip install -r requirements.txt
python -m pytest -q tests
python -m aura_pipe.evaluate     # about 3 minutes
python -m aura_pipe.figures
```

All randomness is seeded, so the counts are identical from run to run. Wall-clock MTTR varies a few milliseconds by machine.
