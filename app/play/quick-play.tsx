/* eslint-disable @next/next/no-html-link-for-pages -- Native anchors support Sites navigation. */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { initialQuickProgress, parseQuickProgress, QUICK_PROGRESS_KEY, quickChallenge, type QuickProgress } from '../../src/game/quick-challenges';
import { scorePreparedDiscard } from '../../src/game/prepared-challenge';
import { normalizeTileOrder, tileLabel } from '../../src/game/tiles';
import { DiscardChallengeRack } from '../../src/table/discard-challenge-rack';
import { TrainingCardLine } from '../../src/table/training-card-line';
import { Button, buttonVariants } from '../../src/ui/button';
import { useAccessibility } from '../../src/accessibility/provider';
import { playTileSound } from '../../src/table/tile-sound';
import { PuzzleSolveBurst } from '../daily/solve-burst';

export function QuickPlay() {
  const { preferences } = useAccessibility();
  const [progress, setProgress] = useState<QuickProgress>({ ...initialQuickProgress });
  const [ready, setReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const result = useRef<HTMLElement>(null);
  const puzzle = useMemo(() => quickChallenge(progress.step), [progress.step]);
  const score = attempt ? scorePreparedDiscard(puzzle, attempt) : null;
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
    if (cancelled) return;
    try { setProgress(parseQuickProgress(localStorage.getItem(QUICK_PROGRESS_KEY))); } catch { setStorageAvailable(false); }
    setReady(true);
    });
    return () => { cancelled = true; };
  }, []);
  const persist = (next: QuickProgress) => {
    setProgress(next);
    try { localStorage.setItem(QUICK_PROGRESS_KEY, JSON.stringify(next)); } catch { setStorageAvailable(false); }
  };
  const submit = () => {
    if (!ready || !selected || dragging || attempt || progress.solved) return;
    setAttempt(selected);
    if (scorePreparedDiscard(puzzle, selected)?.correct) { playTileSound('win', preferences.sound === 'on'); persist({ ...progress, solved: true, completed: Math.max(progress.completed, progress.step + 1) }); }
  };
  useEffect(() => { if (attempt) result.current?.focus({ preventScroll: true }); }, [attempt]);
  const next = () => {
    persist({ ...progress, step: progress.step + 1, solved: false });
    setSelected(null); setAttempt(null); setOrder([]);
    heading.current?.focus();
  };
  const done = progress.solved && progress.step === 2;
  return <main className="daily-page quick-play-page">
    <header className="daily-top"><a className="brand" href="/">The Mahjong Room</a><a href="/mini-games">Mini-games</a></header>
    <div className="quick-layout">
      <header className="quick-intro"><p className="kicker">Prepared challenge · Original Training Card</p>
        <ol className="quick-steps" aria-label="Challenge progress">{[0, 1, 2].map(step => <li key={step} aria-current={step === progress.step ? 'step' : undefined} data-complete={step < progress.completed || undefined}>{step < progress.completed ? '✓' : step + 1}<span>{['Spot', 'Protect', 'Build'][step]}</span></li>)}</ol>
        <h1 ref={heading} tabIndex={-1}>{done ? 'Three choices. Sharper instincts.' : puzzle.title}</h1><p>{done ? 'You found a target, protected pairs, and kept useful groups together.' : puzzle.hint}</p>
      </header>
      {!done && <section className="daily-table quick-board" aria-label="Quick discard challenge">
        <div className="daily-target"><span>Your target · {puzzle.hand.exposure === 'concealed' ? 'Keep concealed' : 'Exposed sets allowed'}</span><h2>{puzzle.hand.name}</h2><TrainingCardLine hand={puzzle.hand} /></div>
        <DiscardChallengeRack rack={puzzle.rack} order={normalizeTileOrder(order, puzzle.rack)} selected={attempt ?? selected} answerId={progress.solved ? puzzle.answer.id : undefined}
          disabled={!ready || Boolean(attempt) || progress.solved} onSelect={setSelected} onReorder={setOrder} onDragging={setDragging} />
        {!attempt && !progress.solved && <div className="daily-commit"><p>{selected ? `${tileLabel(puzzle.rack.find(tile => tile.id === selected)!)} selected` : 'Tap the tile you can spare. Confirm when you’re ready.'}</p><Button onClick={submit} disabled={!ready || !selected || dragging}>Confirm discard</Button></div>}
      </section>}
      {(attempt || progress.solved) && <section className="daily-result quick-result" ref={result} tabIndex={-1} aria-label="Challenge result" aria-live="polite">
        {progress.solved && attempt && <PuzzleSolveBurst />}
        <p className="kicker">{progress.solved ? done ? 'Quick play complete' : 'Good decision' : 'Try another direction'}</p>
        <h2>{progress.solved ? done ? 'Ready for your seat?' : '13 useful tiles kept.' : 'That tile fits your target.'}</h2>
        <p>{progress.solved ? puzzle.lesson : `That choice keeps ${score?.matching ?? 0} tiles that fit. Look for the tile outside the target, and keep the useful groups.`}</p>
        {!progress.solved ? <Button onClick={() => { setAttempt(null); setSelected(null); heading.current?.focus(); }}>Try again</Button>
          : !done ? <Button onClick={next}>Next challenge →</Button>
            : <div className="quick-actions"><a className={buttonVariants()} href="/journey">Start your skill journey →</a><a className={buttonVariants({ variant: 'outline' })} href="/?setup=1">Play a full hand →</a><a className={buttonVariants({ variant: 'outline' })} href="/mini-games">Explore mini-games</a><Button variant="ghost" onClick={() => { persist({ ...initialQuickProgress }); setAttempt(null); setSelected(null); setOrder([]); }}>Play these again</Button></div>}
      </section>}
      <p className="quick-footnote">No timer. No account. Your saved full hand stays separate.{!storageAvailable ? ' Progress cannot be saved in this browser.' : ''}</p>
    </div>
  </main>;
}
