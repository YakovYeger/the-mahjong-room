import { CharlestonGuide } from './charleston-guide';
import { CharlestonShuffle } from './charleston-shuffle';
import '../mini-games.css';
import './charleston.css';

export const metadata = {
  title: 'Charleston Shuffle · The Mahjong Room',
  description: 'Choose three tiles to pass each round and find your strongest 2025 Card lines.',
};

export default async function CharlestonPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === 'practice';
  return <main className="mini-games-page charleston-stage">
    <div className="shuffle-content">
      <header className="charleston-header">
        <nav className="charleston-nav" aria-label="Game navigation">
          <a href="/mini-games">Mini-games</a>
          <CharlestonGuide practice={practice} />
          <a href={practice ? '/mini-games/charleston' : '/mini-games/charleston?mode=practice'}>{practice ? 'Challenge' : 'Free play'}</a>
        </nav>
        <h1 className="charleston-wordmark">Charleston <em>Shuffle</em></h1>
      </header>
      <CharlestonShuffle practice={practice} />
    </div>
  </main>;
}
