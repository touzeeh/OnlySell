# Ahead Market product intent

## Audience

An evaluator, teammate or shopper who wants to see what an anticipatory shopping agent does before reading the benchmark code.

## Main journey

Browse the supplied catalogue or type an unfinished request. Ahead sends the request word by word to the local AgentX agent, shows the details it identifies, and presents its exact product choice. A visitor can inspect a style, select a catalogue size, and add it to a local demo bag.

## Product truth

- The server runs the supplied Python `Agent` and catalogue search implementation.
- Product titles, brands, categories, colours, sizes, descriptions, prices and IDs come from `catalogue.csv`.
- Browsing groups size-level rows into style cards; the size selector restores the exact catalogue row.
- Product illustrations are original inline SVG category drawings because the catalogue has no product photography.
- The recorded results describe the public development set only. The hidden evaluation set is separate.
- The bag is a browser demo. No payment details are requested and no order is placed.
- Claude is optional server-side functionality, disabled unless the operator configures a key and enables it. The normal local demo works without a key.

## Success criteria

- A first-time visitor can try the request-to-product flow without setup beyond starting the local server.
- Search, category, brand, colour, size and budget filters return real catalogue items.
- A visitor can inspect size variants and exercise a persistent demo bag.
- The page remains legible and usable on narrow mobile screens and with a keyboard.
