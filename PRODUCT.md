# Product intent

## Who it is for

The first audience is a reviewer or teammate who needs to understand how the AgentX Challenge 1 shopping agent behaves before reading its Python code.

## Main job

Let someone enter an incomplete shopping request, watch it arrive one word at a time, see the filters the agent infers, and inspect its early and final product choices.

## Product truth

- The demo runs locally and uses the included AgentX catalogue, parser, and search code.
- It sends each word to the same `Agent.observe()` method used by the official evaluator.
- Product ranking comes from the official local search function. No hosted model or external shopping service is used.
- The AgentX contract commits a product ID. The demo explains the match from the parsed filters and catalogue description.
- The preloaded sample is a public development request, selected because it shows an early commit before the final words arrive.
