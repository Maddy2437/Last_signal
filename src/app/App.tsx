import { GameCanvas } from '@/components/GameCanvas';
import { PROJECT } from '@/constants/project';

export default function App() {
  return (
    <main className="h-dvh w-full overflow-hidden bg-[#080c0a]">
      <h1 className="sr-only">{PROJECT.title}</h1>
      <p id="game-controls" className="sr-only">
        {PROJECT.tagline} Press Enter to start, use WASD or arrow keys to move, Shift to sprint, E to interact with nearby resources, and Escape to return to the menu.
      </p>
      <GameCanvas />
    </main>
  );
}
