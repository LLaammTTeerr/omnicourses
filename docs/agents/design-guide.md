# Design guide

How every screen of OmniCourse looks, moves and reads. Follow it when you design, build or review anything a person looks at. Where it conflicts with `AGENTS.md`, `AGENTS.md` wins.

The bar: **simple structure, rich meaning, real material, slow natural motion, nothing that repeats or decorates.** Usable is not enough.

## 1. Modes

| Screens | Mode | What good looks like |
|---|---|---|
| Signed-in student screens | Lay-audience dashboard | Minimal but complete. No jargon. One chart for each thing. |
| `/admin` | Operator tool | Compact. Fast for an expert, safe for a newcomer. Tables, side panels, search. |
| Public home | Showcase | The product itself is the hero. |
| Sign-in, sign-up, onboarding | Feature inside the product | Same components as the app. One job on each screen. |

## 2. The scale

Every value below is a token in `src/frontend/src/styles.css`. `design-scale.spec.ts` fails on a value outside the scale. Do not add a token to pass it; ask why the screen needs one.

**Radius.** `--r-xs` 6px (code badge, small glyph) · `--r-sm` 10px (button, input, menu item) · `--r` 14px (card, callout, menu) · `--r-lg` 20px (dialog, drawer, large panel) · `--r-pill` (chip, meter, avatar). A child's radius is never larger than its parent's.

**Type.** `--fs-xs` 12 · `--fs-sm` 13 · `--fs-md` 14 · `--fs-body` 15 · `--fs-lg` 17 · `--fs-xl` 20 · `--fs-2xl` 24 · `--fs-3xl` 30 · `--fs-hero` 40. The public home page alone also uses `--fs-caption` 50 and `--fs-display` 68. Weights 400, 500, 600 and 700 only. A parent is never smaller than its children. Digits are tabular everywhere: Be Vietnam Pro has no `tnum` feature, so `fonts.css` loads equal-width digits cut from it (`assets/fonts/make-tabular-digits.py`).

**Space.** 4, 8, 12, 16, 22, 32, 48. Cards pad 18 by 22.

**Shadow.** `--shadow-sm`, `--shadow`, `--shadow-lg` only.

**Motion.** Duration grows with the size of the moving thing.

| Token | Value | Use |
|---|---|---|
| `--dur-press` | 120ms | Press, the exit of a small thing |
| `--dur-small` | 240ms | Hover out, menu, tooltip, chip, a dialog leaving |
| `--dur-medium` | 360ms | Dialog, page change, collapsible group, list |
| `--dur-large` | 520ms | Side drawer, sidebar, a bar or ring filling |
| `--dur-scene` | 800ms | A scene of the public home page arriving |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entering |
| `--ease-in` | `cubic-bezier(0.3, 0, 0.8, 0.15)` | Leaving |
| `--ease-move` | `cubic-bezier(0.2, 0, 0, 1)` | Moving on screen |
| `--ease-sheet` | `cubic-bezier(0.32, 0.72, 0, 1)` | Drawer |
| `--ease-spring`, `--dur-spring` | `linear()` spring, 640ms | A dropped card settling |

## 3. Colour has one meaning each

| Meaning | Token | Form it always takes |
|---|---|---|
| Action, link, focus, selection | `--acc` as a fill, `--info` as text, icon or line (the same colour in light, a lighter one in dark) | Filled button, link text, focus ring, current nav item |
| Passed, valid | `--ok` | Pill chip or callout, with an icon |
| Needs attention | `--warn` | Pill chip or callout, with an icon |
| Failed, blocked, destructive | `--bad` | Pill chip, callout or danger button, with an icon |
| Credit group | `--c` from `.g-<id>` | Glyph tile, course code badge, chart segment. Nothing else. |

- A group hue never colours navigation, a step number, a card edge, a heading or a decoration.
- A status hue never appears without its icon. A count of zero is neutral, not green.
- The main figure is neutral. Colour goes on the small change beside it.
- **No coloured edge bar** on a card, tile or callout, on any side.
- Light and dark come from the same token names.

## 4. Shared parts: use these, do not rebuild them

| Need | Use |
|---|---|
| Section of a page | `.card` with a `.card-head`. Every section has a visible boundary. No heading floats on the page background. |
| Button | `.btn` with one kind from section 5. Press feedback is built in. |
| Choice from a list | `components/SelectMenu.vue`. Never `<select>`. |
| Date | `components/DateField.vue`. Never `type="date"`. |
| File | `components/FileDrop.vue`. Never a bare `type="file"`. |
| Checkbox, radio, switch | `.check`, `.radio`, `.switch` on a native input. |
| Password | `components/PasswordField.vue` (show and hide). |
| Dialog and drawer | `components/ModalDialog.vue`, with `variant="drawer"` for a side drawer. A click outside closes it unless it is an alert, busy, or `dirty`. Never `window.confirm`. |
| Waiting | `components/Skeleton.vue` in the shape of the content that will arrive. Never "Loading…" text. |
| Nothing yet | `components/EmptyState.vue`: icon, one title, one button that starts the task. |
| Load failed | `components/LoadFailed.vue`. |
| Progress | `components/ProgressBar.vue`: a bar with the raw amount. |
| Course | `components/CourseTile.vue` with a `state`: the one course tile for every screen. Its last line says the state in words, with an icon. |
| Filter by credit group | `components/GroupFilter.vue`: one menu. Never a row of group chips. |
| Copy | `components/CopyButton.vue`. |
| Row with a figure | `.figure-row`: fixed columns for the icon, name, bar, figure and chevron. |
| Table inside a panel | `.table-panel` around `.panel-table`. |
| One figure with a label | `.stat-tile`, sunk into its card. |
| Summary figure that counts up | `components/CountUp.vue`. |
| Field message | `.field-msg` under the input. Its line is always reserved. |
| Form failure | `.form-msg` above the submit button. Its space is always reserved. Call `shake()` from `motion.ts` on the form. |
| Action result | `useToast()`. |
| Icon | `shell/Icon.vue` with a name from `shell/icons.ts`. Add to that set. Never a typed character. |

## 5. Sizes, buttons and lines

**One size in every state.** A part has the same height and width whatever it says: empty, loading, failed, chosen, copied. Prove it with a browser spec that draws every state in both languages, at 1280px and 390px, and expects one height.

**Hover never changes layout.** Hover may change colour, shadow and opacity. Controls that appear on hover have their space at rest, and are always visible on touch.

**Buttons.** 40px high (`--control`), or 32px (`sm`) inside a row or a tile. Buttons side by side have one size.

| Kind | Use |
|---|---|
| `primary` | The one main action of a screen or dialog |
| `action` | A useful action beside it: add, copy, retry |
| none | A neutral action: cancel, close, share |
| `leave` | Leaving or ending something that can be started again: sign out |
| `remove` | Ends one item in a list. Neutral, red on hover and focus |
| `danger` | The final button that deletes for good |
| `ghost` | A quiet control in a bar |

**Icon and label share one axis.** `.btn`, `.chip`, `.seg` and `.icon-label` centre the capitals on the icon. Use them instead of a new flex row, and never nudge with `top` or a margin.

**Lines and insets.** A divider is `1px solid var(--line)` and reaches both edges of its card, or both edges of its rows. Content in a card starts at `--inset`: title, row icon and table share that left edge. Figures share one right edge, chevrons one column.

**A course code in a table shows its state.** `codeLook()` in `audit/present.ts` gives the class: solid is earned, tinted is in progress, hollow is not taken yet, hollow red is failed. The head of its band carries a small square: filled, hatched or hollow, as in the dashboard's term strip. A failed band has its icon.

**Failed is solid red** on a course tile. Every other state is a tint.

**The owner's mockup wins on structure.** Where a mockup and this guide disagree on layout, follow the mockup and update this guide.

## 6. Rules for every screen

1. **The main thing is first.** The thing the student came for starts in the first screen height, on desktop and phone.
2. **Show it, do not write it.** Progress is a bar with the raw amount. Shares of one whole are a ring. A trend over 3 or more terms is a line with a value at each point.
3. **Say each thing once.** One fact, one place.
4. **No words that the layout should carry.** No tagline under a heading, no helper text, no secondary label, no question heading. A sentence may stay in three cases: a promise (privacy), a consequence before something that cannot be undone, a legal notice. If a control needs explaining, fix the label or the layout.
5. **Nothing jumps.** Reserve the space for errors, warnings, loaded content and counts. A fixed control keeps its position.
6. **Depth on demand.** The first view is calm. Detail opens on hover, in a drawer or behind a button. A long list starts collapsed to its summary rows. Completed groups collapse; incomplete ones stay open.
7. **Numbers are true.** Parts add up to the total shown. An estimate does not look like a measurement. What is unknown says so and is not drawn as zero or as passed.
8. **Same thing, same treatment.** One course tile, one status chip, one table style. If one value has an icon, every value has one.
9. **Balance the frame.** No empty side, no crowded block, no horizontal scroll, no cut-off text.
10. **A newcomer can use it.** No "rule engine", "JSON", "clause", "cohort key" or regulation code where a plain word works.
11. **Tables.** Sortable headers with `aria-sort`. Numbers right-aligned. The whole row opens its detail in a side drawer. Actions in the last column.
12. **Dangerous actions** have a confirm dialog that names the thing and the result. Buttons name outcomes ("Delete plan", "Keep plan").

13. **One backdrop.** The frame draws the ruled paper and, once at the end of the page, `shell/SkylineEnd.vue`. A screen never draws its own. Text sits on a solid surface or in the plain band under the page title. A route whose text lies on the page sets `meta.backdrop`.

## 7. Motion

Motion has a job: it explains an action, joins two states, softens a sudden change or signals an error.

- **Press.** Every button, tile and chip that can be pressed scales to 0.97 on `:active`. Table rows and nav items change colour only.
- **Hover** styles sit inside `@media (hover: hover)`.
- **Things grow from their trigger.** A menu or popover sets `transform-origin` to its trigger and enters from `scale(0.95)`. Nothing enters from `scale(0)`.
- **Vue transitions** (global, in `styles.css`): `pop` (menu), `modal`, `drawer`, `swap` (skeleton to content, with a 2px blur), `swap-blur` (one short label for another in the same place: the old one blurs and shrinks away while the new one sharpens), `list` (first load only, 40ms stagger, 8 items at most), `toast`. Two more are not Vue transitions: `page` (route change, with a 4px blur; the sidebar stays still) is a view transition that `shell/page-change.ts` runs, and `.collapse` with `.open` (a group opening, by `grid-template-rows`) is a class.
- **Each visit.** A summary number counts up each time its screen opens (`CountUp`), then follows its value at once. A bar or ring fills each time its screen opens. Numbers in rows stand still.
- **Errors shake, they do not shift.** `shake()` on the form, once, on submit.
- **Drag.** A lifted card scales to 1.03 with `--shadow-lg`, follows the pointer with no lag, and settles with the spring.
- Animate `transform`, `opacity` and a short `filter` only. Never `transition: all`. Never a raw duration: use the tokens.
- Do not animate an action started from the keyboard, a theme switch, or a list that re-filters while the reader types.
- **Reduced motion** keeps colour and opacity changes and removes movement, scale, blur, shake, shimmer and count-up. The global guard does this; do not add your own.

## 8. Waiting and saving

- **Load.** The page frame, headings and navigation render at once. Each region shows a `Skeleton` of its final size, then swaps. No visible sentence says that it is loading; a screen reader hears it once. `useAsyncLoad` keeps the old data on screen during a reload and sets `refreshing`.
- **Save optimistically** when success is likely and undo is cheap: mark read, toggle, rename, move or add a course, reorder. Change the screen at once, send the request, and on failure move it back, shake the item and show a toast with Retry.
- **Never optimistic:** sign-in, deleting an account or a plan, an import, and anything the rule engine decides. Show the engine's answer only when it arrives.
- A busy button keeps its label and its width.

## 9. Words

Write like one person telling another. Both languages are written for their own readers, not translated word for word.

- Fewest words that work. Sentence case. One term for one thing (`GLOSSARY.md`).
- Buttons are verbs that name the outcome: "Save plan", not "Submit".
- An error says what happened and how to fix it, at the place it happened. No "Oops", no blame, no "we".
- Cut machine tells: "not just X, but Y", groups of three, trailing "-ing" clauses, "seamless", "powerful", "easily", exclamation marks, em dashes.
- No sentence about the interface itself ("each group has its own colour").
- **Vietnamese.** Address the reader as "bạn" in sentences only. Buttons and labels drop "bạn" and "hãy": "Lưu lộ trình". Prefer the short everyday word: "hủy", "nhập", "Không tải được". "Vui lòng" only when really asking. Capitalise the first word only.
- Guide text that comes from the school's pages stays as the school wrote it.

## 10. Before you call a screen done

1. Look at it at 1280px and 412px, light and dark, Vietnamese and English.
2. Walk every state: loading, empty, error, success, disabled, hover, focus, pressed.
3. Walk it as a first-year student on day one, then as someone who has used it for a year.
4. Run the specs for what you changed. Every behaviour change ships with a test.
