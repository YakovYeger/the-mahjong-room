# Mobile gameplay

The home screen leads with quick play for a new guest and resume for an unfinished full hand. Full-hand setup contains card selection and an explicit choice of Practice or Table play. Quick challenges at `/play` use three original Training Card recipes and do not modify the daily archive or full-hand checkpoint.

## Play styles and controls

New full hands default to Practice: opponents make legal passes, calls and Joker exchanges but do not declare Mahjong. They also pass on a final-group call that would leave no concealed tile to discard. Table play retains competitive opponents. Existing saves without a style continue with the previous competitive behavior. Multiplayer bots retain their existing policy.

The persistent goal strip distinguishes suggested and pinned hands, shows fit and completed groups, and explains missing tiles or a plan ruled out by exposures/public information. A pinned hand never changes automatically. Fit counts describe matching tiles, not win probabilities.

Routine feedback uses short public-event cues and seat pulses, while larger celebrations mark meaningful outcomes. Sound is off by default; its original unpitched effects can be enabled in Game preferences. Presentation speed is independent of bot strength. Reduced motion skips the sequence. Backgrounding drops queued effects, and repeated event cursors do not replay sounds. No presentation timer changes canonical moves, multiplayer deadlines, or claim priority.

Quick challenges and full hands use selection followed by confirmation. Dragging rearranges the rack; cloud table dragging also no longer submits a discard. Keyboard rearrangement remains available with Alt and arrow keys.

## Saves, routine and replay

- Full-hand saves retain version 1 and accept optional `soloStyle` and `replayCheckpoint` fields. New games have distinct identities. Old saves remain readable.
- Quick challenge progress has a separate versioned key, `mahjong-room:quick-challenges:v1`. It stores the current step and successful completion. Wrong answers can be retried; a refresh resumes the last saved step. Storage failure never prevents play.
- Today's practice reads existing daily results, table-reading attempts and weekly stars. Charleston completion uses `mahjong-room:charleston-complete:v1:YYYY-MM-DD`. Dates use UTC; the home routine refreshes on focus, cross-tab storage changes and every 30 seconds.
- Completed solo hands offer an isolated replay of the last manual discard checkpoint. Replay copies the state and uses a separate game identity, including separate pinned-hand preferences. It cannot overwrite the completed game or add XP. Reloading returns to the original saved game.
- Full-hand completion records existing skill progress and XP once per game identity. There is no new currency, paywall or streak penalty.

These additions require no backend migration or external analytics service. New quick-play/routine progress and replay checkpoints remain on the device.

## Validation and release gates

Automated coverage includes physical-deck validity, stable daily recipes, challenge retry/resume/storage failure, legacy sessions, winning versus practice bot policy, the final-group practice regression, isolated replay copies, UTC routine rollover, public-information boundaries and presentation timer cleanup/deduplication.

Commands:

```sh
npm test -- --maxWorkers=2
npm run typecheck
npm run lint
npm run build
npm run simulate-games -- --count 100
npm run simulate-games -- --count 100 --practice
```

The simulation command exits unsuccessfully if any game is invalid, stalls or fails to complete. Run the test suite separately from builds and simulations to avoid UI timeout contention.

Before deployment, inspect 360/390px portrait, 375 × 667, landscape and large-text/reduced-motion layouts. Exercise quick play, resume, card selection, safe rearrangement, a full Charleston, preferences, results and replay. Repeat key interactions on physical iOS Safari and Android Chrome, and check screen-reader navigation. Chromium device emulation does not replace those checks.

The planned beginner/existing-player pilot is still required to evaluate perceived fun and spontaneous replay. Record baseline and prototype observations; do not describe usability targets or retention improvements as measured results before that pilot.

Push tested source to the canonical GitHub repository before publishing the matching build to the existing Sites project. Preserve the Site identity/audience and verify deployed navigation and save compatibility. No production deployment or live-account journey is implied by local tests.
