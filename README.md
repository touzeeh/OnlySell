# AgentX Challenge 1: Anticipatory Commerce

A reproducible shopping agent for Techfest IIT Bombay's AgentX Problem Statement 1. It reads an incomplete request word by word, predicts likely constraints, and commits to a catalogue product only when the evidence is safe. A local browser demo makes each step visible.

## See it run in a browser

On Windows, double-click `start-demo.bat`. It starts the local website, opens it in your browser, and chooses an available port between 8000 and 8010. Keep the opened terminal window running while you use the demo; press `Ctrl+C` there to stop it. No account, API key, or extra package is needed.

On macOS or Linux, run `python3 start_demo.py` from this folder. To start the server without automatically opening a browser, use `python app.py` and visit [http://127.0.0.1:8000](http://127.0.0.1:8000).

Ahead Market opens as a complete local storefront. Browse 416 styles from the supplied catalogue, filter by category, brand, colour, size or budget, and add items to the demo bag. In the **Ask Ahead** panel, edit the example request or write your own. The request arrives word by word, the local agent shows the details it identifies, and its exact catalogue match appears with a short explanation.

The catalogue contains 1,074 size-level listings across 16 categories and 18 brands. Product drawings are category illustrations because the supplied data contains no product photos. The bag is for demonstration only: checkout collects no payment details and places no order.

## Put it online with Vercel

The repository includes a Vercel configuration for the static storefront and its Python API. To publish it from GitHub:

1. Push this repository to `touzeeh/agentx` on GitHub.
2. In Vercel, create a project and import `touzeeh/agentx`.
3. Keep the repository root as the project root. `vercel.json` sets `site/` as the static output and includes the catalogue for the Python functions.
4. Deploy. No build command, dependency install, database, environment variable, or API key is required.

Vercel serves the shop files from its CDN and runs the same Python agent in serverless functions. The browser sends one request to `/api/anticipate`; the function passes it through the agent word by word and returns the real intermediate snapshots for the interface to display. This keeps the hosted demo independent of server memory between requests. The catalogue endpoint is read-only and cacheable; each recommendation request is processed without creating a saved shopping session.

The hosted agent uses the deterministic local parser by default. To enable the optional Claude fallback later, add `ANTHROPIC_API_KEY` and `AGENTX_USE_CLAUDE=1` as Vercel project environment variables. Never put the key in the repository or frontend. Vercel’s Python functions are documented at [Python Runtime](https://vercel.com/docs/functions/runtimes/python), and project output configuration is documented at [vercel.json](https://vercel.com/docs/project-configuration/vercel-json).

## Run it

Requires Python 3.9 or later. The project uses only the Python standard library; there is nothing to install.

From this folder, run the agent on the public development set:

```sh
python evaluate.py --agent my_agent.py --log dev_results.jsonl
```

The evaluator prints the overall score and a breakdown by request type. It writes one JSON object per request to `dev_results.jsonl`; running it again replaces that log with fresh results. The recorded results and search-cap comparison are in [RESULTS.md](RESULTS.md) and `search_cap_results.json`.

To run the supplied baseline for comparison:

```sh
python evaluate.py
```

## How the agent works

The agent uses two tiers:

1. **Local parser:** deterministic catalogue-aware extraction for category, colour, size, brand, and price. It recognizes common synonyms, English/Hindi number forms, vague budget words, and corrections. This runs for every word without an API call.
2. **Optional Claude fallback:** structured extraction for ambiguous wording, unresolved attribute cues, or a correction the parser can’t confidently read. It waits for a stable, complete prefix, is disabled by default, limited to one call per request, and only activates when `ANTHROPIC_API_KEY` and `AGENTX_USE_CLAUDE=1` are both set.

Before an early commitment, the decision gate checks exact remaining catalogue candidates, how many constraints are explicit, how long they have stayed stable, dangling phrases, and open corrections. The in-memory index only decides when a counted lookup may be worthwhile; product search still uses the evaluator's `tools.search(...)` interface. Search results are cached so the final answer can reuse an earlier result when it still fits. Product ranking follows the supplied keyword search implementation.

The calibrated default requires at least three explicit constraints, two stable words, and one early lookup at most, while reserving one lookup for the final answer. The total counted-search cap is configurable with `AGENTX_MAX_SEARCHES`.

## Optional Claude setup

Copy `.env.example` as a reference, then set the key in the same terminal before starting the local site. Do not put a real key in the repository or browser code.

PowerShell:

```powershell
$env:ANTHROPIC_API_KEY = "your-key"
$env:AGENTX_USE_CLAUDE = "1"
python app.py
```

The fallback runs on the local server and is disabled by default. When enabled, the ambiguous request prefix is sent to Anthropic only when the local rules identify a fallback condition. The official benchmark run does not require or use a Claude key. Select another Anthropic model with `ANTHROPIC_MODEL`.

## Calibration and measurements

Tune the early-commit policy on a deterministic, tag-stratified 80/20 split. The script prefers settings with zero wrong commits in both portions before selecting by validation score:

```sh
python scripts/tune_thresholds.py
python scripts/plot_policy_frontier.py
```

Compare strict total search caps of 1, 2, 3, and 5:

```sh
python scripts/benchmark_search_caps.py
```

Measure latency and optional Claude token usage:

```sh
python scripts/benchmark_cost.py
```

Add `--enable-claude` only when the key is set and you intend to send ambiguous requests to Anthropic. Optional provider token prices can be supplied with `--input-price-per-million` and `--output-price-per-million` to estimate cost from measured usage.

The agent follows the official interface: `Agent(tools)`, `start(request_id)`, `observe(word)`, and `finish()`. `observe` returns the current filters and confidence and may include `{"commit": "P0123"}`. `finish` returns a product ID or `None`.

## Files

- `my_agent.py` — agent implementation.
- `start-demo.bat` and `start_demo.py` — start the local server and open the browser.
- `src/catalogue_index.py` — exact candidate counts from the catalogue.
- `src/decision_engine.py` — tunable early-commit gate and confidence score.
- `src/claude_fallback.py` — optional structured Anthropic API adapter.
- `scripts/` — threshold tuning, search-cap comparison, and latency/cost reporting.
- `app.py` and `site/` — local interactive browser demo.
- `evaluate.py` — official development evaluator and baseline.
- `search.py` — official counted catalogue search.
- `catalogue.csv` — 1,074 catalogue rows.
- `dev.jsonl` — 300 public development requests with labels; for development only.
- `dev_results.jsonl` — per-request outputs from the recorded run summarized in `RESULTS.md`.
- `.env.example` — optional configuration template with no secret.
- `docs/ARCHITECTURE.md` — system design and benchmark notes.
- `docs/AgentX_Problem_Statement_1.pdf` — official Problem Statement 1.
- `docs/official_starter_README.md` — README supplied with the official starter kit.
- `PRODUCT.md` and `DESIGN.md` — product intent and visual design tokens for the demo.

The hidden evaluation set is separate from `dev.jsonl`; the included score is a development result, not a hidden-set or competition result.

## Official sources

- [AgentX competition page](https://techfest.org/competitions/agentx)
- [Techfest PS1 PDF](https://techfest.org/media/compiProbStatement/AgentX.docx_2_compressed.pdf) (also included under `docs/`)
