"""Render report figures from results/results.json."""
import json
import os

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import networkx as nx  # noqa: E402

from .agents import CausalDiagnoser  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(__file__))
R = json.load(open(os.path.join(ROOT, "results", "results.json")))
FIG = os.path.join(ROOT, "results", "figs")
INK, TEAL, AMBER, CORAL, GREY, LIGHT = "#13233A", "#0E8F82", "#E89B2D", "#D9534F", "#8A94A3", "#D5DCE4"
SYS = ["AURA-Pipe (proposed)", "Fixed repairer", "Rule-based retry", "Observe-only"]
SYS_C = [TEAL, AMBER, GREY, LIGHT]
SC = ["nulls", "schema_drift", "volume_anomaly", "outliers", "empty_batch", "compound"]
SC_L = ["Nulls", "Schema drift", "Volume", "Outliers", "Empty batch", "Compound"]

plt.rcParams.update({"font.family": "Calibri", "font.size": 11, "axes.spines.top": False,
                     "axes.spines.right": False, "axes.edgecolor": GREY, "axes.labelcolor": INK,
                     "xtick.color": INK, "ytick.color": INK, "axes.titleweight": "bold",
                     "axes.titlesize": 13, "axes.titlecolor": INK, "savefig.dpi": 200})


def save(name):
    plt.tight_layout()
    plt.savefig(os.path.join(FIG, name), bbox_inches="tight")
    plt.close()


# 1. correct-heal rate by scenario
fig, ax = plt.subplots(figsize=(9, 4))
w = 0.2
for i, (s, c) in enumerate(zip(SYS, SYS_C)):
    vals = [R["systems"][s][sc]["correct_heal_rate"] * 100 for sc in SC]
    ax.bar([x + (i - 1.5) * w for x in range(len(SC))], vals, w, label=s, color=c, edgecolor="white")
ax.set_xticks(range(len(SC)), SC_L)
ax.set_ylabel("Correctly healed runs (%)")
ax.set_ylim(0, 105)
ax.set_title("Correct auto-heal rate by fault scenario (100 runs each)")
ax.legend(frameon=False, ncol=4, loc="upper center", bbox_to_anchor=(0.5, -0.1))
save("fig_heal_by_scenario.png")

# 2. outcome mix per system
fig, ax = plt.subplots(figsize=(9, 3.4))
parts = [("Correct heal", TEAL), ("False repair", CORAL), ("Escalated to human", AMBER), ("Degraded / unresolved", GREY)]
for j, s in enumerate(SYS):
    o = R["systems"][s]["overall"]
    corr = o["correct_heal_rate"]
    vals = [corr, o["AHR"] - corr, o["escalation_rate"], o["degraded_rate"]]
    left = 0
    for (lab, col), v in zip(parts, vals):
        ax.barh(j, v * 100, left=left, color=col, label=lab if j == 0 else None, edgecolor="white")
        if v > 0.06:
            ax.text(left + v * 50, j, f"{v*100:.0f}%", ha="center", va="center", color="white", fontsize=10)
        left += v * 100
ax.set_yticks(range(len(SYS)), SYS)
ax.invert_yaxis()
ax.set_xlabel("Share of 600 faulty runs (%)")
ax.set_title("Outcome of every faulty run, by system")
ax.legend(frameon=False, ncol=4, loc="upper center", bbox_to_anchor=(0.45, -0.22))
save("fig_outcomes.png")

# 3. trust threshold sweep
sw = R["threshold_sweep"]
fig, ax = plt.subplots(figsize=(7, 3.8))
th = [p["threshold"] for p in sw]
ax.plot(th, [p["correct_heal_rate"] * 100 for p in sw], "o-", color=TEAL, label="Correct heals")
ax.plot(th, [p["FRR"] * 100 for p in sw], "o-", color=CORAL, label="False repair rate")
ax.plot(th, [p["escalation_rate"] * 100 for p in sw], "o-", color=AMBER, label="Escalations")
ax.axvline(0.6, color=GREY, ls="--", lw=1)
ax.text(0.61, 50, "chosen gate 0.6", color=INK, fontsize=10)
ax.set_xlabel("Trust threshold")
ax.set_ylabel("% of runs (FRR: % of heals)")
ax.set_title("Trust gate trades heal volume for correctness")
ax.legend(frameon=False)
save("fig_threshold_sweep.png")

# 4. ablation
ab = R["ablation"]
base = R["systems"]["AURA-Pipe (proposed)"]["overall"]
names = list(ab)
d_corr = [(ab[n]["correct_heal_rate"] - base["correct_heal_rate"]) * 100 for n in names]
d_frr = [(ab[n]["FRR"] - base["FRR"]) * 100 for n in names]
fig, axs = plt.subplots(1, 2, figsize=(10, 4.2), sharey=True)
for ax, vals, title in [(axs[0], d_corr, "Change in correct heals (pp)"), (axs[1], d_frr, "Change in false repair rate (pp)")]:
    ax.barh(names, vals, color=[CORAL if (v < 0) == (ax is axs[0]) and abs(v) > 0.05 else (TEAL if abs(v) > 0.05 else LIGHT) for v in vals])
    ax.axvline(0, color=INK, lw=0.8)
    ax.set_xlim(min(vals) - 5, max(vals) + 5)
    ax.set_title(title, fontsize=12)
    for i, v in enumerate(vals):
        ax.text(v + (0.4 if v >= 0 else -0.4), i, f"{v:+.1f}", va="center", ha="left" if v >= 0 else "right", fontsize=9)
axs[0].invert_yaxis()
fig.suptitle("Ablation: effect of removing each innovation (600 runs)", fontweight="bold", color=INK)
save("fig_ablation.png")

# 5. memory MTTR
ms = R["memory_stream"]["per_scenario"]
keys = [k for k in SC if k in ms]
fig, ax = plt.subplots(figsize=(7.5, 3.6))
x = range(len(keys))
ax.bar([i - 0.18 for i in x], [ms[k]["full_ms"] for k in keys], 0.36, color=GREY, label="First seen (full loop)")
ax.bar([i + 0.18 for i in x], [ms[k]["memory_ms"] for k in keys], 0.36, color=TEAL, label="Recalled from memory")
ax.set_xticks(list(x), [SC_L[SC.index(k)] for k in keys])
ax.set_ylabel("Mean MTTR (ms)")
ax.set_title("Memory fast-path on recurring incidents (chaos stream, 400 batches)")
ax.legend(frameon=False)
save("fig_memory_mttr.png")

# 6. calibration
cal = [c for c in R["calibration"] if c["n"]]
fig, ax = plt.subplots(figsize=(7, 3.6))
ax.bar([c["bin"] for c in cal], [c["success"] * 100 for c in cal],
       color=[CORAL if c["bin"].startswith("0.00") else TEAL for c in cal])
for i, c in enumerate(cal):
    ax.text(i, c["success"] * 100 + 2, f"{c['success']*100:.0f}%\nn={c['n']}", ha="center", fontsize=9)
ax.set_ylim(0, 115)
ax.set_xlabel("Lowest repair confidence in the run")
ax.set_ylabel("Runs ending correctly healed (%)")
ax.set_title("Confidence calibration (all repairs applied, no gate)")
save("fig_calibration.png")

# 7. causal DAG
g = CausalDiagnoser().dag
pos = {"source": (0, 2.4), "ingest": (1, 2.4), "schema": (2, 2.4), "col:order_id": (3.2, 4.8), "col:customer_id": (3.2, 3.6),
       "col:region": (3.2, 2.4), "col:quantity": (3.2, 1.2), "col:unit_price": (3.2, 0.0), "col:amount": (4.5, 0.6)}
fig, ax = plt.subplots(figsize=(8, 5))
nx.draw_networkx_edges(g, pos, ax=ax, edge_color=GREY, arrows=True, arrowsize=14, node_size=2600)
nx.draw_networkx_nodes(g, pos, ax=ax, node_color=[CORAL if n in ("schema",) else (TEAL if n.startswith("col") else INK) for n in g],
                       node_size=2600)
nx.draw_networkx_labels(g, pos, {n: n.replace("col:", "") for n in g}, ax=ax, font_color="white", font_size=8)
ax.set_title("Causal DAG used by the CausalDiagnoser")
ax.axis("off")
save("fig_causal_dag.png")
print("figures written to", FIG)
