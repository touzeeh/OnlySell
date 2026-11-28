# Ahead interface direction

## Product goal

Let a benchmark reviewer understand the shopping agent by watching one request travel through three observable stages: words arrive, shopping details become explicit, and a catalogue product is selected.

## Design direction

- Character: precise, tactile, quietly curious.
- Visual reference: the single-frame live signal composition in [Agent Wave](https://motionsites.ai/?prompt=agent-wave), adapted to the actual request → constraints → product flow.
- Canvas: warm paper for the reading surface; deep blue-green for the live transcript and benchmark evidence; vermilion marks action and product fit.
- Typography: Georgia for editorial/product titles; system sans for controls and reading; monospace only for stage numbers and IDs.
- The live transcript is the visual anchor. The product result appears once, beside the details that justify it.
- Product drawings are intentionally category illustrations because the source catalogue has no photography.
- Benchmark figures state the public development results and keep hidden-set performance separate.

## Interface rules

- Preserve the sequence: request, five identified fields, product match.
- Keep the example editable and support arbitrary user-written requests.
- Show identified fields as a count, never a probability or confidence claim.
- Explain the recommendation from attributes checked against the selected product record.
- Keep scoring facts and the baseline visible with a short explanation of the scoring mix.
- Do not add decorative cards, fake activity, fabricated testimonials, or a repeated static product example.
- Use a 4 px spacing rhythm, restrained borders, 8 px control corners, and a 14 px workbench corner.
- Controls stay at least 44 px tall, focus is visible, mobile uses the same reading order, and motion respects reduced-motion preferences.
- The site runs locally with Python's standard library; the browser interface uses plain HTML, CSS, and JavaScript.

## Verified public development results

| Measure | Result |
|---|---:|
| Requests | 300 |
| Final accuracy | 100.0% (300 / 300) |
| AgentX evaluator score | 42.2 / 100 |
| Supplied baseline score | 20.0 / 100 |
| Wrong product commits | 0 |
| Catalogue searches per request | 1.00 |
| Mean earliness | 0.53 words (3.7% of request; dev-set oracle 16.3%) |
| Local parser latency | 0.54 ms/word mean; 0.91 ms p95 |

The evaluator assigns 40% to the correct final product and up to 60% to a correct early commitment. Wrong commitments and extra searches reduce the score. Claude is disabled for the recorded run. These results are from the public development set; hidden-set results are separate.
