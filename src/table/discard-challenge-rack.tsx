'use client';

import { useRef, useState } from 'react';
import { DragDropProvider, KeyboardSensor, PointerSensor } from '@dnd-kit/react';
import { PointerActivationConstraints } from '@dnd-kit/dom';
import { isSortable } from '@dnd-kit/react/sortable';
import { SortableRackItem } from '../game/sortable-rack-item';
import { moveTileId, reorderTileIds, tileLabel } from '../game/tiles';
import type { Tile } from '../game/types';
import { useAccessibility } from '../accessibility/provider';
import { playTileSound, unlockTileSound } from './tile-sound';
import { TileFace } from './tile-face';

export function DiscardChallengeRack({ rack, order, selected, answerId, disabled = false, onSelect, onReorder, onDragging, selectedIds = [], label = 'Choose a tile to discard' }: {
  selectedIds?: readonly string[]; label?: string; rack: Tile[]; order: string[]; selected: string | null; answerId?: string; disabled?: boolean;
  onSelect: (id: string) => void; onReorder: (ids: string[]) => void; onDragging?: (value: boolean) => void;
}) {
  const { preferences } = useAccessibility();
  const suppressClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  // Native button activation selects tiles; Alt+Arrow below handles keyboard ordering.
  return <DragDropProvider sensors={defaults => [...defaults.filter(sensor => sensor !== PointerSensor && sensor !== KeyboardSensor), PointerSensor.configure({
    activationConstraints: event => event.pointerType === 'touch'
      ? [new PointerActivationConstraints.Delay({ value: 200, tolerance: { x: 8, y: 8 } })]
      : [new PointerActivationConstraints.Distance({ value: 5 })],
  })]} onDragStart={() => { suppressClick.current = true; setDragging(true); onDragging?.(true); }} onDragEnd={event => {
    const source = event.operation.source;
    if (!event.canceled && source && isSortable(source) && source.index !== source.initialIndex) onReorder(reorderTileIds(order, String(source.id), order[source.index]));
    setDragging(false); onDragging?.(false);
    window.setTimeout(() => { suppressClick.current = false; }, 0);
  }}>
    <div className="daily-rack" role="group" aria-label={label}>
      {order.map((id, index) => {
        const tile = rack.find(tile => tile.id === id)!;
        return <SortableRackItem key={id} id={id} index={index} className="daily-tile-slot" disabled={disabled}>
          {({ handleRef }) => <button type="button" ref={handleRef} data-drag-handle className={`daily-tile${selected === id || selectedIds.includes(id) ? ' daily-tile-picked' : ''}${answerId === id ? ' daily-tile-answer' : ''}`}
            aria-label={tileLabel(tile)} aria-pressed={selected === id || selectedIds.includes(id)} disabled={disabled} onKeyDown={event => {
              if (event.altKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); onReorder(moveTileId(order, id, event.key === 'ArrowLeft' ? -1 : 1)); }
            }} onClick={() => { if (!suppressClick.current && !dragging) { if (preferences.sound === 'on') unlockTileSound(); playTileSound('select', preferences.sound === 'on'); onSelect(id); } }}><TileFace tile={tile} /></button>}
        </SortableRackItem>;
      })}
    </div>
  </DragDropProvider>;
}
