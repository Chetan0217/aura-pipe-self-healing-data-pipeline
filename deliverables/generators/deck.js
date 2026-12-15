const pptxgen = require("pptxgenjs");
const fs = require("fs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const fa = require("react-icons/fa");
const { applyTheme } = require(process.argv[2] + "/scripts/apply_theme.js");

const ROOT = process.env.AURA_ROOT || "D:/Resherch Project";
const R = JSON.parse(fs.readFileSync(ROOT + "/results/results.json", "utf8"));
const OUT = process.env.DECK_OUT || ROOT + "/deliverables/AURA-Pipe_Presentation.pptx";
const LOGO = ROOT + "/deliverables/assets/";

const HEX = { ink: "13233A", teal: "0E8F82", amber: "E89B2D", coral: "D9534F", grey: "8A94A3", mist: "EEF3F5", line: "D5DCE4" };
const THEME = {
  name: "AURA-Pipe", headFontFace: "Cambria", bodyFontFace: "Calibri",
  colors: { dk1: "13233A", lt1: "FFFFFF", dk2: "3A4A5E", lt2: "EEF3F5", accent1: "0E8F82", accent2: "E89B2D",
            accent3: "D9534F", accent4: "8A94A3", accent5: "2E6F9E", accent6: "6BBFB4", hlink: "0E8F82", folHlink: "2E6F9E" },
};

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "AURA-Pipe: Self-Healing Data Pipeline Using Agentic AI";
pres.author = "Chetan Mehta";
const C = pres.SchemeColor;
const W = 13.333;

// ------------------------------------------------------------------ layouts
pres.defineSlideMaster({
  title: "DARK", background: { color: C.text1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 2.0, w: 11.7, h: 1.6, fontFace: "Cambria", fontSize: 40, bold: true, color: C.background1, valign: "bottom" }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 3.75, w: 11.7, h: 1.2, fontSize: 18, color: "BFD8D5", valign: "top" }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT", background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontFace: "Cambria", fontSize: 30, bold: true, color: C.text1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: "AURA-Pipe  |  Self-Healing Data Pipeline Using Agentic AI", options: { x: 0.6, y: 7.05, w: 8, h: 0.3, fontSize: 10, color: C.accent4, margin: 0 } } },
  ],
  slideNumber: { x: 12.3, y: 7.05, w: 0.5, h: 0.3, fontSize: 10, color: C.accent4, align: "right" },
});

async function icon(Comp, color, size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: "#" + color, size: String(size) }));
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + png.toString("base64");
}

function content(title, section) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  return s;
}
function dark(title, sub, section) {
  const s = pres.addSlide({ masterName: "DARK", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  if (sub) s.addText(sub, { placeholder: "body" });
  return s;
}
// icon in teal circle (deck motif)
async function badge(s, Comp, x, y, d = 0.62, fill = C.accent1, hex = HEX.teal) {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { type: "none" } });
  s.addImage({ data: await icon(Comp, "FFFFFF"), x: x + d * 0.24, y: y + d * 0.24, w: d * 0.52, h: d * 0.52 });
}
function card(s, x, y, w, h, fill = C.background2) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { type: "none" } });
}
const pct = (v, d = 1) => (v * 100).toFixed(d) + "%";
const P = R.systems["AURA-Pipe (proposed)"].overall;
const FX = R.systems["Fixed repairer"].overall;
const RT = R.systems["Rule-based retry"].overall;
const MS = R.memory_stream, SN = R.sentinel;
const axisOpts = () => ({
  catAxisLabelColor: "3A4A5E", valAxisLabelColor: "3A4A5E", catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt",
  catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, dataLabelFontFace: "+mn-lt", dataLabelFontSize: 11,
  valGridLine: { color: "D5DCE4", size: 0.5 }, catGridLine: { style: "none" }, legendFontFace: "+mn-lt", legendFontSize: 12,
  titleFontFace: "+mn-lt", titleFontSize: 14, titleColor: "13233A",
});

(async () => {
  // ================================================================ 1 TITLE
  pres.addSection({ title: "Title" });
  let s = pres.addSlide({ masterName: "DARK", sectionTitle: "Title" });
  // institute logos on a white card so their dark text stays readable
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 9.31, y: 0.3, w: 3.22, h: 1.2, fill: { color: "FFFFFF" }, line: { color: "FFFFFF" }, rectRadius: 0.08 });
  s.addImage({ path: LOGO + "sppu_logo.png", x: 9.51, y: 0.4, w: 1.89, h: 1.0, altText: "Savitribai Phule Pune University logo" });
  s.addImage({ path: LOGO + "dot_logo.jpg", x: 11.65, y: 0.4, w: 0.68, h: 1.0, altText: "Department of Technology logo" });
  s.addText("AURA-Pipe", { x: 0.8, y: 1.3, w: 11.5, h: 0.6, fontSize: 20, bold: true, color: C.accent1, charSpacing: 4, margin: 0, isTextBox: true });
  s.addText("Self-Healing Data Pipeline Using Agentic AI", { placeholder: "title" });
  s.addText("Autonomic Unified Remediation Agent: multi-agent self-healing with predictive, causal and trust-scored autonomy",
    { placeholder: "body" });
  s.addText([
    { text: "Chetan Mehta", options: { bold: true, color: "FFFFFF" } },
    { text: "    |    Roll No.: DS25MS10", options: { color: "FFFFFF", breakLine: true } },
    { text: "Guide: Prof. Nilesh Joshi    |    Department of Technology    |    Savitribai Phule Pune University", options: { color: "BFD8D5", breakLine: true } },
    { text: "Research project presentation  |  December 2026", options: { color: "BFD8D5" } },
  ], { x: 0.8, y: 5.3, w: 11.5, h: 1.2, fontSize: 15, margin: 0, paraSpaceAfter: 4, isTextBox: true });
  s.addNotes("Introduce the project: AURA-Pipe, a multi-agent system that detects, diagnoses and repairs data pipeline failures on its own, and escalates to a human only when it is not confident.");

  // ================================================================ 1b AT A GLANCE
  pres.addSection({ title: "Overview" });
  s = content("AURA-Pipe at a glance", "Overview");
  const glance = [
    [fa.FaExclamationTriangle, HEX.coral, C.accent3, "The problem",
      "Data pipelines break silently: nulls, schema drift, missing or empty batches, outliers. Today's tools only alert, so engineers spend 40 to 60% of their time firefighting and MTTR runs from 30 minutes to hours."],
    [fa.FaRobot, HEX.teal, C.accent1, "The approach",
      "A team of 10 cooperating AI agents that detect, diagnose, repair and verify each failure on their own, gated by a trust score and a cost budget, learning from every incident and escalating to a human only when unsure."],
  ];
  for (let i = 0; i < glance.length; i++) {
    const [ic, hx, sc, head, body] = glance[i];
    const x = 0.6 + i * 6.2;
    card(s, x, 1.4, 5.9, 2.0);
    await badge(s, ic, x + 0.25, 1.6, 0.56, sc, hx);
    s.addText(head, { x: x + 1.0, y: 1.6, w: 4.6, h: 0.56, fontSize: 20, bold: true, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
    s.addText(body, { x: x + 0.25, y: 2.3, w: 5.4, h: 1.0, fontSize: 14, color: C.text2, margin: 0, valign: "top", isTextBox: true });
  }
  s.addText([
    { text: "Architecture  ", options: { bold: true, color: HEX.ink } },
    { text: "an eight-stage agentic loop (MAPE-K over data); learned fixes feed the next run", options: { color: "3A4A5E" } },
  ], { x: 0.6, y: 3.6, w: 12.1, h: 0.4, fontSize: 15, margin: 0, valign: "middle", isTextBox: true });
  const stages = ["Perceive", "Detect", "Remember", "Diagnose", "Deliberate", "Act", "Verify", "Learn"];
  stages.forEach((st, i) => {
    const x = 0.6 + i * 1.535;
    const amber = st === "Deliberate" || st === "Act";
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 4.1, w: 1.3, h: 0.62, rectRadius: 0.08, fill: { color: amber ? C.accent2 : C.accent1 }, line: { type: "none" } });
    s.addText(st, { x, y: 4.1, w: 1.3, h: 0.62, fontSize: 14, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true });
    if (i < stages.length - 1) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 1.34, y: 4.3, w: 0.16, h: 0.22, fill: { color: C.accent4 }, line: { type: "none" } });
  });
  s.addText("Tested on 600 seeded runs (6 fault types x 100) against 3 baselines, with ablation of every innovation",
    { x: 0.6, y: 4.95, w: 12.1, h: 0.35, fontSize: 14, italic: true, color: C.accent1, margin: 0, isTextBox: true });
  const head = [
    [pct(P.correct_heal_rate), "correct auto-heals", `vs ${pct(RT.correct_heal_rate, 0)} rule-based retry`],
    [pct(P.FRR), "false repairs", `vs ${pct(FX.FRR)} fixed repairer`],
    [`${P.MTTR_mean_ms.toFixed(1)} ms`, "mean time to recovery", "automated loop, vs minutes to hours by hand"],
    [`$${P.cost_per_100.toFixed(2)}`, "cost per 100 runs", `vs $${RT.cost_per_100.toFixed(2)} rule-based retry`],
  ];
  head.forEach((h, i) => {
    const x = 0.6 + i * 3.1;
    card(s, x, 5.45, 2.8, 1.45, C.text1);
    s.addText(h[0], { x: x + 0.2, y: 5.52, w: 2.5, h: 0.6, fontFace: "Cambria", fontSize: 28, bold: true, color: i === 1 ? C.accent2 : "6BBFB4", margin: 0, valign: "middle", isTextBox: true });
    s.addText([{ text: h[1], options: { bold: true, color: "FFFFFF", breakLine: true } }, { text: h[2], options: { color: "BFD8D5" } }],
      { x: x + 0.2, y: 6.13, w: 2.55, h: 0.7, fontSize: 12, margin: 0, valign: "top", isTextBox: true });
  });
  s.addNotes(`One-slide summary for the examiner. Problem: pipeline failures are detected late and fixed by hand. Approach: a multi-agent loop that detects, diagnoses (causal DAG), debates the fix, applies it only if trust and cost allow, verifies, and remembers. Result: ${pct(P.correct_heal_rate)} of 600 faulty runs healed correctly with ${pct(P.FRR)} false repairs, versus ${pct(RT.correct_heal_rate, 0)} for retry-only and ${pct(FX.FRR)} false repairs for a fixed repairer. Escalation (${pct(P.escalation_rate)}) is where the remaining runs go: the system asks a human rather than guess.`);

  // ================================================================ 2 PROBLEM
  pres.addSection({ title: "Problem & Introduction" });
  s = content("Problem statement: pipelines break silently", "Problem & Introduction");
  card(s, 0.6, 1.45, 3.7, 5.3, C.text1);
  s.addText("40-60%", { x: 0.85, y: 1.9, w: 3.3, h: 1.1, fontFace: "Cambria", fontSize: 60, bold: true, color: C.accent2, margin: 0, isTextBox: true });
  s.addText("of data-engineering time goes to firefighting pipeline failures (industry surveys cited in the proposal)",
    { x: 0.85, y: 3.05, w: 3.25, h: 1.3, fontSize: 15, color: "FFFFFF", margin: 0, valign: "top", isTextBox: true });
  s.addText("30 min to hours", { x: 0.85, y: 4.55, w: 3.3, h: 0.6, fontFace: "Cambria", fontSize: 28, bold: true, color: C.accent1, margin: 0, isTextBox: true });
  s.addText("typical MTTR when detection only raises an alert", { x: 0.85, y: 5.15, w: 3.25, h: 0.9, fontSize: 15, color: "FFFFFF", margin: 0, valign: "top", isTextBox: true });
  const probs = [
    ["P1", "Found after the fact", "Failures are discovered post hoc, causing hours of silent corruption"],
    ["P2", "Manual diagnosis", "Root cause depends on engineer intuition; long MTTR"],
    ["P3", "Hard-coded repairs", "Retries and scripts miss schema drift and semantic errors"],
    ["P4", "No learning", "The same incident is fixed by hand again and again"],
    ["P5", "Cost is invisible", "Repairs are over- or under-done with no budget"],
    ["P6", "No audit trail", "Weak post-mortems: what happened and why is lost"],
  ];
  probs.forEach((p, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 4.65 + col * 4.1, y = 1.45 + row * 1.8;
    card(s, x, y, 3.85, 1.6);
    s.addText(p[0], { x: x + 0.2, y: y + 0.18, w: 0.6, h: 0.4, fontSize: 14, bold: true, color: C.accent3, margin: 0, isTextBox: true });
    s.addText(p[1], { x: x + 0.75, y: y + 0.18, w: 2.95, h: 0.4, fontSize: 16, bold: true, color: C.text1, margin: 0, isTextBox: true });
    s.addText(p[2], { x: x + 0.2, y: y + 0.65, w: 3.5, h: 0.85, fontSize: 14, color: C.text2, margin: 0, valign: "top", isTextBox: true });
  });
  s.addNotes("Observability tools (Great Expectations, Monte Carlo, Soda) detect and alert but do not repair. Orchestrators (Airflow, Dagster) retry but are blind to data semantics.");

  // ================================================================ 3 INTRODUCTION
  s = content("Introduction: from detect-and-alert to detect-and-heal", "Problem & Introduction");
  card(s, 0.6, 1.45, 6.0, 5.3);
  await badge(s, fa.FaQuestion, 0.9, 1.75);
  s.addText("Research question", { x: 1.7, y: 1.8, w: 4.7, h: 0.5, fontSize: 20, bold: true, color: C.text1, margin: 0, isTextBox: true });
  s.addText("Can a team of cooperating AI agents, each specialised in detection, causal diagnosis, deliberation, trust-scored repair, cost control and memory, heal more failures, faster and more cheaply than rule-based or observability-only approaches, while leaving an auditable trail?",
    { x: 0.9, y: 2.55, w: 5.45, h: 2.4, fontSize: 16, color: C.text2, margin: 0, valign: "top", isTextBox: true });
  s.addText("A self-healing pipeline runs the MAPE-K autonomic loop (Kephart & Chess, 2003) over data: monitor, analyse, plan, execute, with shared knowledge.",
    { x: 0.9, y: 4.9, w: 5.45, h: 1.3, fontSize: 15, italic: true, color: C.accent1, margin: 0, valign: "top", isTextBox: true });
  s.addText("Objectives", { x: 7.0, y: 1.5, w: 5.7, h: 0.5, fontSize: 20, bold: true, color: C.text1, margin: 0, isTextBox: true });
  const objs = [
    "Build a multi-agent architecture that detects, diagnoses and repairs five failure classes",
    "Add ten agentic innovations beyond detect-and-alert",
    "Measure heal rate, MTTR, cost and false-repair rate against baselines",
    "Prove each innovation's contribution by ablation",
    "Release a reproducible reference implementation",
  ];
  for (let i = 0; i < objs.length; i++) {
    const y = 2.15 + i * 0.92;
    s.addShape(pres.shapes.OVAL, { x: 7.0, y: y + 0.05, w: 0.48, h: 0.48, fill: { color: C.accent1 }, line: { type: "none" } });
    s.addText(String(i + 1), { x: 7.0, y: y + 0.05, w: 0.48, h: 0.48, fontSize: 15, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true });
    s.addText(objs[i], { x: 7.7, y, w: 5.0, h: 0.8, fontSize: 15, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
  }

  // ================================================================ 4 SLR
  pres.addSection({ title: "Literature & Method" });
  s = content("Systematic literature review: five streams, one missing link", "Literature & Method");
  const hdr = (t) => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.ink } } });
  const slr = [
    [hdr("Stream"), hdr("Key works"), hdr("What it offers"), hdr("Limitation for self-healing")],
    ["Data validation", "Schelter et al. 2018; Breck et al. 2019; Polyzotis et al. 2018", "Declarative quality checks, ML test rubrics", "Detects and reports; no repair"],
    ["Data observability", "Great Expectations; Monte Carlo; Soda; Gartner 2024", "Monitoring, lineage, anomaly alerts", "Alert-only; humans fix"],
    ["Orchestration", "Apache Airflow; Dagster", "DAG scheduling, retries, assets", "Retries are blind to data semantics"],
    ["Autonomic computing & SRE", "Kephart & Chess 2003; Beyer et al. 2016", "MAPE-K loop, error budgets", "Built for infrastructure, not data content"],
    ["Multi-agent LLM systems", "AutoGen (Wu 2023); MetaGPT (Hong 2024); LangChain", "Role-specialised cooperating agents", "Not applied to data repair with trust or cost governance"],
    ["Causality", "Pearl 2009; Seshia et al. 2022", "Causal graphs, root-cause reasoning", "Rarely used in pipeline RCA, which stays flat"],
  ];
  s.addTable(slr, { x: 0.6, y: 1.45, w: 12.1, colW: [2.2, 3.7, 3.0, 3.2], fontSize: 13, color: HEX.ink, fontFace: "Calibri",
    border: { type: "solid", color: HEX.line, pt: 0.75 }, fill: { color: "FFFFFF" }, rowH: 0.62, valign: "middle", margin: 0.08 });
  s.addText("Gap: no prior system closes the loop from detection to verified, trust-gated, cost-bounded repair that learns over time.",
    { x: 0.6, y: 6.25, w: 12.1, h: 0.5, fontSize: 15, bold: true, color: C.accent1, margin: 0, isTextBox: true });

  // ================================================================ 5 METHODOLOGY DSR
  s = content("Methodology: Design Science Research with agile iterations", "Literature & Method");
  const dsr = [
    ["1", "Identify problem", "Pipeline failures, MTTR, firefighting load (P1-P6)"],
    ["2", "Define objectives", "Targets for heal rate, MTTR, cost, false repairs"],
    ["3", "Design & build", "10 agents in Python, one contract each"],
    ["4", "Demonstrate", "6 fault scenarios on synthetic order data"],
    ["5", "Evaluate", "600 runs, 3 baselines, ablation, t-tests"],
  ];
  dsr.forEach((d, i) => {
    const x = 0.6 + i * 2.48;
    card(s, x, 1.6, 2.25, 3.0, i === 4 ? C.text1 : C.background2);
    s.addText(d[0], { x: x + 0.2, y: 1.75, w: 1, h: 0.8, fontFace: "Cambria", fontSize: 40, bold: true, color: i === 4 ? C.accent2 : C.accent1, margin: 0, isTextBox: true });
    s.addText(d[1], { x: x + 0.2, y: 2.6, w: 1.9, h: 0.5, fontSize: 17, bold: true, color: i === 4 ? C.background1 : C.text1, margin: 0, isTextBox: true });
    s.addText(d[2], { x: x + 0.2, y: 3.15, w: 1.9, h: 1.3, fontSize: 14, color: i === 4 ? "D5DCE4" : C.text2, margin: 0, valign: "top", isTextBox: true });
    if (i < 4) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 2.28, y: 2.95, w: 0.18, h: 0.26, fill: { color: C.accent4 }, line: { type: "none" } });
  });
  s.addText("Hevner et al. (2004): the artefact is the contribution, and it must be evaluated rigorously against the problem it addresses.",
    { x: 0.6, y: 4.95, w: 12.1, h: 0.5, fontSize: 15, italic: true, color: C.text2, margin: 0, isTextBox: true });
  card(s, 0.6, 5.6, 12.1, 1.2, C.background2);
  s.addText([
    { text: "Engineering rules applied:  ", options: { bold: true, color: HEX.ink } },
    { text: "single responsibility per agent; seeded RNG (42); idempotent repairs; fail-safe defaults (exceptions become DEGRADED, never crashes); every action logged in result[\"actions\"]; synthetic data only.", options: { color: "3A4A5E" } },
  ], { x: 0.85, y: 5.7, w: 11.6, h: 1.0, fontSize: 14, margin: 0, valign: "middle", isTextBox: true });

  // ================================================================ 6 AGENTIC LOOP
  s = content("The agentic loop: eight stages, one feedback cycle", "Literature & Method");
  const loop = [
    ["Perceive", "Ingest batch", fa.FaDatabase, HEX.ink],
    ["Detect", "5 rule families", fa.FaSearch, HEX.teal],
    ["Remember", "Signature recall", fa.FaBrain, HEX.teal],
    ["Diagnose", "Causal DAG walk", fa.FaProjectDiagram, HEX.teal],
    ["Deliberate", "Debate + Judge", fa.FaBalanceScale, HEX.amber],
    ["Act", "Trust + cost gate", fa.FaTools, HEX.amber],
    ["Verify", "Re-detect", fa.FaCheckCircle, HEX.teal],
    ["Learn", "Memory, ledger, report", fa.FaBook, HEX.ink],
  ];
  for (let i = 0; i < loop.length; i++) {
    const col = i % 4, row = Math.floor(i / 4);
    const x = row === 0 ? 0.6 + col * 3.1 : 0.6 + (3 - col) * 3.1;
    const y = 1.55 + row * 2.45;
    card(s, x, y, 2.75, 1.85, C.background2);
    s.addShape(pres.shapes.OVAL, { x: x + 0.2, y: y + 0.22, w: 0.62, h: 0.62, fill: { color: loop[i][3] }, line: { type: "none" } });
    s.addImage({ data: await icon(loop[i][2], "FFFFFF"), x: x + 0.35, y: y + 0.37, w: 0.32, h: 0.32 });
    s.addText(`${i + 1}  ${loop[i][0]}`, { x: x + 0.95, y: y + 0.25, w: 1.75, h: 0.55, fontSize: 18, bold: true, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
    s.addText(loop[i][1], { x: x + 0.2, y: y + 1.0, w: 2.4, h: 0.6, fontSize: 15, color: C.text2, margin: 0, isTextBox: true });
    if (row === 0 && col < 3) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 2.8, y: y + 0.75, w: 0.28, h: 0.3, fill: { color: C.accent4 }, line: { type: "none" } });
    if (row === 1 && col < 3) s.addShape(pres.shapes.LEFT_ARROW, { x: x - 0.33, y: y + 0.75, w: 0.28, h: 0.3, fill: { color: C.accent4 }, line: { type: "none" } });
  }
  s.addShape(pres.shapes.DOWN_ARROW, { x: 0.6 + 3 * 3.1 + 1.22, y: 3.45, w: 0.3, h: 0.5, fill: { color: C.accent4 }, line: { type: "none" } });
  s.addText("Learned plans feed the next run: a recurring incident takes the memory fast path and skips diagnosis and debate.",
    { x: 0.6, y: 6.35, w: 12.1, h: 0.45, fontSize: 14, italic: true, color: C.accent1, margin: 0, isTextBox: true });

  // ================================================================ 7 EVALUATION DESIGN
  s = content("Evaluation design: 600 seeded runs against three baselines", "Literature & Method");
  const scen = [["Nulls", "5-50% missing in 1-2 numeric columns"], ["Schema drift", "Renamed or retyped column, sometimes a new extra column"],
    ["Volume anomaly", "Only 10-45% of rows arrive (transient)"], ["Outliers", "2-8% of amounts corrupted x100 or x1000"],
    ["Empty batch", "Zero rows delivered (transient)"], ["Compound", "Outliers + nulls + schema drift together"]];
  s.addText("Fault scenarios (100 runs each)", { x: 0.6, y: 1.45, w: 6, h: 0.45, fontSize: 18, bold: true, color: C.text1, margin: 0, isTextBox: true });
  scen.forEach((sc, i) => {
    const y = 2.0 + i * 0.75;
    card(s, 0.6, y, 6.0, 0.65, C.background2);
    s.addText(sc[0], { x: 0.8, y, w: 1.8, h: 0.65, fontSize: 15, bold: true, color: C.accent1, margin: 0, valign: "middle", isTextBox: true });
    s.addText(sc[1], { x: 2.6, y, w: 3.9, h: 0.65, fontSize: 14, color: C.text2, margin: 0, valign: "middle", isTextBox: true });
  });
  s.addText("Baselines", { x: 7.0, y: 1.45, w: 5.7, h: 0.45, fontSize: 18, bold: true, color: C.text1, margin: 0, isTextBox: true });
  s.addText([
    { text: "Rule-based retry: re-pull the batch up to 3 times", options: { bullet: true, breakLine: true } },
    { text: "Observe-only: detect and alert, no fix", options: { bullet: true, breakLine: true } },
    { text: "Fixed repairer: one strategy, no trust gate, no debate, flat diagnosis", options: { bullet: true } },
  ], { x: 7.0, y: 1.95, w: 5.7, h: 1.6, fontSize: 15, color: C.text2, margin: 0, paraSpaceAfter: 6, valign: "top", isTextBox: true });
  s.addText("Metrics", { x: 7.0, y: 3.7, w: 5.7, h: 0.45, fontSize: 18, bold: true, color: C.text1, margin: 0, isTextBox: true });
  s.addText([
    { text: "AHR = healed / faulty runs", options: { bullet: true, breakLine: true } },
    { text: "False repair rate: healed but wrong vs. ground truth (>5% of rows off by >1%, or >10% rows lost)", options: { bullet: true, breakLine: true } },
    { text: "MTTR (ms), cost per 100 runs (notional USD), escalation rate", options: { bullet: true, breakLine: true } },
    { text: "Ablation of each innovation; paired t-test, p < 0.05", options: { bullet: true } },
  ], { x: 7.0, y: 4.2, w: 5.7, h: 2.5, fontSize: 15, color: C.text2, margin: 0, paraSpaceAfter: 6, valign: "top", isTextBox: true });

  // ================================================================ 8 TECHNOLOGY
  pres.addSection({ title: "Technology, Gaps & Innovation" });
  s = content("Technology stack", "Technology, Gaps & Innovation");
  const tech = [
    [fa.FaPython, "Language", "Python 3.13 (3.11+ supported)"],
    [fa.FaTable, "Data", "pandas, NumPy: batch simulation and repair"],
    [fa.FaRobot, "Agent framework", "Custom agent classes; extensible to LangGraph, CrewAI, AutoGen"],
    [fa.FaProjectDiagram, "Causal modelling", "NetworkX DiGraph: ancestors, shortest path, topological order"],
    [fa.FaChartBar, "Statistics & charts", "SciPy paired t-tests; Matplotlib figures"],
    [fa.FaVial, "Testing", "pytest + coverage: 13 tests, 77% of agents.py"],
    [fa.FaGitAlt, "Reproducibility", "Seeded RNG, Git, Jupyter / Colab / Docker runtime"],
    [fa.FaServer, "Production path", "Airflow, Dagster, Great Expectations, PostgreSQL, FastAPI, Slack"],
  ];
  for (let i = 0; i < tech.length; i++) {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.6 + col * 6.15, y = 1.5 + row * 1.32;
    card(s, x, y, 5.95, 1.15, C.background2);
    await badge(s, tech[i][0], x + 0.22, y + 0.26);
    s.addText(tech[i][1], { x: x + 1.05, y: y + 0.12, w: 4.7, h: 0.42, fontSize: 16, bold: true, color: C.text1, margin: 0, isTextBox: true });
    s.addText(tech[i][2], { x: x + 1.05, y: y + 0.54, w: 4.75, h: 0.5, fontSize: 14, color: C.text2, margin: 0, valign: "top", isTextBox: true });
  }

  // ================================================================ 9 RESEARCH GAP
  s = content("Research gaps and how AURA-Pipe closes them", "Technology, Gaps & Innovation");
  const gaps = [
    ["G1", "Tools alert but do not act", "Gartner 2024; Breck 2019", "Repairer + TrustScoredRepairer"],
    ["G2", "Pipelines never learn from incidents", "Sculley et al. 2015", "MemoryAgent, signature recall"],
    ["G3", "Flat RCA misses cascading failures", "Pearl 2009; Seshia 2022", "CausalDiagnoser (DAG)"],
    ["G4", "One repair strategy, no deliberation", "Hutter et al. 2019", "Debate protocol + Judge"],
    ["G5", "No cost or trust governance", "FinOps 2023; Google SRE 2016", "Cost-aware + trust gate"],
    ["G6", "Reactive only, no pre-emption", "Predictive-maintenance work", "Predictive Sentinel"],
  ];
  gaps.forEach((g, i) => {
    const y = 1.45 + i * 0.86;
    card(s, 0.6, y, 12.1, 0.74, C.background2);
    s.addText(g[0], { x: 0.8, y, w: 0.7, h: 0.74, fontSize: 16, bold: true, color: C.accent3, margin: 0, valign: "middle", isTextBox: true });
    s.addText(g[1], { x: 1.5, y, w: 4.3, h: 0.74, fontSize: 15, bold: true, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
    s.addText(g[2], { x: 5.85, y, w: 2.9, h: 0.74, fontSize: 13, color: C.accent4, margin: 0, valign: "middle", isTextBox: true });
    s.addShape(pres.shapes.RIGHT_ARROW, { x: 8.8, y: y + 0.24, w: 0.35, h: 0.26, fill: { color: C.accent1 }, line: { type: "none" } });
    s.addText(g[3], { x: 9.3, y, w: 3.3, h: 0.74, fontSize: 15, bold: true, color: C.accent1, margin: 0, valign: "middle", isTextBox: true });
  });
  s.addText("Also unaddressed elsewhere: proactive fault injection (I1), replayable state (I8), automatic post-mortems (I10).",
    { x: 0.6, y: 6.7, w: 12.1, h: 0.3, fontSize: 13, italic: true, color: C.text2, margin: 0, isTextBox: true });

  // ================================================================ 10 INNOVATIONS
  s = content("Ten agentic innovations, each with measured evidence", "Technology, Gaps & Innovation");
  const abl = R.ablation;
  const dpp = (k, m) => ((abl[k][m] - P[m]) * 100);
  const inv = [
    ["I1", "Chaos Monkey", `Injected ${MS.injected} faults in ${MS.batches} batches; all detected, 0 false alarms`],
    ["I2", "Learning Memory", `Recurring incidents ${pct(MS.mttr_reduction, 0)} faster; ${pct(MS.memory_hit_rate, 0)} recall rate`],
    ["I3", "Predictive Sentinel", `Warned ${SN.lead_mean.toFixed(1)} batches before breach in ${SN.warned_before_breach}/${SN.trials} streams`],
    ["I4", "Trust-Scored Repair", `Removing the gate raises false repairs by ${dpp("I4 Trust", "FRR").toFixed(1)} pp`],
    ["I5", "Debate Protocol", `Guards against a bad default: ${dpp("I5 Debate (conservative only)", "correct_heal_rate").toFixed(1)} pp without it`],
    ["I6", "SLA Prioritisation", `P0/P1 budget headroom: ${dpp("I6 SLA", "correct_heal_rate").toFixed(1)} pp correct heals without it`],
    ["I7", "Causal DAG Diagnoser", `${dpp("I7 Causal DAG", "correct_heal_rate").toFixed(1)} pp correct heals with flat RCA`],
    ["I8", "Replay Ledger", `${R.audit.mean_snapshots.toFixed(1)} state snapshots per run for time-travel debugging`],
    ["I9", "Cost-Aware Healer", `$${P.cost_per_100.toFixed(2)} per 100 runs; hard per-run ceiling`],
    ["I10", "Incident Narrator", `${R.audit.reports}/600 runs produced a Markdown post-mortem`],
  ];
  inv.forEach((v, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.6 + col * 6.15, y = 1.45 + row * 1.07;
    card(s, x, y, 5.95, 0.93, C.background2);
    s.addShape(pres.shapes.OVAL, { x: x + 0.17, y: y + 0.17, w: 0.6, h: 0.6, fill: { color: C.accent1 }, line: { type: "none" } });
    s.addText(v[0], { x: x + 0.17, y: y + 0.17, w: 0.6, h: 0.6, fontSize: 13, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true });
    s.addText(v[1], { x: x + 0.95, y: y + 0.07, w: 4.9, h: 0.38, fontSize: 15, bold: true, color: C.text1, margin: 0, isTextBox: true });
    s.addText(v[2], { x: x + 0.95, y: y + 0.45, w: 4.9, h: 0.42, fontSize: 13, color: C.text2, margin: 0, isTextBox: true });
  });

  // ================================================================ 11 RESULTS HEADLINE
  pres.addSection({ title: "Result" });
  s = content("Result: 77% healed correctly, 0.2% false repairs", "Result");
  const stats = [
    [pct(P.correct_heal_rate), "correct auto-heals", `vs ${pct(RT.correct_heal_rate, 0)} retry-only`],
    [pct(P.FRR), "false repair rate", `vs ${pct(FX.FRR)} fixed repairer`],
    [`${P.MTTR_mean_ms.toFixed(1)} ms`, "mean time to recovery", `± ${P.MTTR_std_ms.toFixed(1)} ms (automated part)`],
    [`$${P.cost_per_100.toFixed(2)}`, "cost per 100 runs", `vs $${RT.cost_per_100.toFixed(2)} retry-only`],
  ];
  stats.forEach((st, i) => {
    const y = 1.45 + i * 1.33;
    s.addText(st[0], { x: 0.6, y, w: 3.4, h: 0.7, fontFace: "Cambria", fontSize: 38, bold: true, color: i === 1 ? C.accent2 : C.accent1, margin: 0, isTextBox: true });
    s.addText([{ text: st[1], options: { bold: true, color: HEX.ink, breakLine: true } }, { text: st[2], options: { color: HEX.grey } }],
      { x: 0.6, y: y + 0.68, w: 3.6, h: 0.55, fontSize: 13, margin: 0, isTextBox: true });
  });
  const sysNames = ["AURA-Pipe", "Fixed repairer", "Retry-only", "Observe-only"];
  const sysKeys = ["AURA-Pipe (proposed)", "Fixed repairer", "Rule-based retry", "Observe-only"];
  const series = [
    ["Correct heal", (o) => o.correct_heal_rate],
    ["False repair", (o) => o.AHR - o.correct_heal_rate],
    ["Escalated", (o) => o.escalation_rate],
    ["Degraded", (o) => o.degraded_rate],
  ].map(([name, f]) => ({ name, labels: sysNames, values: sysKeys.map((k) => +(f(R.systems[k].overall) * 100).toFixed(1)) }));
  s.addChart(pres.charts.BAR, series, {
    x: 4.5, y: 1.4, w: 8.2, h: 5.4, barDir: "bar", barGrouping: "stacked", chartColors: [HEX.teal, HEX.coral, HEX.amber, HEX.grey],
    showValue: true, dataLabelPosition: "ctr", dataLabelColor: "FFFFFF", dataLabelFormatCode: '[<3]"";0', showLegend: true, legendPos: "b",
    showTitle: true, title: "Outcome of 600 faulty runs (%)", valAxisMaxVal: 100, catAxisOrientation: "maxMin", ...axisOpts(),
  });
  s.addNotes(`Paired t-tests on correct heals: vs retry-only +${(R.ttests["Rule-based retry"].correct.mean_diff * 100).toFixed(1)} pp (p=${R.ttests["Rule-based retry"].correct.p.toExponential(1)}); vs fixed repairer +${(R.ttests["Fixed repairer"].correct.mean_diff * 100).toFixed(1)} pp (p=${R.ttests["Fixed repairer"].correct.p.toFixed(4)}). The fixed repairer heals as many runs but ${pct(FX.FRR)} of its heals are wrong. MTTR is wall-clock for the automated loop only; human response time in the baselines is not simulated.`);

  // ================================================================ 12 BY SCENARIO
  s = content("By scenario: transient and lineage faults all healed", "Result");
  const SCN = ["nulls", "schema_drift", "volume_anomaly", "outliers", "empty_batch", "compound"];
  const SCL = ["Nulls", "Schema drift", "Volume", "Outliers", "Empty batch", "Compound"];
  const bySc = sysKeys.slice(0, 3).map((k, i) => ({ name: sysNames[i], labels: SCL, values: SCN.map((c) => +(R.systems[k][c].correct_heal_rate * 100).toFixed(0)) }));
  s.addChart(pres.charts.BAR, bySc, {
    x: 0.6, y: 1.4, w: 8.0, h: 5.4, barDir: "col", barGrouping: "clustered", chartColors: [HEX.teal, HEX.amber, HEX.grey],
    showValue: true, dataLabelPosition: "outEnd", dataLabelColor: "3A4A5E", showLegend: true, legendPos: "b", barGapWidthPct: 60,
    showTitle: true, title: "Correctly healed runs by scenario (%)", valAxisMinVal: 0, valAxisMaxVal: 110, valAxisHidden: true, ...axisOpts(), valGridLine: { style: "none" },
  });
  const ps = R.systems["AURA-Pipe (proposed)"];
  card(s, 8.95, 1.45, 3.75, 5.3, C.background2);
  s.addText([
    { text: "What the numbers say", options: { bold: true, fontSize: 17, color: HEX.ink, breakLine: true } },
    { text: "Volume, empty and outlier faults: 100% healed, outliers recomputed from lineage (amount = quantity x price).", options: { bullet: true, breakLine: true } },
    { text: `Nulls: ${pct(ps.nulls.escalation_rate, 0)} escalated where too many rows had no recoverable value.`, options: { bullet: true, breakLine: true } },
    { text: `Schema drift: ${pct(ps.schema_drift.escalation_rate, 0)} escalated, ambiguous renames such as 'px'.`, options: { bullet: true, breakLine: true } },
    { text: `Compound: hardest case, ${pct(ps.compound.correct_heal_rate, 0)} vs 1% for the fixed repairer.`, options: { bullet: true } },
  ], { x: 9.15, y: 1.6, w: 3.4, h: 5.0, fontSize: 14, color: HEX.ink, margin: 0, paraSpaceAfter: 8, valign: "top", isTextBox: true });

  // ================================================================ 13 TRUST + ABLATION
  s = content("Trust gate and ablation: correctness over raw heal count", "Result");
  const sw = R.threshold_sweep;
  s.addChart(pres.charts.LINE, [
    { name: "Correct heals", labels: sw.map((p) => p.threshold.toFixed(1)), values: sw.map((p) => +(p.correct_heal_rate * 100).toFixed(1)) },
    { name: "False repair rate", labels: sw.map((p) => p.threshold.toFixed(1)), values: sw.map((p) => +(p.FRR * 100).toFixed(1)) },
    { name: "Escalations", labels: sw.map((p) => p.threshold.toFixed(1)), values: sw.map((p) => +(p.escalation_rate * 100).toFixed(1)) },
  ], { x: 0.6, y: 1.4, w: 6.2, h: 5.0, chartColors: [HEX.teal, HEX.coral, HEX.amber], lineSize: 2.5, lineDataSymbolSize: 7,
    showLegend: true, legendPos: "b", showTitle: true, title: "Trust threshold sweep (% of runs)", valAxisMaxVal: 100, ...axisOpts() });
  s.addText("Gate set at 0.6: false repairs fall from 7.1% to 0.2% for a 6 pp drop in heals.", { x: 0.6, y: 6.45, w: 6.2, h: 0.4, fontSize: 13, italic: true, color: C.text2, margin: 0, isTextBox: true });
  const ablRows = [[hdr("Innovation removed"), hdr("Correct heals"), hdr("False repairs")]];
  ["I4 Trust", "I5 Debate (conservative only)", "I7 Causal DAG", "I6 SLA", "I2 Memory"].forEach((k) => {
    const dc = dpp(k, "correct_heal_rate"), df = dpp(k, "FRR");
    ablRows.push([k.replace(" (conservative only)", " (fixed default)"),
      { text: (dc >= 0 ? "+" : "") + dc.toFixed(1) + " pp", options: { color: dc < -0.05 ? HEX.coral : HEX.ink } },
      { text: (df >= 0 ? "+" : "") + df.toFixed(1) + " pp", options: { color: df > 0.05 ? HEX.coral : HEX.ink } }]);
  });
  s.addTable(ablRows, { x: 7.2, y: 1.5, w: 5.5, colW: [2.7, 1.4, 1.4], fontSize: 13, color: HEX.ink, rowH: 0.5,
    border: { type: "solid", color: HEX.line, pt: 0.75 }, valign: "middle", margin: 0.08 });
  s.addText("Memory changes no outcome but cuts cost (+15% without it) and MTTR on repeats. Sentinel, ledger, narrator and cost gate change no outcome here: their value is foresight, audit and a spending ceiling.",
    { x: 7.2, y: 4.75, w: 5.5, h: 1.6, fontSize: 14, color: C.text2, margin: 0, valign: "top", isTextBox: true });

  // ================================================================ 14 MEMORY + SENTINEL
  s = content("Learning and foresight: memory and sentinel", "Result");
  const mps = MS.per_scenario, mk = SCN.filter((k) => mps[k]);
  s.addChart(pres.charts.BAR, [
    { name: "First seen", labels: mk.map((k) => SCL[SCN.indexOf(k)]), values: mk.map((k) => +mps[k].full_ms.toFixed(1)) },
    { name: "Recalled from memory", labels: mk.map((k) => SCL[SCN.indexOf(k)]), values: mk.map((k) => +mps[k].memory_ms.toFixed(1)) },
  ], { x: 0.6, y: 1.4, w: 7.0, h: 5.4, barDir: "col", barGrouping: "clustered", chartColors: [HEX.grey, HEX.teal], showValue: true,
    dataLabelPosition: "outEnd", dataLabelColor: "3A4A5E", dataLabelFormatCode: "0.0", showLegend: true, legendPos: "b",
    showTitle: true, title: "MTTR on recurring incidents, chaos stream (ms)", ...axisOpts() });
  const side = [
    [`-${pct(MS.mttr_reduction, 0)}`, "MTTR on recalled incidents", `${MS.mttr_full_ms.toFixed(1)} to ${MS.mttr_memory_ms.toFixed(1)} ms, Welch p = ${MS.welch_p.toExponential(0)}`],
    [`${SN.lead_mean.toFixed(1)} batches`, "early warning from the sentinel", `${SN.warned_before_breach}/${SN.trials} drifting streams; 0 false alarms on 100 stable ones`],
    [pct(MS.AHR, 0), "heal rate in the mixed chaos stream", `${MS.injected} injected faults over ${MS.batches} batches`],
  ];
  side.forEach((st, i) => {
    const y = 1.5 + i * 1.75;
    card(s, 8.0, y, 4.7, 1.55, C.background2);
    s.addText(st[0], { x: 8.2, y: y + 0.1, w: 4.3, h: 0.65, fontFace: "Cambria", fontSize: 30, bold: true, color: C.accent1, margin: 0, isTextBox: true });
    s.addText([{ text: st[1], options: { bold: true, color: HEX.ink, breakLine: true } }, { text: st[2], options: { color: "3A4A5E" } }],
      { x: 8.2, y: y + 0.75, w: 4.35, h: 0.75, fontSize: 13, margin: 0, valign: "top", isTextBox: true });
  });

  // ================================================================ 15 TARGETS
  s = content("Targets vs achieved: three of five met", "Result");
  const met = (ok) => ({ text: ok ? "Met" : "Not met", options: { bold: true, color: ok ? HEX.teal : HEX.coral } });
  const tgt = [
    [hdr("Metric"), hdr("Rule-based baseline"), hdr("Target"), hdr("Achieved"), hdr("Status")],
    ["Auto-heal rate", pct(RT.AHR, 0), "≥ 90%", `${pct(P.AHR)} (${pct(MS.AHR, 0)} chaos stream)`, met(false)],
    ["MTTR (automated)", "~30 min with human", "< 100 ms", `${P.MTTR_mean_ms.toFixed(1)} ms`, met(true)],
    ["Cost per 100 runs", `$${RT.cost_per_100.toFixed(2)}`, "< $5.00", `$${P.cost_per_100.toFixed(2)}`, met(true)],
    ["False repair rate", "Unknown", "< 5%", pct(P.FRR), met(true)],
    ["Human escalation rate", "100% (observe-only)", "< 15%", pct(P.escalation_rate), met(false)],
  ];
  s.addTable(tgt, { x: 0.6, y: 1.5, w: 12.1, colW: [2.8, 2.6, 1.6, 3.6, 1.5], fontSize: 15, color: HEX.ink, rowH: 0.62,
    border: { type: "solid", color: HEX.line, pt: 0.75 }, valign: "middle", margin: 0.1 });
  card(s, 0.6, 5.5, 12.1, 1.3, C.background2);
  s.addText("The two misses share one cause: the trust gate escalates ambiguous schema renames and unrecoverable nulls rather than guess. Lowering the gate to 0 would reach 89.5% heals but 7.1% false repairs, a trade this project chose not to make.",
    { x: 0.85, y: 5.6, w: 11.6, h: 1.1, fontSize: 15, color: C.text1, margin: 0, valign: "middle", isTextBox: true });

  // ================================================================ 16 APPLICATIONS
  pres.addSection({ title: "Applications & Close" });
  s = content("Applications", "Applications & Close");
  const apps = [
    [fa.FaShoppingCart, "E-commerce & retail", "Order, inventory and pricing feeds healed before dashboards refresh"],
    [fa.FaUniversity, "Banking & fintech", "Trust gate and ledger give regulators an auditable repair trail"],
    [fa.FaHeartbeat, "Healthcare data", "Escalate-don't-guess on low confidence protects clinical records"],
    [fa.FaIndustry, "IoT & manufacturing", "Sentinel warns of sensor drift before thresholds break"],
    [fa.FaBrain, "ML feature pipelines", "Clean training and serving data; fewer silent model regressions"],
    [fa.FaCloud, "Cloud data platforms", "Cost-aware healing fits FinOps budgets on Snowflake / BigQuery / Databricks"],
  ];
  for (let i = 0; i < apps.length; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 0.6 + col * 4.1, y = 1.5 + row * 2.65;
    card(s, x, y, 3.85, 2.4, C.background2);
    await badge(s, apps[i][0], x + 0.25, y + 0.25, 0.7);
    s.addText(apps[i][1], { x: x + 0.25, y: y + 1.05, w: 3.4, h: 0.45, fontSize: 17, bold: true, color: C.text1, margin: 0, isTextBox: true });
    s.addText(apps[i][2], { x: x + 0.25, y: y + 1.5, w: 3.4, h: 0.8, fontSize: 14, color: C.text2, margin: 0, valign: "top", isTextBox: true });
  }

  // ================================================================ 17 CONCLUSION
  s = pres.addSlide({ masterName: "DARK", sectionTitle: "Applications & Close" });
  s.addText("Conclusion", { x: 0.8, y: 0.6, w: 11.7, h: 0.9, fontFace: "Cambria", fontSize: 36, bold: true, color: C.background1, margin: 0, isTextBox: true });
  const concl = [
    [pct(P.correct_heal_rate, 0), `correct heals, +${(R.ttests["Rule-based retry"].correct.mean_diff * 100).toFixed(0)} pp over retry-only (p < 0.001)`],
    [pct(P.FRR), "false repairs, down from 5.4% without trust and debate"],
    [`${P.MTTR_mean_ms.toFixed(0)} ms`, "automated recovery; 43% faster again on recurring incidents"],
  ];
  concl.forEach((c, i) => {
    const x = 0.8 + i * 4.0;
    s.addText(c[0], { x, y: 1.9, w: 3.7, h: 1.0, fontFace: "Cambria", fontSize: 46, bold: true, color: C.accent1, margin: 0, isTextBox: true });
    s.addText(c[1], { x, y: 2.95, w: 3.6, h: 1.0, fontSize: 15, color: "FFFFFF", margin: 0, valign: "top", isTextBox: true });
  });
  s.addText("A team of specialised, cooperating agents can close the loop from detection to verified repair. The decisive ingredient is not more repair power but knowing when not to repair: trust-scored, causally ordered, cost-bounded action that learns from every incident.",
    { x: 0.8, y: 4.4, w: 11.7, h: 1.4, fontSize: 18, color: "BFD8D5", margin: 0, valign: "top", isTextBox: true });
  s.addText("Limitations: synthetic data only; one table schema; notional cost model; MTTR excludes human response time.",
    { x: 0.8, y: 6.1, w: 11.7, h: 0.5, fontSize: 13, italic: true, color: HEX.grey, margin: 0, isTextBox: true });

  // ================================================================ 18 FUTURE SCOPE
  s = content("Future scope", "Applications & Close");
  const fut = [
    [fa.FaComments, "LLM semantic schema mapping", "Resolve renames like 'px' or 'order_value_usd' from column meaning, the main source of escalations"],
    [fa.FaUserCheck, "Human feedback into memory", "Store human-approved fixes so an escalated incident heals by itself next time"],
    [fa.FaPlug, "Real connectors", "Airflow / Dagster operators, Great Expectations suites, PostgreSQL, Slack approvals"],
    [fa.FaSitemap, "Learned causal graphs", "Discover the DAG from lineage metadata instead of declaring it by hand"],
    [fa.FaTachometerAlt, "Live dashboard", "Five-tab Jupyter GUI: Summary, Causal DAG, Chaos, Replay, Reports"],
    [fa.FaFlask, "Real-world evaluation", "Benchmarks on public pipeline-incident data; target venues IEEE Big Data, VLDB Demo, DEEM"],
  ];
  for (let i = 0; i < fut.length; i++) {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.6 + col * 6.15, y = 1.5 + row * 1.75;
    card(s, x, y, 5.95, 1.55, C.background2);
    await badge(s, fut[i][0], x + 0.25, y + 0.3);
    s.addText(fut[i][1], { x: x + 1.1, y: y + 0.15, w: 4.65, h: 0.45, fontSize: 16, bold: true, color: C.text1, margin: 0, isTextBox: true });
    s.addText(fut[i][2], { x: x + 1.1, y: y + 0.6, w: 4.65, h: 0.85, fontSize: 14, color: C.text2, margin: 0, valign: "top", isTextBox: true });
  }

  // ================================================================ 19 REFERENCES
  s = content("Key references", "Applications & Close");
  const refs = [
    "Hevner, A. R., March, S. T., Park, J., & Ram, S. (2004). Design science in information systems research. MIS Quarterly, 28(1).",
    "Kephart, J. O., & Chess, D. M. (2003). The vision of autonomic computing. IEEE Computer, 36(1).",
    "Sculley, D., et al. (2015). Hidden technical debt in machine learning systems. NeurIPS.",
    "Breck, E., et al. (2019). The ML test score: a rubric for ML production readiness. IEEE BigData.",
    "Schelter, S., et al. (2018). Automating large-scale data quality verification. VLDB.",
    "Polyzotis, N., et al. (2018). Data management challenges in production machine learning. SIGMOD.",
    "Pearl, J. (2009). Causality: Models, Reasoning, and Inference (2nd ed.). Cambridge University Press.",
    "Wu, Q., et al. (2023). AutoGen: enabling next-gen LLM applications via multi-agent conversation. arXiv:2308.08155.",
    "Hong, S., et al. (2024). MetaGPT: meta programming for a multi-agent collaborative framework. ICLR.",
    "Beyer, B., et al. (2016). Site Reliability Engineering. O'Reilly.  |  FinOps Foundation (2023). FinOps Framework.",
  ];
  s.addText(refs.map((r, i) => ({ text: r, options: { breakLine: i < refs.length - 1 } })),
    { x: 0.6, y: 1.45, w: 12.1, h: 5.4, fontSize: 14, color: C.text2, margin: 0, paraSpaceAfter: 7, valign: "top", isTextBox: true });

  fs.mkdirSync("D:/Resherch Project/deliverables", { recursive: true });
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})();
