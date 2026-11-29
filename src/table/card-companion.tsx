'use client';

import { useMemo, useState, type RefObject } from 'react';
import { getCardProvider, type CardId } from '../game/cards';
import { organizeRack } from '../game/rack-order';
import { arrangeHand, cardTileKey } from '../game/training-card';
import { createWall, tileLabel } from '../game/tiles';
import type { Exposure, HandCandidate, HandDefinition, Tile } from '../game/types';
import { ReferenceHands, initialCardFilters } from './reference-hands';
import { TrainingHands } from './training-hands';
import { Dialog, DialogTitle, DialogDescription, DialogClose } from '../ui/dialog';
import { Menu } from '../ui/menu';
import { OrganizeRackButton } from './organize-rack-button';
import { TileFace } from './tile-face';
import { useFollowedHand } from '../coach/use-followed-hand';

const samples = new Map(createWall().map(tile => [cardTileKey(tile), tile]));
const handMaps = {
  'training-card': new Map(getCardProvider('training-card').getHands().map(hand => [hand.id, hand])),
  'photo-2025': new Map(getCardProvider('photo-2025').getHands().map(hand => [hand.id, hand])),
};

function keyLabel(key: string) {
  const sample = samples.get(key);
  return sample ? tileLabel(sample) : key;
}

function HandComparison({ hand, rack, exposures, final = false, highlightedGroupIds = [] }: { highlightedGroupIds?: string[]; hand: HandDefinition; rack: Tile[]; exposures: Exposure[]; final?: boolean }) {
  const tiles = [...rack, ...exposures.flatMap(exposure => exposure.tiles)];
  const layout = arrangeHand(tiles, exposures, hand);
  const valid = layout.viable && layout.matchingTileIds.length === 14 && tiles.length === 14;
  const missing = layout.groups.flatMap(group => {
    const count = group.slots.filter(tile => !tile).length;
    return count ? [`${count} ${keyLabel(group.required.tileKey)}`] : [];
  });
  return <div className={`hand-comparison ${valid ? 'hand-valid' : ''}`}>
    <div className="hand-comparison-status" role="status"><strong>{valid ? `✓ Valid hand${hand.value ? ` · ${hand.value} points` : ''}` : !layout.viable ? 'Exposed sets conflict with this hand' : `${layout.matchingTileIds.length} of 14 tiles matched`}</strong><span>{hand.exposure === 'concealed' ? 'Concealed' : 'Exposed'} · Singles & pairs stay natural</span></div>
    <div className="hand-alignment" aria-label="Card pattern above, your tiles below">{layout.groups.map(group => <div className={`alignment-group ${group.exposed ? 'alignment-exposed' : ''} ${highlightedGroupIds.includes(group.required.id) ? 'coach-pattern-focus' : ''}`} key={group.required.id}>
      <div className="alignment-pattern" aria-label={`${group.required.count} ${keyLabel(group.required.tileKey)}, ${group.required.kind}`}>
        {group.slots.map((_, index) => <span className="comparison-tile pattern-tile" key={index}><TileFace tile={samples.get(group.required.tileKey)!} compact /></span>)}
      </div>
      <div className="alignment-actual">{group.slots.map((tile, index) => <span className={`comparison-tile ${tile ? 'matched-tile' : 'missing-tile'}`} key={index} title={tile ? `${tileLabel(tile)}${group.exposed ? ' · Exposed' : ''}${tile.type.kind === 'joker' ? ` · stands for ${keyLabel(group.required.tileKey)}` : ''}` : `Missing ${keyLabel(group.required.tileKey)}`} aria-label={tile ? `${tileLabel(tile)}${tile.type.kind === 'joker' ? `, stands for ${keyLabel(group.required.tileKey)}` : ''}${group.exposed ? ', exposed' : ''}` : `Missing ${keyLabel(group.required.tileKey)}`}>
        {tile ? <TileFace tile={tile} compact /> : <span aria-hidden="true">·</span>}
      </span>)}</div>
      <small>{group.exposed ? 'Exposed' : group.required.kind}{group.required.jokerAllowed ? ' · ★' : ''}</small>
    </div>)}</div>
    {layout.extras.length ? <details className="alignment-extras" open={final}><summary>{layout.extras.length} {final ? 'unmatched tiles' : 'tiles outside this pattern'}</summary><small>{final ? 'Unmatched tiles' : 'Outside this pattern'}</small><div>{layout.extras.map(tile => <span className="comparison-tile" title={tileLabel(tile)} key={tile.id}><TileFace tile={tile} compact /></span>)}</div></details> : null}
    {!layout.viable ? <p className="alignment-explanation">{hand.exposure === 'concealed' && exposures.length ? 'This hand must stay concealed; it cannot include exposed sets.' : 'An exposed set has a different tile, size, or group type from this pattern. Choose another hand.'}</p> : missing.length ? <p className="alignment-explanation">Missing: {missing.join(' · ')}.{layout.extras.some(tile => tile.type.kind === 'joker') ? ' Unmatched Jokers cannot fill singles or pairs.' : ''}</p> : !valid ? <p className="alignment-explanation">A complete hand has exactly 14 tiles. Remove the unmatched tiles to fit this pattern.</p> : null}
    <p className="alignment-key">Top: card pattern · Bottom: your tiles · Outline: missing · ★: Jokers allowed</p>
  </div>;
}

export function CardCompanion({ cardId = 'training-card', rack, exposures, storageKey, onArrange, open, onOpenChange, candidates: supplied, highlightedGroupIds = [], blockedHandIds = [], compact = false, cardButtonRef, drawer }: { drawer?: { className: string; suggestedHandId?: string; cardDescription: string; planDescription: string }; cardButtonRef?: RefObject<HTMLButtonElement | null>; compact?: boolean; blockedHandIds?: string[]; highlightedGroupIds?: string[]; cardId?: CardId; rack: Tile[]; exposures: Exposure[]; storageKey: string; onArrange: (ids: string[]) => void; open: boolean; onOpenChange: (open: boolean) => void; candidates?: HandCandidate[] }) {
  const [overview, setOverview] = useState(false);
  const [cardFilters, setCardFilters] = useState(initialCardFilters);
  const candidates = useMemo(() => supplied ?? getCardProvider(cardId).analyzeCandidates([...rack, ...exposures.flatMap(exposure => exposure.tiles)], exposures), [supplied, cardId, rack, exposures]);
  const [followedId, follow] = useFollowedHand(storageKey, cardId);
  const activeId = followedId ?? drawer?.suggestedHandId;
  const hand = activeId ? handMaps[cardId].get(activeId) : undefined;
  const closest = candidates.filter(candidate => candidate.viable && !blockedHandIds.includes(candidate.handId)).slice(0, 3);
  const pick = (handId: string) => { follow(handId); onOpenChange(false); };
  const arrange = () => {
    if (!hand) return;
    onArrange(organizeRack(rack, exposures, hand));
    if (compact) setOverview(false);
  };
  const followedLayout = hand ? arrangeHand([...rack, ...exposures.flatMap(exposure => exposure.tiles)], exposures, hand) : undefined;
  const suggestions = closest.length ? <div className="companion-suggestions" aria-label="Closest hands"><span>{blockedHandIds.length ? 'Closest available hands' : 'Closest hands'}</span>{closest.map(candidate => <button aria-pressed={followedId === candidate.handId} key={candidate.handId} onClick={() => pick(candidate.handId)}><span className="companion-choice-label">{candidate.name}<small className="companion-hand-kind">{handMaps[cardId].get(candidate.handId)?.exposure === 'concealed' ? 'Concealed · C' : 'Exposed allowed · X'}</small></span><b>{candidate.matchingTileIds.length}/14</b></button>)}</div> : <p>No available hand fits the current exposed sets and public natural tiles.</p>;
  const companion = <>
    <div className="companion-heading"><div><p className="kicker">{hand ? (followedId ? 'Following this hand' : 'Suggested hand') : 'Find your direction'}</p><h3>{hand?.name ?? 'Your rack, meet your card.'}</h3></div>{hand ? <div className="companion-actions"><OrganizeRackButton onClick={arrange} label="Arrange rack by this hand" /><Menu label="Options" items={[{ label: 'Update suit / number fit', onClick: () => { const fit = candidates.find(candidate => candidate.name === hand.name); if (fit) follow(fit.handId); } }, { label: 'Unpin', onClick: () => follow(null) }]} note="Singles and pairs stay natural. ★ means Jokers allowed." /></div> : null}<button className="companion-browse" aria-expanded={open} onClick={() => onOpenChange(!open)}>{open ? 'Close card' : hand ? 'Change hand' : 'Browse card'} ↗</button></div>
    {hand ? <div className="companion-hand-rules" role="group" aria-label="Followed hand exposure requirement"><strong className={`companion-exposure-badge ${hand.exposure === 'concealed' ? 'companion-concealed' : ''}`}>{hand.exposure === 'concealed' ? 'Concealed · C' : 'Exposed allowed · X'}</strong><p>{hand.exposure === 'concealed' ? 'Keep this hand concealed. You may claim only the final tile for Mahjong.' : 'You may expose sets of three or more. Singles and pairs must stay natural.'}</p></div> : null}
    {hand ? <><div className="companion-pattern" aria-label="Followed card pattern">{hand.groups.map(group => <div className={highlightedGroupIds.includes(group.id) ? 'coach-pattern-focus' : undefined} key={group.id} aria-label={`${group.count} ${keyLabel(group.tileKey)}, ${group.kind}`}>{Array.from({ length: group.count }, (_, index) => <span className="comparison-tile pattern-tile" key={index}><TileFace tile={samples.get(group.tileKey)!} compact /></span>)}</div>)}</div><details className="companion-fit"><summary>{followedLayout?.matchingTileIds.length}/14 tiles fit · Check fit</summary><HandComparison highlightedGroupIds={highlightedGroupIds} hand={hand} rack={rack} exposures={exposures} /></details></> : <p className="companion-intro">Pin a pattern to see what fits and what is missing. Your rack stays yours to arrange.</p>}
    {suggestions}
  </>;
  return <section className={compact ? 'card-companion-compact' : 'card-companion'} aria-label="Your card companion">
    {compact ? <button className="table-help-button" onClick={() => setOverview(true)} aria-haspopup="dialog"><span aria-hidden="true">▤</span><span><strong>Your hand</strong>{' '}<small>{hand?.name ?? 'Find a pattern to follow'}</small></span><span aria-hidden="true">↗</span></button> : companion}
    <Dialog open={open || overview} onOpenChange={next => { if (!next) { setOverview(false); onOpenChange(false); } }} className={drawer ? `companion-drawer ${drawer.className}` : 'companion-drawer'} finalFocus={open && !overview ? cardButtonRef : undefined} label={open ? 'Choose a hand to follow' : 'Your hand plan'}>
      {open ? <>
      <header><div><p className="kicker">Choose your direction</p><DialogTitle>{cardId === 'photo-2025' ? 'Your 2025 Card' : 'Training Card'}</DialogTitle><DialogDescription>{drawer?.cardDescription ?? 'Tap a hand to pin its closest suit and number arrangement.'}</DialogDescription><div className="companion-card-legend"><span><b>C</b> Concealed</span><span><b>X</b> Exposed</span><span><b>★</b> Jokers allowed</span></div></div><DialogClose aria-label="Close card browser">×</DialogClose></header>
      {cardId === 'photo-2025' ? <ReferenceHands candidates={candidates} onFollow={pick} filters={cardFilters} onFiltersChange={setCardFilters} /> : <TrainingHands candidates={candidates} onFollow={pick} />}
      </> : <><header><div><p className="kicker">One pattern at a time</p><DialogTitle>Your hand plan</DialogTitle><DialogDescription>{drawer?.planDescription ?? 'Compare your rack, or choose a direction from the card.'}</DialogDescription></div><DialogClose aria-label="Close hand plan">×</DialogClose></header><div className="card-companion">{companion}</div></>}
    </Dialog>
  </section>;
}

export function HandCheck({ cardId = 'training-card', rack, exposures, storageKey }: { cardId?: CardId; rack: Tile[]; exposures: Exposure[]; storageKey: string }) {
  const [preferred] = useFollowedHand(storageKey, cardId);
  const analysis = useMemo(() => {
    const provider = getCardProvider(cardId);
    const tiles = [...rack, ...exposures.flatMap(exposure => exposure.tiles)];
    return { validation: provider.validateMahjong(tiles, exposures), candidates: provider.analyzeCandidates(tiles, exposures) };
  }, [cardId, rack, exposures]);
  const [inspected, setInspected] = useState<string | null>(null);
  const handId = inspected ?? analysis.validation.handId ?? (preferred && handMaps[cardId].has(preferred) ? preferred : analysis.candidates.find(candidate => candidate.viable)?.handId);
  const hand = handId ? handMaps[cardId].get(handId) : undefined;
  return <section className="final-hand-check" aria-label="Final hand check"><div className="final-check-heading"><p className="kicker">Automatically arranged · Hand check</p><h3>{hand?.name ?? 'No compatible hand'}</h3><p>{analysis.validation.valid ? 'This rack matches a legal hand on the selected card.' : preferred === handId ? 'Your followed pattern, compared with the final tiles.' : 'Closest pattern, compared with the final tiles.'}</p></div>{hand ? <HandComparison hand={hand} rack={rack} exposures={exposures} final /> : <><p>The exposed sets do not fit any hand on this card.</p><div className="hand-alignment">{[{ id: 'rack', label: 'Concealed tiles', tiles: rack }, ...exposures.map(exposure => ({ id: exposure.id, label: `Exposed ${exposure.kind}`, tiles: exposure.tiles }))].map(group => <div className="alignment-group" key={group.id}><small>{group.label}</small><div className="alignment-actual">{group.tiles.map(tile => <span className="comparison-tile" title={tileLabel(tile)} key={tile.id}><TileFace tile={tile} compact /></span>)}</div></div>)}</div></>}
    {!analysis.validation.valid ? <div className="companion-suggestions"><span>Compare another hand</span>{analysis.candidates.filter(candidate => candidate.viable).slice(0, 3).map(candidate => <button key={candidate.handId} aria-pressed={handId === candidate.handId} onClick={() => setInspected(candidate.handId)}><span className="companion-choice-label">{candidate.name}<small className="companion-hand-kind">{handMaps[cardId].get(candidate.handId)?.exposure === 'concealed' ? 'Concealed · C' : 'Exposed allowed · X'}</small></span><b>{candidate.matchingTileIds.length}/14</b></button>)}</div> : null}
  </section>;
}
