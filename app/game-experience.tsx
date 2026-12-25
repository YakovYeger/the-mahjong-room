'use client';
import { Welcome } from '../src/home/welcome';
import { HandGoal } from '../src/table/hand-goal';
import { PublicTurnFeedback } from '../src/table/public-turn-feedback';
import { playTileSound, unlockTileSound } from '../src/table/tile-sound';
import { decisionReplay, newSoloGameId } from '../src/game/solo-replay';
import { useAccessibility } from '../src/accessibility/provider';
import { Menu } from '../src/ui/menu';
import { buttonVariants, Button } from '../src/ui/button';
import { getCardProvider, type CardId } from '../src/game/cards';
import { JokerSwapPrompt, ViewCardButton, type JokerSwapOption } from '../src/table/rack-turn-tools';
import { CardCompanion, HandCheck } from '../src/table/card-companion';


import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { DragDropProvider, PointerSensor } from '@dnd-kit/react';
import { PointerActivationConstraints } from '@dnd-kit/dom';
import { isSortable } from '@dnd-kit/react/sortable';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { getCoachVisibleContext } from '../src/coach/analyze';
import { useCoach } from '../src/coach/use-coach';
import { useTurnCue } from '../src/table/turn-cue';
import { WinningHandReveal } from '../src/table/winning-hand-reveal';
import { passDirection, useCharlestonArrival } from '../src/table/charleston-motion';
import { CelebrationLayer, useCelebration } from '../src/table/celebration';
import { captureJokerExchange, MoveFeedback, useMoveFeedback } from '../src/table/move-feedback';
import { OrganizeRackButton } from '../src/table/organize-rack-button';
import { TableHelp } from '../src/table/table-help';
import { coachHighlightLabel, coachHighlightMark } from '../src/coach/highlights';
import { generateGameReview } from '../src/coach/review';
import { loadGuestProgress, saveGuestProgress } from '../src/persistence/guest-progress';
import { loadGuestGameSession, saveGuestGameSession } from '../src/persistence/guest-session';
import { advancePlayingBots, runBotAction, type SoloPlayStyle } from '../src/game/bots';
import { applyGameAction, createGame, getLegalJokerExchangeOptions, totalPlayerTiles } from '../src/game/engine';
import { moveTileId, normalizeTileOrder, tileLabel } from '../src/game/tiles';
import { organizeRack } from '../src/game/rack-order';
import { SortableRackItem } from '../src/game/sortable-rack-item';
import { analyzeDiscardDeadHand, cardTileKey, getLegalCallOptions } from '../src/game/training-card';
import type { GameState, Player } from '../src/game/types';

import { TileFace } from '../src/table/tile-face';
import { TableSurface, DiscardPool, TablePrompt, RackPanel, TableHeader } from '../src/table/table-surface';


const charlestonDirections = ['Right', 'Across', 'Left', 'Left', 'Across', 'Right'];

function allTiles(player: Player) {
  return [...player.rack, ...player.exposures.flatMap((exposure) => exposure.tiles)];
}

function advanceCharlestonBots(state: GameState): GameState {
  let next = state;
  let guard = 0;
  while (next.phase === 'charleston' && !next.charlestonAwaitingDecision && next.players[next.charlestonRound % 4].type === 'bot' && guard < 16) {
    const before = next.stateVersion;
    next = runBotAction(next, next.players[next.charlestonRound % 4].id);
    if (next.stateVersion === before) break;
    guard += 1;
  }
  return next;
}

function completeWithCoach(state: GameState, style: SoloPlayStyle): GameState {
  let next = state;
  let guard = 0;
  while (next.phase === 'playing' && guard < 1200) {
    guard += 1;
    if (next.callWindow) {
      const responder = next.players.find((player) => player.id !== next.callWindow!.discardedByPlayerId && !next.callWindow!.responses[player.id]);
      if (!responder) break;
      if (responder.type === 'bot') next = runBotAction(next, responder.id, style);
      else {
        const winning = getCardProvider(next.cardId).validateMahjong([...allTiles(responder), next.callWindow.discard], responder.exposures).valid;
        const option = getLegalCallOptions(responder.rack, responder.exposures, next.callWindow.discard, getCardProvider(next.cardId).getHands())[0];
        const result = winning
          ? applyGameAction(next, responder.id, { type: 'DECLARE_MAHJONG', useDiscard: true })
          : option
            ? applyGameAction(next, responder.id, { type: 'CALL_TILE', rackTileIds: option.rackTileIds })
            : applyGameAction(next, responder.id, { type: 'PASS_ON_DISCARD' });
        if (!result.ok) break;
        next = result.state;
      }
      continue;
    }
    const active = next.players[next.turnIndex];
    if (active.type === 'bot') {
      next = runBotAction(next, active.id, style);
      continue;
    }
    if (totalPlayerTiles(active) === 13) {
      const draw = applyGameAction(next, active.id, { type: 'DRAW_TILE' });
      if (!draw.ok) break;
      next = draw.state;
      if (next.phase === 'completed') break;
    }
    const updated = next.players[next.turnIndex];
    if (getCardProvider(next.cardId).validateMahjong(allTiles(updated), updated.exposures).valid) {
      const mahjong = applyGameAction(next, updated.id, { type: 'DECLARE_MAHJONG' });
      if (mahjong.ok) next = mahjong.state;
      continue;
    }
    const best = getCardProvider(next.cardId).analyzeCandidates(allTiles(updated), updated.exposures)[0];
    const nonJokers = updated.rack.filter((tile) => tile.type.kind !== 'joker');
    const discardId = nonJokers.find((tile) => !best.matchingTileIds.includes(tile.id))?.id ?? nonJokers[0]?.id ?? updated.rack[0].id;
    const discard = applyGameAction(next, updated.id, { type: 'DISCARD_TILE', tileId: discardId });
    if (!discard.ok) break;
    next = discard.state;
  }
  return next;
}

function charlestonLabel(game: GameState) {
  if (game.charlestonAwaitingDecision) return 'First Charleston complete';
  if (game.charlestonCourtesy) return 'Courtesy pass · Across';
  const set = game.charlestonPassIndex < 3 ? 'First Charleston' : 'Second Charleston';
  return `${set} · ${charlestonDirections[game.charlestonPassIndex]} · ${(game.charlestonPassIndex % 3) + 1} of 3`;
}

const dealTargets = [
  { x: -104, y: 112, rotate: 0, dx: 28, dy: 0 },
  { x: -170, y: -80, rotate: 90, dx: 0, dy: 28 },
  { x: -104, y: -145, rotate: 180, dx: 28, dy: 0 },
  { x: 170, y: -80, rotate: -90, dx: 0, dy: 28 },
];

function DealingScreen({ gameNumber, resuming }: { gameNumber: number; resuming: boolean }) {
  return (
    <MotionConfig>
      <main className="dealing-screen" role="status" aria-live="polite" aria-label={`${resuming ? 'Restoring' : 'Dealing'} game ${gameNumber}`}>
        <header><span className="brand">The Mahjong Room</span><span>Game {gameNumber}</span></header>
        <section className="deal-stage" aria-hidden="true">
          <motion.div className="wall-stack" animate={{ scale: [1, 1.035, 1] }} transition={{ duration: .8, repeat: 2 }}>
            {Array.from({ length: 8 }, (_, index) => <i key={index} style={{ transform: `translate(${index * 3}px, ${index * -2}px)` }} />)}
          </motion.div>
          <div className="deal-orbit">
            {Array.from({ length: 20 }, (_, index) => {
              const target = dealTargets[index % dealTargets.length];
              const slot = Math.floor(index / dealTargets.length);
              return <motion.span className="deal-tile" key={index} initial={{ x: 0, y: 0, rotate: 0, scale: .72, opacity: 0 }} animate={{ x: target.x + target.dx * slot, y: target.y + target.dy * slot, rotate: target.rotate, scale: 1, opacity: 1 }} transition={{ delay: .12 + index * .065, duration: .52, ease: [0.22, 1, 0.36, 1] }}><i /></motion.span>;
            })}
          </div>
        </section>
        <div className="deal-copy">
          <p className="kicker">{resuming ? 'Returning to your seat' : 'The table is almost ready'}</p>
          <h1>{resuming ? 'Restoring your game…' : 'Dealing the opening racks…'}</h1>
          <p>Setting the wall, seats, and opening hands.</p>
          <span className="deal-progress"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 2.15, ease: 'easeInOut' }} /></span>
        </div>
      </main>
    </MotionConfig>
  );
}

export function TableReveal({ game, waiting = false }: { game: GameState; waiting?: boolean }) {
  return (
    <section className="table-reveal" aria-labelledby="table-reveal-title">
      <header><div><p className="kicker">Everyone turns their rack</p><h2 id="table-reveal-title">{game.winnerId ? 'The table at Mahjong' : 'The final hands'}</h2></div><p>Compare each direction and see how close every player was.</p></header>
      <div className="reveal-grid">{game.players.map((player) => {
        const tiles = allTiles(player);
        const winner = player.id === game.winnerId;
        return <article className={winner ? 'winner' : ''} key={player.id}>
          <div className="reveal-player"><div><strong>{player.name}</strong><small>{player.seat} seat · {tiles.length} tiles</small></div>{winner ? <b>Mahjong</b> : null}</div>
          {winner ? <WinningHandReveal rack={player.rack} exposures={player.exposures} cardId={game.cardId} waiting={waiting} /> : null}
          {winner ? <details className="winning-reveal-details"><summary>See card comparison</summary><HandCheck cardId={game.cardId} rack={player.rack} exposures={player.exposures} storageKey={`${game.id}:${player.id}`} /></details> : <HandCheck cardId={game.cardId} rack={player.rack} exposures={player.exposures} storageKey={`${game.id}:${player.id}`} />}
        </article>;
      })}</div>
    </section>
  );
}

export function GameExperience({ puzzleGame, puzzleRackOrder = [], puzzleReturnHref = '/daily', puzzleLabel = 'Daily Puzzle', onExit }: { puzzleGame?: GameState; puzzleRackOrder?: string[]; puzzleReturnHref?: string; puzzleLabel?: string; onExit?: () => void } = {}) {
  const { openSettings, reducedMotion, preferences, update } = useAccessibility();
  const moveFeedback = useMoveFeedback();
  const [soloStyle, setSoloStyle] = useState<SoloPlayStyle>('practice');
  const [replayCheckpoint, setReplayCheckpoint] = useState<GameState | undefined>();
  const [replaying, setReplaying] = useState(false);
  const recordedCompletion = useRef<string | null>(null);
  const [started, setStarted] = useState(Boolean(puzzleGame));
  const [dealing, setDealing] = useState(false);
  const [game, setGame] = useState(() => puzzleGame ?? createGame(2026));
  const [selected, setSelected] = useState<string[]>([]);
  const [blindCount, setBlindCount] = useState(0);
  const [hintLevel, setHintLevel] = useState(0);
  const [notice, setNotice] = useState('');
  const [review, setReview] = useState(puzzleGame?.phase === 'completed');
  const [manualTurns, setManualTurns] = useState(0);
  const [hintsRequested, setHintsRequested] = useState(0);
  const [cardOpen, setCardOpen] = useState(false);
  const cardButtonRef = useRef<HTMLButtonElement>(null);
  const [rackOrder, setRackOrder] = useState(() => normalizeTileOrder(puzzleRackOrder, game.players[0].rack));
  const [draggingTileId, setDraggingTileId] = useState<string | null>(null);
  const suppressTileClickRef = useRef(false);
  const [gameNumber, setGameNumber] = useState(1);
  const [sessionReady, setSessionReady] = useState(Boolean(puzzleGame));
  const [hasSavedSession, setHasSavedSession] = useState(false);
  const human = game.players[0];
  const arrival = useCharlestonArrival(sessionReady && started && !dealing ? { id: game.id, sequence: game.eventSequence, events: game.events, rack: human.rack } : null);
  const celebration = useCelebration(sessionReady && started && !dealing ? { id: game.id, sequence: game.eventSequence, events: game.events, viewerId: human.id, rack: human.rack, players: game.players } : null);
  const orderedRack = useMemo(() => {
    const order = normalizeTileOrder(rackOrder, human.rack);
    const byId = new Map(human.rack.map((tile) => [tile.id, tile]));
    return order.flatMap((id) => byId.get(id) ?? []);
  }, [human.rack, rackOrder]);
  const coachContext = useMemo(() => getCoachVisibleContext(game, 'human')!, [game]);
  const respondingToDiscard = game.phase === 'playing' && game.callWindow !== null
    && game.callWindow.discardedByPlayerId !== 'human' && !game.callWindow.responses.human;
  const needsDraw = game.phase === 'playing' && !game.callWindow && game.players[game.turnIndex].id === 'human' && totalPlayerTiles(human) === 13;
  const turnCue = useTurnCue(sessionReady && started && !dealing ? { id: game.id, turn: game.phase === 'playing' && !game.callWindow && game.players[game.turnIndex].id === human.id ? game.turnCount : null } : null);
  const canDiscard = game.phase === 'playing' && !game.callWindow && game.players[game.turnIndex].id === 'human' && totalPlayerTiles(human) === 14;
  const legalCalls = respondingToDiscard && game.callWindow ? getLegalCallOptions(human.rack, human.exposures, game.callWindow.discard, getCardProvider(game.cardId).getHands()) : [];
  const chosenCall = legalCalls.find((option) => option.rackTileIds.length === selected.length
    && selected.every((id) => {
      const tile = human.rack.find((item) => item.id === id);
      return tile && game.callWindow && (tile.type.kind === 'joker' || cardTileKey(tile) === cardTileKey(game.callWindow.discard));
    }));
  const discardMahjong = respondingToDiscard && game.callWindow
    ? getCardProvider(game.cardId).validateMahjong([...allTiles(human), game.callWindow.discard], human.exposures).valid
    : false;
  const selfMahjong = canDiscard ? getCardProvider(game.cardId).validateMahjong(allTiles(human), human.exposures).valid : false;
  const deadHand = useMemo(() => analyzeDiscardDeadHand(human.exposures, game.discards, getCardProvider(game.cardId).getHands()), [game.discards, human.exposures, game.cardId]);
  const blindAvailable = game.phase === 'charleston' && !game.charlestonCourtesy && [2, 5].includes(game.charlestonPassIndex);
  const expectedPassTiles = game.charlestonCourtesy ? undefined : 3 - blindCount;
  const jokerExchanges = getLegalJokerExchangeOptions(game, 'human');
  const coachDecision = game.phase === 'completed' ? 'completed' : game.phase === 'charleston'
    ? game.charlestonAwaitingDecision ? 'charleston-decision' : game.charlestonCourtesy ? 'courtesy-pass' : 'charleston-pass'
    : respondingToDiscard ? 'call' : needsDraw ? 'draw' : canDiscard ? 'discard' : 'wait';
  const coach = useCoach(coachContext, `${game.id}:${human.id}`, coachDecision, 3 - blindCount, selected);
  const followedHand = coach.followedId ? getCardProvider(game.cardId).getHands().find(hand => hand.id === coach.followedId) : undefined;
  const gameReview = useMemo(() => generateGameReview(game, 'human', { hintsRequested, manualTurns }), [game, hintsRequested, manualTurns]);
  const visibleDiscards = game.discards;

  useEffect(() => {
    if (puzzleGame) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      let saved: ReturnType<typeof loadGuestGameSession> = null;
      try { saved = loadGuestGameSession(localStorage); } catch { /* Storage is optional. */ }
      if (saved) {
        recordedCompletion.current = saved.game.phase === 'completed' ? saved.game.id : null;
        setGame(saved.game);
        setSoloStyle(saved.soloStyle ?? 'table');
        setReplayCheckpoint(saved.replayCheckpoint);
        setRackOrder(normalizeTileOrder(saved.rackOrder, saved.game.players[0].rack));
        setManualTurns(saved.manualTurns);
        setHintsRequested(saved.hintsRequested);
        setHintLevel(saved.hintLevel);
        setReview(saved.review);
        setGameNumber(saved.gameNumber);
        setHasSavedSession(true);
      } else {
        let progress: ReturnType<typeof loadGuestProgress> = null;
        try { progress = loadGuestProgress(localStorage); } catch { /* Storage is optional. */ }
        if (progress?.gamesCompleted) {
          const nextNumber = progress.gamesCompleted + 1;
          const next = createGame(2025 + nextNumber);
          setGame(next);
          setRackOrder(next.players[0].rack.map((tile) => tile.id));
          setGameNumber(nextNumber);
        }
      }
      setSessionReady(true);
    });
    return () => { cancelled = true; };
  }, [puzzleGame]);

  useEffect(() => {
    if (puzzleGame || !sessionReady || (!started && !hasSavedSession)) return;
    try {
      saveGuestGameSession(localStorage, {
        gameNumber,
        soloStyle,
        replayCheckpoint,
        game,
        rackOrder: normalizeTileOrder(rackOrder, game.players[0].rack),
        manualTurns,
        hintsRequested,
        hintLevel,
        review,
      });
    } catch {
      // A device-local checkpoint is helpful but never required for play.
    }
  }, [game, gameNumber, hasSavedSession, hintLevel, hintsRequested, manualTurns, rackOrder, review, sessionReady, started, puzzleGame, soloStyle, replayCheckpoint]);

  useEffect(() => {
    if (puzzleGame || !sessionReady || !started || game.phase !== 'completed' || recordedCompletion.current === game.id) return;
    recordedCompletion.current = game.id;
    try {
      const key = `mahjong-room:completed:v1:${game.id}`;
      if (localStorage.getItem(key)) return;
      const previous = loadGuestProgress(localStorage);
      const scores = new Map(previous?.skills.map(skill => [skill.name, skill.score]) ?? []);
      gameReview.skills.forEach(skill => scores.set(skill.name, Math.max(skill.score, scores.get(skill.name) ?? 0)));
      saveGuestProgress(localStorage, { gamesCompleted: (previous?.gamesCompleted ?? 0) + 1, assistanceLevel: gameReview.suggestedAssistanceLevel,
        skills: [...scores].map(([name, score]) => ({ name, score })), experiencePoints: (previous?.experiencePoints ?? 0) + 100 });
      localStorage.setItem(key, '1');
    } catch { /* Completion remains playable without storage. */ }
  }, [game, gameReview, puzzleGame, sessionReady, started]);

  useEffect(() => {
    if (!dealing) return;
    const timer = window.setTimeout(() => setDealing(false), reducedMotion ? 0 : 2300);
    return () => window.clearTimeout(timer);
  }, [dealing, reducedMotion]);

  const resetSelection = () => {
    setSelected([]);
    setBlindCount(0);
  };

  const toggleTile = (id: string) => {
    setNotice('');
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 5 ? [...current, id] : current);
  };

  const nudgeTile = (tileId: string, offset: -1 | 1) => {
    setRackOrder((current) => moveTileId(normalizeTileOrder(current, human.rack), tileId, offset));
    setNotice('Rack order updated.');
  };

  const passTiles = () => {
    const action = game.charlestonCourtesy
      ? { type: 'COURTESY_PASS' as const, tileIds: selected }
      : { type: 'PASS_TILES' as const, tileIds: selected, blindCount };
    const result = applyGameAction(game, 'human', action);
    if (!result.ok) return setNotice(result.violation.message);
    if (selected.length || blindCount) moveFeedback.celebrate('pass', human.rack.filter(tile => selected.includes(tile.id)), passDirection(game.charlestonPassIndex, game.charlestonCourtesy));
    const next = advanceCharlestonBots(result.state);
    setGame(next);
    resetSelection();
    setNotice(next.phase === 'playing' ? 'The Charleston is complete. East begins by discarding one tile.' : next.charlestonAwaitingDecision ? 'The three compulsory passes are complete. The second Charleston requires everyone to agree.' : 'Pass complete. Review your new tiles before choosing again.');
  };

  const chooseSecondCharleston = (continueCharleston: boolean) => {
    const result = applyGameAction(game, 'human', { type: 'CHOOSE_SECOND_CHARLESTON', continue: continueCharleston });
    if (!result.ok) return setNotice(result.violation.message);
    setGame(advanceCharlestonBots(result.state));
    resetSelection();
    setNotice(continueCharleston ? 'Everyone agreed. The second Charleston begins left.' : 'The table stopped. Choose an optional courtesy pass across.');
  };

  const drawTile = () => {
    const result = applyGameAction(game, 'human', { type: 'DRAW_TILE' });
    if (!result.ok) return setNotice(result.violation.message);
    setGame(result.state);
    resetSelection();
    if (result.state.phase === 'completed') {
      setReview(true);
      return;
    }
    moveFeedback.celebrate('draw');
    const drawn = result.state.players[0].rack.at(-1)!;
    setNotice(`You drew ${tileLabel(drawn)}. ${getCardProvider(game.cardId).validateMahjong(allTiles(result.state.players[0]), result.state.players[0].exposures).valid ? 'Your hand is complete—declare Mahjong.' : 'Notice whether it strengthens your leading hand.'}`);
  };

  const passOnDiscard = () => {
    const result = applyGameAction(game, 'human', { type: 'PASS_ON_DISCARD' });
    if (!result.ok) return setNotice(result.violation.message);
    const next = advancePlayingBots(result.state, soloStyle);
    setGame(next);
    resetSelection();
    if (next.phase === 'completed') setReview(true);
    else setNotice('You passed. Play continues around the table.');
  };

  const callDiscard = () => {
    if (!chosenCall) return;
    const result = applyGameAction(game, 'human', { type: 'CALL_TILE', rackTileIds: selected });
    if (!result.ok) return setNotice(result.violation.message);
    const next = advancePlayingBots(result.state, soloStyle);
    setGame(next);
    resetSelection();
    setNotice(next.players[next.turnIndex].id === 'human' && !next.callWindow ? `You exposed a ${chosenCall.kind}. Discard without drawing.` : 'Your claim was recorded while the table resolved the discard.');
  };

  const declareMahjong = (useDiscard = false) => {
    const result = applyGameAction(game, 'human', { type: 'DECLARE_MAHJONG', useDiscard });
    if (!result.ok) return setNotice(result.violation.message);
    const next = useDiscard ? advancePlayingBots(result.state, soloStyle) : result.state;
    setGame(next);
    resetSelection();
    if (next.phase === 'completed') setReview(true);
    else setNotice('Your Mahjong claim has priority while the table finishes responding.');
  };

  const exchangeJoker = (exchangeOption: JokerSwapOption) => {
    const action = {
      type: 'EXCHANGE_JOKER' as const, exposureOwnerId: exchangeOption.owner.id, exposureId: exchangeOption.exposure.id,
      rackTileId: exchangeOption.rackTile.id, jokerTileId: exchangeOption.joker.id,
    };
    const result = applyGameAction(game, 'human', action);
    if (!result.ok) return setNotice(result.violation.message);
    const receipt = captureJokerExchange(action, human.rack);
    setGame(result.state);
    resetSelection();
    moveFeedback.play(receipt);
    setNotice(`You replaced ${tileLabel(exchangeOption.rackTile)} in ${exchangeOption.owner.name}'s exposure and brought the Joker into your rack.`);
  };

  const discardTile = () => {
    if (selected.length !== 1) return;
    setReplayCheckpoint(game);
    const discarded = human.rack.find((tile) => tile.id === selected[0]);
    const result = applyGameAction(game, 'human', { type: 'DISCARD_TILE', tileId: selected[0] });
    if (!result.ok) return setNotice(result.violation.message);
    moveFeedback.celebrate('discard', discarded ? [discarded] : []);
    const next = advancePlayingBots(result.state, soloStyle);
    setGame(next);
    resetSelection();
    setManualTurns((turns) => turns + 1);
    if (next.phase === 'completed') setReview(true);
    else setNotice(`${discarded ? tileLabel(discarded) : 'Tile'} discarded. Every player gets a chance to respond.`);
  };

  const finishGame = () => {
    const completed = completeWithCoach(game, soloStyle);
    setGame(completed);
    if (completed.phase !== 'completed') return setNotice('The coach could not safely complete this game. Continue one turn and try again.');
    setReview(true);

  };

  const requestHint = () => {
    setHintLevel((level) => Math.min(2, level + 1));
    setHintsRequested((count) => count + 1);
  };

  const startNextGame = () => {
    const nextNumber = gameNumber + 1;
    const next = createGame({ seed: 2025 + nextNumber, cardId: game.cardId, id: newSoloGameId() });
    setReplayCheckpoint(undefined);
    setGame(next);
    setGameNumber(nextNumber);
    setRackOrder(next.players[0].rack.map((tile) => tile.id));
    setReview(false);
    resetSelection();
    setManualTurns(0);
    setHintsRequested(0);
    setHintLevel(0);
    setNotice('');
    setDealing(true);
  };

  const enterGame = () => {
    if (preferences.sound === 'on') unlockTileSound();
    setHasSavedSession(true);
    setStarted(true);
    if (!(review && game.phase === 'completed')) setDealing(true);
  };

  if (replaying && replayCheckpoint) return <GameExperience puzzleGame={decisionReplay(replayCheckpoint)} puzzleLabel="Decision replay" onExit={() => setReplaying(false)} />;

  if (!started) return <Welcome saved={hasSavedSession} completed={game.phase === 'completed'} gameNumber={gameNumber} ready={sessionReady} rack={human.rack} onResume={enterGame} onStart={(cardId: CardId, style: SoloPlayStyle) => {
    const nextNumber = hasSavedSession ? gameNumber + 1 : gameNumber;
    const next = createGame({ seed: 2025 + nextNumber, cardId, id: newSoloGameId() });
    setSoloStyle(style); setGame(next); setGameNumber(nextNumber); setRackOrder(next.players[0].rack.map(tile => tile.id));
    setReview(false); setReplayCheckpoint(undefined); resetSelection(); setManualTurns(0); setHintsRequested(0); setHintLevel(0); setNotice('');
    setHasSavedSession(true); setStarted(true); setDealing(true);
  }} />;

  if (dealing) return <DealingScreen gameNumber={gameNumber} resuming={hasSavedSession && (game.turnCount > 0 || game.charlestonRound > 0)} />;

  if (review) {
    return (
      <main className="review-page">
        <CelebrationLayer celebration={celebration} />
        <header><span className="brand">The Mahjong Room</span><span>Game review</span></header>
        <section className="review-hero"><p className="kicker">{puzzleGame ? `${puzzleLabel} complete` : `Game ${gameNumber} complete`}</p><h1>{game.winnerId === 'human' ? 'Mahjong—beautifully played.' : game.winnerId ? `${game.players.find((player) => player.id === game.winnerId)?.name} called Mahjong.` : 'The wall is complete.'}</h1><p>{gameReview.summary}</p></section>
        <div className="review-next-step"><p>{gameReview.cards[0]?.body ?? 'Every hand leaves you with a new pattern to recognize.'}</p>
          {!puzzleGame && <Button onClick={startNextGame}>Play another hand →</Button>}
          {!puzzleGame && replayCheckpoint && <Button variant="outline" onClick={() => setReplaying(true)}>Try that decision again</Button>}
          {!puzzleGame && <a className={buttonVariants({ variant: 'ghost' })} href="/play">Try a quick challenge</a>}
          {onExit && <Button onClick={onExit}>Back to your completed hand</Button>}
        </div>
        <TableReveal game={game} waiting={celebration?.kind === 'mahjong'} />
        <details className="review-details"><summary>Explore your game review</summary><section className="review-grid">
          {gameReview.cards.map((card) => <article key={card.id}><span className={`review-icon ${card.tone === 'strong' ? '' : 'coral'}`}>{card.tone === 'strong' ? '✓' : '↗'}</span><p className="kicker">{card.eyebrow}</p><h2>{card.title}</h2><p>{card.body}</p></article>)}
          <article className="skill-card"><p className="kicker">Skills practiced</p>{gameReview.skills.map(({ name, score }) => <div className="skill" key={name}><span>{name}</span><i><b style={{ width: `${score}%` }} /></i></div>)}</article>
        </section></details>
        <div className="review-actions">{puzzleGame ? onExit ? <Button onClick={onExit}>Back to your completed hand</Button> : <a className={buttonVariants()} href={puzzleReturnHref}>Back to {puzzleLabel}</a> : <><button onClick={startNextGame}>Play game {gameNumber + 1}</button><button className="secondary" onClick={() => setStarted(false)}>Back home</button></>}</div>
      </main>
    );
  }

  const stageTitle = game.phase === 'charleston' ? charlestonLabel(game) : `Turn ${game.turnCount + 1} · ${game.wall.length} in wall`;
  const actionTitle = game.phase === 'charleston'
    ? game.charlestonAwaitingDecision ? 'Continue passing?' : game.charlestonCourtesy ? 'Choose 0–3 tiles' : `Choose ${3 - blindCount} tiles to pass`
    : respondingToDiscard ? discardMahjong ? 'Call, Mahjong, or pass?' : 'Call or pass?' : needsDraw ? 'Draw a tile' : 'Choose a discard';

  return (
    <main className={`shell game-shell shared-table-page unified-game ${game.phase === 'charleston' ? 'is-charleston' : ''} ${cardOpen ? 'card-is-open' : ''}`}>
      <CelebrationLayer celebration={celebration} />
      <TableHeader brand={puzzleGame ? onExit ? <button className="brand brand-button" onClick={onExit}>Back to your hand</button> : <a className="brand" href={puzzleReturnHref}>{puzzleLabel}</a> : <button className="brand brand-button" onClick={() => setStarted(false)}>The Mahjong Room</button>} context={puzzleGame ? puzzleLabel : `${soloStyle === 'practice' ? 'Practice' : 'Table play'} · Game ${gameNumber}`}>
        <Menu label="Table" note={puzzleGame ? 'Puzzle practice' : 'Saved on this device'} items={[{ label: 'Browse card', onClick: () => setCardOpen(true) }, { label: 'Game preferences', onClick: openSettings }, { label: preferences.sound === 'on' ? 'Turn tile sounds off' : 'Turn tile sounds on', onClick: () => { if (preferences.sound === 'off') unlockTileSound(); update({ sound: preferences.sound === 'on' ? 'off' : 'on' }); } }, { label: 'Tutorial ↗', href: '/learn', newTab: true }, { label: 'Rules ↗', href: '/rules', newTab: true }, ...(!puzzleGame ? [{ label: 'Save progress', href: '/account' }] : []), ...(manualTurns >= 4 && canDiscard ? [{ label: 'Complete with coach', onClick: finishGame }] : []), puzzleGame ? onExit ? { label: 'Back to your completed hand', onClick: onExit } : { label: `Back to ${puzzleLabel}`, href: puzzleReturnHref } : { label: 'Leave table', onClick: () => setStarted(false) }]} />
      </TableHeader>
      {onExit && <p className="replay-notice">Practice a different discard. Your completed hand stays saved.</p>}
      <PublicTurnFeedback game={game} active={started && sessionReady && !dealing} />
      <section className="game-table" aria-label="Guided American Mahjong table">
        <TableSurface highlightedTileIds={coach.highlights.publicTileIds} players={game.players.map(({ rack, ...player }) => ({ ...player, rackCount: rack.length }))} viewerId={human.id} activePlayerIds={game.phase === 'charleston' || respondingToDiscard ? [human.id] : [game.players[game.turnIndex].id]} wallCount={game.wall.length} discardCount={visibleDiscards.length}>
          {game.phase === 'charleston' ? <div className="charleston-direction"><span aria-hidden="true">{game.charlestonCourtesy ? '↑' : { right: '→', left: '←', across: '↑' }[passDirection(game.charlestonPassIndex)]}</span><strong>{charlestonLabel(game)}</strong><small>Keep your plan. Pass the tiles you can spare.</small></div> : <DiscardPool highlightedTileIds={coach.highlights.publicTileIds} tiles={visibleDiscards} latestTileId={game.callWindow?.discard.id} />}
        </TableSurface>
        <RackPanel className="player-area play-workspace">
        <MoveFeedback feedback={moveFeedback.feedback} />
        <HandGoal blockedHandIds={coach.session?.plan.blockedHandIds} cardId={game.cardId} rack={human.rack} exposures={human.exposures} candidates={coachContext.candidates} followedId={coach.followedId} onFollow={coach.follow} onBrowse={() => setCardOpen(true)} />
        {turnCue !== null ? <span key={turnCue} className="rack-turn-ripple" aria-hidden="true" /> : null}
        {arrival ? <span className="charleston-receipt" role="status">✦ {arrival.tileIds.length} new {arrival.tileIds.length === 1 ? 'tile' : 'tiles'}</span> : null}
        <TablePrompt title={actionTitle} detail={respondingToDiscard && game.callWindow ? `${tileLabel(game.callWindow.discard)} is available. Select a legal set to call, or pass.` : notice || (game.phase === 'charleston' && !game.charlestonAwaitingDecision ? `${stageTitle} · Tap tiles, then pass. Jokers stay with you.` : needsDraw ? 'Take a tile from the wall to begin your turn.' : canDiscard ? 'Tap a tile, then choose Discard tile.' : stageTitle)} active={game.phase === 'charleston' || respondingToDiscard || needsDraw || canDiscard}>
          {game.phase === 'playing' && deadHand.dead ? <span className="table-dead-hand" title={deadHand.message}>Dead hand</span> : null}
        </TablePrompt>
          <JokerSwapPrompt options={jokerExchanges} viewerId="human" onSwap={exchangeJoker} />
          <div className="player-controls"><p><strong>Your rack</strong><span>{game.phase === 'charleston' ? game.charlestonCourtesy ? `${selected.length} selected · optional` : `${selected.length} of ${expectedPassTiles} selected${blindCount ? ` · ${blindCount} blind` : ''}` : respondingToDiscard ? `${selected.length} selected for a call` : needsDraw ? '13 tiles · ready to draw' : `${totalPlayerTiles(human)} tiles · ${selected.length} selected`}</span></p>
            <div className="rack-icon-actions"><ViewCardButton buttonRef={cardButtonRef} open={cardOpen} onClick={() => setCardOpen(true)} /><OrganizeRackButton label={followedHand ? `Organize rack by ${followedHand.name}` : 'Organize rack by suit and number'} onClick={() => { moveFeedback.celebrate('arrange'); setRackOrder(organizeRack(orderedRack, human.exposures, followedHand)); setNotice(followedHand ? `Rack organized by ${followedHand.name}. Unmatched tiles are at the end.` : 'Rack organized by suit and number.'); }} /></div>
            <div className="action-group">
              {game.phase === 'charleston' && game.charlestonAwaitingDecision ? <><button className="finish-button" onClick={() => chooseSecondCharleston(false)}>Stop and courtesy pass</button><button className="primary" onClick={() => chooseSecondCharleston(true)}>Play second Charleston</button></>
                : game.phase === 'charleston' ? <>{blindAvailable ? <details className="blind-pass-options"><summary>Blind pass options{blindCount ? ` · ${blindCount} blind` : ''}</summary><div className="blind-controls"><button className={blindCount === 0 ? 'active' : ''} onClick={() => { setBlindCount(0); setSelected([]); }}>No blind</button><button className={blindCount === 1 ? 'active' : ''} onClick={() => { setBlindCount(1); setSelected([]); }}>1 blind</button><button className={blindCount === 2 ? 'active' : ''} onClick={() => { setBlindCount(2); setSelected([]); }}>2 blind</button></div></details> : null}<button className="primary" disabled={!game.charlestonCourtesy && selected.length !== expectedPassTiles} onClick={passTiles}>{game.charlestonCourtesy ? `Courtesy pass ${selected.length || 'none'}` : 'Pass 3 tiles'}</button></>
                  : respondingToDiscard ? <><button className="finish-button" onClick={passOnDiscard}>Pass</button>{discardMahjong ? <button className="mahjong-button" onClick={() => declareMahjong(true)}>Mahjong</button> : null}<button className="primary" disabled={!chosenCall} onClick={callDiscard}>{chosenCall ? `Call ${chosenCall.kind}` : 'Select a legal set'}</button></>
                    : needsDraw ? <button className="primary" onClick={drawTile}>Draw tile</button>
                      : <>{selfMahjong ? <button className="mahjong-button" onClick={() => declareMahjong(false)}>Declare Mahjong</button> : null}<button className="primary" disabled={!canDiscard || selected.length !== 1} onClick={discardTile}>Discard tile</button></>}
            </div>
          </div>

          <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'} transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 38, mass: 0.7 }}>
            <DragDropProvider
              sensors={(defaults) => [
                ...defaults.filter((sensor) => sensor !== PointerSensor),
                PointerSensor.configure({
                  activationConstraints(event) {
                    return event.pointerType === 'touch'
                      ? [new PointerActivationConstraints.Delay({ value: 200, tolerance: { x: 8, y: 8 } })]
                      : [new PointerActivationConstraints.Distance({ value: 5 })];
                  },
                  preventActivation(event) {
                    return event.pointerType === 'touch'
                      && !(event.target instanceof Element && event.target.closest('[data-drag-handle]'));
                  },
                }),
              ]}
              onDragStart={(event) => {
                suppressTileClickRef.current = true;
                setDraggingTileId(event.operation.source ? String(event.operation.source.id) : null);
              }}
              onDragEnd={(event) => {
                const source = event.operation.source;
                if (!event.canceled && source && isSortable(source) && source.index !== source.initialIndex) {
                  const next = normalizeTileOrder(rackOrder, human.rack);
                  const [movingId] = next.splice(source.initialIndex, 1);
                  if (movingId) {
                    next.splice(Math.max(0, Math.min(source.index, next.length)), 0, movingId);
                    setRackOrder(next);
                    setNotice('Rack order updated. Tile order does not affect the rules.');
                  }
                }
                setDraggingTileId(null);
                window.setTimeout(() => { suppressTileClickRef.current = false; }, 0);
              }}
            >
            <div className="rack" aria-label="Your rack">
              <AnimatePresence>{draggingTileId ? <motion.div className="rack-drop-message" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}>Release in the open space between tiles</motion.div> : null}</AnimatePresence>
              {orderedRack.map((tile, index) => {
                const cannotPassJoker = game.phase === 'charleston' && tile.type.kind === 'joker';
                return <SortableRackItem id={tile.id} index={index} className="tile-slot" key={tile.id}>
                  {({ isDragging, handleRef }) => <>
                    <button ref={handleRef} data-drag-handle style={arrival?.tileIds.includes(tile.id) ? { '--arrival-delay': `${arrival.tileIds.indexOf(tile.id) * 100}ms` } as CSSProperties : undefined} className={`tile ${moveFeedback.feedback?.returningId === tile.id ? 'joker-return' : ''} ${arrival?.tileIds.includes(tile.id) ? `rack-incoming rack-incoming-${arrival.direction}` : ''} ${selected.includes(tile.id) ? 'selected' : ''} ${isDragging ? 'dragging' : ''} ${cannotPassJoker ? 'cannot-pass' : ''} ${coach.highlights.rack[tile.id] ? `coach-tile-${coach.highlights.rack[tile.id]}` : ''}`} aria-label={`${tileLabel(tile)}${coach.highlights.rack[tile.id] ? `, ${coachHighlightLabel(coach.highlights.rack[tile.id])}` : ''}${cannotPassJoker ? ', cannot be passed' : ''}. Hold and drag to reorder or use Alt and arrow keys.`} aria-pressed={selected.includes(tile.id)} aria-disabled={cannotPassJoker} onKeyDown={(event) => { if (event.altKey && event.key === 'ArrowLeft') { event.preventDefault(); nudgeTile(tile.id, -1); } if (event.altKey && event.key === 'ArrowRight') { event.preventDefault(); nudgeTile(tile.id, 1); } }} onClick={() => { if (suppressTileClickRef.current) return; if (cannotPassJoker) setNotice('Jokers may be rearranged, but they cannot be passed during the Charleston.'); else { if (preferences.sound === 'on') unlockTileSound(); playTileSound('select', preferences.sound === 'on'); toggleTile(tile.id); } }}><TileFace tile={tile} />{coach.highlights.rack[tile.id] ? <span className="coach-tile-mark" aria-hidden="true">{coachHighlightMark(coach.highlights.rack[tile.id])}</span> : null}</button>
                  </>}
                </SortableRackItem>;
              })}
            </div>
            </DragDropProvider>
          </MotionConfig>
            <small className="reorder-hint" id="rack-reorder-hint"><span aria-hidden="true">↔</span> Drag tiles to arrange · Alt + arrow keys</small>
        </RackPanel>
        <TableHelp coach={coach.session ? { session: coach.session, show: coach.show, onShowChange: coach.setShow, focusGroupId: coach.focusGroupId, onFocusGroup: coach.focusGroup, onFollow: coach.follow, onBrowse: () => setCardOpen(true), onHint: requestHint } : null}>
          <CardCompanion compact blockedHandIds={coach.session?.plan.blockedHandIds} highlightedGroupIds={coach.highlights.groupIds} key={game.id} cardId={game.cardId} rack={human.rack} exposures={human.exposures} storageKey={`${game.id}:${human.id}`} candidates={coachContext.candidates} open={cardOpen} cardButtonRef={cardButtonRef} onOpenChange={setCardOpen} onArrange={(ids) => { moveFeedback.celebrate('arrange'); setRackOrder(ids); setNotice('Rack arranged by your followed hand. Unmatched tiles are at the end.'); }} />
        </TableHelp>
      </section>
    </main>
  );
}
