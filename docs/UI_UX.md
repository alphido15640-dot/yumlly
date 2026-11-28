# Yumlly design direction

Yumlly is a calm, formal health product. It should feel closer to a well-made banking or editorial app than to a game.

## Principles
- **Monochrome.** White surfaces, near-black (`#0B0B0C`) type and primary actions, greys for secondary text and data. The only colour is a muted red (`#B42318`) for "over target" and errors.
- **No emojis or 3D illustrations.** Line icons (Ionicons outline set) carry meaning; filled variants mark a selected state.
- **Typography first.** System font. Headings 600–700 weight with tight tracking; body 400; numbers use tabular figures so values don't jitter.
- **Structure with space and hairlines**, not shadows: hairline borders, generous padding, small uppercase section labels.
- **Quiet motion.** Screens fade in and rise 10–24 px over 220 ms (ease-out cubic); progress rings and bars animate to their value; buttons dim and scale to 98.5% when pressed. Nothing bounces or loops, except the analysis scan line while waiting.

## Tokens
See `apps/mobile/src/theme.ts`: `colors`, `series` (greys for protein/carbs/fat), `radius`, `font`, `motion`, `MEAL_META` (meal icons), `REACTIONS` (reaction icons).

## Components
`apps/mobile/src/components/ui.tsx`: Button (primary, secondary, ghost, danger, inverse), Card, Chip, Field, Segmented, Ring, ProgressBar, Row, Divider, Empty, StreakBadge, FadeIn.

## Copy
Short, factual, second person. No exclamation marks, slang or hype ("Logged 506 kcal to lunch", not "Nailed it!").

## UX defaults
- Meals are private until shared.
- AI analysis is always presented as an estimate, and portions can be corrected before saving.
- Streaks reward consistency and balanced intake, never restriction.
