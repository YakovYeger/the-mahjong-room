# Your Mahjong journey

`/journey` bridges the three quick challenges and full-hand play with five original Training Card missions. Every mission has two connected decisions. Players can try any mission, retry mistakes, resume a successful first decision after refresh, and practice completed missions without losing their practiced-skill markers. There is no timer, account requirement, locked content, new currency, or claim that completing a mission establishes mastery.

## Missions and grading

| Mission | First decision | Second decision |
|---|---|---|
| Find your direction | Choose Evening Dots or Twin Runs; both are viable plans for this rack. | Discard without reducing the fit of the exact chosen plan. Equivalent physical copies and alternative spare tiles are accepted. |
| Pass with a purpose | Pass the spare White Dragon with one complete pair, keeping five pairs instead of splitting two. Jokers cannot be passed. | Read the prepared receipt, then discard without losing useful natural pairs. |
| Know when to switch | Choose the higher-fitting opening plan: Evening Dots, 11 tiles versus 8. | After the prepared Charleston receipt, Twin Runs fits 11 tiles versus 8 for Evening Dots. Recount before deciding. This teaches changing fit, not guaranteed winning odds. |
| Make a little magic | Replace the Joker in Mara's 1 Crak pung with the matching natural tile, after drawing on your own turn. | Keep the redeemed Joker for a group of three or more and discard outside Evening Dots. |
| Read the room | Compare White and Green Dragons against publicly exposed 1 Crak and 2 Crak pungs. Crak Ladder remains a possible Training Card line. | After your discard and three legal prepared opponent turns, three White Dragons are public discards. A natural pair is no longer possible. Jokers cannot substitute in a pair. |

All fixtures allocate tiles from one standard physical deck. Concealed racks, exposures, reserved incoming tiles, the wall and discards never contain duplicate physical IDs. The prepared Charleston receipt is resolved through `applyGameAction`. The Joker exchange and the defense mission's later draws/discards/pass responses also use the real engine. These are explicitly prepared teaching scenarios, not random live games.

The pair mission moves from an isolated Charleston exercise to a later prepared normal-play discard snapshot. It does not teach that one right pass is the entire Charleston. The existing full table and tutorial retain the complete passing sequence.

Defense grading uses only the viewer's rack, public discards and exposed sets. It never consults an opponent's concealed tiles or the wall order. A hand that fits exposures is labeled a possible line, never the opponent's known intention. Fewer compatible lines is not a promise that a discard is safe.

## Progress and compatibility

- The separate key `mahjong-room:skill-journey:v1` stores an active mission, practiced mission IDs, and successful decision selections. It does not store a game state or modify quick-play, daily, full-hand, account or multiplayer progress.
- Saved selections are replayed against the deterministic graders before resumption. Malformed input falls back safely; only the valid prefix of a run is restored. Incorrect decisions do not advance the saved cursor.
- Replaying clears that run's selections but retains the practiced-skill marker. All five missions remain available. A progress change in another tab returns the current view to the mission map so a stale answer is not presented against a different scenario.
- Storage failure leaves the journey playable in memory and displays a persistence notice.
- These recipes and physical tile IDs are versioned. Change the progress/recipe version or provide a migration when changing a scenario in a way that invalidates saved choices.

Home provides a progress-aware journey invitation, quick-play completion links into the journey, and Mini-games exposes it alongside existing activities. Finishing all five missions offers full-hand setup. Starting a new hand still requires the existing explicit setup action and replacement warning for an unfinished save.

## Validation

Unit and interaction tests cover all ten decisions, multiple acceptable choices, pair-preserving tradeoffs, natural-tile exchange legality, changed hand fit, public-information-only defense, physical-deck conservation, malformed saves, out-of-order resume, storage failure, and isolation from existing saves.

Browser checks should complete the journey at 360px, 375px and 390px widths; refresh between the two decisions; practice a completed mission; and verify that home reports the earned skills. Also inspect large text, reduced motion, landscape, keyboard selection/rearrangement, and real iOS/Android interactions. Chromium phone emulation does not establish physical-device behavior or measured enjoyment.

Run `npm test -- --maxWorkers=2`, `npm run typecheck`, `npm run lint`, and `npm run build`. Run the test suite separately from a build to avoid UI timeout contention. Publishing uses the existing Sites project and preserves its audience and configuration; the journey requires no backend migration or additional credentials.
