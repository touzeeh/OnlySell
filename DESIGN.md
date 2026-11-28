# Interface direction

## Product

Ahead helps a benchmark reviewer see a shopping agent turn an incomplete request into a catalogue match as the request arrives.

## Character

Exact, tactile, quietly curious.

## World

A clothing catalogue annotated on warm fitting-room paper, with deep ink for the item and a restrained coral mark for the live commitment.

## Moments

- The last word received is highlighted in the request stream.
- A drawn catalogue item carries the result, because the source dataset has no product photography.

## Signature

A thin coral route connects the example request to its selected catalogue item.

## Interface rules

- Keep the request, extracted details, and selected item visible in that order.
- Show the number of details identified, not a confidence probability.
- Explain the selection with attributes checked against the product record.
- Give the local demo a short path to the public development-set evidence.
- Keep the hidden evaluation set clearly separate from the recorded development result.
- Use warm paper, ink-blue text, hairline dividers, and coral only for an active word or action.
- Use Georgia for large editorial text and the system sans-serif stack for controls and body copy.
- Use 4 px spacing increments, 8 px control corners, and 14 px panel corners.
- Keep controls at least 44 px tall, visible focus, a single-column mobile flow, and reduced-motion support.

## Benchmark figures shown

| Measure | Development result |
|---|---:|
| Requests | 300 |
| Final accuracy | 100.0% (300 / 300) |
| Evaluator score | 41.1 / 100 |
| Supplied baseline score | 20.0 / 100 |
| Wrong commits | 0 |
| Searches per request | 1.00 |
| Mean earliness | 0.30 words (1.9% of request; oracle 16.3%) |

The score gives 40% to a correct final pick and up to 60% to a correct early pick, then subtracts for wrong commitments and extra searches. The hidden evaluation set is separate.
