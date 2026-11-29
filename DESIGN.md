# OnlySell design system

## Direction

OnlySell is a demo shop for the AgentX anticipatory commerce agent. The screen should feel like a considered Indian apparel and accessories shop: calm enough to browse, with one clear focal moment where an unfinished request becomes a catalogue product.

| Decision | Direction |
| --- | --- |
| Brand | OnlySell wordmark, paired with a fluid S stroke and coral end dot |
| Character | Precise, warm, quietly capable |
| World | Cotton paper, deep green ink, vermilion annotations |
| Rich moment | The live request and its exact catalogue match |
| Signature | The current word receives a vermilion underline as it becomes part of the request |
| Reference | [Runway Lookbook](https://motionsites.ai/?prompt=vell-lookbook), adapted for real catalogue browsing |

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--page` | `#f4f2eb` | Outer page |
| `--surface` | `#fbfaf6` | Header and dialogs |
| `--raised` | `#ffffff` | Product cards and fields |
| `--ink` | `#20312c` | Main text |
| `--muted` | `#65736d` | Supporting text |
| `--soft` | `#8a948e` | Low emphasis text |
| `--line` | `#d8ddd6` | Borders and dividers |
| `--forest` | `#18382f` | Primary actions and agent panel details |
| `--accent` | `#a23f31` | Agent action and request signal |
| `--radius-sm` | `8px` | Controls |
| `--radius-md` | `12px` | Product cards |
| `--radius-lg` | `16px` | Feature panel |
| `--serif` | Georgia / Times | Editorial headings and product names |
| `--sans` | Segoe UI / Aptos / system | Reading text and controls |

The page uses the catalogue's actual colours for low-saturation product art. Illustrations stand in for missing catalogue photography; they do not imply a real photograph or product texture.

## Interaction rules

- The request panel submits to `/api/anticipate`, which runs the benchmark agent word by word and returns its intermediate snapshots.
- Product browsing is grouped into styles; each size option maps back to an exact source listing and ID.
- Search and filters are local to the loaded catalogue. No browsing request is sent to a third party.
- The demo bag stores only product IDs and quantities in browser local storage.
- Checkout displays a notice. It collects no payment data and creates no order.
- Dialogs use native `<dialog>` behavior, including Escape, backdrop close and focus restoration.
- Keep visible focus, minimum 44 px primary touch controls, calm hover feedback and reduced-motion support.
- Keep section labels in sentence case, use one accent, avoid fake reviews, discounts, stock, delivery claims and unsupported photos.

## Catalogue and benchmark facts

The catalogue contains 1,074 size-level listings, grouped into 416 styles across 16 categories and 18 brands. Public development results are 300/300 final matches, a 42.2 AgentX score, zero wrong commits and 1.00 searches per request. The hidden evaluation set is separate.
