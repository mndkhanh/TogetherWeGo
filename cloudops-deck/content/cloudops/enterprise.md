# CloudOps: Enterprise in Action — From secure code to safe release

| | |
|---|---|
| Event | CloudOps workshop, AWS First Cloud AI Journey (FCAJ) |
| Audience | Students and engineers new to running cloud operations |
| Talk duration | About 20–25 minutes (from the presenter's notes); hands-up A/B/C/D quizzes |
| Slide count | 30 |
| Language | English |
| Source | Google Slides "CloudOps Enterprise in Action": content, speaker notes and two NOTE slides |
| Accepted outline round | Round 1 (approved 2026-12-12); round 2 adds the two NOTE slides and switches to English |

## Discovery

- Content comes from the Google Slides deck; no figures that need checking were added.
- The source has two slides that hold only a NOTE, built here as full content:
  - "NOTE: Thêm shift left security trong SDLC" (add shift-left security in the SDLC) → slide 12, an eight-phase SDLC with a security layer in each phase.
  - "NOTE: Thêm câu hỏi Big Bang" (add a Big Bang question) → slide 17, a Big Bang explainer, and quiz C3 (slide 20).
- Quizzes are played by raising hands; each quiz is one slide, and one more click shows the answer.

## Angle

A Friday 5 pm scenario with three places an update can break (build, deploy, release). Each stage answers one of them with a tool or technique, on top of the six Cloud Ops areas, and closes with quizzes.

## Key messages

Hundreds of teams run one cloud safely with three layers:
1. Build safely: Snyk scans code, libraries, containers and IaC early (shift-left in the SDLC).
2. Deploy safely: Rolling, Blue/green or Canary always leave a way back; no Big Bang.
3. Release safely: feature flags (LaunchDarkly) separate deploy from release.

## Audience rules

| Term | Plain words |
|---|---|
| IaC | infrastructure written as code |
| CVE | a publicly known vulnerability |
| SAST | scanning the code you write for security flaws |
| SDLC | the software development life cycle |
| Rollback | going back to the old version |
| Feature flag | an on/off switch for a feature |
| Big Bang deploy | replacing everything at once |

## Word outline

| # | Stage | Title (claim) | Points | Evidence | Min |
|---|---|---|---|---|---|
| 1 | Open | From secure code to safe release | CloudOps: Enterprise in Action | Cover | 0.5 |
| 2 | Open | How do hundreds of teams safely operate cloud at scale? | Nobody breaks anyone else's work | Big question | 1 |
| 3 | Open | One update, three places it can break | Build? · Deploy? · Release? | 3 cards | 1.5 |
| 4 | Open | Four stages, nine quizzes | A · B · C (3 quizzes) · D | Agenda | 0.5 |
| 5 | A | CloudOps is running the cloud continuously, automatically and under control | One standard for hundreds of teams | Definition | 1 |
| 6 | A | The six areas of Cloud Ops | 6 areas | 6 tiles | 1.5 |
| 6b | A | What the six areas look like on AWS | Terraform · IAM · SCP + tags · Cost Explorer + Budgets · CloudWatch alarm · on-call runbook | 6 mini diagrams, links between areas | 1.5 |
| 7 | A | Quiz A1 | Answer B, Provisioning | Quiz | 0.75 |
| 8 | A | Quiz A2 | Answer A, Governance | Quiz | 0.75 |
| 9 | Bridge | Three questions in a row, each with its own answer | Snyk · Rolling/Blue-green/Canary · LaunchDarkly | 3 columns | 1 |
| 10 | B | Snyk scans four things before you ship | Code · Dependencies · Container · IaC | 4 tiles | 1 |
| 11 | B | The earlier you catch it, the cheaper the fix | IDE → PR → CI build → Production; Snyk at the first three | Pipeline + cost to fix | 1 |
| 12 | B (NOTE) | Shift-left: security in every phase of the SDLC | Traditional: one check at the end · Shift-left: a layer per phase | 8-phase SDLC, the check moves left | 1.5 |
| 13 | B | Quiz B1 | Answer B | Quiz | 0.75 |
| 14 | B | Quiz B2 | Answer C | Quiz | 0.75 |
| 15 | C | Three ways to ship without betting on luck | Rolling · Blue/green · Canary | 3 instance diagrams | 1.5 |
| 16 | C | Pick a strategy by risk and cost | Comparison table; all three need Monitoring | Table | 1 |
| 17 | C (NOTE) | Big Bang: replace everything at once, with no way back | 100% at once · errors reach everyone · rollback = redeploy | 6-instance diagram | 1 |
| 18 | C | Quiz C1 | Answer C, Blue/green | Quiz | 0.75 |
| 19 | C | Quiz C2 | Answer A, Canary | Quiz | 0.75 |
| 20 | C (NOTE) | Quiz C3: the biggest risk of Big Bang | Answer B | Quiz | 0.75 |
| 21 | D | Deploy ≠ Release | Engineering vs product; LaunchDarkly | Two columns | 1 |
| 22 | D | Four ways to use feature flags | Progressive rollout · Kill switch · Targeting · Experiment | 4 tiles | 1 |
| 23 | D | Quiz D1 | Answer B, turn the flag off | Quiz | 0.75 |
| 24 | D | Quiz D2 | Answer D | Quiz | 0.75 |
| 25 | Close | Three questions, three layers of safety | Build · Deploy · Release on the six areas | Summary board | 0.75 |
| 26 | Close | Thank you | Q&A | Closing | 0.25 |

## Outline rounds

- Round 1 (approved 2026-12-12): built from the Google Slides deck; each quiz's question and answer merged into one slide; a Big Bang quiz added.
- Round 4 (2026-12-12): real screenshots from TogetherWeGo: Snyk CLI and dashboard results, the Snyk IaC finding, LaunchDarkly flags and targeting (slides 12, 13, 26).
- Round 3 (requested 2026-12-12): an AWS example per Cloud Ops area, as diagrams, on a new slide after the six areas (slide numbers below 6b shift by one in the script).
- Round 2 (the presenter asked that slides with a NOTE get fuller treatment, and for English): slide 12 shift-left SDLC; slide 17 Big Bang explainer before quiz C3; presenter notes from the source; all text in English.

## Metaphor table

| Concept | Image |
|---|---|
| Three layers of safety | Three orange dots on one line (from the source cover), lit one by one: Build → Deploy → Release |

## Visual outline

| # | Visual | Beats | Ambient |
|---|---|---|---|
| 1 | Cover on the template's orange cubes | Label, title, subtitle | None |
| 2 | Big question on the purple cubes | Question · supporting line | None |
| 3 | 3 cards | Card 01 · 02 · 03 | None |
| 4 | Agenda A → D | One step | None |
| 5 | Definition on the purple cubes | Sentence · explanation | None |
| 6 | 6 tiles | 3 tiles · 3 tiles | None |
| 7, 8, 13, 14, 18, 19, 20, 23, 24 | 2×2 quiz | Question and options · correct answer lit green, others dimmed, explanation | None |
| 6b | 6 AWS mini diagrams | Provisioning, Security, Governance draw in · Cost, Monitoring, Incident draw in (the error line draws) · the owner tag glows in Governance and Cost, an alarm badge links Monitoring to Incident | The alarm dot pings |
| 9 | 3 columns, 3 orange dots | Column 1 · 2 · 3 | None |
| 10 | 4 scan tiles | 4 tiles · auto pull request line | A scan beam sweeps across |
| 11 | Pipeline IDE → PR → CI build → Production | Pipeline · cost bars rise · Snyk shields on the first three | Packets run along the pipe |
| 12 | 8-phase SDLC | 8 phases · traditional check at the end · it moves left and a security layer appears under every phase · takeaway | None |
| 15 | 3 instance diagrams | Old state · Rolling replaces one by one · Blue/green switches traffic · Canary 10% → 40% | None |
| 16 | Comparison table | Table · Monitoring line | None |
| 17 | 6 instances changing together | Old version · all switch at once · all turn red · long rollback arrow | None |
| 21 | Deploy / Release columns | Deploy · Release · LaunchDarkly | The flag switch toggles |
| 22 | 4 tiles | One step | None |
| 25 | Keynote summary board | One step | None |
| 26 | Thank you on the orange cubes | One step | None |

## Build guideline

- Theme: the FCAJ template "Template - Remake": background #08041b, orange cubes on the cover and the closing, purple cubes on the big-question slides, the AWS · First Cloud Journey AI logo and copyright line bottom left. Built on the slide-motions FCAJ theme structure, without its left stripe (the template has none).
- White Arimo text; accents orange `#ff9900` and purple `#a78bfa`; the correct answer green `#3ddc84`; production and errors red.
- Colours carry meaning: blue = old version, orange = new version, red = error or production.

## Script

### Slide 1 - From secure code to safe release
(0:30) Hi everyone. For about the next 20 minutes we'll look at how large companies run the cloud safely, from writing code to a feature reaching users. There are 9 quick quizzes along the way, so get ready to raise your hands.

### Slide 2 - How do hundreds of teams safely operate cloud at scale?
(1:00) Ask the audience and pause for 3 seconds. A large company has hundreds of teams deploying many times a day, all on the same cloud platform. One careless team can affect everyone. Today we look for the answer.

### Slide 3 - One update, three places it can break
(1:30) Tell it as a story: Friday afternoon, a team pushes an update. It's a made-up scenario, but a very familiar one. The three breaking points match the three questions we answer later: build safely, deploy safely, release safely.

### Slide 4 - Four stages, nine quizzes
(0:30) Four stages, each ending with multiple-choice quizzes (stage C has three). How to play: I read the question, you raise your hand for A, B, C or D, then I click to show the answer.

### Slide 5 - CloudOps is running the cloud continuously, automatically and under control
(1:00) A short definition with three keywords: continuous (not a one-off), automated (not clicking through everything by hand), and under control (who does what, what it costs, whether it's safe). At enterprise scale the hard part is standardising this for hundreds of teams.

### Slide 6 - The six areas of Cloud Ops
(2:00) Go quickly through the six areas, one sentence each. Stress that they aren't separate: an owner tag (governance) tells cost management who is spending, and good monitoring helps incident response catch problems early. Two quizzes follow.

### Slide 7 - What the six areas look like on AWS
(1:30) Make the six areas concrete with one team's day on AWS. Provisioning: Terraform builds the same VPC, RDS database and EKS cluster for every team. Security: each service gets an IAM role with only the permissions it needs, secrets live in Secrets Manager, GuardDuty watches for odd access. Governance: an SCP blocks regions we haven't approved, and AWS Config flags anything without an owner tag. (Click) Cost management: Cost Explorer splits the bill by that owner tag, and a budget alert tells team-b it's past 80%. Monitoring: a CloudWatch alarm fires when 5xx errors stay above 1% for five minutes. Incident response: that alarm pages the on-call engineer, who follows the runbook, rolls back or turns off a flag, and the team writes a blameless postmortem. (Click) Point at the links: the owner tag from Governance is what makes Cost management work, and the alarm from Monitoring is what starts Incident response. The areas only work together.

### Slide 8 - Quiz A1
(0:45) Read the question, give 10 seconds, count the hands for each answer. Click to show answer B.

### Slide 9 - Quiz A2
(0:45) People often confuse this with Provisioning. Explain: Provisioning is the act of creating resources; rules about where they may be created and what they must carry are Governance.

### Slide 10 - Three questions in a row
(1:00) This is the backbone of the rest of the talk. Back to the Friday story: the three breaking points are exactly these three questions. In each stage we'll see how a tool answers its question.

### Slide 11 - Snyk scans four things before you ship
(1:00) Most of the code in a modern application comes from open-source libraries, so scanning dependencies matters most. Four things: code, dependencies, container images, IaC.

### Slide 12 - Snyk on our own app: a critical SQL injection
(1:15) This isn't a made-up example: it's Snyk run on the TogetherWeGo app itself. It tested 403 dependencies of our server and found 7 issues. The worst is a critical SQL injection in mysql2, which we never installed ourselves: it comes in through Prisma. (Click) And Snyk tells us exactly how to fix it: mysql2 3.25.0. (Click) The same finding in the Snyk dashboard, with its CVSS score of 9.1, a proof-of-concept exploit, and our four projects with their counts. This is why scanning dependencies matters most.

### Slide 13 - Snyk on our Terraform: plain HTTP to the load balancer
(1:00) Snyk also reads our Terraform. Out of 27 files it flagged 3 medium and 15 low issues. The interesting one: our load balancer listens on plain HTTP. (Click) The reason is deliberate: CloudFront talks to it with a secret header, and anything without that header gets a 403. (Click) So a scanner doesn't decide for you. The team either fixes it, with HTTPS all the way to the origin, or accepts the risk and ignores it in Snyk with a written reason.

### Slide 14 - The earlier you catch it, the cheaper the fix
(1:00) Shift-left means moving security checks to the left on the timeline, so earlier. The three orange points are where Snyk can stop a problem. The red one is production, where fixing a bug costs the most.

### Slide 15 - Shift-left: security in every phase of the SDLC
(1:30) Zoom out to the whole development life cycle: plan, code, build, test, release, deploy, operate, monitor. (Click) The traditional way: security is one big check at the end, just before production. A problem found there sends you back to the start. (Click) Shift-left moves that work to the left: every phase gets a small security layer, from threat modeling while planning, Snyk in the IDE, library and container scans in the build, to alerts on new CVEs once it's running. (Click) Shift-left doesn't drop the final check; it adds checks early.

### Slide 16 - Quiz B1
(0:45) An easy warm-up. If most people get it right, praise them and move on.

### Slide 17 - Quiz B2
(0:45) Answers A and D are things people really do, so you can joke a little. Stress that scanning without fixing is useless.

### Slide 18 - Three ways to ship without betting on luck
(1:30) The name "canary" comes from miners taking canaries into the mine to detect toxic gas early. Rolling: cheap, but rollback is slow. Blue/green: instant rollback, but double the infrastructure during the switch. Canary: the smallest risk, but it needs good monitoring to know when to send more traffic.

### Slide 19 - Pick a strategy by risk and cost
(1:00) There is no single best strategy. Link back to part A: Monitoring and Incident response are what make these strategies work.

### Slide 20 - Big Bang: replace everything at once
(1:00) There's a fourth way, the one the other three exist to avoid: Big Bang, replacing everything at once. (Click) Every instance moves to the new version at the same moment. (Click) If the new version has a bug, it hits 100% of users immediately. (Click) Going back means redeploying the old version everywhere, which takes time exactly when everyone is affected. This is breaking point 02 from our Friday story.

### Slide 21 - Quiz C1
(0:45) Recreate means stopping the whole old version, then starting the new one, with downtime. It's here as a distractor.

### Slide 22 - Quiz C2
(0:45) You can ask a follow-up: what do you need to run a canary? The expected answer is monitoring, to compare numbers between the old and new versions.

### Slide 23 - Quiz C3
(0:45) About the Big Bang slide we just saw. Answer B: errors reach every user at once, and going back is one more deploy. A is wrong because Big Bang needs no extra infrastructure; that's the downside of Blue/green.

### Slide 24 - Deploy ≠ Release
(1:00) This is the most important idea in part D. With feature flags, code can sit in production switched off. Back to Friday: if the feature is behind a flag, one click turns it off.

### Slide 25 - Four ways to use feature flags
(1:00) Progressive rollout sounds like canary, but it works at a different level: canary splits traffic between two deployed versions, while a flag splits users within one deployed version. The kill switch is what saves Friday afternoon.

### Slide 26 - Kill switches in our own app, on LaunchDarkly
(1:15) And here is what it looks like in our own app. These are TogetherWeGo's three kill switches in LaunchDarkly, all on in production. Take receipt uploads. In the code, the flag has a key and a safe default, and before every upload the server asks LaunchDarkly whether receipts are on for this user and group. If it's off, the user gets a friendly message instead of an error. (Click) In LaunchDarkly, beta testers always get it. (Click) Everyone else is a 10% rollout. If uploads start failing, one click turns the flag off, with no deploy.

### Slide 27 - Quiz D1
(0:45) A and C are technically right but much slower. Once the flag is off, the team can fix the bug calmly and turn it back on.

### Slide 28 - Quiz D2
(0:45) The last quiz. If there's time, ask the audience: does your team deploy and release together, or separately?

### Slide 29 - Three questions, three layers of safety
(0:45) Answer the opening question again. Three layers of safety, each one stopping one kind of failure from the Friday story.

### Slide 30 - Thank you
(0:15) Thank everyone and invite questions. If you kept score for the quizzes, announce the winner here.

## Verified figures

No figures that need checking.
