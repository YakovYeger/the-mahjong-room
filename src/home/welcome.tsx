/* eslint-disable @next/next/no-html-link-for-pages -- Native anchors support Sites navigation. */
'use client';

import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '../ui/button';
import { Dialog, DialogTitle, DialogDescription } from '../ui/dialog';
import { Select } from '../ui/select';
import { RadioGroup } from '../ui/radio-group';
import { FieldSet, FieldLegend, FieldDescription } from '../ui/field';
import type { CardId } from '../game/cards';
import type { SoloPlayStyle } from '../game/bots';
import type { Tile } from '../game/types';
import { TileFace } from '../table/tile-face';
import { JourneyInvite } from './journey-invite';
import { TodaysPractice } from './todays-practice';

export function Welcome({ saved, completed, gameNumber, ready, rack, onResume, onStart }: {
  saved: boolean; completed: boolean; gameNumber: number; ready: boolean; rack: Tile[];
  onResume: () => void; onStart: (cardId: CardId, style: SoloPlayStyle) => void;
}) {
  const [setup, setSetup] = useState(false);
  const [cardId, setCardId] = useState<CardId>('training-card');
  const [style, setStyle] = useState<SoloPlayStyle>('practice');
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) setSetup(new URLSearchParams(location.search).get('setup') === '1'); });
    return () => { cancelled = true; };
  }, []);
  const closeSetup = () => {
    setSetup(false);
    const url = new URL(location.href);
    if (url.searchParams.has('setup')) { url.searchParams.delete('setup'); history.replaceState(history.state, '', url.pathname + url.search + url.hash); }
  };
  const resume = saved && !completed;
  return <main className="welcome mobile-welcome">
    <nav><span className="brand">The Mahjong Room</span><details className="home-menu"><summary>Menu</summary><div><a href="/mini-games">Mini-games</a><a href="/journey">Skill journey</a><a href="/learn">How to play</a><a href="/rules">Rules</a><a href="/games">Private tables</a><a href="/account">Account</a><a href="/settings">Game preferences</a></div></details></nav>
    <section className="home-hero"><div><p className="kicker">Your next good move starts here</p><h1>Find your hand.<br /><em>Feel it come together.</em></h1><p>A few tiles. A clear goal. A little Mahjong confidence with every choice.</p>
      <div className="home-play-actions">{resume ? <Button disabled={!ready} onClick={onResume}>Continue your hand →</Button> : <a className={buttonVariants()} href="/play">Play a quick challenge →</a>}
        {resume && <a className={buttonVariants({ variant: 'outline' })} href="/play">Play a quick challenge</a>}
        <Button variant="outline" disabled={!ready} onClick={() => setSetup(true)}>Play a full hand</Button>
      </div><small>{resume ? `Game ${gameNumber} · saved on this device` : 'No account. No timer. Start with three small choices.'}</small>
      {saved && completed && <Button variant="ghost" onClick={onResume}>View your last game</Button>}
    </div><div className="home-tiles" aria-hidden="true">{rack.slice(0, 5).map(tile => <span className="hero-tile" key={tile.id}><TileFace tile={tile} /></span>)}</div></section>
    <JourneyInvite />
    <TodaysPractice />
    <section className="home-learn"><h2>A seat for every stage.</h2><p>Play prepared challenges, practice a full hand with a coach, or take on opponents who are trying to win.</p><a href="/learn">New to the tiles? Learn as you go →</a></section>
    <Dialog open={setup} onOpenChange={open => { if (open) setSetup(true); else closeSetup(); }} className="solo-setup" label="Set up your full hand">
      <DialogTitle>Take your seat.</DialogTitle><DialogDescription>Choose the kind of game you want today.</DialogDescription>
      <Select<CardId> label="Play with" value={cardId} onValueChange={setCardId} options={[{ value: 'training-card', label: 'Training Card · 10 original guided hands' }, { value: 'photo-2025', label: 'Your 2025 Card · 55 hands' }]} />
      <FieldSet><FieldLegend>Your table</FieldLegend><RadioGroup descriptionId="solo-style-description" label="Solo play style" value={style} onValueChange={setStyle} options={[{ value: 'practice', label: 'Practice' }, { value: 'table', label: 'Table play' }]} /><FieldDescription id="solo-style-description">{style === 'practice' ? 'Bots pass, call and exchange Jokers, but do not declare Mahjong. Work through your hand at your own pace.' : 'Opponents try to win. Read their exposures and practice your defense.'}</FieldDescription></FieldSet>
      {resume && <p className="setup-replace-note">Starting a new full hand replaces the hand saved on this device. Quick challenges keep it separate.</p>}
      <div className="quick-actions"><Button onClick={() => { closeSetup(); onStart(cardId, style); }}>Start this hand →</Button><Button variant="ghost" onClick={closeSetup}>Back</Button></div>
    </Dialog>
  </main>;
}
