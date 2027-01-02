<div align="center">
  <a href="https://samli46267.github.io/GridironAtlas/"><img src="mark.svg" width="98" height="98" alt="Open GridironAtlas"></a>
  <h1>GridironAtlas</h1>
  <p><strong>NFL scouting, career forecasts and draft research · 美式橄榄球球探与生涯预测</strong></p>
  <p>React · TypeScript · FastAPI · SQLite · scikit-learn</p>
  <p><a href="https://samli46267.github.io/GridironAtlas/"><strong>Open the website · 进入网页版</strong></a> · <a href="#screenshots">Screenshots</a> · <a href="#run-locally">Local installation</a> · <a href="#daily-updates">Daily updates</a> · <a href="#interpretation-and-evidence">Methodology</a></p>
</div>

## Choose your edition

| [Public website · GitHub Pages](https://samli46267.github.io/GridironAtlas/) | [Full local edition · Self-hosted](#run-locally) |
| --- | --- |
| Open in a browser. No account, API key or installation. | Install once, then start the Python server on your computer. |
| Full player index from 1991 onward. Precomputed forecasts, four What-If presets and position-specific prospect templates. | Same data pipeline, adjustable scenarios, component models, retraining and optional local AI review. |
| AI workspace: use ChatGPT, Claude, Gemini, DeepSeek or another assistant via a portable brief. | All public tools plus live prospect inference, editable opportunities and direct Ollama or optional OpenAI API requests. |

**公开网页版**：无需安装，浏览 1991 年起的球员资料、预测、选秀榜、阵容深度和战术测验，可复制分析材料给自己的 AI。**完整本地版**：在自己的电脑上运行，可调整模型输入、重新训练、直接连接 Ollama 或自选 OpenAI API。

> [!IMPORTANT]
> Use **[the public website](https://samli46267.github.io/GridironAtlas/)** to share GridironAtlas. The address `127.0.0.1:8091` points to your own computer and only works after starting the local server. 本地地址不是公开网址，需先启动本地服务。

[![A veteran wide receiver at the median of the eligible receiving-yard distribution](https://samli46267.github.io/GridironAtlas/previews/portraits/explorer.jpg)](https://samli46267.github.io/GridironAtlas/)

The cover shows the photo-equipped receiver closest to the lower median by receiving yards among current-season wide receivers with positive receiving yards and at least three earlier roster seasons. When no eligible receiver has a photo identifier, the build selects the lower median.

## Features

- **Player Explorer** · Search with Ctrl+K or ⌘+K (keyboard navigation included). Filter by season, team and role with removable filter chips. Compare recorded stats with interactive hover **Recent / Full career** 1-, 3-, 5- and 10-season fan charts, What-If baseline overlays, or export a scouting card. Filter by player hierarchy or rookie ladder.
- **Compare arena** · Compare up to three players with quick presets, an interactive forecast trajectory chart and category leaders.
- **Football DNA** · Choose 30, 50 or 100 questions. Start with position discovery or override your role, play/pause, scrub or adjust speed (`0.5×`/`1×`/`1.5×`) on live 60fps 11-on-11 turf diagrams with hover branch preview, use `A`–`D` / `1`–`4` and arrow shortcuts, jump via the collapsible question navigator or toggle focus mode, and inspect your animated 4-axis trait radar against historical players.
- **Draft, depth and Model Lab** · Separate pre-draft evidence from revealed outcomes with sortable KPI summaries, testing percentile bars, unit tabs, stacked ensemble weight bars and vs-baseline delta pills. Sparse positions get workload estimates rather than unsupported production grades.
- **Settings** · Use the gear to switch between eleven themes (including four light palettes and High Contrast), choose **Comfortable / Compact** density, toggle **US (ft/in, lb) / Metric (cm, kg)** units, switch **Motion (Real-time / Reduced)**, or turn player portraits off. Choices are saved in this browser. Missing photos fall back to team graphics.
- **[AI workspace](#use-your-own-ai)** · Two-step workflow with a compact context strip to ask for a second forecast, player style analysis or a breakdown of your Football DNA answers.

使用顶部语言按钮切换中英文。生涯预测支持实时动画插值、交互悬停与「近期 / 全生涯」切换，情景模拟可叠加基准线对照，对比竞技场提供轨迹折线图与快捷预设。设置中支持切换 11 个主题、紧凑/舒适密度、英制/公制单位、实时/减弱动画与球员照片开关。橄榄球 DNA 提供 60fps 实时战术板（支持播放/暂停、进度拖动、倍速与悬停预览路线）、`A`–`D` / `1`–`4` 与方向键快捷键、题号跳转、专注模式和四维雷达图。预测区间并非保证，历史资料不足时只显示有数据支持的指标。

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

1. On the [public website](https://samli46267.github.io/GridironAtlas/), select a player, metric, scenario and horizon. Click **AI prediction**, or **Player DNA** for a style report from the season log. To analyze your own quiz, finish Football DNA and choose **Analyze my Football DNA**. Compare, Custom prospect and Model lab also have review buttons.
2. Edit the instructions, then **Preview brief and evidence**. A quiz brief includes the selected answers and rankings. Review what you are willing to share. Choose **Copy brief** and **Open ChatGPT** (or another chat), then paste and send in your account. You can also export JSON for another agent. No AI receives anything just by opening this site.
3. Paste the reply into **Independent AI analysis**. For forecasts, a separate line like `Estimate: 2840` compares that number to the selected forecast. Use 0–1 for roster probability. **Save review** downloads the evidence, instructions and reply. A new review or page reload clears the previous one. AI replies never overwrite the model, quiz scores or database.

**网页版 AI**：点击「AI 预测」「球员 DNA」或完成测验后的「分析我的橄榄球 DNA」。预览证据，复制指令，打开自己的 AI 并粘贴发送，再把回答粘贴回工作台。勾选的答案和排序也可能包含在证据中，请先核对。网页版不收集 API 密钥。齿轮设置中提供 11 个主题和球员照片开关。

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

[GitHub Actions](https://github.com/SamLi46267/GridironAtlas/actions/workflows/pages.yml) checks free nflverse feeds daily at **08:17 UTC / 16:17 Beijing time**. Runs may queue. If neither the feeds nor the source commit changed, the existing snapshot stays in place. Otherwise the runner builds models from public data, checks player coverage, forecast ranges, API parity and the web interface, then publishes only `site/`. Data becomes visible after the upstream source reports it and validation succeeds. The [release fingerprint](https://samli46267.github.io/GridironAtlas/release.json) identifies the published inputs.

The GitHub repository contains source, not a copy of anyone's local database, model files or AI conversations. A hosted runner uses temporary files and GitHub's built-in Pages permissions. Manual runs are available from Actions on `main`. Advance the season in the workflow once the new year's required feeds are available.

**自动更新**：每天北京时间 16:17 由 GitHub 检查公开数据，无需个人电脑开机。数据不变或发布前校验失败时保留旧版本。网页不会自动更新你的本地数据库。本地数据更新方法见下文。

## Run locally

Start with Python 3.13, Node.js 24 and Git. The first build downloads the open data and trains the models. These PowerShell commands are for a fresh clone:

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
& $python -B verify.py
& $python -B server.py
```

Open **http://127.0.0.1:8091/** after startup. On later visits, double-click **Run GridironAtlas.cmd** or rerun the last line. Press Ctrl+C to stop. On Linux or macOS use `python3.13 -m venv .venv`, `.venv/bin/python` and `npm` in place of the Windows commands.

**本地安装**：先安装 Python 3.13、Node.js 24 和 Git，按顺序执行以上命令。首次运行会下载公开数据并训练模型。完成后打开本地地址，再次使用可直接运行启动脚本，按 Ctrl+C 停止服务。

Load only locally generated, trusted joblib models. After a library version change, rebuild the model from the catalog. The local API listens on loopback only. Never expose it or the project root as a public server. To serve just the static version instead, run `python -m http.server 8092 --bind 127.0.0.1 --directory site` and open http://127.0.0.1:8092/. Double-clicking the HTML directly does not support fetching data.

## Editions

- Both: Ctrl+K search, historical rosters since 1991, season stats, adaptive career projections, three-player comparison, positional benchmarks, draft boards, depth charts, scouting card export, 30/50/100-question Football DNA and Model Lab. Use the globe for English or Simplified Chinese.
- Static: precomputed player forecasts, four fixed What-If scenarios and four prospect templates per role. Where the primary stat has no positive volume, the presets use 17, 10, 5 or 0 active game weeks instead. The nearest prospect template is an illustration. Inputs do not run Python remotely.
- Local: adjustable simulations, component forecasts, opportunity adjustments, prospect inference and optional direct AI connections.
- Quiz progress, language and manually added prospects are stored in that browser only. An incoming board starts empty when there are no verified public records. Add a prospect from Custom prospect. No mock prospects are inserted.

## Direct AI connections (local edition only)

- **Ollama**: Start Ollama on `127.0.0.1:11434` with a local chat model installed. Select **Ollama** in the workspace, reconnect if needed, choose a tag, then **Run locally**. The server checks the installed model and rejects remote and embedding-only models. No model downloads are triggered.
- **OpenAI API**: Set `OPENAI_API_KEY` and `GRIDIRON_OPENAI_MODEL` in the local server process environment using a model you have access to, then restart the server. Select **OpenAI API** and explicitly click **Send to OpenAI**. This sends the displayed brief to the [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create) with storage disabled. This is not the ChatGPT handoff: [API usage is billed separately](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform). Never put keys in a frontend bundle, public website, repository or review packet.

**本地直连**：启动已安装对话模型的 Ollama，在 AI 工作台选择模型后点击「本地分析」。若使用 OpenAI API，在本地服务进程设置上述两个环境变量并重启。仅点击「发送到 OpenAI」才会发送分析材料，API 费用与 ChatGPT 订阅分开计算。

## Refresh, rebuild and verify

Run from this folder with the server stopped. For a data-only refresh, skip the two npm commands. In PowerShell:

```powershell
$python = '.\.venv\Scripts\python.exe'
& $python -B ingest.py --through 2026 --refresh
& $python -B build.py
npm.cmd ci --no-audit --no-fund
npm.cmd run build
& $python -B verify.py
```

Use the most recent available roster season with all required feeds. The current snapshot treats the last year as partial and ends training one year earlier. Import uses at most two simultaneous reads. It stores only selected fields in SQLite, resumes missing files on rerun and refreshes the two latest years plus shared feeds with `--refresh`. Run `build.py --reuse` only for export-only changes when the saved model and inputs match. Frontend builds retain generated data; a new empty build directory needs both steps. Deploy only `site/` to a static host. Verify each refresh before publishing; do not upload `local/`, dependencies or private evidence packets.

## Interpretation and evidence

- The initial 1991–2026 snapshot (January 1, 2027 UTC) contains **19,274 identities and 82,636 player-seasons**. A roster record is not proof of a regular-season appearance. A fallback identity uses name and date of birth or team/season when no stable ID exists. That snapshot has 225 fallback keys, seven unjoined player-stat rows in 1999–2000 and 16 unjoined weekly roster summaries. Counts change with source revisions. See Model Lab → Data coverage and sources for current per-year counts, URLs and fetch dates.
- Regular-season production stats begin in 1999, weekly rosters in 2002 and snap counts in 2012. A dash means unavailable, not zero. The 2026 schedule snapshot covers completed games through week 16. Active game weeks count distinct weeks marked ACT when the player's team played a completed regular-season game. This excludes byes. It is a workload proxy, not snaps, starts or proof of participation. Historical status coding differs across eras. The model has weekly evidence for 62,107 player-seasons, with a missingness indicator for others. Snap-based game counts and nflfastR games with a recorded stat are not interchangeable.
- Use the metric selector above the chart to switch between production, active game weeks and roster presence. Roster probability estimates presence in the specific future season, including developmental/reserve roles or recorded activity. Expected roster seasons sum the ten annual probabilities; this does not predict a retirement date or guarantee ten consecutive seasons. Workload ranges assume roster presence. Production forecasts are conditional on observed play at the same position. If there are fewer than 35 role-specific training outcomes, the chart defaults to active game weeks. Each position uses at most one production target; the model never infers blocking quality. Unknown ages default to 25.
- Models use shared position indicators, position-specific outcomes, historical age curves, nearest peers, ridge, two gradient-boosting variants and a last-observation baseline (age curve if missing). Weights are based on inverse calibration loss shrunk toward the pooled loss. When a component beats the weighted average component loss by more than 25% across at least 35 calibration cases, that component is used. P10/P50/P90 estimates use past residuals, pooled for small samples. These are estimates, not guarantees. The ensemble does not beat the baseline on every position and horizon.
- Each horizon's test cohort starts that many years before the last complete season. Training ends before two calibration outcome years, themselves no later than the forecast origin. The holdout predicts 2025 in this build. Modern profile projections of past players are retrospective illustrations. Only Model Lab replays enforce the historical model cutoff. Public and local editions use the same saved outputs, with live local inference for new scenarios.
- Draft testing scores rank 40-yard and vertical results against the same position up to the class year, when at least ten observations exist. Missing test results stay unranked; Combine data starts in 2000. Selection order and outcomes are hidden until revealed and never enter the testing score. Positional value is the median pick from up to five prior classes (minimum five picks). Years vs. slot subtracts the median first-five-year roster tenure of older draftees within 16 picks. Manual entries use the latest drafted class for testing comparisons. Not every college prospect participates or has a usable record.
- The draft board's team fit shows offensive position usage from the season before the draft. Depth charts compare pass share and yards per target with the selected player's team. Neither estimates play-level scheme fit. Team totals use last listed team for traded players. Depth-chart opportunity is inverse rank normalized within a slot. It does not alter ability.
- Football DNA combines ten discovery questions with role-specific assignments, situational variations and ranked choices. Similarity is an illustrative mapping of quiz tendencies to roster longevity, participation and peak production, not a professional personality assessment.

## Attribution

Independent project, not affiliated with the NFL or its teams. 本项目与 NFL 及其球队无隶属关系。

Derived from [nflverse releases](https://github.com/nflverse/nflverse-data/releases) under the [nflverse licensing notes](https://nflverse.com/data.html) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): seasonal and weekly rosters, Lee Sharpe's game schedules, player IDs, nflfastR regular-season statistics, depth charts, and Pro Football Reference draft, Combine and snap-count records via nflverse. GridironAtlas selects, reconciles, aggregates and transforms the data. Raw upstream sites are not scraped. Draft, testing and snap feeds are used for descriptive views, not training targets. No FTN feed is included. Player pages request optional portraits from the NFL image service using identifiers from [nflverse player records](https://nflreadr.nflverse.com/articles/dictionary_players.html). Photos remain subject to their owners’ rights, not the data license. No portrait library is bundled; previews may show photos. Check upstream licensing before changing the use or distributing further.
