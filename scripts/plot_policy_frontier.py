"""Create a dependency-free SVG of validation earliness vs wrong commits."""

from __future__ import annotations

import argparse
import html
import json
from pathlib import Path


COLORS = {1: "#76858b", 2: "#007a61", 3: "#d65a3a", 5: "#27577b"}


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=root / "tuning_results.json")
    parser.add_argument("--output", type=Path, default=root / "docs" / "commit-policy-frontier.svg")
    args = parser.parse_args()
    report = json.loads(args.input.read_text(encoding="utf-8"))
    trials = report.get("all_trials") or report.get("top_trials") or []
    rows = [
        {
            "early": 100 * item["validation"]["early_share"],
            "wrong": int(item["validation"]["wrong_commits"]),
            "wasted": float(item["validation"]["wasted"]),
            "cap": int(item["policy"]["max_searches"]),
            "policy": item["policy"],
        }
        for item in trials
    ]
    unique: dict[tuple, dict] = {}
    for row in rows:
        unique[(round(row["early"], 4), row["wrong"], round(row["wasted"], 4), row["cap"])] = row
    rows = list(unique.values())
    frontier = [
        row for row in rows
        if not any(
            other["early"] >= row["early"]
            and other["wrong"] <= row["wrong"]
            and other["wasted"] <= row["wasted"]
            and (
                other["early"] > row["early"]
                or other["wrong"] < row["wrong"]
                or other["wasted"] < row["wasted"]
            )
            for other in rows
        )
    ]
    frontier_keys = {
        (round(row["early"], 4), row["wrong"], round(row["wasted"], 4), row["cap"])
        for row in frontier
    }
    max_early = max((row["early"] for row in rows), default=1.0)
    max_wrong = max((row["wrong"] for row in rows), default=1)
    x_max = max(1.0, max_early * 1.1)
    y_max = max(1, max_wrong)
    width, height = 760, 490
    left, right, top, bottom = 88, 28, 64, 92
    plot_w, plot_h = width - left - right, height - top - bottom
    x = lambda value: left + value / x_max * plot_w
    y = lambda value: top + plot_h - value / y_max * plot_h

    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img" aria-labelledby="title desc">',
        '<title id="title">Early-commit policy frontier</title>',
        '<desc id="desc">Validation-set early commitment share compared with incorrect product commitments, across search caps. Lower wrong commits and higher earliness are better.</desc>',
        '<rect width="100%" height="100%" fill="#fbfaf6"/>',
        '<style>text{font-family:Arial,Helvetica,sans-serif;fill:#243c46}.title{font-size:22px;font-weight:700}.sub{font-size:12px;fill:#60727a}.axis{font-size:12px}.tick{font-size:11px;fill:#60727a}.legend{font-size:12px}</style>',
        '<text class="title" x="30" y="32">Early commitment vs wrong product picks</text>',
        '<text class="sub" x="30" y="51">Stratified validation split · settings on the safe frontier are outlined</text>',
    ]
    tick_count = 4
    for index in range(tick_count + 1):
        value = y_max * index / tick_count
        yy = y(value)
        lines.append(f'<line x1="{left}" y1="{yy:.1f}" x2="{width-right}" y2="{yy:.1f}" stroke="#dfe4e1"/>')
        lines.append(f'<text class="tick" x="{left-14}" y="{yy+4:.1f}" text-anchor="end">{value:.0f}</text>')
    for index in range(tick_count + 1):
        value = x_max * index / tick_count
        xx = x(value)
        lines.append(f'<line x1="{xx:.1f}" y1="{top}" x2="{xx:.1f}" y2="{top+plot_h}" stroke="#edf0ed"/>')
        lines.append(f'<text class="tick" x="{xx:.1f}" y="{top+plot_h+22}" text-anchor="middle">{value:.1f}%</text>')
    lines.extend([
        f'<line x1="{left}" y1="{top+plot_h}" x2="{width-right}" y2="{top+plot_h}" stroke="#76858b" stroke-width="1.4"/>',
        f'<line x1="{left}" y1="{top}" x2="{left}" y2="{top+plot_h}" stroke="#76858b" stroke-width="1.4"/>',
        f'<text class="axis" x="{left+plot_w/2:.1f}" y="{height-24}" text-anchor="middle">Correct early commitments (% of request remaining)</text>',
        f'<text class="axis" transform="translate(23 {top+plot_h/2:.1f}) rotate(-90)" text-anchor="middle">Incorrect commitments (count)</text>',
    ])
    for row in rows:
        key = (round(row["early"], 4), row["wrong"], round(row["wasted"], 4), row["cap"])
        is_frontier = key in frontier_keys
        color = COLORS.get(row["cap"], "#76858b")
        radius = 5.0 if is_frontier else 3.4
        opacity = 0.95 if is_frontier else 0.24
        stroke = "#102f39" if is_frontier else "none"
        title = html.escape(
            f"cap {row['cap']}; early {row['early']:.2f}%; wrong {row['wrong']}; policy {row['policy']}"
        )
        lines.append(
            f'<circle cx="{x(row["early"]):.1f}" cy="{y(row["wrong"]):.1f}" r="{radius}" '
            f'fill="{color}" fill-opacity="{opacity}" stroke="{stroke}" stroke-width="1.2"><title>{title}</title></circle>'
        )
    legend_x = left + 8
    legend_y = top + 20
    for offset, cap in enumerate((1, 2, 3, 5)):
        yy = legend_y + offset * 20
        lines.append(f'<circle cx="{legend_x}" cy="{yy-4}" r="4.5" fill="{COLORS[cap]}"/>')
        lines.append(f'<text class="legend" x="{legend_x+11}" y="{yy}">max searches {cap}</text>')
    lines.append("</svg>")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Saved {args.output} ({len(rows)} settings, {len(frontier)} frontier points)")


if __name__ == "__main__":
    main()
