# Design system

## Direction

An editorial storefront meets a live lab bench. The product itself is the focus; the agent's internal reading stays visible but quiet. The interface uses a cool ink blue against soft mineral paper, with a restrained coral signal for the live commit.

## Design dials

- Design variance: 4/10
- Motion intensity: 3/10
- Visual density: 5/10

## Tokens

| Token | Value | Use |
|---|---|---|
| `--paper` | `oklch(96% 0.012 92)` | Page background |
| `--surface` | `oklch(99% 0.006 92)` | Main panels |
| `--surface-raised` | `oklch(100% 0 0)` | Inputs and product surface |
| `--ink` | `oklch(24% 0.035 248)` | Main text |
| `--muted` | `oklch(50% 0.025 248)` | Supporting text |
| `--line` | `oklch(87% 0.016 245)` | Rules and boundaries |
| `--accent` | `oklch(62% 0.17 34)` | Active stream and early commit |
| `--accent-soft` | `oklch(93% 0.045 34)` | Highlighted token background |
| `--success` | `oklch(48% 0.10 169)` | Confirmed final match |
| `--success-soft` | `oklch(92% 0.035 169)` | Confirmation surface |

## Type

- Display: Georgia / `Iowan Old Style`, with a serif fallback.
- Interface: Aptos / `Segoe UI` / system sans-serif.
- Numeric metadata: system sans-serif with tabular figures.

## Shape and motion

- 4 px spacing base; 10 px, 16 px, and 24 px radii.
- 1 px rules define structure. Shadows are reserved for the focused product surface.
- Interactive motion uses transform and opacity only, stays under 200 ms, and respects reduced-motion preferences.
- Main columns collapse to a single reading order at 820 px and below; controls remain at least 44 px tall.
