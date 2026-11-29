import type { CSSProperties } from 'react';
import { challengeGoal, type challengeProgress } from '../../../src/game/charleston-challenge';
import { Button } from '../../../src/ui/button';

type Progress = ReturnType<typeof challengeProgress>;

export function ChallengeGoal({ progress, targetId, onPick, turningPoint, review, disabled, acrossNote }: {
  progress: Progress;
  targetId: string;
  onPick: (id: string) => void;
  turningPoint: boolean;
  review: boolean;
  disabled: boolean;
  acrossNote?: string;
}) {
  const winner = progress.find(choice => choice.reached);
  return <section className="shuffle-challenge-goal" aria-label="Stay or Switch goal">
    <div className="shuffle-goal-intro">
      <span>{review ? 'Stay or Switch result' : 'Stay or Switch'}</span>
      <p>{review && winner
        ? <><strong>{winner.label}</strong> reached the goal with {winner.fit}/14 tiles and {winner.groups} complete groups.</>
        : <>Match <strong>{challengeGoal.fit} tiles</strong> and complete <strong>{challengeGoal.groups} groups</strong> on one line.</>}</p>
    </div>
    {turningPoint && <p className="shuffle-turning-point"><strong>Stay or switch?</strong> The 3 Bam can finish a pung and the 5 Dot can finish a pair for odds and winds.</p>}
    <div className="shuffle-goal-choices" aria-label="Featured card lines">
      {progress.map(choice => {
        const metrics = <>
          <small>{choice.line}</small>
          <strong>{choice.label}</strong>
          <span className="shuffle-goal-meter" aria-hidden="true" style={{ '--fill': Math.min(choice.fit / challengeGoal.fit, 1) } as CSSProperties}><i /></span>
          <span>{choice.fit}/14 tiles · {choice.groups} {choice.groups === 1 ? 'group' : 'groups'}</span>
        </>;
        return review
          ? <div className="shuffle-goal-result" key={choice.hand.id} data-reached={choice.reached || undefined}>{metrics}</div>
          : <Button key={choice.hand.id} variant="outline" className="shuffle-goal-choice" aria-pressed={targetId === choice.hand.id}
              disabled={disabled} onClick={() => onPick(choice.hand.id)}>{metrics}</Button>;
      })}
    </div>
    {acrossNote && <p className="shuffle-across-note">{acrossNote}</p>}
  </section>;
}
