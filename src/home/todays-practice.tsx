'use client';

import { useEffect, useState } from 'react';
import { puzzleDate } from '../game/puzzle-catalog';
import { practiceCompletion } from '../persistence/practice-routine';
import { loadGuestProgress } from '../persistence/guest-progress';

export function TodaysPractice() {
  const [state, setState] = useState({ date: '', complete: [false, false, false], tableStars: 0, skills: [] as { name: string; score: number }[] });
  useEffect(() => {
    const refresh = () => {
      const date = puzzleDate();
      try {
        setState({ ...practiceCompletion(localStorage, date), skills: loadGuestProgress(localStorage)?.skills ?? [] });
      } catch { setState({ date, complete: [false, false, false], tableStars: 0, skills: [] }); }
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh); window.addEventListener('storage', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('storage', refresh); };
  }, []);
  return <section className="today-practice" aria-labelledby="today-title"><div><p className="kicker">A few good choices, every day</p><h2 id="today-title">Today’s practice</h2><small>{state.complete.filter(Boolean).length} of 3 explored{state.date ? ` · ${state.date} UTC` : ''}</small></div>
    <div className="today-activities">{[
      { href: '/daily', title: 'Choose a discard', text: 'One rack. One useful choice.' },
      { href: '/daily/table-reading', title: 'Read the table', text: 'Use the clues in exposed sets.' },
      { href: '/mini-games/charleston', title: 'Make a better pass', text: 'Protect a plan through the Charleston.' },
    ].map((activity, i) => <a key={activity.href} href={activity.href}><span aria-hidden="true">{state.complete[i] ? '✓' : ['◇', '▤', '↔'][i]}</span><strong>{activity.title}</strong><small>{state.complete[i] ? 'Explored today · play again' : activity.text}{i === 1 && state.tableStars > 0 ? ` · ${state.tableStars} stars this week` : ''}</small></a>)}</div>
    {state.skills.length > 0 && <div className="practice-skills"><h3>Your growing skills</h3>{state.skills.slice(0, 3).map(skill => <p key={skill.name}><strong>{skill.name}</strong><span>{skill.score}/100 · practice progress</span></p>)}</div>}
  </section>;
}
