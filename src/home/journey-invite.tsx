'use client';

import { useJourneyProgress } from '../persistence/use-journey-progress';
import { journeyMissions } from '../game/skill-journey';

export function JourneyInvite() {
  const { progress, ready } = useJourneyProgress();
  const next = journeyMissions.find(mission => !progress.completed.includes(mission.id));
  const started = progress.completed.length > 0 || Object.values(progress.runs).some(run => run.length > 0);
  return <section className="home-journey" aria-label="Your skill journey"><span aria-hidden="true">◇</span><div><small>Five original Training Card missions</small><h2>Your next good instinct.</h2>
    <p>{ready && progress.completed.length ? `${progress.completed.length} of 5 skills practiced. ${next ? `Next: ${next.skill.toLowerCase()}.` : 'Bring them to your next full hand.'}` : 'Choose a plan, protect pairs, switch direction, redeem a Joker, and read the table.'}</p>
    <a href="/journey">{next ? started ? 'Continue your journey' : 'Start your skill journey' : 'Revisit your five skills'} →</a>
  </div></section>;
}
