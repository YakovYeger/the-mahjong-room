'use client';

import { useEffect, useRef, useState } from 'react';
import type { GameEvent, Player, Tile } from '../game/types';
import { tileLabel } from '../game/tiles';
import { useAccessibility } from '../accessibility/provider';
import { playTileSound } from './tile-sound';

export interface PublicTurnSource { id: string; eventSequence: number; events: GameEvent[]; discards: Tile[]; players: Pick<Player, 'id' | 'name' | 'exposures'>[] }

interface PublicCue { sequence: number; playerId: string; label: string; sound: 'draw' | 'discard' | 'win' }

/** Only public actions and public tile identities are turned into presentation. */
export function publicTurnCues(game: PublicTurnSource, after: number, viewerId = 'human') {
  const publicTiles = [...game.discards, ...game.players.flatMap(player => player.exposures.flatMap(set => set.tiles))];
  return game.events.filter(event => event.sequence > after).flatMap<PublicCue>(event => {
    if (!('playerId' in event)) return [];
    const player = game.players.find(player => player.id === event.playerId);
    if (!player) return [];
    const who = player.id === viewerId ? 'You' : player.name;
    if (event.type === 'TILE_DRAWN') return [{ sequence: event.sequence, playerId: player.id, label: `${who} ${player.id === viewerId ? 'draw' : 'draws'} a tile`, sound: 'draw' as const }];
    if (event.type === 'TILE_DISCARDED') {
      const tile = publicTiles.find(tile => tile.id === event.tileId);
      return [{ sequence: event.sequence, playerId: player.id, label: `${who} ${player.id === viewerId ? 'discard' : 'discards'}${tile ? ` ${tileLabel(tile)}` : ' a tile'}`, sound: 'discard' as const }];
    }
    if (event.type === 'EXPOSURE_CREATED') return [{ sequence: event.sequence, playerId: player.id, label: `${who} ${player.id === viewerId ? 'call' : 'calls'} a ${event.kind}`, sound: 'discard' as const }];
    if (event.type === 'MAHJONG_DECLARED') return [{ sequence: event.sequence, playerId: player.id, label: player.id === viewerId ? 'Mahjong — this one is yours!' : `${who} calls Mahjong`, sound: 'win' as const }];
    return [];
  });
}

export function PublicTurnFeedback({ game, active, viewerId = 'human' }: { game: PublicTurnSource; active: boolean; viewerId?: string }) {
  const { preferences, reducedMotion } = useAccessibility();
  const cursor = useRef({ id: game.id, sequence: game.eventSequence });
  const [cue, setCue] = useState<ReturnType<typeof publicTurnCues>[number] | null>(null);
  useEffect(() => {
    const previous = cursor.current;
    cursor.current = { id: game.id, sequence: game.eventSequence };
    const reset = setTimeout(() => setCue(null), 0);
    if (!active || previous.id !== game.id || document.hidden || game.eventSequence <= previous.sequence) return () => clearTimeout(reset);
    const fresh = publicTurnCues(game, previous.sequence, viewerId).slice(-4);
    if (!fresh.length) return () => clearTimeout(reset);
    const interval = reducedMotion ? 0 : preferences.speed === 'quick' ? 200 : 300;
    const timers: ReturnType<typeof setTimeout>[] = [reset];
    const show = (index: number) => {
      setCue(fresh[index]);
      if (!reducedMotion) {
        const seat = Array.from(document.querySelectorAll<HTMLElement>('.table-seat')).find(seat => seat.dataset.playerId === fresh[index].playerId);
        seat?.animate?.([{ filter: 'brightness(1.35)' }, { filter: 'brightness(1)' }], { duration: interval });
      }
      playTileSound(fresh[index].sound, preferences.sound === 'on');
    };
    timers.push(setTimeout(() => show(reducedMotion ? fresh.length - 1 : 0), 0));
    if (!reducedMotion) for (let i = 1; i < fresh.length; i++) timers.push(setTimeout(() => { if (!document.hidden) show(i); }, i * interval));
    timers.push(setTimeout(() => setCue(null), reducedMotion ? 600 : fresh.length * interval));
    const clear = () => { timers.forEach(clearTimeout); setCue(null); };
    document.addEventListener('visibilitychange', clear);
    return () => { timers.forEach(clearTimeout); document.removeEventListener('visibilitychange', clear); };
  }, [game, active, reducedMotion, preferences.speed, preferences.sound, viewerId]);
  return <div className="public-turn-cue" role="status" aria-live="polite" data-player={cue?.playerId}>{cue?.label ?? ''}</div>;
}
