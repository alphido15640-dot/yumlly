# Yazio teardown and what Yumlly takes from it

Source: a walk through Yazio's web onboarding funnel (`yazio.com/en/app/onboarding/welcome`) on 27 Nov 2026, stopped at the email gate. Nothing was submitted. Screen names below are the URL slugs Yazio uses.

## 1. The onboarding funnel (about 45 screens before the email gate)

Yazio's onboarding is a **long quiz that sells while it asks**. Data questions alternate with motivational "interstitial" screens from the mascot (Yettie), so the user feels coached rather than interrogated.

| # | Slug | Type | What it does |
|---|------|------|--------------|
| 1 | `welcome` | Question | Age group (16–29 / 30–49 / 50–69 / 70+) with mascot illustrations, plus "Join 100 million people" social proof |
| 2 | `yettie-greeting` | Interstitial | Mascot: "Let's start with a 3-minute quiz to build your plan" |
| 3 | `gender` | Question | Sex, with an explanation of *why* (calorie formula) and a "Which sex should I select?" helper |
| 4–10 | `changes-*` | Mixed | Past attempts, setbacks ("It's all about coming back stronger!"), role models / what made them succeed |
| 11–15 | `calorie-counting-*` | Question | Have you counted calories? How (app, pen and paper…)? Which app (MyFitnessPal, Lifesum, Noom…)? Competitive intelligence plus personalisation |
| 16 | `ai-food-tracking-variant` | Pitch | "New: Track fast with AI. Snap a photo, get instant nutrition info." |
| 17–18 | `difficulty*` | Q + reassurance | "Did you find it hard to stick to your goal?" then "That's a thing of the past!" |
| 19–20 | `fasting-*` | Q + upsell | Intermittent fasting interest, then pitch the fasting tracker |
| 21–24 | `mood-*` | Q + reassurance | How do you plan to stay on track (accountability partner, meal prep…)? How do you feel (motivated, nervous…)? |
| 25–26 | `motivation-*` | Q + reflection | "Imagine you reached your goal. What is your future self most excited about?" |
| 27 | `motivation-loading` | Fake progress | 0→100% loader with tips ("Drink water to beat the 3 p.m. slump") |
| 28–31 | `height`, `activity-level`, `current-weight`, `future-goals` | Data | Body metrics, imperial/metric toggle, activity described by job ("Mostly sitting, e.g. office worker") |
| 32–33 | `goal-weight`, `birthday` | Data | Target weight and date of birth (wheel pickers) |
| 34 | `positive-effects` | Pitch | Health benefits (diabetes risk, blood pressure, cholesterol) |
| 35–36 | `special-event`, `event-date` | Q | "Vacation, wedding, summer…?" Date used to frame a deadline |
| 37–38 | `set-goal`, `reviews` | Social proof | Testimonials |
| 39–40 | `minutes-per-day`, `low-time-usage` | Commitment | "How many minutes a day do you want to use Yazio?" |
| 41–42 | `days-in-a-row`, `time-streaks` | **Streak commitment** | "Challenge time! How many days in a row can you track? 7 / 14 / 30 / 50" |
| 43 | `dietary-preferences` | Q | Classic / pescatarian / vegetarian / vegan |
| 44 | `recipes` | Pitch | Recipe database |
| 45–48 | `ai-food-routine`, `ai-eating-out`, `ai-tracking-method`, `ai-tracking-intro` | Q + pitch | Restaurant vs home cooking, then "track by photo, manually or both?" |
| 49 | `trust` | Interstitial | "Thank you for trusting us… we'll now create a plan specifically for you" |
| 50 | `load-plan` | Fake progress + **discount** | "Analyzing answers → calculating calorie goal → predicting progress", plus a scratch-card reveal of "60% off Pro" |
| 51 | `email` | **Gate** | "Enter your e-mail to see your custom plan". The paywall follows. |

### Patterns worth copying
1. **Explain every sensitive question** (sex, weight, birthday) in one line: "we need this for your calorie formula".
2. **Interleave reassurance** after every self-critical answer ("did you struggle?" → "that's a thing of the past").
3. **Commitment devices**: minutes per day and streak length. People pick a number, then feel bound to it.
4. **The labour illusion**: the staged "creating your plan" loader makes the plan feel bespoke.
5. **The plan is the reward**: show the calorie target, macros and goal date *before* asking for an account (Yazio gates it behind email; Yumlly shows it, then asks).
6. **AI photo tracking is now the headline feature.** Yazio pitches it three times in onboarding.

### Patterns we deliberately skip
- No fake-urgency discount scratch card, and no dark-pattern paywall before the user has seen any value.
- No 45-screen quiz. Yumlly keeps ~14 steps and puts social accountability into the funnel (friends, duo streaks), which is our differentiator.

## 2. Yazio's in-app feature set (for parity planning)

| Area | Yazio | Yumlly MVP (this repo) | Later |
|------|-------|------------------------|-------|
| Calorie goal | Mifflin-style plan from quiz | ✅ Mifflin-St Jeor, activity factor, goal pace, macro split (`server/src/nutrition.ts`) | Adaptive goals from weight trend |
| Food diary | Breakfast/lunch/dinner/snacks, ring of calories left | ✅ Same 4 slots, ring, macros, exercise adds budget | Copy meals, favourites, recipes |
| AI photo tracking | Snap → nutrition | ✅ Claude or OpenAI vision, structured output, editable portions, per-meal health score + personalised insights | Multi-photo, barcode + label OCR |
| Food database / barcode | Huge DB + barcode scanner | ✅ Barcode scanner (Open Food Facts, 4M+ products, Nutri-Score/NOVA) + starter DB of 60 common foods + AI text parse ("2 eggs and toast") | USDA for generic foods, label OCR |
| Water | Glass tracker | ✅ | Reminders |
| Activity / steps | Integrations (Health, Fit) | ✅ Manual workouts (MET), phone pedometer | HealthKit / Health Connect sync |
| Weight & body | Charts, measurements | ✅ Weight log + chart vs goal | Body measurements, progress photos |
| Fasting tracker | Yes (Pro) | – | Phase 2 |
| Recipes & meal plans | Yes (Pro) | – | Phase 3 |
| Streaks | Personal tracking streak | ✅ Personal streak + calendar + challenge goal | Streak freeze |
| **Social** | Minimal | ✅ **Core**: friends, duo streaks, stories (24h), feed, reactions, comments, nudges, weekly leaderboard | Group challenges, DMs |
| Insights | Pro analysis | ✅ Weekly insights: target days, protein hits, meal timing, top foods, best meal | AI weekly coach summary |
| Monetisation | Pro subscription | – | Yumlly Plus (see ROADMAP) |

## 3. Positioning

> **Yazio** = "a smart calorie counter with AI".
> **Yumlly** = "Snapchat for healthy habits": you snap food the way you'd snap a friend, the AI turns it into nutrition and coaching, and **streaks with friends** keep you coming back.

The retention loop that Yazio lacks:

```
snap a meal ─▶ AI insight (instant value) ─▶ share to story ─▶ friend reacts / snaps back
      ▲                                                                   │
      └──────── duo streak ⏳ "your turn" / nudge notification ◀───────────┘
```
