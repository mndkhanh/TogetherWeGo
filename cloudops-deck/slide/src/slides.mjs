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
  // 6b: an AWS example per area, as diagrams ---------------------------------------------------
  {
    id: "s06b", label: "Six areas on AWS", kicker: "A · Cloud Ops in practice", title: "What the six areas look like on AWS", titleLines: 1, dense: true,
    html: `<div class="ex-wrap"><div class="ex-grid">
<div class="ex e1"><p class="ex-h"><i class="dotc"></i>Provisioning</p><svg viewBox="0 0 500 180" class="ex-svg">
  <rect x="10" y="30" width="112" height="124" rx="12" class="sv-file"/><text x="66" y="62" class="sv-t">main.tf</text>
  <rect x="30" y="82" width="72" height="7" rx="3" class="sv-line"/><rect x="30" y="100" width="56" height="7" rx="3" class="sv-line"/><rect x="30" y="118" width="64" height="7" rx="3" class="sv-line"/>
  <g class="pv-arr"><line x1="134" y1="92" x2="196" y2="92" class="sv-arrow"/><polygon points="196,82 214,92 196,102" class="sv-head"/></g>
  <g class="pv-r1"><rect x="226" y="56" width="80" height="72" rx="12" class="sv-res"/><text x="266" y="100" class="sv-b">VPC</text></g>
  <g class="pv-r2"><rect x="316" y="56" width="80" height="72" rx="12" class="sv-res"/><text x="356" y="100" class="sv-b">RDS</text></g>
  <g class="pv-r3"><rect x="406" y="56" width="80" height="72" rx="12" class="sv-res"/><text x="446" y="100" class="sv-b">EKS</text></g>
  <text x="356" y="160" class="sv-s">every team, same setup</text>
</svg><p class="ex-c">Terraform builds the same VPC, database and cluster for every team, in minutes.</p></div>

<div class="ex e2"><p class="ex-h"><i class="dotc"></i>Security</p><svg viewBox="0 0 500 180" class="ex-svg">
  <rect x="6" y="62" width="112" height="60" rx="12" class="sv-res"/><text x="62" y="98" class="sv-t sv-m">orders-svc</text>
  <line x1="118" y1="92" x2="160" y2="92" class="sv-arrow"/>
  <circle cx="196" cy="92" r="36" class="sv-iam"/><text x="196" y="99" class="sv-b">IAM</text>
  <line x1="232" y1="92" x2="268" y2="92" class="sv-arrow"/><polygon points="266,83 282,92 266,101" class="sv-head"/>
  <rect x="284" y="62" width="104" height="60" rx="12" class="sv-res"/><text x="336" y="98" class="sv-t sv-m">S3 bucket</text>
  <text x="336" y="146" class="sv-ok">read only ✓</text>
  <g class="sc-lock"><path d="M424 80 v-14 a20 20 0 0 1 40 0 v14" class="sv-shackle"/><rect x="414" y="80" width="60" height="50" rx="10" class="sv-lock"/><circle cx="444" cy="102" r="6" fill="#08041b"/><text x="444" y="174" class="sv-s">Secrets Manager</text></g>
</svg><p class="ex-c">Least-privilege IAM roles, secrets out of the code, GuardDuty alerts on odd access.</p></div>

<div class="ex e3"><p class="ex-h"><i class="dotc"></i>Governance</p><svg viewBox="0 0 500 180" class="ex-svg">
  <rect x="8" y="22" width="232" height="56" rx="28" class="sv-okc"/><text x="124" y="58" class="sv-t">ap-southeast-1 ✓</text>
  <g class="gv-no"><rect x="8" y="100" width="232" height="56" rx="28" class="sv-noc"/><text x="124" y="136" class="sv-t sv-dim">us-east-1</text><line x1="58" y1="128" x2="190" y2="128" class="sv-strike"/></g>
  <text x="124" y="176" class="sv-s">SCP: approved regions only</text>
  <g class="gv-tag"><polygon points="270,58 300,28 488,28 488,88 300,88" class="sv-tag"/><circle cx="304" cy="58" r="8" fill="#08041b"/><text x="400" y="65" class="sv-t sv-ink">owner: team-a</text></g>
  <text x="380" y="126" class="sv-s">required on every resource</text>
  <text x="380" y="152" class="sv-s">AWS Config flags it if missing</text>
</svg><p class="ex-c">An SCP blocks unapproved regions; AWS Config flags resources with no owner tag.</p></div>

<div class="ex e4"><p class="ex-h"><i class="dotc dotp"></i>Cost management</p><svg viewBox="0 0 500 180" class="ex-svg">
  <line x1="30" y1="150" x2="330" y2="150" class="sv-axis"/>
  <rect x="50" y="90" width="64" height="60" rx="6" class="sv-bar"/><rect x="150" y="26" width="64" height="124" rx="6" class="sv-bar sv-over"/><rect x="250" y="100" width="64" height="50" rx="6" class="sv-bar"/>
  <line x1="30" y1="54" x2="330" y2="54" class="sv-budget"/><text x="334" y="60" class="sv-s sv-l">80% budget</text>
  <text x="82" y="172" class="sv-s">team-a</text><text x="182" y="172" class="sv-s">team-b</text><text x="282" y="172" class="sv-s">team-c</text>
  <g class="cs-tag"><polygon points="350,100 370,82 490,82 490,118 370,118" class="sv-tag"/><text x="430" y="106" class="sv-t sv-ink sv-sm">owner tag</text></g>
  <text x="420" y="146" class="sv-s">groups the bill</text>
</svg><p class="ex-c">Cost Explorer splits the bill by owner tag; Budgets alerts team-b at 80%.</p></div>

<div class="ex e5"><p class="ex-h"><i class="dotc dotp"></i>Monitoring</p><svg viewBox="0 0 500 180" class="ex-svg">
  <line x1="20" y1="150" x2="480" y2="150" class="sv-axis"/>
  <line x1="20" y1="88" x2="480" y2="88" class="sv-thr"/><text x="476" y="80" class="sv-s sv-r sv-end">1% errors</text>
  <polyline points="20,138 80,132 140,136 200,128 260,134 300,120 330,70 360,40 390,62 420,124 480,130" class="sv-plot"/>
  <circle cx="360" cy="40" r="22" class="sv-ping amb"/><circle cx="360" cy="40" r="11" class="sv-alarm"/>
  <text x="250" y="176" class="sv-s">5xx error rate, CloudWatch</text>
</svg><p class="ex-c">A CloudWatch alarm fires when 5xx errors stay above 1% for 5 minutes.</p></div>

<div class="ex e6"><p class="ex-h"><i class="dotc dotp"></i>Incident response</p><svg viewBox="0 0 500 180" class="ex-svg">
  <circle cx="58" cy="84" r="46" class="sv-page"/><text x="58" y="80" class="sv-t">Page</text><text x="58" y="104" class="sv-s">on-call</text>
  <line x1="106" y1="84" x2="146" y2="84" class="sv-arrow"/><polygon points="144,75 160,84 144,93" class="sv-head"/>
  <rect x="164" y="48" width="140" height="72" rx="12" class="sv-res"/><text x="234" y="92" class="sv-b">Runbook</text>
  <text x="234" y="146" class="sv-s">roll back / flag off</text>
  <line x1="304" y1="84" x2="340" y2="84" class="sv-arrow"/><polygon points="338,75 354,84 338,93" class="sv-head"/>
  <rect x="358" y="48" width="136" height="72" rx="12" class="sv-res"/><text x="426" y="91" class="sv-t sv-m">Postmortem</text>
  <text x="426" y="146" class="sv-s">blameless review</text>
</svg><p class="ex-c">On-call is paged, follows the runbook, then writes a blameless postmortem.</p></div>
</div><span class="ex-link">alarm →</span></div>`,
    beats: [
      [...stagger([".e1", ".e2", ".e3"], 0.45, 0.12, up), ...stagger([".pv-r1", ".pv-r2", ".pv-r3"], 0.9, 0.1)],
      [...stagger([".e4", ".e5", ".e6"], 0, 0.12, up), T(".sv-plot", { strokeDashoffset: 620 }, { strokeDashoffset: 0 }, 0.8, 0.35, "power1.inOut")],
      [
        T(".gv-tag, .cs-tag", { scale: 1, filter: "drop-shadow(0 0 0px rgba(255,153,0,0))" }, { scale: 1.08, filter: "drop-shadow(0 0 14px rgba(255,153,0,0.9))" }, 0.5, 0),
        pop(".ex-link", 0.15, 0.45),
      ],
    ],
    ambient: `gsap.fromTo("#s06b .sv-ping", { scale: 0.6, opacity: 0.9, transformOrigin: "50% 50%" }, { scale: 1.8, opacity: 0, duration: 1.2, ease: "power1.out", repeat: forever });`,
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
  // 10: what each Snyk scan catches, as small examples ------------------------------------------
  {
    id: "s10", label: "Snyk scans four things", kicker: "B · Can we build it safely?", title: "Snyk scans four things before you ship", titleLines: 1, dense: true,
    html: `<div class="s10-tiles"><div class="grid grid4 sk-grid">
<div class="card sk q1"><p class="sk-h">Code</p><svg viewBox="0 0 360 250" class="sk-svg">
  <rect x="0" y="0" width="360" height="196" rx="12" class="cd-bg"/>
  <rect x="6" y="80" width="348" height="58" rx="6" class="cd-bad"/>
  <text x="16" y="32" class="cd">app.get('/user', (req) =&gt; {</text>
  <text x="16" y="60" class="cd">  const id = req.query.id</text>
  <text x="16" y="102" class="cd">  db.query('SELECT * FROM</text>
  <text x="16" y="128" class="cd">    users WHERE id=' + id)</text>
  <text x="16" y="160" class="cd">})</text>
  <rect x="80" y="210" width="200" height="38" rx="19" class="bd-red"/><text x="180" y="236" class="bd-t">SQL injection</text>
</svg><p class="sk-c">Flaws in the code you write (SAST).</p></div>

<div class="card sk q2"><p class="sk-h">Dependencies</p><svg viewBox="0 0 360 250" class="sk-svg">
  <rect x="120" y="6" width="120" height="44" rx="10" class="tr-n"/><text x="180" y="35" class="tr-t">my-app</text>
  <path d="M180 50 V78 M58 78 H302 M58 78 V104 M180 78 V104 M302 78 V104" class="tr-l"/>
  <rect x="6" y="104" width="104" height="44" rx="10" class="tr-n"/><text x="58" y="133" class="tr-t">express</text>
  <rect x="128" y="104" width="104" height="44" rx="10" class="tr-n tr-bad"/><text x="180" y="133" class="tr-t">lodash</text>
  <rect x="250" y="104" width="104" height="44" rx="10" class="tr-n"/><text x="302" y="133" class="tr-t">axios</text>
  <text x="58" y="174" class="tr-v tr-ok">✓</text><text x="302" y="174" class="tr-v tr-ok">✓</text>
  <text x="180" y="174" class="tr-v tr-red lo-old">4.17.15</text><text x="180" y="174" class="tr-v tr-ok lo-new">4.17.21 ✓</text>
  <g class="lo-cve"><rect x="100" y="210" width="160" height="38" rx="19" class="bd-red"/><text x="180" y="236" class="bd-t">known CVE</text></g>
</svg><p class="sk-c">Known vulnerabilities in open-source libraries.</p></div>

<div class="card sk q3"><p class="sk-h">Container</p><svg viewBox="0 0 360 250" class="sk-svg">
  <rect x="40" y="10" width="280" height="50" rx="10" class="ly-app"/><text x="180" y="42" class="tr-t">your app</text>
  <rect x="30" y="70" width="300" height="50" rx="10" class="ly-mid"/><text x="180" y="102" class="tr-t">node:18 runtime</text>
  <rect x="20" y="130" width="320" height="62" rx="10" class="ly-base"/><text x="180" y="158" class="tr-t">debian base image</text><text x="180" y="182" class="tr-v tr-red">openssl (outdated)</text>
  <rect x="80" y="210" width="200" height="38" rx="19" class="bd-red"/><text x="180" y="236" class="bd-t">OS package CVE</text>
</svg><p class="sk-c">Base images and OS packages in Docker images.</p></div>

<div class="card sk q4"><p class="sk-h">IaC</p><svg viewBox="0 0 360 250" class="sk-svg">
  <rect x="0" y="0" width="360" height="196" rx="12" class="cd-bg"/>
  <rect x="6" y="80" width="348" height="34" rx="6" class="cd-bad"/>
  <text x="16" y="36" class="cd">resource "aws_s3_bucket"</text>
  <text x="16" y="64" class="cd">  "logs" {</text>
  <text x="16" y="103" class="cd">  acl = "public-read"</text>
  <text x="16" y="140" class="cd">}</text>
  <rect x="70" y="210" width="220" height="38" rx="19" class="bd-red"/><text x="180" y="236" class="bd-t">bucket is public</text>
</svg><p class="sk-c">Misconfigurations in Terraform and Kubernetes.</p></div>
</div><div class="scan amb"></div></div>
<div class="pr"><span class="pr-ic">PR</span><div class="pr-b"><p class="pr-t">Snyk: Upgrade lodash 4.17.15 → 4.17.21</p><p class="pr-s">Fixes 1 known vulnerability · tests pass ✓</p></div><span class="chip pr-m">Ready to merge</span></div>`,
    beats: [
      stagger([".q1", ".q2", ".q3", ".q4"], 0.5, 0.1),
      [
        up(".pr", 0, 0.55),
        T(".lo-old", { opacity: 1 }, { opacity: 0 }, 0.35, 0.45),
        T(".lo-new", { opacity: 0 }, { opacity: 1 }, 0.35, 0.6),
        T(".lo-cve", { opacity: 1 }, { opacity: 0.25 }, 0.35, 0.6),
        T(".tr-bad", { stroke: "#f87171" }, { stroke: "#3ddc84" }, 0.35, 0.6),
      ],
    ],
    ambient: `gsap.fromTo("#s10 .scan", { x: -160 }, { x: 1728, duration: 2.6, ease: "none", repeat: forever, repeatDelay: 0.8 });`,
  },
  // 10b, 10c: Snyk on TogetherWeGo itself, real scans and dashboard ------------------------------
  {
    id: "s10b", label: "Snyk on our app", kicker: "B · Snyk on TogetherWeGo", title: "Snyk on our own app: a critical SQL injection", titleLines: 1, dense: true,
    html: `<div class="rs">
<div class="shot shot-term sk-t" style="background-image:url(assets/shots/snyk-test-server.png);aspect-ratio:2250/1523">
  <i class="hl hl-red h1" style="left:2%;top:25.5%;width:60%;height:15.5%"></i>
  <i class="hl hl-green h2" style="left:2.5%;top:53%;width:28%;height:4.6%"></i>
  <i class="hl hl-red h3" style="left:3%;top:91.3%;width:43%;height:4.6%"></i>
</div>
<div class="rs-side">
  <div class="shot shot-ui sk-card" style="background-image:url(assets/shots/snyk-issues.png);aspect-ratio:1196/680"></div>
  <div class="shot shot-ui sk-proj" style="background-image:url(assets/shots/snyk-projects.png);aspect-ratio:1464/362"></div>
  <p class="rs-cap">Real output: <code>snyk test</code> and the Snyk dashboard on TogetherWeGo <code>main-app</code>.</p>
</div></div>`,
    beats: [
      [up(".sk-t", 0.45, 0.6), T(".h1", { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1 }, 0.4, 1.0), T(".h3", { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1 }, 0.4, 1.1)],
      [T(".h2", { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1 }, 0.4, 0)],
      [T(".sk-card", { x: 60, opacity: 0 }, { x: 0, opacity: 1 }, 0.6, 0), T(".sk-proj", { x: 60, opacity: 0 }, { x: 0, opacity: 1 }, 0.6, 0.15), fade(".rs-cap", 0.4, 0.4)],
    ],
  },
  {
    id: "s10c", label: "Snyk on our Terraform", kicker: "B · Snyk on TogetherWeGo", title: "Snyk on our Terraform: plain HTTP to the load balancer", titleLines: 1, dense: true,
    html: `<div class="rs">
<div class="shot shot-term ia-t" style="background-image:url(assets/shots/snyk-iac.png);aspect-ratio:2250/1331">
  <i class="hl hl-amber g1" style="left:2.5%;top:36.5%;width:63%;height:21.1%"></i>
  <i class="hl hl-green g2" style="left:2.5%;top:57.8%;width:48%;height:4%"></i>
</div>
<div class="rs-side rs-notes">
  <div class="rn n1"><p class="rn-h">What Snyk saw</p><p class="rn-t">The load balancer listens on HTTP, port 80, in <code>modules/cluster/main.tf</code>.</p></div>
  <div class="rn n2"><p class="rn-h">Why it's there</p><p class="rn-t">CloudFront talks to it over HTTP with a secret header. Anything without it gets 403.</p></div>
  <div class="rn rn-d n3"><p class="rn-h">The team decides</p><p class="rn-t">Fix it (HTTPS to the origin), or accept it and ignore it in Snyk with a written reason.</p></div>
</div></div>`,
    beats: [
      [up(".ia-t", 0.45, 0.6), T(".g1", { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1 }, 0.4, 1.0), up(".n1", 1.05, 0.5)],
      [T(".g2", { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1 }, 0.4, 0), up(".n2", 0.15, 0.5)],
      [up(".n3", 0, 0.55)],
    ],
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
  // 22: four uses of feature flags, each shown in action ---------------------------------------
  {
    id: "s22", label: "Four uses of flags", kicker: "D · What feature flags are for", title: "Four ways to use feature flags", titleLines: 1, dense: true,
    html: `<div class="grid grid2x2 fl-grid">
<div class="card fl f1"><p class="fl-h">Progressive rollout</p><svg viewBox="0 0 760 170" class="fl-svg">
  <rect x="20" y="50" width="720" height="48" rx="24" class="rb-track"/>
  <rect x="20" y="50" width="720" height="48" rx="24" class="rb-fill"/>
  <g class="rb-ticks"><line x1="27" y1="40" x2="27" y2="108"/><line x1="92" y1="40" x2="92" y2="108"/><line x1="380" y1="40" x2="380" y2="108"/><line x1="740" y1="40" x2="740" y2="108"/></g>
  <text x="27" y="140" class="fl-s">1%</text><text x="92" y="140" class="fl-s">10%</text><text x="380" y="140" class="fl-s">50%</text><text x="736" y="140" class="fl-s fl-end">100%</text>
  <text x="20" y="28" class="fl-l">users who see the feature</text>
</svg><p class="fl-c">Open up gradually, watching the numbers at each step.</p></div>

<div class="card fl f2"><p class="fl-h">Kill switch</p><svg viewBox="0 0 760 170" class="fl-svg">
  <rect x="20" y="40" width="200" height="96" rx="48" class="ks-track"/>
  <circle cx="172" cy="88" r="38" class="ks-knob"/>
  <text x="76" y="100" class="ks-on">ON</text><text x="160" y="100" class="ks-off">OFF</text>
  <polyline points="290,130 360,122 420,110 470,84 520,58 560,40" class="ks-err"/>
  <polyline points="560,40 600,118 650,126 720,128" class="ks-drop"/>
  <text x="440" y="160" class="fl-s">error rate</text>
  <rect x="600" y="20" width="140" height="40" rx="20" class="bd-red ks-up"/><text x="670" y="47" class="bd-t ks-up">errors ↑</text>
  <rect x="600" y="20" width="140" height="40" rx="20" class="bd-green ks-ok"/><text x="670" y="47" class="bd-t bd-ink ks-ok">fixed ✓</text>
</svg><p class="fl-c">Turn a broken feature off in seconds, with no deploy.</p></div>

<div class="card fl f3"><p class="fl-h">Targeting</p><svg viewBox="0 0 760 170" class="fl-svg">
  <rect x="20" y="20" width="220" height="56" rx="28" class="tg-on"/><text x="130" y="57" class="fl-t">Beta testers ✓</text>
  <rect x="260" y="20" width="220" height="56" rx="28" class="tg-on"/><text x="370" y="57" class="fl-t">Internal staff ✓</text>
  <rect x="500" y="20" width="240" height="56" rx="28" class="tg-on"/><text x="620" y="57" class="fl-t">Region: VN ✓</text>
  <rect x="20" y="98" width="720" height="56" rx="28" class="tg-off"/><text x="380" y="135" class="fl-t fl-dim">Everyone else: off for now</text>
</svg><p class="fl-c">Turn it on only for chosen groups of users.</p></div>

<div class="card fl f4"><p class="fl-h">Experiment</p><svg viewBox="0 0 760 170" class="fl-svg">
  <text x="20" y="54" class="fl-l">Variant A</text><rect x="170" y="26" width="560" height="40" rx="10" class="ab-track"/><rect x="170" y="26" width="560" height="40" rx="10" class="ab-a"/>
  <text x="20" y="124" class="fl-l">Variant B</text><rect x="170" y="96" width="560" height="40" rx="10" class="ab-track"/><rect x="170" y="96" width="560" height="40" rx="10" class="ab-b"/>
  <text x="170" y="162" class="fl-s fl-start">share of users who complete the checkout</text>
</svg><p class="fl-c">Compare two versions (A/B test) with real data.</p></div>
</div>`,
    beats: [
      [...stagger([".f1", ".f2", ".f3", ".f4"], 0.5, 0.1), T(".rb-fill", { scaleX: 0, transformOrigin: "0% 50%" }, { scaleX: 0.01, transformOrigin: "0% 50%" }, 0.3, 0.9), T(".ab-a", { scaleX: 0, transformOrigin: "0% 50%" }, { scaleX: 0.5, transformOrigin: "0% 50%" }, 0.6, 0.9, "power2.out"), T(".ab-b", { scaleX: 0, transformOrigin: "0% 50%" }, { scaleX: 0.5, transformOrigin: "0% 50%" }, 0.6, 0.9, "power2.out")],
      [
        T(".rb-fill", { scaleX: 0.01, transformOrigin: "0% 50%" }, { scaleX: 0.1, transformOrigin: "0% 50%", immediateRender: false }, 0.45, 0, "power2.out"),
        T(".rb-fill", { scaleX: 0.1, transformOrigin: "0% 50%" }, { scaleX: 0.5, transformOrigin: "0% 50%", immediateRender: false }, 0.6, 0.55, "power2.inOut"),
        T(".ks-knob", { x: 0 }, { x: -104 }, 0.4, 0, "power2.inOut"),
        T(".ks-track", { fill: "#3ddc84" }, { fill: "#4a4560" }, 0.4, 0),
        T(".ks-on", { opacity: 1 }, { opacity: 0 }, 0.2, 0),
        T(".ks-off", { opacity: 0 }, { opacity: 1 }, 0.25, 0.2),
        T(".ks-drop", { strokeDashoffset: 320 }, { strokeDashoffset: 0 }, 0.6, 0.3),
        T(".ks-up", { opacity: 1 }, { opacity: 0 }, 0.25, 0.5),
        T(".ks-ok", { opacity: 0 }, { opacity: 1 }, 0.3, 0.7),
        T(".ab-b", { scaleX: 0.5, transformOrigin: "0% 50%" }, { scaleX: 0.68, transformOrigin: "0% 50%", immediateRender: false }, 0.6, 0.2, "power2.out"),
      ],
    ],
  },
  // 22b: kill switches in TogetherWeGo, on LaunchDarkly ------------------------------------------
  {
    id: "s22b", label: "Kill switches in our app", kicker: "D · LaunchDarkly on TogetherWeGo", title: "Kill switches in our own app, on LaunchDarkly", titleLines: 1, dense: true,
    html: `<div class="rs">
<div class="rs-left">
  <div class="shot shot-ui ld-l" style="background-image:url(assets/shots/ld-flags.png);aspect-ratio:1636/270">
    <i class="hl hl-amber k1" style="left:0.5%;top:19%;width:99%;height:26%"></i>
  </div>
  <div class="code-card cc">
<pre class="code"><span class="cm">// packages/shared/src/schemas/flags.ts</span>
<span class="ln l1">receiptUploads: { key: <span class="st">'receipt-uploads'</span>, default: true },</span>

<span class="cm">// apps/server/src/expenses/expenses.service.ts</span>
<span class="ln l2">if (!(await this.flags.isEnabled(<span class="st">'receiptUploads'</span>, { userId, groupId }))) {</span>
  throw new ServiceUnavailableException(
    <span class="st">'Receipt photos aren’t available right now'</span>);
}</pre>
  </div>
  <p class="rs-cap">Real flags in LaunchDarkly and the code that reads them, from TogetherWeGo.</p>
</div>
<div class="shot shot-ui ld-t" style="background-image:url(assets/shots/ld-targeting.png);aspect-ratio:1250/1180">
  <i class="hl hl-amber k2" style="left:3%;top:51%;width:94%;height:23.5%"></i>
  <i class="hl hl-green k3" style="left:3%;top:86%;width:94%;height:13.5%"></i>
</div></div>`,
    beats: [
      [up(".ld-l", 0.45, 0.6), T(".k1", { opacity: 0, scale: 1.03 }, { opacity: 1, scale: 1 }, 0.4, 1.0), up(".cc", 0.7, 0.55), T(".l1", { backgroundColor: "rgba(255,153,0,0)" }, { backgroundColor: "rgba(255,153,0,0.22)" }, 0.4, 1.2), T(".l2", { backgroundColor: "rgba(255,153,0,0)" }, { backgroundColor: "rgba(255,153,0,0.22)" }, 0.4, 1.3), fade(".rs-left .rs-cap", 1.2, 0.4)],
      [T(".ld-t", { x: 60, opacity: 0 }, { x: 0, opacity: 1 }, 0.6, 0), T(".k2", { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1 }, 0.4, 0.55)],
      [T(".k3", { opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1 }, 0.4, 0)],
    ],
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
