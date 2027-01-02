<div align="center">
  <a href="https://samli46267.github.io/GridironAtlas/"><img src="mark.svg" width="98" height="98" alt="Open GridironAtlas"></a>
  <h1>GridironAtlas</h1>
  <p><strong>NFL scouting, calibrated career forecasts, 3D/WebXR stadium &amp; draft research · 美式橄榄球球探、校准生涯预测与 3D/WebXR 战术研究</strong></p>
  <p>React 19 · TypeScript · Three.js r188 (WebGL &amp; WebXR) · FastAPI · SQLite · scikit-learn</p>
  <p><a href="https://samli46267.github.io/GridironAtlas/"><strong>Open the website · 进入网页版</strong></a> · <a href="#screenshots">Screenshots</a> · <a href="#run-locally">Local installation</a> · <a href="#daily-updates">Daily updates</a> · <a href="#interpretation-and-evidence">Methodology &amp; benchmarks</a></p>
</div>

## Choose your edition

| [Public website · GitHub Pages](https://samli46267.github.io/GridironAtlas/) | [Full local edition · Self-hosted](#run-locally) |
| --- | --- |
| Open in a browser. No account, API key or installation. | Install once, then start the Python server on your computer. |
| Full 1991–2026 player index (`19,274` identities, `82,636` player-seasons), precomputed 10-year forecasts, 5-year Career Tier Odds, Forecast Drivers, 24-point IDW prospect interpolation, 2D/3D WebXR Stadium &amp; 10-year Visual Career Replays. | Same open data pipeline, live adjustable What-If &amp; War Room role simulations, component model inspection, debounced live prospect inference, one-click loopback data sync (`POST /api/sync`), and direct SSE-streaming AI review. |
| AI workspace: 4 GM prompt presets, saved review history drawer, and portable evidence briefs for ChatGPT, Claude, Gemini, DeepSeek or another assistant. | All public tools plus true Server-Sent Events (`POST /api/review/stream`) streaming with cancel support for local Ollama or optional OpenAI Responses API. |

**公开网页版**：无需安装，浏览 1991–2026 年全部球员档案（`19,274` 名球员、`82,636` 个赛季）、校准生涯预测、未来五年等级概率、预测驱动因子、位置追踪实验室、2D/3D WebXR 球队战术室、选秀榜、十年历史回放和 8 维橄榄球 DNA，并可复制结构化证据包给自己的 AI。**完整本地版**：在本机运行，支持自定义情景与阵容变动实时模拟、350ms 防抖新秀实时评估、回环一键刷新 nflverse 数据，以及直连 Ollama 或自选 OpenAI API 的实时流式分析。

> [!IMPORTANT]
> Use **[the public website](https://samli46267.github.io/GridironAtlas/)** to share GridironAtlas. The address `127.0.0.1:8091` points to your own computer and only works after starting the local server. 本地地址不是公开网址，需先启动本地服务。

[![A veteran wide receiver at the median of the eligible receiving-yard distribution](https://samli46267.github.io/GridironAtlas/previews/portraits/explorer.jpg)](https://samli46267.github.io/GridironAtlas/)

The cover shows the photo-equipped receiver closest to the lower median by receiving yards among current-season wide receivers with positive receiving yards and at least three earlier roster seasons. When no eligible receiver has a photo identifier, the build selects the lower median.

## Features · 核心功能

- **Player Explorer &amp; Forecast Intelligence** · Search with `Ctrl+K` / `⌘+K` (full keyboard navigation) or shareable URL deep links (`?view=...&player=...&players=...&team=...&year=...`). Inspect 1-, 3-, 5- and 10-season P10–P90 fan charts with What-If baseline overlays, **5-Year Career Tier Odds** (Superstar → Out probability bar), **+3Y Forecast Drivers** (5-group ablation impact bars), **Interactive Historical Comp Trajectory Overlays**, contract pills, and **Broadcast Scouting Card 2.0** PNG export (team crest, tier/contract badge, embedded P10–P90 mini fan chart).
- **Position-Specific Tracking &amp; Play-Style Lab** · Season-selectable scouting lab grounded strictly in open data: **QB** (EPA/dropback, CPOE, Air/YAC, PACR, Pocket/TTT, Pressure/On-Target, PA/RPO + optional lazy-loaded **3D / WebXR Passing View**), **WR/TE** (Target &amp; Air Share, WOPR/RACR, Receiving EPA, NGS Separation/Cushion, aDOT/YACOE, Drops &amp; Broken Tackles), **RB/FB** (Rushing EPA, NGS RYOE/Efficiency/TLOS, 8+ Box %, Before/After Contact, Explosives), **Defense** (Pressures/Hurries/QBKd/Hits, TFL/FF/Blitz, Coverage Targets/Comp%/Yds-Tgt/Rating Allowed, Missed Tackle %), **K/P** (interactive 6-zone **Field Goal Range Diagram** + optional **3D / WebXR Kick Range**; Punt Inside-20 &amp; Net Avg), and honest **OL/ST** durability, snap volume, draft/Combine RAS, and contract cap % without fabricated blocking grades.
- **Compare Arena 2.0** · Compare up to three players with quick presets, an interactive **Alignment Switcher** (`Forecast +1Y–+10Y`, `Full Career by Age`, `Career Year Yr 1+` with solid observed + dashed forecast trajectories), an **8-Axis Statistical DNA Overlay Radar**, a **Contract &amp; 5-Year Pro Bowl+ Outlook Strip**, and category leaders.
- **Team War Room (Depth Charts)** · Team Pass &amp; Rush EPA, average starter age, **Cap Spend by Unit** stacked bar, and a **Table / 2D Field / 3D WebXR Stadium** switcher laying out 11 Offense or 11 Defense starters with tier rings and clickable player nodes. Powered by a code-split **Three.js r188** lazy chunk with 4 camera presets (`Broadcast`, `All-22`, `QB Cam`, `Sideline`), WebXR VR floor-locked rig &amp; Passthrough AR tabletop hologram (`XRButton`), and clean WebGL fallback. In the local edition, rank adjustments include **Simulate new role** for instant inline opportunity projections.
- **Draft Board 2.0 &amp; Custom Prospect 2.0** · Full **8-Drill Combine RAS** composite (`Height`, `Weight`, `40-yd`, `Bench`, `Vertical`, `Broad Jump`, `3-Cone`, `Shuttle`) with clickable `X/8` drill breakdowns and **Draft Class Analytics** (5-Yr active hit rate `≥3 yrs`, avg first-5-yr seasons, beat-slot %, top steal by Years vs. Slot). Custom Prospect supports collapsible 8-drill US/Metric Combine RAS calculation, **24-Point Multi-Grid IDW Interpolation** (`prospect-grid.json`) on the web edition, and **350ms debounced live inference** on the local edition.
- **Football DNA 2.0 (8D &amp; 24 Curated Plays)** · Choose 30, 50 or 100 questions across **24 authentic bilingual NFL play concepts** (12 Offense, 8 Defense, 4 Special Teams) rendered in live 60fps **2D Playbook SVG** and toggleable **3D / WebXR Stadium** synced to hovered A–D branches, timeline scrubber, speed controls (`0.5×`/`1×`/`1.5×`), keyboard shortcuts (`A`–`D` / `1`–`4`, `←`/`→`), focus mode, and **drag-and-drop Priority Ranker** cards on ranked scenarios. Completion generates an **8-Dimension Statistical Football DNA** dual-layer radar (`Volume`, `Efficiency`, `Explosiveness`, `Durability`, `Playmaking`, `Discipline`, `Athleticism`, `Versatility`) overlaid directly against matched NFL players’ measured statistical profiles with Match %, Top 3 Shared Traits, and Key Difference callouts.
- **Model Lab (Visual Replays &amp; Calibration)** · Position/horizon benchmarks with ensemble weight bars, **Visual 10-Year Historical Career Replays** across four strict cutoff cohorts (`2015`, `2017`, `2019`, `2021` — animated actuals vs. frozen P10–P90 forecasts), a **10-Bin Calibration Reliability Diagram** (`y = x` diagonal &amp; ECE), and a **Local Data Sync** panel (local edition only) for one-click loopback `ingest.py` + `build.py` refreshes.
- **Settings &amp; Accessibility** · Eleven WCAG AA+ themes (including four light palettes and High Contrast), **Comfortable / Compact** density, **US / Metric** unit conversion across bios &amp; Combine drills, **Motion (Real-time / Reduced)** respecting `prefers-reduced-motion`, and a player portrait toggle.
- **[AI Workspace 2.0](#use-your-own-ai)** · Four bilingual **GM Prompt Presets** (`Contract Valuation`, `Trade &amp; Roster Verdict`, `Breakout / Regression Audit`, `Film vs. Numbers Check`), local **Saved Review History Drawer**, live SSE token streaming with cancel/fallback in the local edition, and portable JSON/clipboard handoff in the web edition.

使用顶部语言按钮随时切换中英文。**球员库**提供 1/3/5/10 年概率区间预测、未来五年等级概率条、+3 年驱动因子分解、历史模板曲线叠加、分位置进阶追踪实验室（含四分卫 3D/WebXR 传球视角、踢球手六分区射门图与 3D 射门范围）、联合试训 8 项 RAS、合约快照与球探卡 2.0 导出。**对比竞技场 2.0** 支持「未来预测 / 按年龄完整生涯 / 生涯第 1 季起」三种对齐方式与 8 维统计 DNA 雷达叠加。**球队战术室**集成传球/冲球 EPA、平均首发年龄、各单元薪资帽占比，并可在「表格 / 2D 球场 / 3D WebXR 球场（支持 VR 与 AR 桌面全息）」间切换。**橄榄球 DNA 2.0** 内置 24 套真实 NFL 攻防特勤战术（2D/3D WebXR 同步推演）、拖拽排序卡片及 8 维双层统计雷达对比。**模型实验室**提供 2015/2017/2019/2021 四个截止队列的十年历史生涯动态回放、留队概率十分位校准图（ECE = 1.92%）与本地数据一键同步面板。**AI 工作台 2.0** 新增 4 组总经理分析预设、本地历史分析抽屉及本地版 SSE 实时流式输出。预测区间并非保证，公开数据源缺失的指标（如进攻锋线阻挡分）一律留空而不虚构。

## Player hierarchy · 球员等级

| Tier | Recorded position-season production percentile |
| --- | --- |
| Superstar · 超级巨星 | ≥95 |
| Star · 球星 | ≥85 |
| Pro Bowl caliber · 明星级 | ≥70 |
| Starter · 首发 | ≥45 |
| Reserve · 替补 | Below 45 |

Choose a year to see that season’s team, position, age, stats and grade. Profiles distinguish the selected year from the latest roster record, last rated season and career peak. Forecasts and comparisons still use the latest roster season. Open the season log and hover over a badge for the evidence behind it.

**Production tiers, not overall ability.** We compare at least 12 players in the same position and season. Rank the recorded total and the rate per opportunity separately, combine those ranks (70% total, 30% rate), then rank the combined scores. Ties share the midpoint of their ranks. The rate divides the total by the greater of actual opportunities and the group median so tiny samples don’t dominate. Passing uses yards per attempt, rushing yards per carry, receiving yards per target, returns yards per return, kicking makes per attempt, punting yards per punt and defense the position’s recorded defensive stat per game. Zero or negative production and fewer than six appearances cap production at Reserve. Grades use unrounded percentiles.

**Workload and missing records.** A player needs recorded appearances or games. Active weeks alone do not count. When production cannot be compared, positive role snaps, appearances or games can support a workload badge. Starter workload requires at least eight games, the 50th percentile or higher, and, when recorded, at least 200 offensive or defensive snaps or 50 special teams snaps. Other supported workloads are Reserve. Insufficient evidence is Unrated, not a low rating. These badges are not awards, lineup assignments or forecasts.

**Rookie ladder.** Only a rated first recorded roster season with zero reported years of experience qualifies. R1 Elite, R2 Standout, R3 Starter, R4 Rotation and R5 Developing are descriptive bands. Prior experience or missing experience data earns a separate First recorded label, not rookie status. The directory downloads compact grade summaries; the detailed evidence loads with the player profile.

选择年份后，档案显示当季球队、位置、年龄、统计和等级，预测与对比仍采用最近在册赛季。产量等级按同赛季、同位置的总量排名（70%）与效率排名（30%）综合计算，不代表综合实力。缺少产量数据时只评估工作量，证据不足则不评级。只有首次在册且经验明确为零、拥有有效评级的球员才进入新秀榜。

## Use your own AI

1. On the [public website](https://samli46267.github.io/GridironAtlas/), select a player, metric, scenario and horizon. Click **AI prediction**, or **Player DNA** for a style report from the season log (evidence includes season stats plus recorded Combine RAS, contract snapshot, 5-year tier odds and forecast drivers). To analyze your own quiz, finish Football DNA and choose **Analyze my Football DNA**. Compare, Custom prospect and Model lab also have review buttons.
2. Pick an optional **GM Prompt Preset** (`Contract Valuation`, `Trade &amp; Roster Verdict`, `Breakout / Regression Audit`, `Film vs. Numbers Check`) or edit the instructions, then expand **Preview brief and evidence**. Review what you are willing to share. Choose **Copy brief** and **Open ChatGPT** (or Claude, Gemini, DeepSeek), then paste and send in your account. You can also export JSON for another agent. No AI receives anything just by opening this site.
3. Paste the reply into **Independent AI analysis**. For forecasts, a separate line like `Estimate: 2840` compares that number to the selected forecast with delta bars. Use 0–1 for roster probability. **Save review** downloads `gridiron-review.json` and archives the analysis in the browser’s **Saved reviews** history drawer (up to 15 entries). AI replies never overwrite the model, quiz scores or database.

**网页版 AI**：点击「AI 预测」「球员 DNA」或完成测验后的「分析我的橄榄球 DNA」。可一键套用 4 组总经理预设模板（合约估值、交易与建队决策、爆发/回归审计、录像与数据交叉核验），预览证据后复制指令并发送至自己的 AI，再将回答粘贴回工作台。点击「保存分析」将同时导出 JSON 并归档至本地历史抽屉。网页版不收集 API 密钥。

## Screenshots

Player screenshots wait for visible portraits. If photos are unavailable, the build keeps the previous published image when possible, or uses team graphics. An image outage does not block verified data updates. Select an image for the full-size view.

![Rookie ladder and player portraits](https://samli46267.github.io/GridironAtlas/previews/portraits/rookies.jpg)

| What-If · 情景模拟 | Season log · 赛季记录 |
| --- | --- |
| ![What-If](https://samli46267.github.io/GridironAtlas/previews/portraits/scenario.jpg) | ![Season log](https://samli46267.github.io/GridironAtlas/previews/portraits/seasons.jpg) |
| **Compare arena · 球员对比** | **Custom prospect · 自定义新秀** |
| ![Three receivers](https://samli46267.github.io/GridironAtlas/previews/portraits/comparison.jpg) | ![Prospect templates](https://samli46267.github.io/GridironAtlas/previews/portraits/prospect.jpg) |
| **Draft board · 选秀榜** | **Depth charts · 阵容深度** |
| ![Draft board](https://samli46267.github.io/GridironAtlas/previews/portraits/draft.jpg) | ![Depth charts](https://samli46267.github.io/GridironAtlas/previews/portraits/depth.jpg) |
| **Football DNA · 战术测验** | **Model Lab · 模型实验室** |
| ![Playbook](https://samli46267.github.io/GridironAtlas/previews/portraits/playbook.jpg) | ![Model evaluation](https://samli46267.github.io/GridironAtlas/previews/portraits/models.jpg) |

![Historical replay comparing forecasts with actual outcomes](https://samli46267.github.io/GridironAtlas/previews/portraits/replay.jpg)

| Settings · 主题与头像 | AI workspace · AI 工作台 |
| --- | --- |
| ![Theme picker](https://samli46267.github.io/GridironAtlas/previews/portraits/themes.jpg) | ![Prediction brief](https://samli46267.github.io/GridironAtlas/previews/portraits/ai.jpg) |

## Daily updates

[GitHub Actions](https://github.com/SamLi46267/GridironAtlas/actions/workflows/pages.yml) checks free nflverse feeds daily at **08:17 UTC / 16:17 Beijing time**. Runs may queue. If neither the feeds nor the source commit changed, the existing snapshot stays in place. Otherwise the runner builds models from public data, checks player coverage, forecast ranges, calibration, career replays, API parity and the web interface via Playwright, then publishes only `site/`. Data becomes visible after the upstream source reports it and validation succeeds. The [release fingerprint](https://samli46267.github.io/GridironAtlas/release.json) identifies the published inputs.

The GitHub repository contains source, not a copy of anyone’s local database, model files or AI conversations. A hosted runner uses temporary files and GitHub’s built-in Pages permissions. Manual runs are available from Actions on `main`. Advance the season in the workflow once the new year’s required feeds are available.

**自动更新**：每天北京时间 16:17 由 GitHub 检查公开数据，无需个人电脑开机。数据不变或发布前校验失败时保留旧版本。网页不会自动更新你的本地数据库。本地数据更新方法见下文。

## Run locally

Start with Python 3.13, Node.js 24 and Git. The first build downloads the open data (`117` nflverse feeds) and trains the calibrated ensemble models. These PowerShell commands are for a fresh clone:

```powershell
git clone https://github.com/SamLi46267/GridironAtlas.git
cd GridironAtlas
py -3.13 -m venv .venv
$python = '.\.venv\Scripts\python.exe'
& $python -m pip install -r requirements.txt
& $python -B ingest.py --through 2026
& $python -B build.py
npm.cmd ci --no-audit --no-fund
npm.cmd run build
node --test tests/frontend.test.mjs
& $python -B verify.py
& $python -B server.py
```

Open **http://127.0.0.1:8091/** after startup. On later visits, double-click **Run GridironAtlas.cmd** or rerun the last line. Press `Ctrl+C` to stop. On Linux or macOS use `python3.13 -m venv .venv`, `.venv/bin/python` and `npm` in place of the Windows commands.

**本地安装**：先安装 Python 3.13、Node.js 24 和 Git，按顺序执行以上命令。首次运行会下载 117 份公开数据源并训练校准模型。完成后打开本地地址，再次使用可直接运行启动脚本，按 `Ctrl+C` 停止服务。

Load only locally generated, trusted joblib models. After a library version change, rebuild the model from the catalog. The local API listens on loopback only (`127.0.0.1`). Never expose it or the project root as a public server. To serve just the static version instead, run `python -m http.server 8092 --bind 127.0.0.1 --directory site` and open http://127.0.0.1:8092/. Double-clicking the HTML directly does not support fetching data.

## Editions

- **Both**: `Ctrl+K` search, URL deep-linking, historical rosters since 1991, 74 nflfastR stats + Next Gen Stats (2016+) + PFR Advanced Stats (2018+) + OverTheCap contracts + 8-drill Combine RAS, calibrated 10-year projections, 5-year Career Tier Odds, Forecast Drivers, Historical Comp overlays, Compare Arena 2.0 (Age / Career Year alignment + 8D DNA radar), Draft Board 2.0, Team War Room (Table / 2D Field / 3D WebXR Stadium), Broadcast Scouting Card 2.0, 24-play 8D Football DNA in 2D/3D WebXR, and Model Lab (Visual 10-Year Career Replays + Calibration Reliability Diagram). Use the globe for English or Simplified Chinese.
- **Static**: precomputed player forecasts, four What-If presets, and 24-point multi-grid IDW prospect interpolation per role (`prospect-grid.json`). Where the primary stat has no positive volume, the presets use `17`, `10`, `5` or `0` active game weeks instead. Inputs do not run Python remotely.
- **Local**: live adjustable What-If &amp; War Room role simulations, component forecasts, 350ms debounced live prospect inference, loopback **Local Data Sync** (`POST /api/sync` + `GET /api/sync/status`), and SSE-streaming direct AI connections.
- Quiz progress, language, theme, saved AI review history, and manually added prospects are stored in that browser only. An incoming board starts empty when there are no verified public records. Add a prospect from Custom prospect. No mock prospects are inserted.

## Direct AI connections (local edition only)

- **Ollama**: Start Ollama on `127.0.0.1:11434` with a local chat model installed. Select **Ollama** in the workspace, reconnect if needed, choose a tag, then **Run locally**. Tokens stream live over Server-Sent Events (`POST /api/review/stream`) with an active **Cancel** button and automatic fallback to `POST /api/review`. The server checks the installed model and rejects remote and embedding-only models. No model downloads are triggered.
- **OpenAI API**: Set `OPENAI_API_KEY` and `GRIDIRON_OPENAI_MODEL` in the local server process environment using a model you have access to, then restart the server. Select **OpenAI API** and explicitly click **Send to OpenAI**. This streams from the [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create) with storage disabled (`store: false`). This is not the ChatGPT handoff: [API usage is billed separately](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform). Never put keys in a frontend bundle, public website, repository or review packet.

**本地直连**：启动已安装对话模型的 Ollama，在 AI 工作台选择模型后点击「本地分析」，支持通过 SSE (`POST /api/review/stream`) 实时流式输出并随时取消。若使用 OpenAI API，在本地服务进程设置上述两个环境变量并重启，仅在点击「发送到 OpenAI」时发送分析材料，API 费用与 ChatGPT 订阅分开计算。

## Refresh, rebuild and verify

In the local edition, open **Model Lab → Local data sync** to trigger a loopback-guarded `ingest.py --refresh` + `build.py` run with live log streaming (`POST /api/sync`, `GET /api/sync/status`), or run from PowerShell with the server stopped:

```powershell
$python = '.\.venv\Scripts\python.exe'
& $python -B ingest.py --through 2026 --refresh
& $python -B build.py
npm.cmd ci --no-audit --no-fund
npm.cmd run build
node --test tests/frontend.test.mjs
& $python -B verify.py
```

Use the most recent available roster season with all required feeds. The current snapshot treats the last year as partial and ends training one year earlier. Import uses at most two simultaneous reads, detects schema column drift automatically, stores only selected fields in SQLite, resumes missing files on rerun and refreshes the two latest years plus shared feeds with `--refresh`. Run `build.py --reuse` only for export-only changes when the saved model and inputs match. Frontend builds retain generated data and code-split Three.js/WebXR into a lazy chunk (`site/assets/stadium3d.js`); a new empty build directory needs both steps. Deploy only `site/` to a static host. Verify each refresh before publishing; do not upload `local/`, dependencies or private evidence packets.

## Interpretation and evidence

### Open data coverage · 公开数据覆盖
- The current 1991–2026 snapshot (`117` nflverse feeds, `364,000` rows) contains **19,274 identities, 82,636 player-seasons, and 18,305 portraits**. A roster record is not proof of a regular-season appearance. A fallback identity uses name and date of birth or team/season when no stable ID exists. Counts change with source revisions; see **Model Lab → Data coverage and sources** for per-year counts, URLs and fetch dates.
- Regular-season `nflfastR` statistics (`74` metrics: core box scores plus EPA, CPOE, Air Yards, YAC, PACR, RACR, target/air share, WOPR, first downs, explosives, defensive pressures/TFL/FF, 6-zone FG splits, PATs, punt net/inside-20, PPR) begin in **1999**; weekly rosters in **2002**; snap counts in **2012**; **Next Gen Stats** (`2,368` REG season rows) in **2016**; **PFR Advanced Stats** (`13,531` seasons) in **2018**; **OverTheCap Historical Contracts** (`10,299` contracts, `41,791` season cap lookups) are joined across careers and gated to **2017+** inside ML features to eliminate pre-2017 survivorship bias. **8-drill Combine RAS** covers `7,048` player combine profiles across all 36 draft boards since 2000. A dash means unavailable, not zero.
- Active game weeks count distinct weeks marked `ACT` when the player’s team played a completed regular-season game (excluding byes). It is a workload proxy, not snaps, starts or proof of participation. Snap-based appearances and nflfastR games with a recorded stat are not interchangeable.

### Calibrated 24-feature ML engine &amp; held-out benchmarks · 24 特征校准机器学习引擎与样本外基准
- **Inputs &amp; architecture**: A 24-feature representation (plus position indicator) encodes age &amp; age², career experience, active game weeks &amp; weekly coverage flag, current/EMA/slope/peak/peak-ratio production, active status, measured flag, log draft pick &amp; drafted indicator, positional snap share &amp; flag, efficiency rate per opportunity, EPA per opportunity &amp; flag, target/opportunity share, prior weeks &amp; injury bounce-back signal, and contract cap % (gated `≥2017`), with era-safe feature masking in `Blend`.
- **Blending &amp; calibration**: Six diverse components (`Ridge` / `LogisticRegression`, squared-error `HistGradientBoosting`, MAE/depth-regularized `HistGradientBoosting`, KD-tree `Peers`, smoothed `Age` curve, and `Last` baseline) are combined via simplex-projected loss optimization with position shrinkage. Roster probabilities receive logistic/Platt calibration; workload and production P10–P90 ranges use heteroscedastic boundary-aware split-conformal intervals.
- **Strict out-of-time held-out benchmarks** (predicting completed season `2025` with zero future leakage, comparing previous engine → current calibrated 24-feature engine in `lab.json`):

| Benchmark (Out-of-Time Holdout) | Previous | Upgraded (24-Feature Calibrated) | Notes |
| --- | --- | --- | --- |
| **Production** wins vs. Last (`1/3/5/10Y`) | `44 / 48` | **`45 / 48`** (`109 / 120` across 1–10Y) | QB +1Y MAE `820.0 → 730.4` (vs. `894.1` Last); WR +1Y `153.6` (vs. `211.0`); RB +1Y `193.9` (vs. `227.6`) |
| **Workload (`active_weeks`)** wins vs. Last (`1/3/5/10Y`) | `47 / 66` | **`55 / 66`** (`+8` roles; `131 / 169` across 1–10Y) | QB +1Y weeks MAE `5.083 → 4.366` (beating `4.729` Last baseline) |
| **Roster Retention** wins vs. Last (`1/3/5/10Y`) | `46 / 68` | **`49 / 68`** (`147 / 177` across 1–10Y) | Avg Brier `0.1284 → 0.1196` (`0.1259 → 0.1191` 1–10Y); 10-bin reliability **ECE = `0.0192`** |
| **80% Interval Calibration** (`avg \|cov − 0.80\|`) | `0.1427` (1–10Y wk) | **`0.1169`** (1–10Y wk) · **`0.0600`** (N-weighted `1/3/5/10Y`) | Multi-cohort young-player replays (`2015/2017/2019/2021`, `4,144` players): coverage **`79.2% / 78.9% / 77.0% / 78.5%`**, beating Last in every cohort |

- **Career Tier Odds &amp; Drivers**: A multi-class `HistGradientBoostingClassifier` estimates 5-year peak career tier probabilities (`Superstar`, `Star`, `Pro Bowl`, `Starter`, `Reserve`, `Out`, summing to `1.0`). Five-group ablation on the +3Y median (`Age &amp; Experience`, `Production &amp; Peak`, `Workload &amp; Availability`, `Efficiency &amp; Usage`, `Draft &amp; Contract`) surfaces transparent directional drivers without inventing causal claims.
- **Visual 10-Year Career Replays**: Four strict cutoff cohorts (`2015`, `2017`, `2019`, `2021`) refit models using only seasons up to each cutoff year and track 372 featured young players (age `≤25`) over `+1` to `+10` future seasons against actual outcomes. Modern profile projections of past players remain clearly labeled retrospective illustrations; only Model Lab replays enforce historical cutoffs.
- **Scouting honesty**: Each position uses at most one production target (`<35` training outcomes defaults to active game weeks). The model never fabricates OL blocking grades or defensive coverage grades where open feeds lack them. Draft testing scores rank all 8 Combine drills against same-position peers up to the class year (minimum 10 peers); selection order and outcomes remain hidden until revealed. 8-dimension Statistical Football DNA computes position-relative 0–100 percentiles across `≥2`-season peers (leaving unmeasured dimensions `null`) and serves as an illustrative style comparison, not a talent guarantee.

## Attribution · 数据归属与许可

Independent project, not affiliated with the NFL or its teams. 本项目与 NFL 及其球队无隶属关系。

Derived from [nflverse releases](https://github.com/nflverse/nflverse-data/releases) under the [nflverse licensing notes](https://nflverse.com/data.html) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):
- Seasonal and weekly rosters, Lee Sharpe’s game schedules, player IDs, and depth charts via nflverse.
- **nflfastR** play-by-play derived regular-season player statistics (including EPA, CPOE, Air Yards, YAC, PACR, RACR, target/air share, WOPR, defensive disruption, and kicking/punting splits).
- **NFL Next Gen Stats** season aggregates (2016+ passing, rushing, receiving) via nflverse.
- **Pro Football Reference** draft picks, 8-drill Combine records, snap counts (2012+), and advanced season passing/rushing/receiving/defensive statistics (2018+) via nflverse.
- **OverTheCap** historical player contracts via nflverse.

GridironAtlas selects, reconciles, aggregates and transforms these open feeds; raw upstream sites are not scraped and no FTN feed is included. Draft, Combine testing, snap counts, NGS and PFR splits are used strictly for descriptive scouting views or era-gated features, never as fabricated grades. Player pages request optional portraits from the NFL image service using identifiers from [nflverse player records](https://nflreadr.nflverse.com/articles/dictionary_players.html). Photos remain subject to their owners’ rights, not the CC BY 4.0 data license. No portrait library is bundled; README previews may show photos. Check upstream licensing before changing the use or distributing further.
