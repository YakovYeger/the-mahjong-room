'use client';

import { useRef, useState } from 'react';
import { Button } from '../../../src/ui/button';
import { Dialog, DialogClose, DialogDescription, DialogTitle } from '../../../src/ui/dialog';

export function CharlestonGuide({ practice }: { practice: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <Button ref={trigger} className="charleston-guide-trigger" variant="ghost" aria-haspopup="dialog" onClick={() => setOpen(true)}>How to play</Button>
    <Dialog className="charleston-dialog charleston-guide-dialog" open={open} onOpenChange={setOpen} finalFocus={trigger}>
      <header>
        <div><DialogTitle>How to play</DialogTitle><DialogDescription>Trade tiles right, across, then left.</DialogDescription></div>
        <DialogClose aria-label="Close how to play">×</DialogClose>
      </header>
      <ol className="charleston-guide-steps">
        <li><strong>Pick a hand</strong><p>{practice ? 'Open the 2025 Card and pick a line to follow.' : 'Tap either card line. Gold dots mark the tiles that fit it.'}</p></li>
        <li><strong>Pass three tiles</strong><p>Tap three tiles to send. Three new tiles come back.</p></li>
        <li><strong>Rethink your plan</strong><p>{practice ? 'After each pass, compare your rack with the card again. Jokers stay with you.' : 'Keep your line or switch. Aim for 10 matches and two complete groups.'}</p></li>
      </ol>
      <DialogClose className="charleston-confirm">Back to the rack</DialogClose>
    </Dialog>
  </>;
}
