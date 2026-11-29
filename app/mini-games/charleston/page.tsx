import { MiniGamesHeader } from '../mini-games-header';
import { CharlestonShuffle } from './charleston-shuffle';
import '../mini-games.css';

export const metadata = {
  title: 'Charleston Shuffle · The Mahjong Room',
  description: 'Choose three tiles to pass each round and find your strongest 2025 Card lines.',
};

export default async function CharlestonPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === 'practice';
  return <main className="mini-games-page">
    <MiniGamesHeader playing />
    <div className="mini-games-content shuffle-content">
      <header className="mini-games-intro">
        <h1>Charleston Shuffle</h1>
        <p>{practice ? 'Build toward a card line in three passes.' : 'Two possible hands. Three passes. When will you switch?'}</p>
        <nav className="shuffle-modes" aria-label="Charleston Shuffle modes">
          <a href="/mini-games/charleston" aria-current={!practice ? 'page' : undefined}>Challenge</a>
          <a href="/mini-games/charleston?mode=practice" aria-current={practice ? 'page' : undefined}>Free play</a>
        </nav>
      </header>
      <CharlestonShuffle practice={practice} />
    </div>
  </main>;
}
