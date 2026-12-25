/* eslint-disable @next/next/no-html-link-for-pages -- Native anchors support Sites navigation. */
'use client';

import { PointerActivationConstraints } from '@dnd-kit/dom';
import { DragDropProvider, PointerSensor } from '@dnd-kit/react';
import { isSortable } from '@dnd-kit/react/sortable';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useAccessibility } from '../../../src/accessibility/provider';
import { useFollowedHand } from '../../../src/coach/use-followed-hand';
import { reviewCharlestonPasses, type CharlestonExchange } from '../../../src/game/charleston-review';
import { explainCharlestonReceipt, previewCharlestonPass } from '../../../src/game/charleston-feedback';
import { challengeOpening, challengeProgress, passChallengeTiles } from '../../../src/game/charleston-challenge';
import { getCardProvider } from '../../../src/game/cards';
import { charlestonShuffleCardId, charlestonShuffleDirections, dealCharlestonShuffle, exchangeCharlestonTiles } from '../../../src/game/charleston-shuffle';
import { organizeRack } from '../../../src/game/rack-order';
import { SortableRackItem } from '../../../src/game/sortable-rack-item';
import { moveTileId, normalizeTileOrder, reorderTileIds, tileLabel } from '../../../src/game/tiles';
import { arrangeHand } from '../../../src/game/training-card';
import type { Exposure, HandDefinition, Tile } from '../../../src/game/types';
import { passDirection } from '../../../src/table/charleston-motion';
import { CardCompanion } from '../../../src/table/card-companion';
import { OrganizeRackButton } from '../../../src/table/organize-rack-button';
import { ViewCardButton } from '../../../src/table/rack-turn-tools';
import { TileFace } from '../../../src/table/tile-face';
import { CardTargetPattern } from '../../../src/table/training-card-line';
import { charlestonCompleteKey } from '../../../src/persistence/practice-routine';
import { puzzleDate } from '../../../src/game/puzzle-catalog';
import { Button } from '../../../src/ui/button';
import { ChallengeGoal } from './challenge-goal';
import { CharlestonPassReview } from './charleston-pass-review';

const openingSeed = 2026;
const totalPasses = charlestonShuffleDirections.length;
const card = getCardProvider(charlestonShuffleCardId);
const hands = new Map(card.getHands().map(hand => [hand.id, hand]));
const noExposures: Exposure[] = [];
const noTiles: Tile[] = [];
const passArrows = { right: '→', across: '↑', left: '←' } as const;

function targetFit(rack: Tile[], hand: HandDefinition) {
  return arrangeHand(rack, noExposures, hand).matchingTileIds.length;
}

function startRound(practice: boolean, seed: number) {
  const game = practice ? dealCharlestonShuffle(seed) : null;
  return { game, rack: game?.players[0].rack ?? challengeOpening(), seed };
}

export function CharlestonShuffle({ practice }: { practice: boolean }) {
  const { ready } = useAccessibility();
  const [round, setRound] = useState(() => startRound(practice, openingSeed));
  const [openingRack, setOpeningRack] = useState(() => round.rack);
  const [checkpointHand, setCheckpointHand] = useState<string | null>(null);
  const [rackOrder, setRackOrder] = useState(() => organizeRack(openingRack, noExposures));
  const [selected, setSelected] = useState<string[]>([]);
  const [exchanges, setExchanges] = useState<CharlestonExchange[]>([]);
  const [stage, setStage] = useState<'select' | 'reveal' | 'review'>('select');
  const [error, setError] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cardButtonRef = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const suppressTileClick = useRef(false);
  const storageKey = practice ? `charleston-shuffle:${round.seed}` : 'charleston-shuffle:stay-or-switch';
  const [followedId, follow] = useFollowedHand(storageKey, charlestonShuffleCardId);
  const review = stage === 'review';
  useEffect(() => {
    if (!review) return;
    try { localStorage.setItem(charlestonCompleteKey(puzzleDate()), '1'); } catch { /* Optional device progress. */ }
  }, [review]);
  const revealing = stage === 'reveal';
  const receipt = revealing ? exchanges.at(-1) : undefined;
  const received = receipt?.received ?? noTiles;
  const pass = exchanges.length;
  const activeStep = revealing ? pass - 1 : pass;
  const direction = passDirection(activeStep);
  const rack = round.rack;
  const progress = useMemo(() => practice ? [] : challengeProgress(rack), [practice, rack]);
  const reached = progress.some(choice => choice.reached);
  const openingCandidates = useMemo(() => card.analyzeCandidates(openingRack), [openingRack]);
  const openingBest = openingCandidates[0];
  const ranked = useMemo(() => rack === openingRack ? openingCandidates : card.analyzeCandidates(rack), [rack, openingRack, openingCandidates]);
  const followed = followedId ? hands.get(followedId) : undefined;
  const target = followed ?? progress[0]?.hand ?? hands.get(openingBest.handId)!;
  const targetMatches = new Set(practice ? [] : arrangeHand(rack, noExposures, target).matchingTileIds);
  const fit = targetFit(rack, target);
  const preview = selected.length ? previewCharlestonPass(rack, selected, target) : null;
  const keptFit = preview?.keptFit ?? null;
  const receiptPlans = progress.length ? progress.map(choice => ({ label: choice.label, hand: choice.hand })) : [{ label: target.name, hand: target }];
  const receiptFeedback = receipt ? receiptPlans.map(plan => ({
    ...explainCharlestonReceipt(rack, receipt, plan.hand), label: plan.label, hand: plan.hand,
  })).sort((a, b) => b.newGroups.length - a.newGroups.length || (b.after - b.before) - (a.after - a.before)
    || Number(b.hand.id === target.id) - Number(a.hand.id === target.id))[0] : undefined;
  const tilesById = new Map(rack.map(tile => [tile.id, tile]));
  const orderedRack = normalizeTileOrder(rackOrder, rack).map(id => tilesById.get(id)!);
  const receivedOrder = new Map(received.map((tile, index) => [tile.id, index]));
  const openingFit = openingBest.matchingTileIds.length;
  const finalFit = ranked[0].matchingTileIds.length;
  const improvement = finalFit - openingFit;
  const passReview = useMemo(() => review
    ? reviewCharlestonPasses(openingRack, exchanges, card.getHands(), finalFit)
    : null, [review, openingRack, exchanges, finalFit]);
  const firstExchange = exchanges[0];
  const turningPoint = !practice && review && firstExchange
    ? passChallengeTiles(openingRack, 0, firstExchange.sent.map(tile => tile.id))
    : null;
  const reviewedPlan = review ? progress.find(choice => choice.reached) ?? [...progress].sort((a, b) => b.fit - a.fit || b.groups - a.groups)[0] : undefined;
  const acrossSent = review && turningPoint ? new Set(exchanges[1].sent.map(tile => tile.id)) : null;
  const acrossFit = turningPoint && reviewedPlan ? targetFit(turningPoint.rack, reviewedPlan.hand) : 0;
  const acrossLoss = turningPoint && acrossSent && reviewedPlan
    ? acrossFit - targetFit(turningPoint.rack.filter(tile => !acrossSent.has(tile.id)), reviewedPlan.hand)
    : 0;
  const heading = review ? (practice ? 'Your strongest hands' : reached ? 'Challenge complete' : 'Another way to play it') : revealing ? 'Three tiles received' : `Pass ${charlestonShuffleDirections[pass].toLowerCase()}`;

  useEffect(() => {
    if (moveFocus.current) {
      headingRef.current?.focus();
      moveFocus.current = false;
    }
  }, [heading, round.seed]);

  function selectTile(id: string) {
    if (suppressTileClick.current) return;
    if (tilesById.get(id)?.type.kind === 'joker') {
      setNotice('You can move Jokers around your rack. They stay with you during the Charleston.');
      return;
    }
    setSelected(current => current.includes(id) ? current.filter(tileId => tileId !== id) : current.length < 3 ? [...current, id] : current);
  }

  function arrangeRack(hand?: HandDefinition) {
    setRackOrder(organizeRack(orderedRack, noExposures, hand));
    setNotice(hand ? `Rack arranged by ${hand.name}. Unmatched tiles are at the end.` : 'Rack organized by suit and number.');
  }

  function autoSetHand() {
    const suggested = [...progress].sort((a, b) => b.fit - a.fit || b.groups - a.groups)[0];
    const best = suggested?.hand ?? hands.get(ranked[0].handId)!;
    follow(best.id);
    arrangeRack(best);
  }

  function passTiles() {
    const practiceExchange = round.game ? exchangeCharlestonTiles(round.game, selected) : null;
    const challengeExchange = practice ? null : passChallengeTiles(rack, pass, selected);
    const received = practiceExchange?.received ?? challengeExchange?.received;
    const nextRack = practiceExchange?.game.players[0].rack ?? challengeExchange?.rack;
    if (!received || !nextRack) {
      setError(true);
      return;
    }
    if (pass === 0) setCheckpointHand(followedId);
    moveFocus.current = true;
    setRound({ ...round, game: practiceExchange?.game ?? null, rack: nextRack });
    setRackOrder(current => normalizeTileOrder(current, nextRack));
    setExchanges(current => [...current, { sent: selected.map(id => tilesById.get(id)!), received }]);
    setStage('reveal');
    setSelected([]);
    setNotice('');
    setError(false);
  }

  function continueAfterPass() {
    moveFocus.current = true;
    setStage(pass === totalPasses ? 'review' : 'select');
  }

  function reset(seed: number) {
    moveFocus.current = true;
    follow(null);
    const next = startRound(practice, seed);
    setRound(next);
    setOpeningRack(next.rack);
    setRackOrder(organizeRack(next.rack, noExposures));
    setSelected([]);
    setExchanges([]);
    setStage('select');
    setNotice('');
    setError(false);
  }

  function replayTurningPoint() {
    if (!turningPoint) return;
    moveFocus.current = true;
    follow(checkpointHand);
    setRound({ ...round, rack: turningPoint.rack });
    setRackOrder(organizeRack(turningPoint.rack, noExposures));
    setExchanges([firstExchange]);
    setSelected([]);
    setStage('select');
    setNotice('');
    setError(false);
  }

  const allCardResults = review && <ol className="shuffle-hand-list" aria-label="Best-fitting 2025 Card hands">
    {ranked.slice(0, 3).map(candidate => {
      const hand = hands.get(candidate.handId)!;
      const count = candidate.matchingTileIds.length;
      return <li key={hand.id}>
        <div><h3>{hand.name}</h3><p>{hand.description}</p></div>
        <strong aria-label={`${count} of 14 tiles fit`}>{count}<span> / 14</span></strong>
      </li>;
    })}
  </ol>;
  const passAnalysis = passReview && <CharlestonPassReview result={passReview} actualFit={finalFit} rack={rack} exchanges={exchanges} />;

  return <div className="shuffle-game">
    {review && <a className="practice-next" href="/daily">Next: Choose a daily discard →</a>}
    <ol className="shuffle-steps" aria-label="Charleston pass progress">
      {charlestonShuffleDirections.map((direction, index) => <li key={direction} aria-current={index === activeStep ? 'step' : undefined}
        data-complete={index < pass ? true : undefined}>
        <span aria-hidden="true">{index < pass ? '✓' : index + 1}</span>{direction}
        {index < pass && <span className="shuffle-sr-only"> completed</span>}
      </li>)}
    </ol>
    <section className="shuffle-board" aria-labelledby="shuffle-stage"
      data-direction={direction} data-revealing={revealing || undefined} data-review={review || undefined}>
      <div className="shuffle-board-heading">
        {review && !practice && <span className="shuffle-result-seal" data-reached={reached || undefined}
          aria-hidden="true">{reached ? '✦' : '↺'}</span>}

        <h2 id="shuffle-stage" ref={headingRef} tabIndex={-1} aria-describedby="shuffle-instruction">{heading}</h2>
        <p id="shuffle-instruction" aria-live={!review && !revealing ? 'polite' : undefined} data-cost={!practice && preview && preview.lostFit > 0 || undefined}>{review ? (practice ? `Best 2025 Card fit went from ${openingFit} to ${finalFit} of 14 tiles.`
          : 'Replay the across pass to try a different plan with the same incoming tiles.') : revealing
          ? `You received ${received.map(tileLabel).join(', ')}.`
          : practice ? 'Pick three to pass. Jokers stay in your rack.'
            : preview ? preview.lostGroups
              ? `This breaks ${preview.lostGroups === 1 ? 'a group' : `${preview.lostGroups} groups`} · keeps ${preview.keptFit}/14`
              : preview.lostFit ? `Keeps ${preview.keptFit}/14 · ${preview.lostFit} matching ${preview.lostFit === 1 ? 'tile goes' : 'tiles go'}`
                : `Keeps all ${preview.keptFit} matching tiles`
              : pass === 1 ? 'Pick the line you want to protect.' : 'Tap a hand, then pass three tiles you can spare.'}</p>
      </div>
      {review && practice && <div className="shuffle-score" data-improved={improvement > 0 || undefined}>
        <div className="shuffle-score-heading"><strong>{improvement > 0 ? 'Stronger rack' : 'Best fit'}</strong>
          <span>{improvement > 0 ? `+${improvement} ${improvement === 1 ? 'tile' : 'tiles'}` : `${finalFit}/14`}</span>
        </div>
        <div className="shuffle-score-track" aria-hidden="true" style={{ '--fit': finalFit / 14 } as CSSProperties}><i /></div>
        {improvement > 0 && <div className="shuffle-score-sparks" aria-hidden="true"><span>✦</span><span>✧</span><span>✦</span></div>}
      </div>}
      {!practice && <ChallengeGoal progress={progress} targetId={target.id} onPick={follow}
        review={review} disabled={!ready || dragging} acrossNote={reviewedPlan && acrossFit > 0
          ? acrossLoss
            ? `You sent away ${acrossLoss} matching ${acrossLoss === 1 ? 'tile' : 'tiles'} for ${reviewedPlan.line} on the across pass. Try protecting that line on replay.`
            : `Your across pass kept all ${acrossFit} matching tiles for ${reviewedPlan.line} before the new tiles came in.`
          : undefined} />}
      {practice && passAnalysis}
      {practice && <div className="shuffle-target">
        <div className="shuffle-target-top">
          <div className="shuffle-target-name"><span>2025 Card · {followed ? 'Following' : 'Suggested hand'}</span><h3>{target.name}</h3></div>
          {!review && <Button variant="outline" onClick={autoSetHand} disabled={!ready || dragging}>Auto set hand</Button>}
        </div>
        <CardTargetPattern hand={target} showSuits />
        <p className="shuffle-target-fit" role="status">{review
          ? `Target fit · Start ${targetFit(openingRack, target)}/14 · Finish ${fit}/14`
          : `${fit}/14 tiles fit${keptFit === null ? '' : ` · ${keptFit}/14 kept if passed`}`}</p>
      </div>}
      {review ? practice ? allCardResults : <details className="shuffle-detailed-review">
        <summary>Full 2025 Card review</summary>
        {passAnalysis}
        {allCardResults}
      </details> : <>
        <div className="shuffle-exchange">
          <p className="shuffle-tray-label"><span aria-hidden="true">{revealing && direction === 'across' ? '↓' : passArrows[direction]}</span>
            {revealing ? 'Incoming tiles' : 'Pass tray'}
          </p>
          <div className="shuffle-tray" data-full={selected.length === 3 || undefined} role="group" aria-label={revealing ? 'Received tiles' : 'Tiles selected to pass'}>
            {Array.from({ length: 3 }, (_, index) => {
              const tile = revealing ? received[index] : tilesById.get(selected[index]);
              if (!tile) return <span key={index} className="shuffle-tray-slot" aria-hidden="true" />;
              if (revealing) return <span key={tile.id} className="shuffle-tile shuffle-received" aria-label={tileLabel(tile)} role="img"><TileFace tile={tile} /></span>;
              return <button key={tile.id} type="button" className="shuffle-tile shuffle-loaded" aria-label={`Remove ${tileLabel(tile)} from pass`} onClick={() => selectTile(tile.id)}><TileFace tile={tile} /></button>;
            })}
            {receipt && <div className="shuffle-outgoing" aria-hidden="true">
              {receipt.sent.map(tile => <span className="shuffle-tile" key={tile.id}><TileFace tile={tile} /></span>)}
            </div>}
          </div>
        </div>
        {receiptFeedback && <div className="shuffle-coach-feedback" role="status" data-positive={receiptFeedback.newGroups.length > 0 || undefined}>
          <strong>{receiptFeedback.newGroups.length
            ? `${receiptFeedback.newGroups.length} ${receiptFeedback.newGroups.length === 1 ? 'group' : 'groups'} complete`
            : 'Pass recap'} · {receiptFeedback.label}</strong>
          <span>{receiptFeedback.newGroups.length
            ? `You made a ${receiptFeedback.newGroups.join(' and a ')}.`
            : receiptFeedback.gained
              ? `${receiptFeedback.gained} incoming ${receiptFeedback.gained === 1 ? 'tile fits' : 'tiles fit'} this line.`
              : 'This line gained no matches from the incoming tiles.'} Fit went from {receiptFeedback.before}/14 to {receiptFeedback.after}/14.</span>
          {!practice && receiptFeedback.hand.id !== target.id && receiptFeedback.after > receiptFeedback.before &&
            <Button variant="ghost" onClick={() => follow(receiptFeedback.hand.id)}>Follow {receiptFeedback.label}</Button>}
        </div>}
        <div className="shuffle-rack-heading">
          <div><h3>Your rack</h3>{!revealing && <span role="status">{ready ? `${selected.length} of 3 selected` : 'Dealing your rack…'}</span>}</div>
          <div className="rack-icon-actions shuffle-rack-tools">
            <ViewCardButton buttonRef={cardButtonRef} open={cardOpen} onClick={() => setCardOpen(true)} />
            <OrganizeRackButton disabled={!ready || dragging} label={followed ? `Organize rack by ${followed.name}` : undefined} onClick={() => arrangeRack(followed)} />
            <CardCompanion compact key={storageKey} cardId={charlestonShuffleCardId} rack={orderedRack} exposures={noExposures}
              drawer={{ className: 'charleston-dialog', suggestedHandId: target.id,
                cardDescription: practice ? 'Pick a line to follow. The number beside it shows how many tiles fit your rack.'
                  : 'The count shows tiles that fit. Pick a line to mark them on your rack.',
                planDescription: 'Open Check fit to see the pattern, your matching tiles, and what is still missing.' }}
              storageKey={storageKey} candidates={ranked} open={cardOpen} cardButtonRef={cardButtonRef} onOpenChange={setCardOpen}
              onArrange={ids => { setRackOrder(ids); setNotice('Rack arranged by your followed hand. Unmatched tiles are at the end.'); }} />
          </div>
        </div>
        <DragDropProvider
          sensors={defaults => [
            ...defaults.filter(sensor => sensor !== PointerSensor),
            PointerSensor.configure({
              activationConstraints(event) {
                return event.pointerType === 'touch'
                  ? [new PointerActivationConstraints.Delay({ value: 200, tolerance: { x: 8, y: 8 } })]
                  : [new PointerActivationConstraints.Distance({ value: 5 })];
              },
            }),
          ]}
          onDragStart={() => { suppressTileClick.current = true; setDragging(true); }}
          onDragEnd={event => {
            const source = event.operation.source;
            if (!event.canceled && source && isSortable(source) && source.index !== source.initialIndex) {
              setRackOrder(current => {
                const order = normalizeTileOrder(current, rack);
                return reorderTileIds(order, String(source.id), order[source.index]);
              });
              setNotice('Rack order updated.');
            }
            setDragging(false);
            window.setTimeout(() => { suppressTileClick.current = false; }, 0);
          }}
        >
          <div className="shuffle-rack" role="group" aria-label={revealing ? 'Updated rack' : 'Choose tiles from your rack'} aria-describedby={revealing ? undefined : 'shuffle-reorder-hint'}>
            {orderedRack.map((tile, index) => {
              if (revealing) {
                const arrival = receivedOrder.get(tile.id);
                return <span key={tile.id} role="img" className="shuffle-tile" data-new={arrival !== undefined || undefined}
                  style={arrival === undefined ? undefined : { '--tile-delay': `${arrival * 50}ms` } as CSSProperties}
                  aria-label={tileLabel(tile)} data-target-match={targetMatches.has(tile.id) || undefined}><TileFace tile={tile} /></span>;
              }
              return <SortableRackItem key={tile.id} id={tile.id} index={index} className="shuffle-tile-slot" disabled={!ready}>
                {({ handleRef }) => <button ref={handleRef} data-drag-handle type="button" className="shuffle-tile" aria-pressed={selected.includes(tile.id)}
                  aria-label={tileLabel(tile)} aria-describedby={targetMatches.has(tile.id) ? 'shuffle-matches-plan' : undefined}
                  data-target-match={targetMatches.has(tile.id) || undefined} disabled={!ready} aria-disabled={tile.type.kind === 'joker' || undefined}
                  onClick={() => selectTile(tile.id)}
                  onKeyDown={event => {
                    if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                    event.preventDefault();
                    setRackOrder(current => moveTileId(normalizeTileOrder(current, rack), tile.id, event.key === 'ArrowLeft' ? -1 : 1));
                    setNotice('Rack order updated.');
                  }}><TileFace tile={tile} /></button>}
              </SortableRackItem>;
            })}
          </div>
        </DragDropProvider>
        {!practice && <span className="shuffle-sr-only" id="shuffle-matches-plan">Fits your plan</span>}
        {!revealing && <p className="shuffle-reorder-hint" id="shuffle-reorder-hint">{practice ? 'Hold and drag to rearrange · Alt + arrow keys' : 'Gold dots mark tiles that fit your plan. Drag or use Alt + arrow keys to reorder.'}</p>}
      {!practice && !review && <div className="shuffle-pattern-tools">
        <details suppressHydrationWarning>
          <summary>2025 Card pattern</summary>
          <p>{target.name}</p>
          <CardTargetPattern hand={target} showSuits />
        </details>
        <Button variant="outline" onClick={autoSetHand} disabled={!ready || dragging}>Auto set hand</Button>
      </div>}
        <span className="shuffle-sr-only" role="status">{notice}</span>
      </>}
      {error && <p className="shuffle-error" role="alert">The pass didn’t go through. Try again.</p>}
      <div className="shuffle-actions" data-ready={selected.length === 3 && !dragging || undefined}>
        {review ? practice ? <>
          <Button variant="secondary" onClick={() => reset((round.seed + 1 + Math.floor(Math.random() * 0xffffff)) >>> 0)}>New deal</Button>
          <Button variant="ghost" onClick={() => reset(round.seed)}>Replay this deal</Button>
        </> : <>
          <Button variant="secondary" onClick={replayTurningPoint}>Retry the across pass</Button>
          <Button variant="ghost" onClick={() => reset(openingSeed)}>Restart challenge</Button>
        </> : revealing
          ? <Button variant="secondary" onClick={continueAfterPass}>{pass === totalPasses ? (practice ? 'See my hands' : 'See my result') : 'Continue'}</Button>
          : <Button variant="secondary" onClick={passTiles} disabled={selected.length !== 3 || dragging}>Pass {charlestonShuffleDirections[pass].toLowerCase()} · 3 tiles</Button>}
      </div>
    </section>
  </div>;
}
