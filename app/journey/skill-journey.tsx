/* eslint-disable @next/next/no-html-link-for-pages -- Native anchors support Sites navigation. */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { gradeMission, journeyMissions, missionFit, missionFrame, type JourneyMissionId, type MissionAnswers, type MissionFeedback } from '../../src/game/skill-journey';
import { JOURNEY_PROGRESS_KEY, recordJourneyAnswer, replayJourneyMission } from '../../src/persistence/skill-journey-progress';
import { useJourneyProgress } from '../../src/persistence/use-journey-progress';
import { normalizeTileOrder, tileLabel } from '../../src/game/tiles';
import type { Tile } from '../../src/game/types';
import { Button, buttonVariants } from '../../src/ui/button';
import { TileFace } from '../../src/table/tile-face';
import { TrainingCardLine, CardTargetPattern } from '../../src/table/training-card-line';
import { ExposedTileGroup } from '../../src/table/exposed-tile-group';
import { DiscardChallengeRack } from '../../src/table/discard-challenge-rack';
import { PuzzleSolveBurst } from '../daily/solve-burst';
import { useAccessibility } from '../../src/accessibility/provider';
import { playTileSound } from '../../src/table/tile-sound';

const emptyAnswers: MissionAnswers = [];
function TilePacket({ tiles, label }: { tiles: Tile[]; label: string }) {
  return <div className="journey-packet" role="group" aria-label={label}>{tiles.map(tile => <span className="journey-small-tile" key={tile.id} title={tileLabel(tile)} aria-label={tileLabel(tile)}><TileFace tile={tile} /></span>)}</div>;
}

export function SkillJourney() {
  const { progress, ready, storageAvailable, save } = useJourneyProgress();
  const { preferences } = useAccessibility();
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [feedback, setFeedback] = useState<MissionFeedback | null>(null);
  const [notice, setNotice] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const result = useRef<HTMLElement>(null);
  const focusHeading = useRef(false);
  useEffect(() => {
    const changedElsewhere = (event: StorageEvent) => {
      if (event.key !== JOURNEY_PROGRESS_KEY && event.key !== null) return;
      setPlaying(false); setFeedback(null); setSelected([]); setOrder([]); setNotice('');
    };
    window.addEventListener('storage', changedElsewhere);
    return () => window.removeEventListener('storage', changedElsewhere);
  }, []);
  const missionId = progress.activeMission;
  const mission = journeyMissions.find(mission => mission.id === missionId)!;
  const answers = progress.runs[missionId] ?? emptyAnswers;
  const step = Math.min(answers.length - Number(Boolean(feedback?.correct)), 1);
  const frame = useMemo(() => missionFrame(missionId, answers.slice(0, Math.max(0, step))), [missionId, answers, step]);
  const runComplete = answers.length === 2;
  const allComplete = progress.completed.length === journeyMissions.length;
  const resumeMissionId = answers.length === 1 ? missionId : undefined;
  const nextMission = journeyMissions.find(mission => !progress.completed.includes(mission.id));
  const rack = frame.game.players[0].rack;
  const orderedIds = normalizeTileOrder(order, rack);
  useEffect(() => {
    if (focusHeading.current) { heading.current?.focus(); focusHeading.current = false; }
  }, [missionId, step, playing]);
  useEffect(() => { if (feedback) result.current?.focus({ preventScroll: true }); }, [feedback]);

  const openMission = (id: JourneyMissionId, replay = false) => {
    save(replay ? replayJourneyMission(progress, id) : { ...progress, activeMission: id });
    setPlaying(true); setSelected([]); setOrder([]); setFeedback(null); setNotice(''); focusHeading.current = true;
  };
  const choose = (id: string) => {
    setNotice('');
    if (missionId === 'pairs' && step === 0 && rack.find(tile => tile.id === id)?.type.kind === 'joker') {
      setNotice('Jokers stay with you during the Charleston. Pick three natural tiles.'); return;
    }
    setSelected(current => current.includes(id) ? current.filter(item => item !== id) : frame.selectCount === 1 ? [id]
      : current.length < frame.selectCount ? [...current, id] : current);
  };
  const submit = () => {
    if (!ready || feedback || dragging || runComplete || selected.length !== frame.selectCount) return;
    const checked = gradeMission(missionId, answers, selected);
    setFeedback(checked);
    if (checked.correct) {
      save(recordJourneyAnswer(progress, missionId, selected));
      playTileSound('win', preferences.sound === 'on');
    }
  };
  const continueStep = () => { heading.current?.focus(); setFeedback(null); setSelected([]); setNotice(''); focusHeading.current = true; };

  return <main className={`daily-page journey-page ${playing ? 'journey-playing' : ''}`}>
    <header className="daily-top"><a className="brand" href="/">The Mahjong Room</a><a href="/mini-games">Mini-games</a></header>
    <div className="journey-layout">
      <header className="journey-heading"><p className="kicker">{playing ? `Mission ${journeyMissions.indexOf(mission) + 1} of 5 · ${mission.skill}` : 'Your Mahjong journey · Original Training Card'}</p>
        <h1 ref={heading} tabIndex={-1}>{playing ? mission.title : allComplete ? 'Five skills. A more confident seat.' : 'Build your Mahjong instincts.'}</h1>
        {!playing && <p>Five short missions. Real choices, room to retry, and a little more confidence for the full table.</p>}
        <div className="journey-progress"><span>{progress.completed.length} of 5 missions practiced</span><span className="journey-progress-dots" aria-hidden="true">{journeyMissions.map(item => <i key={item.id} data-complete={progress.completed.includes(item.id) || undefined} />)}</span></div>
      </header>

      {!playing ? <>
        {!allComplete ? <Button className="journey-start" disabled={!ready} onClick={() => openMission(resumeMissionId ?? nextMission?.id ?? missionId)}>{progress.completed.length || answers.length ? 'Continue your journey' : 'Start your journey'} →</Button>
          : <div className="journey-complete-actions"><a className={buttonVariants()} href="/?setup=1">Take a seat at the full table →</a><p>Choose Practice for an untimed hand with a coach. Your journey progress stays on this device.</p></div>}
        <ol className="journey-map" aria-label="Five skill missions">{journeyMissions.map((item, index) => {
          const completed = progress.completed.includes(item.id);
          const inProgress = (progress.runs[item.id]?.length ?? 0) === 1;
          return <li key={item.id} data-complete={completed || undefined}><span className="journey-mission-mark" aria-hidden="true">{completed ? '✓' : item.mark}</span><div><small>Mission {index + 1} · {item.skill}</small><h2>{item.title}</h2><p>{item.description}</p><Button variant="outline" disabled={!ready} onClick={() => openMission(item.id, completed)}>{completed ? 'Practice again' : inProgress ? 'Continue mission' : 'Play mission'}<span className="journey-sr-only">: {item.title}</span></Button></div></li>;
        })}</ol>
      </> : <>
        <div className="journey-toolbar"><Button variant="ghost" onClick={() => { setPlaying(false); setFeedback(null); focusHeading.current = true; }}>← All missions</Button><span>{runComplete ? 'Mission practiced' : `Decision ${step + 1} of 2`}</span></div>

        {runComplete ? <section className="journey-result journey-finished" ref={result} tabIndex={-1} aria-label="Mission complete">
          {feedback?.correct && <PuzzleSolveBurst />}
          <span className="journey-result-mark" aria-hidden="true">✦</span><p className="kicker">{mission.skill} · Practiced</p><h2>{feedback?.title ?? 'A useful skill for your next hand.'}</h2>
          <p>{feedback?.body ?? gradeMission(missionId, answers.slice(0, 1), answers[1]).body}</p>
          <div className="quick-actions">{nextMission ? <Button onClick={() => openMission(nextMission.id)}>Next mission: {nextMission.title} →</Button> : <a className={buttonVariants()} href="/?setup=1">Play a full hand →</a>}<Button variant="outline" onClick={() => openMission(missionId, true)}>Try a different approach</Button><Button variant="ghost" onClick={() => { setPlaying(false); setFeedback(null); focusHeading.current = true; }}>See your journey</Button></div>
        </section> : <>
          <section className="journey-instruction" aria-label="Current decision"><h2>{frame.prompt}</h2><p>{frame.hint}</p></section>
          {frame.receipt && <section className="journey-receipt" aria-label="What changed"><h3>{frame.receipt.title}</h3><div>{frame.receipt.sent && <div><small>You sent</small><TilePacket tiles={frame.receipt.sent} label="Tiles you sent" /></div>}{frame.receipt.received && <div><small>You received</small><TilePacket tiles={frame.receipt.received} label="Tiles you received" /></div>}</div></section>}
          {frame.game.players.some(player => player.exposures.length) && <section className="journey-public" aria-label="Public table clues"><h3>On the table</h3>{frame.game.players.filter(player => player.exposures.length).map(player => <div key={player.id}><strong>{player.name} exposed</strong><div className="journey-exposures">{player.exposures.map(set => <ExposedTileGroup key={set.id} tiles={set.tiles} compact={false} label={`${player.name}’s exposed ${set.kind}`} />)}</div></div>)}
            {frame.publicPattern && <div className="journey-public-pattern"><strong>One possible Training Card line · {frame.publicPattern.name}</strong><TrainingCardLine hand={frame.publicPattern} /></div>}
            {frame.game.discards.length > 0 && <div><strong>Public discards</strong><TilePacket tiles={frame.game.discards} label="Public discards" /></div>}
          </section>}
          <section className="daily-table journey-board" aria-label="Mission rack">
            {frame.target && <div className="daily-target"><span>Your target · {missionFit(frame.game, frame.target).matchingTileIds.length}/14 tiles fit</span><h3>{frame.target.name}</h3><TrainingCardLine hand={frame.target} /></div>}
            {frame.kind === 'tiles' && !frame.allowedTileIds ? <DiscardChallengeRack key={`${missionId}:${step}`} rack={rack} order={orderedIds} selected={null} selectedIds={selected} disabled={!ready || Boolean(feedback)} label={frame.selectCount === 3 ? 'Choose three tiles to pass' : frame.action === 'Exchange for the Joker' ? 'Choose a natural tile to exchange' : 'Choose a tile to discard'} onSelect={choose} onReorder={setOrder} onDragging={setDragging} />
              : <div className="journey-static-rack" role="group" aria-label="Your rack">{orderedIds.map(id => { const tile = rack.find(tile => tile.id === id)!; return <span className="journey-static-tile" key={id} aria-label={tileLabel(tile)}><TileFace tile={tile} /></span>; })}</div>}
            {notice && <p className="journey-notice" role="status">{notice}</p>}
          </section>
          {frame.choices.length > 0 && <div className="journey-choices" role="group" aria-label={frame.kind === 'plan' ? 'Choose your hand plan' : 'Choose your conclusion'}>{frame.choices.map(choice => <article key={choice.id} data-selected={selected.includes(choice.id) || undefined}>
            {choice.hand && <><h3>{choice.hand.name}</h3><small>{missionFit(frame.game, choice.hand).matchingTileIds.length} of 14 tiles fit · {choice.hand.exposure === 'concealed' ? 'Concealed' : 'Exposures allowed'}</small><CardTargetPattern hand={choice.hand} /></>}
            <Button variant="outline" disabled={!ready || Boolean(feedback)} aria-pressed={selected.includes(choice.id)} onClick={() => choose(choice.id)}>{choice.label}</Button>
          </article>)}</div>}
          {frame.allowedTileIds && <div className="journey-discard-choices" role="group" aria-label="Compare two discards">{frame.allowedTileIds.map(id => { const tile = rack.find(tile => tile.id === id)!; return <Button variant="outline" disabled={!ready || Boolean(feedback)} key={id} aria-pressed={selected.includes(id)} onClick={() => choose(id)}><span className="journey-small-tile" aria-hidden="true"><TileFace tile={tile} /></span>{tileLabel(tile)}</Button>; })}</div>}
          {!feedback ? <div className="journey-commit"><p aria-live="polite">{selected.length ? frame.kind === 'tiles' ? `${selected.length} of ${frame.selectCount} selected` : 'Direction selected. Confirm when you’re ready.' : 'Take your time. Choose, then confirm.'}</p><Button disabled={!ready || dragging || selected.length !== frame.selectCount} onClick={submit}>{frame.action}</Button></div>
            : <section className="journey-result" ref={result} tabIndex={-1} aria-label="Decision feedback" aria-live="polite"><p className="kicker">{feedback.correct ? 'Good decision' : 'Room to try again'}</p><h2>{feedback.title}</h2><p>{feedback.body}</p><Button onClick={continueStep}>{feedback.correct ? 'See what happens next →' : 'Try again'}</Button></section>}
        </>}
      </>}
      <p className="journey-footnote">Prepared scenarios · Original Training Card · No timer · No account{!storageAvailable ? ' · This browser cannot save progress; you can keep playing here.' : ' · Saved on this device'}<br />Your full-hand save, quick challenges and daily results stay separate.</p>
    </div>
  </main>;
}
