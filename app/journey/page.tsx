import { SkillJourney } from './skill-journey';
import '../daily/daily.css';
import '../play/play.css';
import './journey.css';

export const metadata = { title: 'Your Mahjong Journey · The Mahjong Room', description: 'Five original Training Card missions: choose a plan, protect pairs, switch direction, redeem a Joker and read the table.' };
export default function JourneyPage() { return <SkillJourney />; }
