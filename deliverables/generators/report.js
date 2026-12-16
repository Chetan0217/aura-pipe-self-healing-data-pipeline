const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell, WidthType, ShadingType,
  ImageRun, PageBreak, TableOfContents, Footer, PageNumber, LevelFormat, BorderStyle, Header,
} = require("docx");

const ROOT = process.env.AURA_ROOT || "D:/Resherch Project";
const R = JSON.parse(fs.readFileSync(ROOT + "/results/results.json", "utf8"));
const FIG = ROOT + "/results/figs/";
const P = R.systems["AURA-Pipe (proposed)"], F = R.systems["Fixed repairer"], RT = R.systems["Rule-based retry"], OB = R.systems["Observe-only"];
const MS = R.memory_stream, SN = R.sentinel, AB = R.ablation;
const pct = (v, d = 1) => (v * 100).toFixed(d) + "%";
const pp = (k, m) => { const v = (AB[k][m] - P.overall[m]) * 100; return (v >= 0 ? "+" : "") + v.toFixed(1) + " pp"; };
const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
const sci = (p) => { if (p >= 0.001) return p.toFixed(4); const [m, e] = p.toExponential(1).split("e"); return m + " × 10" + e.replace("+", "").split("").map((c) => SUP[c]).join(""); };

const FONT = "Times New Roman", HFONT = "Cambria", INK = "13233A", TEAL = "0E8F82";
const CONTENT_W = 9026; // A4 with 1" margins

// ------------------------------------------------------------ helpers
const runs = (t) => {
  // **bold** and *italic* inline markup
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0, m;
  while ((m = re.exec(t))) {
    if (m.index > last) out.push(new TextRun(t.slice(last, m.index)));
    const s = m[0];
    out.push(s.startsWith("**") ? new TextRun({ text: s.slice(2, -2), bold: true }) : new TextRun({ text: s.slice(1, -1), italics: true }));
    last = m.index + s.length;
  }
  if (last < t.length) out.push(new TextRun(t.slice(last)));
  return out;
};
const p = (t, o = {}) => new Paragraph({ children: runs(t), alignment: AlignmentType.JUSTIFIED, ...o });
const h1 = (t, brk = true) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)], pageBreakBefore: brk });
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const h3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const bl = (t) => new Paragraph({ children: runs(t), numbering: { reference: "bul", level: 0 }, alignment: AlignmentType.JUSTIFIED });
const nl = (t, ref = "num") => new Paragraph({ children: runs(t), numbering: { reference: ref, level: 0 }, alignment: AlignmentType.JUSTIFIED });
let figN = 0, tabN = 0;
const caption = (t) => new Paragraph({ children: [new TextRun({ text: t, italics: true, size: 20, color: "3A4A5E" })], alignment: AlignmentType.CENTER, spacing: { before: 40, after: 160 } });
function fig(file, wIn, text, ratio) {
  figN++;
  const buf = fs.readFileSync(FIG + file);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const width = wIn * 96, height = Math.round(width * h / w);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120 },
      children: [new ImageRun({ type: "png", data: buf, transformation: { width, height }, altText: { title: text, description: text, name: file } })] }),
    caption(`Figure ${figN}: ${text}`),
  ];
}
const border = { style: BorderStyle.SINGLE, size: 4, color: "B8C2CC" };
const borders = { top: border, bottom: border, left: border, right: border };
function table(head, rows, widths, title) {
  tabN++;
  const total = widths.reduce((a, b) => a + b, 0);
  const cell = (t, i, isHead) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA },
    shading: isHead ? { fill: INK, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ spacing: { line: 240, lineRule: "auto", before: 0, after: 0 },
      children: isHead ? [new TextRun({ text: String(t), bold: true, color: "FFFFFF", size: 20 })] : runs(String(t)).map((r) => { r.root?.forEach?.(() => {}); return r; }) })],
  });
  return [
    new Paragraph({ children: [new TextRun({ text: `Table ${tabN}: ${title}`, italics: true, size: 20, color: "3A4A5E" })], alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 } }),
    new Table({
      width: { size: total, type: WidthType.DXA }, columnWidths: widths,
      rows: [new TableRow({ tableHeader: true, children: head.map((t, i) => cell(t, i, true)) }),
        ...rows.map((r) => new TableRow({ children: r.map((t, i) => cell(t, i, false)) }))],
    }),
    new Paragraph({ children: [], spacing: { before: 0, after: 0, line: 200, lineRule: "auto" } }),
  ];
}
const code = (lines) => lines.map((l) => new Paragraph({ spacing: { line: 240, lineRule: "auto", before: 0, after: 0 }, shading: { fill: "F1F4F6", type: ShadingType.CLEAR, color: "auto" },
  children: [new TextRun({ text: l || " ", font: "Consolas", size: 18 })] }));

// ------------------------------------------------------------ content
const ps = P, sc = (s, k = "correct_heal_rate") => pct(P[s][k], 0);
const body = [];
const add = (...xs) => xs.flat().forEach((x) => body.push(x));

// ---------- Title page
const LOGO = ROOT + "/deliverables/assets/";
const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
const tp = (text, size, o = {}, before = 0) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before, after: 0, line: 240, lineRule: "auto" },
  children: [new TextRun({ text, size, bold: true, font: "Times New Roman", color: "000000", ...o })] });
// Title page in the department's format: DoT logo left, SPPU emblem right, bold Times New Roman, page border
const titlePage = [
  new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: [CONTENT_W / 2, CONTENT_W / 2],
    borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
    rows: [new TableRow({ children: [
      new TableCell({ borders: noBorders, width: { size: CONTENT_W / 2, type: WidthType.DXA }, children: [new Paragraph({ alignment: AlignmentType.LEFT, indent: { left: 200 }, children: [
        new ImageRun({ type: "jpg", data: fs.readFileSync(LOGO + "dot_logo.jpg"), transformation: { width: 122, height: 180 }, altText: { title: "DoT logo", description: "Department of Technology logo", name: "dot_logo" } })] })] }),
      new TableCell({ borders: noBorders, width: { size: CONTENT_W / 2, type: WidthType.DXA }, children: [new Paragraph({ alignment: AlignmentType.RIGHT, indent: { right: 100 }, children: [
        new ImageRun({ type: "png", data: fs.readFileSync(LOGO + "sppu_emblem.png"), transformation: { width: 239, height: 180 }, altText: { title: "SPPU logo", description: "Savitribai Phule Pune University emblem", name: "sppu_emblem" } })] })] }),
    ] })] }),
  tp("SAVITRIBAI PHULE PUNE UNIVERSITY", 32, {}, 500),
  tp("DEPARTMENT OF TECHNOLOGY", 28, {}, 40),
  tp("RESEARCH PROJECT REPORT", 40, {}, 360),
  tp("For", 26, {}, 240),
  tp("MSc Data Science Research Work", 30, {}, 160),
  tp("On", 28, {}, 240),
  tp("Self-Healing Data Pipeline Using Agentic AI", 30, { italics: true }, 160),
  tp("Submitted By", 28, {}, 400),
  tp("Chetan Mehta", 30, { italics: true }, 160),
  tp("Roll No.: DS25MS10", 24, { bold: false }, 60),
  tp("Under the Guidance of", 28, {}, 400),
  tp("Dr Nilesh Joshi", 32, {}, 160),
  tp("Academic Year 2026-27", 28, {}, 400),
];

// ---------- Certificate (department format); fill CERT once confirmed, blanks print as lines
const CERT = { semester: "III", semesterWord: "third", coordinator: "Dr. Madhavi Chaudhary", hod: "Dr. Somnath Nandi" };
const blank = (v, n = 18) => v || "_".repeat(n);
const ct = (text, size, o = {}, before = 0, align = AlignmentType.CENTER) => new Paragraph({ alignment: align, spacing: { before, after: 0, line: 240, lineRule: "auto" },
  children: [new TextRun({ text, size, font: "Times New Roman", color: "000000", ...o })] });
const sig = (name, role, align) => [ct(name, 24, { bold: true }, 0, align), ct(role, 24, { bold: true }, 40, align)];
const half = CONTENT_W / 2;
const certPage = [
  new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: [half, half],
    borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
    rows: [new TableRow({ children: [
      new TableCell({ borders: noBorders, width: { size: half, type: WidthType.DXA }, children: [new Paragraph({ alignment: AlignmentType.LEFT, children: [
        new ImageRun({ type: "png", data: fs.readFileSync(LOGO + "sppu_emblem.png"), transformation: { width: 199, height: 150 }, altText: { title: "SPPU logo", description: "Savitribai Phule Pune University emblem", name: "sppu_emblem_cert" } })] })] }),
      new TableCell({ borders: noBorders, width: { size: half, type: WidthType.DXA }, children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [
        new ImageRun({ type: "jpg", data: fs.readFileSync(LOGO + "dot_logo.jpg"), transformation: { width: 82, height: 120 }, altText: { title: "DoT logo", description: "Department of Technology logo", name: "dot_logo_cert" } })] })] }),
    ] })] }),
  ct("Savitribai Phule Pune University", 36, { bold: true }, 400),
  ct("Department of Technology", 36, {}, 80),
  ct("M.Sc. Data Science", 28, {}, 80),
  ct(`Semester – ${blank(CERT.semester, 6)}`, 26, { bold: true }, 80),
  ct("CERTIFICATE", 30, { bold: true }, 400),
  ct("Date: ______________________", 24, { bold: true }, 240, AlignmentType.RIGHT),
  new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { before: 480, after: 0, line: 360, lineRule: "auto" }, children: [
    new TextRun({ text: "This is to certify that the project work entitled ", size: 24 }),
    new TextRun({ text: "“Self-Healing Data Pipeline Using Agentic AI”", size: 24, bold: true }),
    new TextRun({ text: ` is a bonafide work carried out in the ${blank(CERT.semesterWord, 12)} semester by `, size: 24 }),
    new TextRun({ text: "“Chetan Mehta (Roll No.: DS25MS10)”", size: 24, bold: true }),
    new TextRun({ text: " in partial fulfillment for the award of ", size: 24 }),
    new TextRun({ text: "“M.Sc. Data Science”", size: 24, bold: true }),
    new TextRun({ text: " from Savitribai Phule Pune University, Department of Technology, in the academic year 2026 – 2027.", size: 24 }),
  ] }),
  new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: [half, half],
    borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
    rows: [new TableRow({ children: [
      new TableCell({ borders: noBorders, width: { size: half, type: WidthType.DXA }, margins: { top: 1400 }, children: sig("Dr. Nilesh Joshi", "Project Guide", AlignmentType.LEFT) }),
      new TableCell({ borders: noBorders, width: { size: half, type: WidthType.DXA }, margins: { top: 1400 }, children: sig(blank(CERT.coordinator, 22), "Course Co-Ordinator", AlignmentType.RIGHT) }),
    ] })] }),
  new Paragraph({ spacing: { before: 1200, after: 0 }, children: [] }),
  ...sig(blank(CERT.hod, 22), "Head of the Department", AlignmentType.CENTER),
];

// ---------- Abstract + TOC
add(
  new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Abstract")], pageBreakBefore: true }),
  p(`Data pipelines feed analytics, machine-learning models and business reporting, yet they remain fragile. When an upstream source renames a column, sends nulls, delivers a partial load or emits corrupted values, the damage flows silently downstream until a person notices a wrong number. Existing data-observability tools detect and alert but do not repair, and orchestrators retry failed tasks without understanding the data. This project designs, builds and evaluates **AURA-Pipe**, a multi-agent system in which specialised agents detect, diagnose, deliberate on, repair, verify and learn from data-pipeline failures, escalating to a human only when their confidence is low.`),
  p(`The system implements ten innovations: a Chaos Monkey agent for continuous self-test, a learning Memory agent, a Predictive Sentinel, trust-scored repair, a debate protocol judged by an objective data-quality score, SLA-aware prioritisation, a causal-DAG diagnoser, a replay ledger, a cost-aware healer and an incident narrator. Following Design Science Research, it was evaluated on 600 seeded runs over six fault scenarios against three baselines, with ablation of each innovation and paired t-tests.`),
  p(`AURA-Pipe healed ${pct(P.overall.correct_heal_rate)} of faulty runs correctly, against ${pct(RT.overall.correct_heal_rate)} for rule-based retry and 0% for observe-only monitoring (p < 0.001). Its false-repair rate was ${pct(P.overall.FRR)}, compared with ${pct(F.overall.FRR)} for a fixed repairer without trust scoring or debate. Mean automated time to recovery was ${P.overall.MTTR_mean_ms.toFixed(1)} ms at a notional $${P.overall.cost_per_100.toFixed(2)} per 100 runs. On recurring incidents the Memory agent cut recovery time by ${pct(MS.mttr_reduction, 0)}, and the Predictive Sentinel warned ${SN.lead_mean.toFixed(1)} batches before a threshold breach in ${SN.warned_before_breach} of ${SN.trials} drifting streams. Three of five quantitative targets were met; heal rate (target 90%) and escalation rate (target below 15%) were not, because the trust gate deliberately escalates ambiguous schema changes instead of guessing.`),
  new Paragraph({ children: [new TextRun({ text: "Keywords: ", bold: true }), new TextRun("agentic AI, multi-agent systems, self-healing systems, data quality, DataOps, causal diagnosis, autonomic computing")], spacing: { before: 200 } }),
  new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Table of Contents")], pageBreakBefore: true }),
  new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-2" }),
);

// ---------- 1 Problem statement
add(
  h1("1. Problem Statement", true),
  h2("1.1 The core problem"),
  p("Contemporary data pipelines are fragile and depend on people. When an upstream source changes its schema, emits nulls, produces a volume anomaly or injects outliers, the effect cascades silently into warehouses, dashboards and ML models, and is often found only when a business stakeholder notices a wrong KPI. Industry surveys cited in the project proposal report that data-engineering teams spend 40 to 60 percent of their time firefighting such failures rather than building new capability, and that mean time to recovery (MTTR) ranges from 30 minutes to several hours."),
  p("Two families of tools address part of the problem. Observability tools such as Great Expectations, Monte Carlo and Soda detect problems and alert people, but do not repair them. Orchestrators such as Apache Airflow and Dagster retry failed tasks, but their retries are rule-based and blind to what is wrong with the data. Neither closes the loop from detection to a verified repair."),
  h2("1.2 Sub-problems"),
  ...table(["#", "Sub-problem", "Consequence"], [
    ["P1", "Failures are discovered after the fact, not predicted", "Hours of silent data corruption"],
    ["P2", "Diagnosis is manual and relies on engineer intuition", "Long MTTR and knowledge silos"],
    ["P3", "Repairs are hard-coded retries or manual scripts", "Schema drift and semantic errors are missed"],
    ["P4", "Nothing is learned from past incidents", "The same mistakes recur with no improvement"],
    ["P5", "Repair cost and business impact are invisible", "Over- or under-remediation"],
    ["P6", "No single record of what happened and why", "Weak post-mortems and audit trails"],
  ], [800, 4400, 3826], "Sub-problems addressed by the project"),
  h2("1.3 Research question"),
  p("*Can a consortium of autonomous, cooperating AI agents, each specialised in detection, causal diagnosis, deliberation, trust-scored repair, cost management or memory, deliver a higher self-healing rate, lower MTTR and lower operational cost than rule-based or observability-only approaches, while producing auditable, explainable incident records?*"),
);

// ---------- 2 Introduction
add(
  h1("2. Introduction"),
  h2("2.1 Background"),
  p("A data pipeline moves data from sources through ingestion, validation and transformation into stores that analysts and models consume. Each stage assumes something about the stage before it: which columns exist, what types they hold, how many rows arrive and which values are plausible. When an assumption breaks, the failure may not raise an error at all. A renamed column becomes a column of nulls downstream; a unit change multiplies revenue by a hundred. Polyzotis et al. (2018) and Sculley et al. (2015) describe these data dependencies as a major and under-managed source of technical debt in production ML systems."),
  h2("2.2 Self-healing and agentic AI"),
  p("Self-healing systems come from autonomic computing. Kephart and Chess (2003) proposed systems that manage themselves through a Monitor, Analyse, Plan, Execute loop over shared Knowledge (MAPE-K). Site reliability engineering (Beyer et al., 2016) made parts of this routine for infrastructure through automated remediation and error budgets. Data content, however, has stayed largely outside such loops."),
  p("Agentic AI offers a way to build that loop for data. In multi-agent frameworks such as AutoGen (Wu et al., 2023) and MetaGPT (Hong et al., 2024), several agents with narrow roles cooperate on a task, each with a clear contract. This project applies that pattern to pipeline failures: one agent detects, another diagnoses, two propose competing repairs, a judge picks, a repairer acts only if it is confident and within budget, and memory and ledger agents make the system learn and remain auditable."),
  h2("2.3 Objectives"),
  nl("Design and implement a multi-agent architecture that detects, diagnoses and autonomously repairs five canonical data-pipeline failure classes."),
  nl("Introduce ten agentic innovations that go beyond detect-and-alert."),
  nl("Quantify self-healing rate, MTTR, cost efficiency and false-repair rate against a rule-based baseline."),
  nl("Establish each innovation's contribution through ablation."),
  nl("Publish a reproducible reference implementation and evaluation framework that can be generalised to real ETL/ELT platforms."),
  h2("2.4 Scope"),
  p("The system was built and evaluated on synthetically generated e-commerce order batches, as the project guidelines require when real customer data is not available. Fault injection is confined to the simulation layer. Costs are notional figures per agent action, standing in for compute and LLM-call costs. MTTR is the wall-clock time of the automated loop; the human response time that the baselines would need is not simulated."),
  h2("2.5 Organisation of the report"),
  p("Section 3 reviews the literature. Section 4 sets out the methodology and Section 5 the technology. Section 6 states the research gaps and Section 7 the ten innovations. Section 8 reports the results and Section 9 discusses what they mean. Section 10 covers the applications, Section 11 the conclusions and Section 12 the future scope."),
);

// ---------- 3 SLR
add(
  h1("3. Systematic Literature Review"),
  h2("3.1 Review protocol"),
  p("The review asked three questions. **RQ1:** How do current systems detect data-quality failures in pipelines? **RQ2:** Which of them repair failures autonomously, and how do they decide what to repair? **RQ3:** Which techniques from autonomic computing, multi-agent AI and causal inference could close the gap between detection and repair?"),
  p("Sources were the peer-reviewed papers, books and vendor documentation listed in the project proposal, grouped into six streams: data validation, data observability, orchestration, autonomic computing and SRE, multi-agent LLM systems, and causality. Works were included if they described a method or system for detecting, diagnosing or repairing failures in data or software systems, and were compared on four criteria: whether they detect, whether they repair, whether they learn over time, and whether they govern repairs by confidence or cost."),
  h2("3.2 Data validation"),
  p("Schelter et al. (2018) automate large-scale data-quality verification with declarative unit tests for data, as used in Amazon's Deequ. Breck et al. (2019) offer the ML Test Score, a rubric of tests for production ML readiness that includes data and feature checks. Polyzotis et al. (2018) survey data-management challenges in production ML, highlighting validation, cleaning and the difficulty of diagnosing errors. All three make failures visible; none prescribes how to repair them automatically."),
  h2("3.3 Data observability"),
  p("Great Expectations (2024) provides expectation suites that validate batches and produce documentation. Monte Carlo (2024) and similar platforms add anomaly detection on freshness, volume and schema, with lineage to trace impact. Gartner's 2024 market guide describes the category as monitoring and alerting. Repair is left to people."),
  h2("3.4 Orchestration"),
  p("Apache Airflow (2024) schedules pipelines as DAGs of tasks and retries failed tasks with back-off. Dagster (2024) models software-defined assets with freshness policies and checks. Retries fix transient failures such as a dropped connection or a partial load, but cannot fix a renamed column or corrupted values, because re-running the task returns the same bad data."),
  h2("3.5 Autonomic computing and SRE"),
  p("Kephart and Chess (2003) set out the vision of self-configuring, self-healing, self-optimising and self-protecting systems built around the MAPE-K loop. Beyer et al. (2016) describe how Google applies automated remediation within error budgets. The FinOps Foundation (2023) adds cost governance for cloud workloads. These ideas are mature for infrastructure but rarely applied to the content of data."),
  h2("3.6 Multi-agent LLM systems"),
  p("LangChain (Chase, 2022) made it practical to compose LLM-driven tools. AutoGen (Wu et al., 2023) enables applications built from several conversing agents, and MetaGPT (Hong et al., 2024) assigns agents roles and standard operating procedures, showing that specialised cooperating agents outperform a single generalist on complex tasks. These frameworks have not yet been applied to data repair with explicit trust and cost governance."),
  h2("3.7 Causality and automated configuration"),
  p("Pearl (2009) formalises causal reasoning with directed acyclic graphs, and Seshia et al. (2022) argue for verifiable AI. In pipeline practice, root-cause analysis is still a flat lookup from symptom to cause, which cannot tell that a null column is the downstream effect of an upstream rename. Hutter et al. (2019) show in AutoML that searching over and evaluating several candidate configurations beats a fixed choice, an idea this project borrows for repair strategies. Kohavi et al. (2020) stress trustworthy evaluation, which informed the paired-test design used here."),
  h2("3.8 Synthesis"),
  ...table(["Stream", "Detects", "Repairs", "Learns", "Trust / cost governance"], [
    ["Data validation (Deequ, ML Test Score)", "Yes", "No", "No", "No"],
    ["Observability (Great Expectations, Monte Carlo, Soda)", "Yes", "No", "Partly (anomaly baselines)", "No"],
    ["Orchestration (Airflow, Dagster)", "Task failures only", "Retry only", "No", "No"],
    ["Autonomic computing / SRE", "Infrastructure", "Infrastructure", "Partly", "Error budgets"],
    ["Multi-agent LLM frameworks", "General purpose", "General purpose", "Partly", "No"],
    ["AURA-Pipe (this work)", "Yes, 5 rule families + forecast", "Yes, verified", "Yes, memory", "Yes, trust gate + budget"],
  ], [2900, 1500, 1500, 1500, 1626], "Comparison of literature streams"),
  p("The review shows a clear missing link: no system closes the loop from detection to a verified repair that is gated by confidence and cost, ordered by cause, and improved by memory. Section 6 states these gaps formally."),
);

// ---------- 4 Methodology
add(
  h1("4. Methodology"),
  h2("4.1 Design Science Research"),
  p("The project follows the five-phase Design Science Research (DSR) methodology of Hevner et al. (2004), in which a purposeful artefact is built and rigorously evaluated against the problem it targets, combined with agile iterations inside the build and evaluate phases."),
  ...table(["Phase", "Activity in this project", "Output"], [
    ["1. Problem identification", "Analysed pipeline failure modes and their cost (P1 to P6)", "Problem statement, research question"],
    ["2. Objectives", "Set measurable targets for heal rate, MTTR, cost, false repairs and escalation", "Target table (Section 8.8)"],
    ["3. Design and development", "Built ten agents and an orchestrator in Python, one contract per agent", "aura_pipe package, 13 unit tests"],
    ["4. Demonstration", "Ran the loop on six fault scenarios over synthetic order data", "Incident reports, ledger snapshots"],
    ["5. Evaluation", "600 seeded runs, three baselines, ablation, paired t-tests, four focused experiments", "results.json, figures, this report"],
  ], [2300, 4426, 2300], "DSR phases as applied"),
  p("Iterations mattered. The first evaluation showed that the memory fast-path slightly *lowered* correctness: a replayed plan that left an issue unresolved did not fall back to full diagnosis. The fallback was added and the evaluation re-run; memory then had no effect on correctness while cutting cost and recovery time. A second iteration found that deriving a missing quantity from a corrupted amount spread the corruption, so derivation now ignores values flagged as outliers."),
  h2("4.2 Architecture and agent contracts"),
  p("Each agent owns exactly one cognitive function and exposes one primary method (guideline 13.1). Agents are stateless; the Memory agent and the Replay Ledger hold state. All randomness is seeded, repairs are idempotent, any exception in a repair is caught and turned into a logged error instead of a crash, and every action is appended to the run's action log."),
  ...table(["Agent", "Primary method", "Responsibility"], [
    ["DetectorAgent", "detect(df)", "Five rule families: empty, volume, schema, nulls, outliers (robust z-score on log scale)"],
    ["PredictiveSentinel", "observe(metrics)", "Rolling 8-batch linear trend; warns when the 5-batch forecast crosses the threshold"],
    ["MemoryAgent", "recall / remember", "Hashes the incident signature; replays a plan after two successes"],
    ["Diagnoser / CausalDiagnoser", "diagnose(issues)", "Flat rule table, or upstream walk on a causal DAG with topological repair order"],
    ["Balanced and Conservative repairers", "strategy(df, issue)", "Competing strategies, e.g. derive from lineage vs. drop rows; recompute vs. clip"],
    ["JudgeAgent", "judge(candidates)", "Chooses the candidate with the highest data-quality score"],
    ["TrustScoredRepairer", "repair(...)", "Applies a fix only if confidence ≥ 0.6 and it fits the budget"],
    ["ReplayLedger", "capture / replay", "Full state snapshots at perceive, act and verify"],
    ["IncidentNarrator", "narrate(result)", "Markdown post-mortem for every run"],
    ["ChaosMonkeyAgent", "inject(seed)", "Injects random faults into healthy batches for continuous self-test"],
    ["AgenticOrchestrator", "run(df, source)", "Runs the loop, applies SLA priority and budget, returns an auditable result"],
  ], [2500, 1900, 4626], "Agents and their contracts"),
  h2("4.3 The agentic loop"),
  p("Each run passes through eight stages (Figure 1). **Perceive** ingests the batch. **Detect** runs the five rule families. **Remember** hashes the set of detected issues and checks memory; a proven plan takes the fast path. **Diagnose** maps issues onto the causal DAG and orders them upstream first. **Deliberate** runs both repair strategies where two exist and lets the Judge choose. **Act** applies the chosen fix through the trust and cost gate. **Verify** re-runs the detector: a clean batch is HEALED; otherwise the run is ESCALATED if any fix was withheld for low confidence, or DEGRADED. **Learn** updates memory, captures the ledger and writes the incident report. After an upstream fix (schema, volume), the loop re-detects, because upstream faults hide downstream ones."),
  ...fig("fig_agentic_loop.png", 3.2, "The eight-stage agentic self-healing loop (from the project proposal)"),
  h2("4.4 Synthetic data and fault injection"),
  p("Each batch holds about 1,000 orders with columns order_id, customer_id, region, quantity (1 to 10), unit_price (log-normal) and amount = quantity × unit_price. Every corrupted batch keeps a clean ground-truth twin so that repairs can be checked for semantic correctness, not just for passing the detector. Six scenarios were injected (Table 5)."),
  ...table(["Scenario", "Injected fault", "Nature"], [
    ["Nulls", "5 to 50% of values missing in one or two of quantity, unit_price, amount", "Persistent at source"],
    ["Schema drift", "amount or unit_price renamed (e.g. 'amt', 'total_amount', 'px', 'order_value_usd'), half the time with a new 'shipping_fee' column; or quantity sent as text", "Persistent at source"],
    ["Volume anomaly", "Only 10 to 45% of rows delivered", "Transient: re-pull succeeds with p = 0.85 per attempt"],
    ["Outliers", "2 to 8% of amounts multiplied by 100 or 1,000", "Persistent at source"],
    ["Empty batch", "No rows delivered", "Transient: re-pull succeeds with p = 0.85 per attempt"],
    ["Compound", "Outliers, then nulls, then schema drift on the same batch", "Persistent, cascading"],
  ], [1700, 5000, 2326], "Fault scenarios"),
  h2("4.5 Repair strategies and confidence"),
  p("Where two strategies exist they compete in the debate. For nulls, the **balanced** strategy derives the missing value from lineage (amount = quantity × unit_price, and its inverses), then imputes any remainder with the region median; its confidence falls by six points for every percent of values that could not be derived. The **conservative** strategy drops affected rows. For outliers, the balanced strategy recomputes flagged amounts from lineage, also catching corrupted values too small for the z-score; the conservative strategy clips to the robust fence. Schema renames are mapped by string similarity, with confidence equal to the similarity score (raised to 0.9 when the expected name appears as a token, as in 'total_amount'). Transient faults are fixed by re-pulling from the source, with up to two further retries within budget."),
  p("The Judge scores each candidate by an objective data-quality score: the mean of schema conformance, completeness, volume relative to expectation, and lineage consistency (the share of rows where amount equals quantity × unit_price within 1%)."),
  h2("4.6 Evaluation design"),
  p("Each of the six scenarios ran 100 times with fixed seeds, giving 600 faulty runs per system. Four systems were compared on identical batches:"),
  bl("**AURA-Pipe (proposed):** all innovations enabled."),
  bl("**Rule-based retry:** re-pull the batch up to three times on any failure, as an orchestrator would."),
  bl("**Observe-only:** detect and alert; every failure goes to a person."),
  bl("**Fixed repairer:** the same repair functions with one fixed strategy, flat diagnosis, no trust gate, no debate, no memory and no budget."),
  p("**Metrics.** Auto-heal rate (AHR) is HEALED runs divided by faulty runs. Because a repair can pass the detector and still be wrong, each heal is compared with ground truth: it is *correct* if at least 95% of rows match the truth within 1% on every numeric column and no more than 10% of rows are lost. False repair rate (FRR) is the share of heals that are not correct. MTTR is the wall-clock time of the automated loop for healed runs, reported as mean ± standard deviation. Cost is the sum of notional per-action costs (detection $0.0002, diagnosis $0.0005, repair $0.001, judging $0.0005, re-pull $0.01). Escalation rate is the share of runs handed to a person."),
  p("**Ablation.** Each innovation was switched off in turn and the 600 runs repeated. **Statistics.** Paired t-tests (SciPy ttest_rel) compare per-run outcomes of AURA-Pipe with each baseline and ablation on the same seeds, at α = 0.05. Four further experiments measured memory on a 400-batch chaos stream, the sentinel on 100 drifting and 100 stable streams, confidence calibration, and a sweep of the trust threshold."),
);

// ---------- 5 Technology
add(
  h1("5. Technology"),
  ...table(["Layer", "Technology", "Use in the project"], [
    ["Language", "Python 3.13 (3.11+ supported)", "Core implementation"],
    ["Data", "pandas 3.x, NumPy 2.x", "Batch simulation, fault injection and repair"],
    ["Agent framework", "Custom agent classes", "One contract per agent; designed to map onto LangGraph, CrewAI or AutoGen nodes"],
    ["Causal modelling", "NetworkX DiGraph", "Pipeline DAG, ancestors for root cause, shortest path for explanation, topological order for repair"],
    ["Statistics", "SciPy", "Paired and Welch t-tests"],
    ["Visualisation", "Matplotlib", "Report figures"],
    ["Reporting", "Markdown", "Auto-generated incident reports"],
    ["Testing", "pytest, pytest-cov", "13 unit tests; 77% line coverage of agents.py, 91% of pipeline.py"],
    ["Runtime", "Local Python, Jupyter / Colab / Docker compatible", "Reproducible execution; full evaluation in about 3 minutes"],
    ["Version control", "Git + GitHub", "Source and collaboration"],
    ["Production extensions", "Apache Airflow, Dagster, Great Expectations, PostgreSQL, FastAPI, Slack webhooks", "Planned deployment path (Section 12)"],
  ], [1900, 3000, 4126], "Technology stack"),
  p("Custom agent classes were chosen over an LLM framework for the core so that results are deterministic and every decision can be traced and tested. Each agent's single primary method is the seam at which an LLM-backed implementation could be swapped in later, most usefully for semantic schema mapping (Section 12)."),
  p("The unit tests cover: no false alarms on 100 clean batches; detection of every scenario; deterministic generation; idempotent repairs; lineage repair matching ground truth; escalation below the trust threshold; fail-safe handling of exceptions; budget blocking; causal ordering; memory replay after two successes; sentinel warnings on a rising trend; null derivation; and incident report emission. All 13 pass."),
);

// ---------- 6 Research gap
add(
  h1("6. Research Gap"),
  p("The review in Section 3 identifies six gaps in current literature and tools. Table 7 maps each to the component that addresses it."),
  ...table(["Gap", "Description", "Literature", "Addressed by"], [
    ["G1", "Observability tools alert but do not act", "Gartner (2024); Breck et al. (2019)", "Repair agents + TrustScoredRepairer"],
    ["G2", "Pipelines do not learn from past incidents", "Sculley et al. (2015)", "MemoryAgent with success-count recall"],
    ["G3", "Flat root-cause analysis cannot model cascading failures", "Pearl (2009); Seshia et al. (2022)", "CausalDiagnoser on a NetworkX DAG"],
    ["G4", "Single-strategy repair with no deliberation", "Hutter et al. (2019)", "Debate protocol: two repairers + Judge"],
    ["G5", "Repairs run without cost or trust governance", "FinOps Foundation (2023); Beyer et al. (2016)", "Cost-aware and trust-scored repair"],
    ["G6", "Reactive only, no pre-emption", "Predictive-maintenance literature", "Predictive Sentinel"],
  ], [700, 3100, 2600, 2626], "Research gaps and how they are addressed"),
  p("Three further gaps are filled: no proactive fault injection inside the pipeline (filled by the Chaos Monkey, I1), no replayable state for debugging (Replay Ledger, I8), and no automatic post-incident reporting (Incident Narrator, I10)."),
);

// ---------- 7 Innovation
const inv = [
  ["I1 Chaos Monkey Agent", "ChaosMonkeyAgent", `Injects a random fault into healthy batches at a set rate so that the healing loop is exercised continuously, as chaos engineering does for infrastructure. In a 400-batch stream it injected ${MS.injected} faults; all were detected, and none of the ${MS.batches - MS.injected} clean batches raised a false alarm.`],
  ["I2 Learning Memory Agent", "MemoryAgent", `Hashes the sorted set of (issue type, column) pairs into a signature. After a plan has healed that signature twice, the third and later occurrences replay it directly, skipping diagnosis and debate. If a replayed plan leaves anything unresolved, the run falls back to the full loop and the plan's success count drops. On the chaos stream, ${pct(MS.memory_hit_rate, 0)} of faults were served from memory and their MTTR fell from ${MS.mttr_full_ms.toFixed(1)} ms to ${MS.mttr_memory_ms.toFixed(1)} ms (${pct(MS.mttr_reduction, 0)}, Welch p = ${sci(MS.welch_p)}). Removing memory raised cost per 100 runs from $${P.overall.cost_per_100.toFixed(2)} to $${AB["I2 Memory"].cost_per_100.toFixed(2)} without changing correctness.`],
  ["I3 Predictive Sentinel", "PredictiveSentinel", `Fits a linear trend to the last eight batches of each null-rate metric and warns when the forecast five batches ahead crosses the 5% threshold. It warned before the breach in ${SN.warned_before_breach} of ${SN.trials} drifting streams, on average ${SN.lead_mean.toFixed(1)} ± ${SN.lead_std.toFixed(1)} batches early (range ${SN.lead_min} to ${SN.lead_max}), missed ${SN.missed}, and raised no false alarm on 100 stable streams.`],
  ["I4 Trust-Scored Repair", "TrustScoredRepairer", `Every candidate fix carries a confidence. Below 0.6 the fix is not applied and the run is escalated. Without the gate, false repairs rose from ${pct(P.overall.FRR)} to ${pct(AB["I4 Trust"].FRR)} (${pp("I4 Trust", "FRR")}). Confidence is informative: when all fixes were applied regardless, runs whose lowest confidence was below 0.6 ended correctly only ${pct(R.calibration[0].success, 0)} of the time, against ${pct(R.calibration[3].success, 0)} to ${pct(R.calibration[4].success, 0)} above 0.9.`],
  ["I5 Debate Protocol", "JudgeAgent + two repairers", `For nulls and outliers, a balanced and a conservative repairer each produce a candidate and the Judge picks the one with the higher data-quality score. In these scenarios the Judge always chose the balanced lineage-based repair, so debate matched a balanced-only system. Its value is protection against a poor default: a system fixed to the conservative strategy healed ${pp("I5 Debate (conservative only)", "correct_heal_rate").replace("-", "")} fewer runs correctly with ${pct(AB["I5 Debate (conservative only)"].FRR)} false repairs.`],
  ["I6 SLA-Aware Prioritisation", "AgenticOrchestrator", `Assigns P0 to empty batches and schema breaks, P1 to volume drops and heavy nulls, P2 to other nulls and outliers, P3 to added columns, and scales the run's budget by priority (2×, 1.5×, 1×, 0.75×). Without it, a flat budget blocked some third re-pulls on transient faults, and correct heals fell by ${pp("I6 SLA", "correct_heal_rate").replace("-", "")} (p = ${AB["I6 SLA"].p_correct.toFixed(3)}).`],
  ["I7 Causal DAG Diagnoser", "CausalDiagnoser", `Models the pipeline as source → ingest → schema → columns, with quantity and unit_price feeding amount. Issues are repaired upstream first, the loop re-detects after an upstream fix to reveal masked issues, and each issue gets a causal explanation such as "cascade: schema -> col:amount". With flat diagnosis instead, correct heals fell by ${pp("I7 Causal DAG", "correct_heal_rate").replace("-", "")} (p = ${sci(AB["I7 Causal DAG"].p_correct)}) and false repairs rose by ${pp("I7 Causal DAG", "FRR").replace("+", "")}.`],
  ["I8 Replay Ledger", "ReplayLedger", `Captures a full copy of the batch, its hash, shape and columns at perceive, after acting and at verify (${R.audit.mean_snapshots.toFixed(1)} snapshots per run on average), so any run can be replayed from any stage for time-travel debugging. It does not change outcomes; it supplies the audit trail asked for in P6.`],
  ["I9 Cost-Aware Healer", "TrustScoredRepairer.budget", `Refuses any action whose estimated cost would exceed the run's remaining budget (base $0.03, scaled by priority). Average cost was $${P.overall.cost_per_100.toFixed(2)} per 100 runs, against $${RT.overall.cost_per_100.toFixed(2)} for blind retries. Under SLA budgets the ceiling was never reached in these scenarios; its role is a guaranteed upper bound on spend per run.`],
  ["I10 Incident Narrator", "IncidentNarrator", `Writes a Markdown post-mortem for every run with status, priority, MTTR, cost, each issue with its cause, and each action with strategy and confidence. All ${R.audit.reports} evaluation runs produced one; an example is in Appendix B.`],
];
add(h1("7. Innovation"),
  p("The project contributes ten innovations, each implemented as a module and each measured. Table 8 summarises them; the subsections give the mechanism and the evidence."),
  ...table(["#", "Innovation", "Module", "Measured evidence"], [
    ["I1", "Chaos Monkey", "ChaosMonkeyAgent", `${MS.injected}/${MS.injected} injected faults detected, 0 false alarms`],
    ["I2", "Learning Memory", "MemoryAgent", `−${pct(MS.mttr_reduction, 0)} MTTR on recurring incidents`],
    ["I3", "Predictive Sentinel", "PredictiveSentinel", `${SN.lead_mean.toFixed(1)} batches early warning, ${SN.warned_before_breach}/${SN.trials} streams`],
    ["I4", "Trust-Scored Repair", "TrustScoredRepairer", `FRR ${pct(P.overall.FRR)} vs ${pct(AB["I4 Trust"].FRR)} without`],
    ["I5", "Debate Protocol", "JudgeAgent", `Avoids ${pp("I5 Debate (conservative only)", "correct_heal_rate")} from a poor default`],
    ["I6", "SLA Prioritisation", "AgenticOrchestrator", `${pp("I6 SLA", "correct_heal_rate")} correct heals without it`],
    ["I7", "Causal DAG Diagnoser", "CausalDiagnoser", `${pp("I7 Causal DAG", "correct_heal_rate")} correct heals without it`],
    ["I8", "Replay Ledger", "ReplayLedger", `${R.audit.mean_snapshots.toFixed(1)} snapshots per run`],
    ["I9", "Cost-Aware Healer", "TrustScoredRepairer.budget", `$${P.overall.cost_per_100.toFixed(2)} per 100 runs`],
    ["I10", "Incident Narrator", "IncidentNarrator", `${R.audit.reports}/600 reports`],
  ], [600, 2300, 2500, 3626], "Innovations and evidence"));
inv.forEach(([t, m, d]) => add(h2("7." + t.slice(1).replace(/^(\d+) /, "$1 ")), p(`*Module: ${m}.* ${d}`)));
add(...fig("fig_causal_dag.png", 4.2, "Causal DAG used by the CausalDiagnoser; the schema node is the most common root cause"));

// ---------- 8 Result
const SCN = ["nulls", "schema_drift", "volume_anomaly", "outliers", "empty_batch", "compound"];
const SCL = { nulls: "Nulls", schema_drift: "Schema drift", volume_anomaly: "Volume anomaly", outliers: "Outliers", empty_batch: "Empty batch", compound: "Compound" };
const tt = R.ttests;
add(
  h1("8. Result"),
  p("This chapter reports the measured outcomes only: every number comes from results/results.json, produced by the seeded evaluation harness (600 faulty runs per system, six fault scenarios of 100 runs each, three baselines and an ablation of each innovation). Chapter 9 interprets them."),
  h2("8.1 Overall comparison"),
  ...table(["Metric", "AURA-Pipe", "Fixed repairer", "Rule-based retry", "Observe-only"], [
    ["Auto-heal rate (AHR)", pct(P.overall.AHR), pct(F.overall.AHR), pct(RT.overall.AHR), pct(OB.overall.AHR)],
    ["Correct heal rate", `**${pct(P.overall.correct_heal_rate)}**`, pct(F.overall.correct_heal_rate), pct(RT.overall.correct_heal_rate), pct(OB.overall.correct_heal_rate)],
    ["False repair rate", `**${pct(P.overall.FRR)}**`, pct(F.overall.FRR), pct(RT.overall.FRR), "n/a"],
    ["Escalated to a person", pct(P.overall.escalation_rate), pct(F.overall.escalation_rate), pct(RT.overall.escalation_rate), pct(OB.overall.escalation_rate)],
    ["Degraded / unresolved", pct(P.overall.degraded_rate), pct(F.overall.degraded_rate), pct(RT.overall.degraded_rate), pct(OB.overall.degraded_rate)],
    ["MTTR, healed runs (ms)", `${P.overall.MTTR_mean_ms.toFixed(1)} ± ${P.overall.MTTR_std_ms.toFixed(1)}`, `${F.overall.MTTR_mean_ms.toFixed(1)} ± ${F.overall.MTTR_std_ms.toFixed(1)}`, `${RT.overall.MTTR_mean_ms.toFixed(1)} ± ${RT.overall.MTTR_std_ms.toFixed(1)}`, "human"],
    ["Cost per 100 runs (USD)", P.overall.cost_per_100.toFixed(2), F.overall.cost_per_100.toFixed(2), RT.overall.cost_per_100.toFixed(2), OB.overall.cost_per_100.toFixed(2)],
  ], [2526, 1700, 1600, 1600, 1600], "Overall results over 600 faulty runs per system"),
  ...fig("fig_outcomes.png", 5.8, "Outcome of every faulty run, by system"),
  p(`AURA-Pipe healed ${pct(P.overall.correct_heal_rate)} of faulty runs correctly. Rule-based retry healed only the transient scenarios (volume and empty batches), a third of runs; re-pulling cannot fix data that is wrong at the source. Observe-only healed nothing by design. The fixed repairer healed almost the same number of runs as AURA-Pipe (${pct(F.overall.AHR)} vs ${pct(P.overall.AHR)}), but ${pct(F.overall.FRR)} of its heals were wrong: they passed the detector while carrying incorrect values downstream, which is the silent corruption this project set out to prevent. AURA-Pipe instead escalated ${pct(P.overall.escalation_rate)} of runs to a person.`),
  p(`MTTR is wall-clock time for the automated loop. AURA-Pipe is slower per run than the simpler systems because it runs diagnosis and debate, but at ${P.overall.MTTR_mean_ms.toFixed(1)} ms it is far below the 100 ms target. The baselines' real MTTR would include the human response time that this simulation does not model, typically 30 minutes or more.`),
  h2("8.2 Results by scenario"),
  ...table(["Scenario", "AURA correct", "AURA FRR", "AURA escalated", "Fixed correct", "Fixed FRR", "Retry correct"],
    SCN.map((s) => [SCL[s], pct(P[s].correct_heal_rate, 0), pct(P[s].FRR, 1), pct(P[s].escalation_rate, 0), pct(F[s].correct_heal_rate, 0), pct(F[s].FRR, 1), pct(RT[s].correct_heal_rate, 0)]),
    [1626, 1250, 1150, 1300, 1250, 1150, 1300], "Results by fault scenario (100 runs each)"),
  ...fig("fig_heal_by_scenario.png", 5.8, "Correct auto-heal rate by fault scenario"),
  p(`**Volume, empty batch and outliers** were healed in every run. Outliers were recomputed from lineage, restoring the exact true values rather than clipping them. **Nulls** were healed correctly in ${sc("nulls")} of runs. The fixed repairer appears to heal ${pct(F.nulls.AHR, 0)}, but ${pct(F.nulls.FRR, 0)} of those heals are wrong: where two related columns are both missing in the same rows, median imputation produces plausible but false values. AURA-Pipe's confidence reflects how many values it had to guess, so those runs were escalated (${pct(P.nulls.escalation_rate, 0)}).`),
  p(`**Schema drift** was healed in ${sc("schema_drift")} of runs. The remaining ${pct(P.schema_drift.escalation_rate, 0)} were renames with low name similarity, such as 'px' for unit_price or 'order_value_usd' for amount, often alongside a new 'shipping_fee' column that a naive mapper could pick instead. **Compound** failures were the hardest: ${sc("compound")} healed correctly, against 1% for the fixed repairer, whose every compound heal was wrong. Here causal ordering mattered most: the schema had to be fixed before nulls and outliers on the renamed column could even be seen.`),
  h2("8.3 Statistical significance"),
  ...table(["Comparison (paired, n = 600)", "Δ correct heals", "t", "p-value"], Object.entries(tt).map(([k, v]) => [`AURA-Pipe vs ${k}`, `+${(v.correct.mean_diff * 100).toFixed(1)} pp`, v.correct.t.toFixed(2), sci(v.correct.p)]),
    [3826, 1800, 1400, 2000], "Paired t-tests on per-run correct heals"),
  p(`All differences in correct heals are significant at α = 0.05. Against the fixed repairer, the difference in raw heal rate is not significant (p = ${tt["Fixed repairer"].healed.p.toFixed(2)}): both systems heal about as often, and the difference lies in whether the heals are right.`),
  h2("8.4 Trust gate and calibration"),
  ...fig("fig_threshold_sweep.png", 4.5, "Effect of the trust threshold on correct heals, false repairs and escalations"),
  ...table(["Threshold", "Correct heals", "False repair rate", "Escalation rate"], R.threshold_sweep.map((s) => [s.threshold.toFixed(1), pct(s.correct_heal_rate), pct(s.FRR), pct(s.escalation_rate)]),
    [2000, 2400, 2300, 2326], "Trust threshold sweep"),
  p(`Lowering the threshold to zero yields the most correct heals (${pct(R.threshold_sweep[0].correct_heal_rate)}) but also ${pct(R.threshold_sweep[0].FRR)} false repairs. Raising it to 0.6 cuts false repairs to ${pct(R.threshold_sweep[3].FRR)} for a ${((R.threshold_sweep[0].correct_heal_rate - R.threshold_sweep[3].correct_heal_rate) * 100).toFixed(1)}-point drop in heals. Above 0.7 false repairs vanish but escalations climb. The proposal's threshold of 0.6 sits near the knee of this curve. In a setting where a wrong silent repair costs more than an escalation, which is the usual case for financial or clinical data, this is the right side of the trade-off.`),
  ...fig("fig_calibration.png", 4.2, "Confidence calibration with every repair applied"),
  p("With the gate removed so that every fix is applied, the lowest confidence in a run predicts whether it ends correctly: runs below 0.6 succeeded about a third of the time, runs above 0.9 almost always. The 0.6 to 0.9 band holds few runs and is less well calibrated, which suggests refining the confidence formulas for schema mapping."),
  h2("8.5 Ablation"),
  ...table(["Innovation removed", "Correct heals", "Δ", "FRR", "Escalation", "Cost/100", "p (correct)"],
    Object.entries(AB).map(([k, o]) => [k, pct(o.correct_heal_rate), pp(k, "correct_heal_rate"), pct(o.FRR), pct(o.escalation_rate), "$" + o.cost_per_100.toFixed(2), o.p_correct >= 0.999 ? "1.00" : sci(o.p_correct)]),
    [2826, 1150, 950, 950, 1100, 950, 1100], "Ablation over 600 runs per configuration"),
  ...fig("fig_ablation.png", 5.9, "Change in correct heals and false repairs when each innovation is removed"),
  p(`Removing causal diagnosis changed correct heals by ${pp("I7 Causal DAG", "correct_heal_rate")} and removing SLA prioritisation by ${pp("I6 SLA", "correct_heal_rate")}. Removing the trust gate changed correct heals by ${pp("I4 Trust", "correct_heal_rate")} and the false-repair rate by ${pp("I4 Trust", "FRR")}. The remaining configurations are listed in Table ${tabN} and discussed in Section 9.2.`),
  h2("8.6 Memory on recurring incidents"),
  ...fig("fig_memory_mttr.png", 4.6, "MTTR for first-seen and memory-recalled incidents on the chaos stream"),
  p(`On a 400-batch stream with Chaos Monkey injection at 40% (${MS.injected} faults), ${pct(MS.memory_hit_rate, 0)} of faults matched a proven signature. Recalled incidents recovered in ${MS.mttr_memory_ms.toFixed(1)} ms against ${MS.mttr_full_ms.toFixed(1)} ms for first-seen ones, a ${pct(MS.mttr_reduction, 0)} reduction (Welch p = ${sci(MS.welch_p)}). The proposal's contribution C2 anticipated more than 50%; the measured gain is ${pct(MS.mttr_reduction, 0)} overall and close to 50% for outliers and nulls, where the skipped debate is most expensive. Heal rate on this mixed stream was ${pct(MS.AHR)}, higher than in the main benchmark because the chaos monkey does not inject compound faults.`),
  h2("8.7 Predictive Sentinel"),
  p(`On 100 streams whose null rate rose by 0.1 to 0.3 percentage points per batch with noise, the sentinel warned before the 5% threshold was breached in ${SN.warned_before_breach} streams, a mean of ${SN.lead_mean.toFixed(1)} batches early. It missed ${SN.missed} streams where noise caused a breach before eight batches of history had accumulated. On 100 stable streams it raised no false alarm.`),
  h2("8.8 Targets versus achieved"),
  ...table(["Metric", "Baseline", "Target", "Achieved", "Status"], [
    ["Auto-heal rate", `${pct(RT.overall.AHR, 0)} (retry)`, "≥ 90%", `${pct(P.overall.AHR)}; ${pct(MS.AHR)} on chaos stream`, "Not met"],
    ["MTTR", "~30 min (human)", "< 100 ms", `${P.overall.MTTR_mean_ms.toFixed(1)} ms`, "Met"],
    ["Cost per 100 runs", `$${RT.overall.cost_per_100.toFixed(2)} (retry)`, "< $5.00", `$${P.overall.cost_per_100.toFixed(2)}`, "Met"],
    ["False repair rate", "Unknown", "< 5%", pct(P.overall.FRR), "Met"],
    ["Human escalation rate", "100% (observe-only)", "< 15%", pct(P.overall.escalation_rate), "Not met"],
  ], [2200, 1800, 1200, 2526, 1300], "Proposal targets against measured results"),
);

// ---------- 9 Discussion
add(
  h1("9. Discussion"),
  h2("9.1 Correct heals, not heal count"),
  p(`The central finding is that how often a system heals says little on its own. The fixed repairer heals ${pct(F.overall.AHR)} of runs and AURA-Pipe ${pct(P.overall.AHR)}, a difference that is not statistically significant (p = ${tt["Fixed repairer"].healed.p.toFixed(2)}). But ${pct(F.overall.FRR)} of the fixed repairer's heals are wrong, and those wrong heals pass every downstream check, which is exactly the silent corruption described in Chapter 1. AURA-Pipe keeps false repairs to ${pct(P.overall.FRR)} by escalating ${pct(P.overall.escalation_rate)} of runs to a person instead of guessing. For data that feeds finance, healthcare or model training, an escalation is a delay, while a wrong silent repair is a defect that can go unnoticed for weeks.`),
  p(`Retry-only baselines show the other limit: re-pulling a batch fixes transient faults (volume and empty batches) and nothing else, which caps them at ${pct(RT.overall.correct_heal_rate, 0)}. Repair of data that is wrong at the source needs an understanding of the data itself, which is what the detector, causal diagnoser and lineage-based repairs provide.`),
  h2("9.2 What the ablation shows"),
  p(`The ablation separates innovations that change outcomes from those that change how outcomes are reached. **Causal diagnosis** (${pp("I7 Causal DAG", "correct_heal_rate")}) and **SLA prioritisation** (${pp("I6 SLA", "correct_heal_rate")}) each contribute significantly to correct heals. **Trust scoring** trades ${pp("I4 Trust", "correct_heal_rate").replace("+", "")} of heals for ${pp("I4 Trust", "FRR").replace("+", "")} fewer false repairs. **Debate** makes no difference while the default strategy is good, and prevents a ${pp("I5 Debate (conservative only)", "correct_heal_rate").replace("-", "")} loss when it is not. **Memory** leaves outcomes unchanged but reduces cost and recovery time. The **Sentinel, Ledger, Narrator** and **cost gate** do not change outcomes in this benchmark; they provide foresight, auditability and a spending ceiling, measured in Chapter 7 and Sections 8.6 to 8.7. Wall-clock MTTR varied by a few milliseconds between configurations for reasons unrelated to the feature removed, so it is not used to compare ablations.`),
  h2("9.3 Why two targets were missed"),
  p("Both misses have one cause. The trust gate escalates schema renames it cannot map with confidence and null patterns it cannot recover from lineage. Section 8.4 shows that removing the gate would lift the heal rate to 89.5%, close to the target, but at 7.1% false repairs, above the 5% limit. The targets therefore conflict at the current level of capability; meeting both needs better semantic schema mapping rather than a looser gate (Section 12)."),
  h2("9.4 Threats to validity"),
  bl("**Synthetic data.** Fault types, rates and the single order schema were designed for this study. Real pipelines have wider schemas, richer lineage and faults not modelled here."),
  bl("**Lineage advantage.** The amount = quantity × unit_price relationship makes many faults exactly recoverable. Tables without such redundancy would see lower heal rates and more escalations."),
  bl("**Notional cost and local timing.** Costs are a model, not billed figures; MTTR is measured on one machine and excludes human time."),
  bl("**Rule-based agents.** Agents are deterministic Python rather than LLM-driven. This makes results reproducible but does not test how an LLM agent would behave."),

);

// ---------- 10 Application
add(
  h1("10. Application"),
  p("The architecture applies wherever batch or micro-batch data feeds decisions and a wrong silent value costs more than a delay."),
  bl("**E-commerce and retail:** order, inventory and pricing feeds healed before dashboards refresh; lineage relations such as price × quantity = amount are common."),
  bl("**Banking and fintech:** the trust gate prevents unverified fixes to monetary values, and the replay ledger and incident reports give auditors a full record of every change."),
  bl("**Healthcare data:** escalating rather than guessing on low confidence protects clinical and claims records, where an imputed value can mislead."),
  bl("**IoT and manufacturing:** the Predictive Sentinel warns of sensor drift and rising missing-data rates before thresholds are breached."),
  bl("**ML feature pipelines:** cleaner training and serving data reduce silent model regressions caused by upstream schema changes."),
  bl("**Cloud data platforms:** the cost-aware healer fits FinOps budgets on platforms such as Snowflake, BigQuery and Databricks, where every re-run is billed."),
  bl("**Teaching and research:** the seeded harness, ablation switches and incident reports make the code a reusable benchmark for self-healing data systems."),
  p("In deployment, the orchestrator would run as a task or sensor in Airflow or Dagster after each load, read production sources read-only, write repaired batches to a staging area, and send escalations with the incident report to a Slack channel or ticket queue."),
);

// ---------- 11 Conclusion
add(
  h1("11. Conclusion"),
  p(`This project designed, built and evaluated AURA-Pipe, a multi-agent self-healing data pipeline. On 600 seeded faulty runs it healed ${pct(P.overall.correct_heal_rate)} correctly, ${((tt["Rule-based retry"].correct.mean_diff) * 100).toFixed(1)} percentage points more than rule-based retry and ${(tt["Fixed repairer"].correct.mean_diff * 100).toFixed(1)} more than a fixed repairer, both significant. It kept false repairs to ${pct(P.overall.FRR)}, recovered in ${P.overall.MTTR_mean_ms.toFixed(1)} ms on average at $${P.overall.cost_per_100.toFixed(2)} per 100 runs, recovered ${pct(MS.mttr_reduction, 0)} faster on recurring incidents, and gave a mean ${SN.lead_mean.toFixed(1)}-batch warning of drifting quality.`),
  p("The answer to the research question is therefore yes, with a qualification. Cooperating specialised agents heal more failures, more cheaply, and with a complete audit trail, than retry or observe-only approaches. But the clearest lesson of the ablation is that the gain comes less from more repair power than from knowing when not to repair. A system that repairs everything heals as often as AURA-Pipe yet corrupts one in twenty of its heals. Trust-scored, causally ordered, cost-bounded action is what makes autonomous repair safe to deploy."),
  p("Three of the five targets were met. The heal-rate and escalation targets were not, because ambiguous schema changes are escalated rather than guessed; closing that gap is the main item of future work."),
);

// ---------- 12 Future scope
add(
  h1("12. Future Scope"),
  bl("**LLM-based semantic schema mapping.** Resolving renames such as 'px' or 'order_value_usd' from column meaning, sample values and documentation would address the largest source of escalations, and is the natural place to introduce an LLM agent behind the existing contract."),
  bl("**Human feedback into memory.** When a person resolves an escalation, store the approved fix under the incident signature so the same incident heals automatically next time."),
  bl("**Production connectors.** Airflow and Dagster operators, Great Expectations suites as an additional detector, PostgreSQL storage for memory and ledger, a FastAPI service and Slack approval flows."),
  bl("**Learned causal graphs.** Build the DAG from lineage metadata (OpenLineage, dbt manifests) rather than declaring it by hand, and extend it across tables."),
  bl("**Richer prediction.** Replace the linear trend with seasonal or probabilistic forecasts, and forecast volume and schema change as well as null rates."),
  bl("**Interactive dashboard.** The five-tab Jupyter dashboard described in the proposal (Summary, Causal DAG, Chaos, Replay, Reports) built on ipywidgets and Plotly."),
  bl("**Real-world evaluation.** Evaluate on public data-incident collections or a partner's anonymised pipelines, with multi-table schemas and streaming sources, and target venues such as IEEE Big Data, the VLDB demo track or the DEEM workshop."),
  bl("**Adaptive trust thresholds.** Learn the threshold per issue type from outcomes and the business cost of errors versus escalations."),
);

// ---------- References
const refs = [
  "Beyer, B., Jones, C., Petoff, J., & Murphy, N. R. (2016). Site Reliability Engineering: How Google Runs Production Systems. O'Reilly Media.",
  "Breck, E., Cai, S., Nielsen, E., Salib, M., & Sculley, D. (2019). The ML test score: A rubric for ML production readiness and technical debt reduction. IEEE International Conference on Big Data.",
  "Chase, H. (2022). LangChain: Building applications with LLMs through composability. GitHub.",
  "Apache Software Foundation. (2024). Apache Airflow documentation. https://airflow.apache.org",
  "Dagster Labs. (2024). Software-defined assets documentation. https://dagster.io",
  "FinOps Foundation. (2023). FinOps Framework: Cloud cost management. The Linux Foundation.",
  "Gartner. (2024). Market guide for data observability tools. Gartner Research.",
  "Great Expectations. (2024). Data quality framework documentation. https://greatexpectations.io",
  "Hevner, A. R., March, S. T., Park, J., & Ram, S. (2004). Design science in information systems research. MIS Quarterly, 28(1), 75–105.",
  "Hong, S., et al. (2024). MetaGPT: Meta programming for a multi-agent collaborative framework. International Conference on Learning Representations (ICLR).",
  "Hutter, F., Kotthoff, L., & Vanschoren, J. (Eds.). (2019). Automated Machine Learning: Methods, Systems, Challenges. Springer.",
  "Kephart, J. O., & Chess, D. M. (2003). The vision of autonomic computing. IEEE Computer, 36(1), 41–50.",
  "Kohavi, R., Tang, D., & Xu, Y. (2020). Trustworthy Online Controlled Experiments. Cambridge University Press.",
  "Monte Carlo Data. (2024). Data reliability platform whitepaper.",
  "Pearl, J. (2009). Causality: Models, Reasoning, and Inference (2nd ed.). Cambridge University Press.",
  "Polyzotis, N., Roy, S., Whang, S. E., & Zinkevich, M. (2018). Data management challenges in production machine learning. ACM SIGMOD.",
  "Schelter, S., Lange, D., Schmidt, P., Celikel, M., Biessmann, F., & Grafberger, A. (2018). Automating large-scale data quality verification. Proceedings of the VLDB Endowment, 11(12).",
  "Sculley, D., et al. (2015). Hidden technical debt in machine learning systems. Advances in Neural Information Processing Systems (NeurIPS).",
  "Seshia, S. A., Sadigh, D., & Sastry, S. S. (2022). Toward verified artificial intelligence. Communications of the ACM, 65(7).",
  "Wu, Q., et al. (2023). AutoGen: Enabling next-gen LLM applications via multi-agent conversation. arXiv:2308.08155.",
];
add(h1("References"), ...refs.sort((a, b) => a.localeCompare(b)).map((r) => new Paragraph({ children: [new TextRun(r)], alignment: r.includes("http") ? AlignmentType.LEFT : AlignmentType.JUSTIFIED, indent: { left: 720, hanging: 720 }, spacing: { after: 80 } })));

// ---------- Appendices
const sample = fs.readFileSync(ROOT + "/results/sample_incident_report.md", "utf8").trim().split(/\r?\n/);
add(
  h1("Appendix A: Implementation and Reproduction"),
  ...table(["Path", "Contents"], [
    ["aura_pipe/pipeline.py", "Synthetic data, six fault injectors, simulated source"],
    ["aura_pipe/agents.py", "All agents, the orchestrator and the two simple baselines"],
    ["aura_pipe/evaluate.py", "Evaluation harness: scenarios, baselines, ablation, t-tests, experiments"],
    ["aura_pipe/figures.py", "Figures for this report"],
    ["tests/test_agents.py", "13 unit tests"],
    ["results/results.json, runs.csv", "All measured results; per-run records"],
  ], [3200, 5826], "Repository layout"),
  p("To reproduce every number in this report:"),
  ...code(["python -m pip install -r requirements.txt", "python -m pytest -q tests", "python -m aura_pipe.evaluate", "python -m aura_pipe.figures"]),
  p("All random generators are seeded, so heal, escalation and false-repair counts are identical on every run. MTTR varies by a few milliseconds with the machine.", { spacing: { before: 160 } }),
  h1("Appendix B: Sample Incident Report"),
  p("Report produced by the Incident Narrator for a compound-failure run (seed 1). The upstream rename of amount to 'amt' was identified as the root cause, mapped with confidence 0.67 (above the 0.6 gate), and the downstream null and outlier issues were then repaired from lineage."),
  ...code(sample),
);

// ------------------------------------------------------------ document
const doc = new Document({
  creator: "Chetan Mehta", title: "Self-Healing Data Pipeline Using Agentic AI", description: "Research project report",
  features: { updateFields: true },
  styles: {
    default: {
      document: { run: { font: FONT, size: 24 }, paragraph: { spacing: { line: 276, lineRule: "auto", after: 100 } } },
      heading1: { run: { font: HFONT, size: 32, bold: true, color: INK }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
      heading2: { run: { font: HFONT, size: 26, bold: true, color: TEAL }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 1 } },
      heading3: { run: { font: HFONT, size: 24, bold: true, color: INK }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
    },
  },
  numbering: { config: [
    { reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
    { reference: "num", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
  ] },
  sections: [
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1080, left: 1260, right: 1260 }, borders: { pageBorders: { display: "allPages", offsetFrom: "page" }, pageBorderTop: { style: BorderStyle.SINGLE, size: 12, color: "000000", space: 24 }, pageBorderBottom: { style: BorderStyle.SINGLE, size: 12, color: "000000", space: 24 }, pageBorderLeft: { style: BorderStyle.SINGLE, size: 12, color: "000000", space: 24 }, pageBorderRight: { style: BorderStyle.SINGLE, size: 12, color: "000000", space: 24 } } } }, children: titlePage },
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1080, left: 1440, right: 1440 } } }, children: certPage },
    { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 }, pageNumbers: { start: 1 } } },
      headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Self-Healing Data Pipeline Using Agentic AI", size: 18, color: "8A94A3", italics: true })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 20 })] })] }) },
      children: body },
  ],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(ROOT + "/deliverables/AURA-Pipe_Project_Report.docx", b); console.log("ok"); });
