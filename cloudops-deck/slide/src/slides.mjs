// The 26 slides of the CloudOps deck. Each slide: id, label, kicker, title, titleLines (1 or 2), html, beats.
// beats[0] is the arrival (the header entrance is added by build.mjs); beats[1..] are one click each.
// A tween: { sel, from, to, d, at, ease } with `at` its offset inside the beat.

const T = (sel, from, to, d = 0.5, at = 0, ease) => ({ sel, from, to, d, at, ...(ease ? { ease } : {}) });
const up = (sel, at = 0, d = 0.55, y = 28) => T(sel, { y, opacity: 0 }, { y: 0, opacity: 1 }, d, at);
const pop = (sel, at = 0, d = 0.45) => T(sel, { scale: 0.92, opacity: 0 }, { scale: 1, opacity: 1 }, d, at);
const fade = (sel, at = 0, d = 0.45) => T(sel, { opacity: 0 }, { opacity: 1 }, d, at);
const stagger = (sels, at, step, f = pop) => sels.map((s, i) => f(s, at + i * step));

const TILE = "rgba(255,255,255,0.055)", LINE = "rgba(255,255,255,0.14)", GREEN = "#3ddc84", INK = "#08041b";

function quiz({ id, label, kicker, q, lines, opts, correct, why }) {
  const others = [0, 1, 2, 3].filter((i) => i !== correct).map((i) => `.o${i}`).join(", ");
  return {
    id, label, kicker, title: q, titleLines: lines, longTitle: lines === 2,
    html: `<div class="quiz"><div class="opts">${opts
      .map((o, i) => `<div class="opt o${i}"><span class="l">${"ABCD"[i]}</span><p class="t40">${o}</p></div>`)
      .join("")}</div><div class="why"><span class="ok">✓</span><p class="t40">${why}</p></div></div>`,
    beats: [
      stagger([".o0", ".o1", ".o2", ".o3"], 0.5, 0.1, up),
      [
        T(`.o${correct}`, { borderColor: LINE, backgroundColor: TILE }, { borderColor: GREEN, backgroundColor: "rgba(61,220,132,0.18)" }, 0.5, 0),
        T(`.o${correct} .l`, { backgroundColor: "rgba(255,255,255,0.1)", color: "#ffffff" }, { backgroundColor: GREEN, color: INK }, 0.5, 0),
        T(others, { opacity: 1 }, { opacity: 0.35 }, 0.5, 0),
        up(".why", 0.25, 0.55),
      ],
    ],
  };
}

const card3 = (k, num, h, p, chip) =>
  `<div class="card s03-card ${k}"><span class="num">${num}</span><p class="t44">${h}</p><p class="t34">${p}</p><span class="chip">${chip}</span></div>`;
const tile = (k, name, desc, bar = "") =>
  `<div class="card tile ${k}"><div class="bar ${bar}"></div><p class="t44">${name}</p><p class="t34">${desc}</p></div>`;

export const slides = [
  // 1 ---------------------------------------------------------------------------------------------
  {
    id: "s01", label: "Cover", header: false, free: true, bg: "cover", page: false,
    html: `<div class="cover"><p class="kick">Workshop · CloudOps</p><h1 class="fcaj-display">From secure code to safe release</h1><p class="sub">CloudOps: Enterprise in Action</p></div>`,
    beats: [[T(".kick", { x: -24, opacity: 0 }, { x: 0, opacity: 1 }, 0.5, 0.15), up(".fcaj-display", 0.3, 0.7, 30), up(".sub", 0.65, 0.6)]],
  },
  // 2 ---------------------------------------------------------------------------------------------
  {
    id: "s02", label: "The question", header: false, free: true, bg: "section",
    html: `<div class="stmt"><p class="fcaj-kicker">01 · The story</p><p class="big">“How do hundreds of teams safely operate cloud at scale?”</p><p class="t40 vn">Hundreds of teams, one cloud platform. How does nobody break anyone else’s work?</p></div>`,
    beats: [[T(".fcaj-kicker", { x: -24, opacity: 0 }, { x: 0, opacity: 1 }, 0.5, 0.15), up(".big", 0.3, 0.7)], [up(".vn", 0, 0.6)]],
  },
  // 3 ---------------------------------------------------------------------------------------------
  {
    id: "s03", label: "Three breaking points", kicker: "Scenario · Friday, 5 pm", title: "One update, three places it can break", titleLines: 1,
    html: `<div class="row">${card3("c1", "01", "A vulnerable library slips into the build", "Nobody knows: there’s no scanning step.", "Build?")}${card3("c2", "02", "The new version hits 100% of users at once", "Errors show up everywhere, with no way back.", "Deploy?")}${card3("c3", "03", "A broken feature that can’t be switched off", "Turning it off means a full rebuild and redeploy.", "Release?")}</div>`,
    beats: [[up(".c1", 0.5, 0.6)], [up(".c2", 0, 0.6)], [up(".c3", 0, 0.6)]],
  },
  // 4 ---------------------------------------------------------------------------------------------
  {
    id: "s04", label: "Agenda", kicker: "Today", title: "Four stages, nine quizzes", titleLines: 1,
    html: `<div class="road"><div class="road-line"></div>${[
      ["A", "Cloud Ops: 6 operating areas", "2 quizzes"],
      ["B", "Build safely with Snyk", "2 quizzes"],
      ["C", "Deploy safely: Rolling, Blue/green, Canary", "3 quizzes"],
      ["D", "Release safely with LaunchDarkly", "2 quizzes"],
    ].map(([l, t, c], i) => `<div class="stage st${i + 1}"><div class="dot">${l}</div><p class="t40">${t}</p><span class="chip chip--ghost">${c}</span></div>`).join("")}</div>`,
    beats: [[T(".road-line", { scaleX: 0 }, { scaleX: 1 }, 0.9, 0.45, "power2.inOut"), ...stagger([".st1", ".st2", ".st3", ".st4"], 0.5, 0.18)]],
  },
  // 5 ---------------------------------------------------------------------------------------------
  {
    id: "s05", label: "What CloudOps is", header: false, free: true, bg: "section",
    html: `<div class="stmt"><p class="fcaj-kicker">A · Cloud Ops</p><p class="big">CloudOps is running the cloud <em>continuously, automatically</em> and <em>under control</em>.</p><p class="t40 ex">At enterprise scale, hundreds of teams share one platform, so every team follows the same rules and tools.</p></div>`,
    beats: [[T(".fcaj-kicker", { x: -24, opacity: 0 }, { x: 0, opacity: 1 }, 0.5, 0.15), up(".big", 0.3, 0.7)], [up(".ex", 0, 0.6)]],
  },
  // 6 ---------------------------------------------------------------------------------------------
  {
    id: "s06", label: "Six areas", kicker: "A · Cloud Ops", title: "The six areas of Cloud Ops", titleLines: 1,
    html: `<div class="grid grid3x2">${[
      ["g1", "Provisioning", "Create and allocate infrastructure as code, e.g. Terraform."],
      ["g2", "Security", "Protect infrastructure, applications and data."],
      ["g3", "Governance", "Policies, permissions and compliance."],
      ["g4", "Cost management", "Track who spends what, and optimise costs."],
      ["g5", "Monitoring", "Observe systems through metrics, logs and alerts."],
      ["g6", "Incident response", "Detect and handle incidents, and learn from them."],
    ].map(([k, n, d], i) => tile(k, n, d, i > 2 ? "bar--p" : "")).join("")}</div>`,
    beats: [stagger([".g1", ".g2", ".g3"], 0.5, 0.12), stagger([".g4", ".g5", ".g6"], 0, 0.12)],
  },
  // 7, 8 ------------------------------------------------------------------------------------------
  quiz({
    id: "s07", label: "Quiz A1", kicker: "Quiz · A1 · Cloud Ops", lines: 2,
    q: "The platform team uses Terraform to create VPCs, databases and clusters for every team. Which area is this?",
    opts: ["Monitoring", "Provisioning", "Incident response", "Cost management"], correct: 1,
    why: "Answer B. Provisioning creates and allocates infrastructure, here as code (IaC).",
  }),
  quiz({
    id: "s08", label: "Quiz A2", kicker: "Quiz · A2 · Cloud Ops", lines: 2,
    q: "New rule: every resource needs an owner tag and may only be created in approved regions. Which area is this?",
    opts: ["Governance", "Monitoring", "Provisioning", "Incident response"], correct: 0,
    why: "Answer A. Governance sets policies and checks compliance. The owner tag also lets Cost management see who is spending.",
  }),
  // 9 ---------------------------------------------------------------------------------------------
  {
    id: "s09", label: "Three questions", kicker: "Enterprise in CloudOps", title: "Three questions in a row, each with its own answer", titleLines: 1,
    html: `<div class="s09-wrap"><div class="s09-line"></div><div class="s09-cols">${[
      ["B · Build", "Can we build it safely?", "Snyk"],
      ["C · Deploy", "Can we deploy it safely?", "Rolling · Blue/green · Canary"],
      ["D · Release", "Can we release it safely?", "LaunchDarkly"],
    ].map(([l, q, t], i) => `<div class="s09-col k${i + 1}"><div class="pt p${i + 1}"></div><div class="card"><span class="lab">${l}</span><p class="t44">${q}</p><span class="tool">${t}</span></div></div>`).join("")}</div></div>`,
    beats: [
      [T(".s09-line", { scaleX: 0 }, { scaleX: 1 }, 0.8, 0.45, "power2.inOut"), pop(".p1", 0.5), up(".k1 .card", 0.6, 0.6)],
      [pop(".p2", 0), up(".k2 .card", 0.1, 0.6)],
      [pop(".p3", 0), up(".k3 .card", 0.1, 0.6)],
    ],
  },
  // 10 --------------------------------------------------------------------------------------------
  {
    id: "s10", label: "Snyk scans four things", kicker: "B · Can we build it safely?", title: "Snyk scans four things before you ship", titleLines: 1,
    html: `<div class="s10-tiles"><div class="grid grid4">${[
      ["q1", "Code", "Security flaws in the code you write (SAST)."],
      ["q2", "Dependencies", "Known vulnerabilities (CVEs) in open-source libraries."],
      ["q3", "Container", "Base images and OS packages in Docker images."],
      ["q4", "IaC", "Misconfigurations in Terraform and Kubernetes manifests."],
    ].map(([k, n, d]) => tile(k, n, d)).join("")}</div><div class="scan amb"></div></div><div class="note"><span class="chip">PR</span><p class="t40">When Snyk finds a vulnerability, it points to the fix and can open a pull request to upgrade the version.</p></div>`,
    beats: [stagger([".q1", ".q2", ".q3", ".q4"], 0.5, 0.1), [up(".note", 0, 0.6)]],
    ambient: `gsap.fromTo("#s10 .scan", { x: -160 }, { x: 1728, duration: 2.6, ease: "none", repeat: forever, repeatDelay: 0.8 });`,
  },
  // 11 --------------------------------------------------------------------------------------------
  {
    id: "s11", label: "Catch it early", kicker: "B · Shift-left security", title: "The earlier you catch it, the cheaper the fix", titleLines: 1,
    html: `<div class="sdlc"><div class="pipe"><i class="pkt amb"></i></div><div class="steps">${[
      ["u1", "&lt;/&gt;", "IDE", "Flags issues while you code", true],
      ["u2", "PR", "Pull request", "Blocks the merge on serious vulnerabilities", true],
      ["u3", "CI", "CI build", "Scans images and IaC", true],
      ["u4", "!", "Production", "The most expensive place to find a bug", false],
    ].map(([k, ic, n, d, snyk], i) => `<div class="step ${k}${snyk ? "" : " step--prod"}"><div class="node"><b>${ic}</b>${snyk ? `<span class="shield sh${i + 1}">Snyk</span>` : ""}</div><p class="t40">${n}</p><p class="t30">${d}</p></div>`).join("")}</div>
<p class="cost-lab cl">Cost to fix</p><div class="cost">${[50, 90, 140, 230].map((h, i) => `<div class="c"><div class="bar b${i + 1}" style="height:${h}px"></div></div>`).join("")}</div>
<div class="s11-call"><p class="t40">Snyk sits at the first three points. Goal: vulnerabilities never reach production.</p></div></div>`,
    beats: [
      [T(".pipe", { scaleX: 0 }, { scaleX: 1 }, 0.8, 0.45, "power2.inOut"), ...stagger([".u1", ".u2", ".u3", ".u4"], 0.5, 0.12)],
      [fade(".cl", 0, 0.4), ...[".b1", ".b2", ".b3", ".b4"].map((b, i) => T(b, { scaleY: 0 }, { scaleY: 1 }, 0.5, 0.1 + i * 0.15, "power2.out"))],
      [...stagger([".sh1", ".sh2", ".sh3"], 0, 0.15), up(".s11-call", 0.4, 0.6)],
    ],
    ambient: `gsap.fromTo("#s11 .pkt", { x: -60 }, { x: 1300, duration: 2.4, ease: "none", repeat: forever });`,
  },
  // 12: from the slide "NOTE: Thêm shift left security trong SDLC" --------------------------------
  {
    id: "s12", label: "Shift-left in the SDLC", kicker: "B · Shift-left security", title: "Shift-left: security in every phase of the SDLC", titleLines: 1,
    html: `<div class="sl">
<div class="sl-phases">${["Plan", "Code", "Build", "Test", "Release", "Deploy", "Operate", "Monitor"].map((p, i) => `<div class="ph ph${i + 1}">${p}</div>`).join("")}</div>
<div class="sl-axis"><span>time</span></div>
<div class="trad"><p class="t34"><b>Traditional:</b> security is one big check at the end</p></div>
<div class="shl"><span class="shl-head"></span><span class="shl-body"></span><b>Shift left</b></div>
<div class="sl-layers">${[
  "Threat modeling",
  "Snyk in the IDE (SAST)",
  "Scan libraries and containers",
  "Scan IaC, run security tests",
  "Block serious vulnerabilities",
  "Deploy only scanned images",
  "Scan the running config",
  "Alert on new CVEs (Snyk monitor)",
].map((t, i) => `<div class="ly ly${i + 1}">${t}</div>`).join("")}</div>
<div class="sl-call"><p class="t40">Shift-left doesn’t drop the final check: it adds checks early, one layer per phase.</p></div>
</div>`,
    beats: [
      [T(".sl-axis", { scaleX: 0 }, { scaleX: 1 }, 0.9, 0.45, "power2.inOut"), ...stagger([1, 2, 3, 4, 5, 6, 7, 8].map((i) => `.ph${i}`), 0.5, 0.08)],
      [up(".trad", 0, 0.6)],
      [
        T(".trad", { x: 0, opacity: 1 }, { x: -500, opacity: 0, immediateRender: false }, 0.6, 0, "power2.in"),
        T(".shl", { x: 360, opacity: 0 }, { x: 0, opacity: 1 }, 0.7, 0.15),
        ...stagger([1, 2, 3, 4, 5, 6, 7, 8].map((i) => `.ly${i}`), 0.45, 0.07, up),
      ],
      [up(".sl-call", 0, 0.6)],
    ],
  },
  // 13, 14 ----------------------------------------------------------------------------------------
  quiz({
    id: "s13", label: "Quiz B1", kicker: "Quiz · B1 · Build", lines: 1,
    q: "What does “shift-left security” mean?",
    opts: ["Move the security team to other work", "Check security as early as possible in development", "Scan only after reaching production", "Skip reviews to ship faster"], correct: 1,
    why: "Answer B. “Left” is the start of the process: IDE, pull request, CI.",
  }),
  quiz({
    id: "s14", label: "Quiz B2", kicker: "Quiz · B2 · Build", lines: 2,
    q: "Snyk reports a critical vulnerability in a library you use, and a fix exists. What should you do?",
    opts: ["Mute the alert so the pipeline goes green", "Wait for an incident first", "Upgrade to the fixed version, run tests, then merge", "Delete the lockfile to silence the errors"], correct: 2,
    why: "Answer C. Snyk can open the upgrade pull request itself, and the pipeline runs the tests as usual.",
  }),
  // 15 --------------------------------------------------------------------------------------------
  {
    id: "s15", label: "Three deploy strategies", kicker: "C · Can we deploy it safely?", title: "Three ways to ship without betting on luck", titleLines: 1,
    html: `<div class="row">
<div class="strat c1"><p class="t44">Rolling</p><div class="diag"><div class="boxes">${[1, 2, 3, 4, 5, 6].map((i) => `<div class="bx r${i}"></div>`).join("")}</div></div><p class="t30">Replace old instances (blue) with new ones (orange), one by one. Little extra infrastructure.</p></div>
<div class="strat c2"><p class="t44">Blue/green</p><div class="diag"><div class="users">User</div><div class="arrow arr"></div><div class="bg-rows"><div class="bg-row blue"><span>Blue</span><div class="boxes"><div class="bx"></div><div class="bx"></div><div class="bx"></div></div></div><div class="bg-row gr"><span>Green</span><div class="boxes"><div class="bx bx--g"></div><div class="bx bx--g"></div><div class="bx bx--g"></div></div></div></div></div><p class="t30">Run old (blue) and new (green) side by side, then switch all traffic. If it fails, switch back at once.</p></div>
<div class="strat c3"><p class="t44">Canary</p><div class="diag"><div class="meter"><i class="mf"></i></div><p class="t30 mt">Traffic: <span class="or">orange</span> = new version · 10% → 40% → 100%</p></div><p class="t30">Send a small share of traffic (orange) to the new version first. If the numbers look good, grow it to 100%.</p></div>
</div>`,
    beats: [
      stagger([".c1", ".c2", ".c3"], 0.5, 0.12, up),
      [1, 2, 3, 4, 5, 6].map((i) => T(`.r${i}`, { backgroundColor: "#3b5bdb" }, { backgroundColor: "#ff9900" }, 0.3, (i - 1) * 0.2)),
      [T(".arr", { y: 0 }, { y: 80 }, 0.5, 0, "power2.inOut"), T(".blue", { opacity: 1 }, { opacity: 0.35 }, 0.5, 0), T(".gr", { opacity: 0.45 }, { opacity: 1 }, 0.5, 0)],
      [T(".mf", { scaleX: 0 }, { scaleX: 0.1 }, 0.5, 0, "power2.out"), T(".mf", { scaleX: 0.1 }, { scaleX: 0.4, immediateRender: false }, 0.6, 0.75, "power2.inOut")],
    ],
  },
  // 16 --------------------------------------------------------------------------------------------
  {
    id: "s16", label: "Comparison", kicker: "C · Comparison", title: "Pick a strategy by risk and cost", titleLines: 1,
    html: `<table class="tbl"><thead class="th"><tr><th>Strategy</th><th>Rollback</th><th>Extra infrastructure</th><th>Best when</th></tr></thead><tbody>
<tr class="tr1"><td>Rolling</td><td>Slow: redeploy the old version</td><td>Little</td><td>Small changes, many instances</td></tr>
<tr class="tr2"><td>Blue/green</td><td>Instant: switch traffic back to blue</td><td>Double during the switch</td><td>You need rollback within seconds</td></tr>
<tr class="tr3"><td>Canary</td><td>Fast: pull traffic off the canary</td><td>Little</td><td>Risky changes, good monitoring</td></tr>
</tbody></table><div class="tbl-note"><p class="t40">All three rely on Monitoring in Cloud Ops: without data, you can’t tell when to roll back.</p></div>`,
    beats: [[fade(".th", 0.45, 0.4), ...stagger([".tr1", ".tr2", ".tr3"], 0.55, 0.15, fade)], [up(".tbl-note", 0, 0.6)]],
  },
  // 17: from the slide "NOTE: Thêm câu hỏi Big Bang", the explainer before quiz C3 ----------------
  {
    id: "s17", label: "Big Bang", kicker: "C · One more way", title: "Big Bang: replace everything at once, with no way back", titleLines: 1,
    html: `<div class="bb">
<div class="bb-left"><div class="bb-stack"><div class="bb-grid">${[1, 2, 3, 4, 5, 6].map((i) => `<div class="ib i${i}"></div>`).join("")}</div><div class="bb-grid bb-xs">${[1, 2, 3, 4, 5, 6].map((i) => `<span class="x x${i}">!</span>`).join("")}</div></div><p class="t34">6 instances, all at once</p></div>
<div class="bb-mid"><span class="chip bb-chip">Deploy 100%</span><div class="bb-shaft"></div></div>
<div class="bb-right"><p class="t40">Users hitting the error</p><div class="bb-meter"><i class="bb-fill"></i></div><p class="bb-pct">100%</p></div>
</div>
<div class="bb-back"><div class="bb-arrow"></div><p class="t40">Rollback = redeploy the old version everywhere, while everyone is hitting the error</p></div>`,
    beats: [
      [...stagger([1, 2, 3, 4, 5, 6].map((i) => `.i${i}`), 0.5, 0.06), fade(".bb-left .t34", 0.8)],
      [up(".bb-chip", 0, 0.45), T(".bb-shaft", { scaleX: 0 }, { scaleX: 1 }, 0.4, 0.1), T(".ib", { backgroundColor: "#3b5bdb" }, { backgroundColor: "#ff9900" }, 0.4, 0.35)],
      [T(".ib", { backgroundColor: "#ff9900" }, { backgroundColor: "#dc2626", immediateRender: false }, 0.4, 0), ...stagger([1, 2, 3, 4, 5, 6].map((i) => `.x${i}`), 0.15, 0.05), up(".bb-right", 0.3, 0.5), T(".bb-fill", { scaleX: 0 }, { scaleX: 1 }, 0.6, 0.5, "power2.out")],
      [T(".bb-arrow", { scaleX: 0 }, { scaleX: 1 }, 0.7, 0, "power2.inOut"), up(".bb-back .t40", 0.3, 0.55)],
    ],
  },
  // 18, 19, 20 ------------------------------------------------------------------------------------
  quiz({
    id: "s18", label: "Quiz C1", kicker: "Quiz · C1 · Deploy", lines: 2,
    q: "Which strategy runs two environments side by side and rolls back by switching traffic back?",
    opts: ["Rolling", "Canary", "Blue/green", "Recreate (stop everything, then start)"], correct: 2,
    why: "Answer C. Blue/green keeps the old version running alongside, so going back is just a traffic switch.",
  }),
  quiz({
    id: "s19", label: "Quiz C2", kicker: "Quiz · C2 · Deploy", lines: 2,
    q: "You want to try the new version on a few real users, watch the numbers, then expand. Which do you pick?",
    opts: ["Canary", "Blue/green", "Rolling", "Ship straight to 100% and hope"], correct: 0,
    why: "Answer A. Canary opens traffic gradually, so a bug only hits a small group of users.",
  }),
  quiz({
    id: "s20", label: "Quiz C3", kicker: "Quiz · C3 · Deploy", lines: 2,
    q: "What is the biggest risk of a Big Bang deploy (replacing everything at once)?",
    opts: ["Double the infrastructure during the switch", "Errors hit every user at once, and going back means redeploying", "Snyk can’t scan it for vulnerabilities", "You need a feature flag before you can deploy"], correct: 1,
    why: "Answer B. Big Bang has no small group to try it on first: errors reach 100% of users, and rollback is one more deploy.",
  }),
  // 21 --------------------------------------------------------------------------------------------
  {
    id: "s21", label: "Deploy ≠ Release", kicker: "D · Can we release it safely?", title: "Deploy ≠ Release", titleLines: 1,
    html: `<div class="dr"><div class="card tile d1"><div class="bar"></div><p class="t44">Deploy</p><p class="t34">Ship code to production. An engineering task that can happen many times a day.</p></div><div class="neq">≠</div><div class="card tile d2"><div class="bar bar--g"></div><p class="t44">Release</p><p class="t34">Let users see the feature. A product decision, switched on or off with a feature flag.</p><div class="toggle"><i class="knob"></i></div></div></div><div class="ld"><p class="t40">LaunchDarkly manages feature flags: turn a feature on by user group or percentage, and off the moment something breaks, with no redeploy.</p></div>`,
    beats: [[up(".d1", 0.5, 0.6)], [pop(".neq", 0, 0.4), up(".d2", 0.15, 0.6)], [up(".ld", 0, 0.6)]],
    ambient: `gsap.to("#s21 .knob", { x: -60, duration: 0.35, ease: "power2.inOut", repeat: forever, yoyo: true, repeatDelay: 1.6 });
gsap.to("#s21 .toggle", { backgroundColor: "#5b5570", duration: 0.35, ease: "power2.inOut", repeat: forever, yoyo: true, repeatDelay: 1.6 });`,
  },
  // 22 --------------------------------------------------------------------------------------------
  {
    id: "s22", label: "Four uses of flags", kicker: "D · What feature flags are for", title: "Four ways to use feature flags", titleLines: 1,
    html: `<div class="grid grid2x2">${[
      ["f1", "Progressive rollout", "Open up gradually: 1% → 10% → 50% → 100% of users."],
      ["f2", "Kill switch", "Turn off a broken feature instantly, no deploy needed."],
      ["f3", "Targeting", "Enable it only for beta users, staff or one region."],
      ["f4", "Experiment", "Compare two versions (A/B test) with real data."],
    ].map(([k, n, d]) => tile(k, n, d, "bar--g")).join("")}</div>`,
    beats: [stagger([".f1", ".f2", ".f3", ".f4"], 0.5, 0.1)],
  },
  // 23, 24 ----------------------------------------------------------------------------------------
  quiz({
    id: "s23", label: "Quiz D1", kicker: "Quiz · D1 · Release", lines: 2,
    q: "A new feature is causing errors in production. The code is behind a feature flag. What’s the fastest fix?",
    opts: ["Revert the commit and rebuild", "Turn the flag off in LaunchDarkly", "Roll back the whole cluster", "Tell users not to press that button"], correct: 1,
    why: "Answer B. That’s the kill switch: off in seconds, no rebuild or redeploy.",
  }),
  quiz({
    id: "s24", label: "Quiz D2", kicker: "Quiz · D2 · Release", lines: 1,
    q: "Which statement about deploy and release is true?",
    opts: ["Once deployed, users always see the new feature", "Releasing always needs a new deploy", "Feature flags are only for test environments", "Code can be in production before users see it"], correct: 3,
    why: "Answer D. Feature flags separate deploy from release: code ships first, the feature turns on later.",
  }),
  // 25 --------------------------------------------------------------------------------------------
  {
    id: "s25", label: "Summary", kicker: "Summary", title: "Three questions, three layers of safety", titleLines: 1,
    html: `<div class="board">
<div class="kt kt--hero t0"><p class="k">6</p><p class="c">Cloud Ops areas under all three layers</p></div>
<div class="kt t1"><p class="k kb">Snyk</p><p class="c">Build safely</p></div>
<div class="kt t2"><p class="k kb">4 scans</p><p class="c">code, libraries, containers, IaC</p></div>
<div class="kt t3"><p class="k kb">Shift-left</p><p class="c">caught in the IDE, PR, CI</p></div>
<div class="kt t4"><p class="k kd">Rolling</p><p class="c">gradual, little extra infra</p></div>
<div class="kt t5"><p class="k kd">Blue/green</p><p class="c">instant rollback</p></div>
<div class="kt t6"><p class="k kd">Canary</p><p class="c">traffic opened gradually</p></div>
<div class="kt t7"><p class="k kr k--s">LaunchDarkly</p><p class="c">Release safely</p></div>
<div class="kt t8"><p class="k kr">Kill switch</p><p class="c">off in seconds</p></div>
<div class="kt t9"><p class="k kr k--s">Deploy ≠ Release</p><p class="c">ship first, switch on later</p></div>
</div>`,
    beats: [stagger([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `.t${i}`), 0.5, 0.06)],
  },
  // 26 --------------------------------------------------------------------------------------------
  {
    id: "s26", label: "Thank you", header: false, free: true, bg: "cover", page: false,
    html: `<div class="cover"><h1 class="fcaj-display fcaj-display--white">Thank you</h1><div class="lines"><span>Build safely.</span><span>Deploy safely.</span><span>Release safely.</span></div><span class="chip qa">Q&amp;A</span></div>`,
    beats: [[up(".fcaj-display", 0.2, 0.7, 30), up(".lines", 0.55, 0.6), pop(".qa", 0.85)]],
  },
];
