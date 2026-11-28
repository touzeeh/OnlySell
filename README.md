# AgentX Challenge 1: Anticipatory Commerce

A reproducible AI shopping agent for Techfest IIT Bombay's AgentX Problem Statement 1. It reads a request word by word, extracts likely shopping filters, searches the supplied catalogue, and commits early only when its current filters identify exactly one product.

## See it run in a browser

The project includes a small local website that calls this same Python agent one word at a time. It needs no account, API key, or extra package.

```sh
python app.py
```

Then open [http://127.0.0.1:8000](http://127.0.0.1:8000). Select **Run sample request** to watch the included example stream in, view its changing filters, and see the product appear before the last words arrive. Press `Ctrl+C` in the terminal when you are finished.

## Run it

Requires Python 3.9 or later. The project uses only the Python standard library; there is nothing to install.

From this folder, run the agent on the public development set:

```sh
python evaluate.py --agent my_agent.py --log dev_results.jsonl
```

The evaluator prints the overall score and a breakdown by request type. It writes one JSON object per request to `dev_results.jsonl`. Running the command again replaces that log with fresh results.

To run the supplied baseline for comparison:

```sh
python evaluate.py
```

## How the agent works

- Parses category, colour, size, brand, and maximum price from the words observed so far. It handles common product synonyms, size forms, English and Hindi number words, and corrections such as “no, change that” and “wait, I meant”.
- Uses the evaluator's counted `tools.search(...)` interface to find products in the local catalogue. Product choice follows the supplied keyword-ranking search implementation.
- Commits before the request ends only when all five filters are present, have remained stable for two more words, no unresolved correction cue is present, and the exact filters return one product.
- At `finish()`, searches using the latest parsed filters. If no product matches, it relaxes filters in the order size, price, brand, colour, and category.

The agent follows the official interface: `Agent(tools)`, `start(request_id)`, `observe(word)`, and `finish()`. `observe` returns the current filters and confidence and may include `{"commit": "P0123"}`. `finish` returns a product ID or `None`.

## Files

- `my_agent.py` — agent implementation.
- `app.py` and `site/` — local interactive browser demo.
- `evaluate.py` — official development evaluator and baseline.
- `search.py` — official counted catalogue search.
- `catalogue.csv` — 1,074 catalogue rows.
- `dev.jsonl` — 300 public development requests with labels; for development only.
- `dev_results.jsonl` — per-request outputs from the recorded run summarized in `RESULTS.md`.
- `docs/AgentX_Problem_Statement_1.pdf` — official Problem Statement 1.
- `docs/official_starter_README.md` — README supplied with the official starter kit.
- `PRODUCT.md` and `DESIGN.md` — product intent and visual design tokens for the demo.

The hidden evaluation set is separate from `dev.jsonl`; the included score is a development result, not a hidden-set or competition result.

## Official sources

- [AgentX competition page](https://techfest.org/competitions/agentx)
- [Techfest PS1 PDF](https://techfest.org/media/compiProbStatement/AgentX.docx_2_compressed.pdf) (also included under `docs/`)

