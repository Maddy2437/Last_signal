import { GameCanvas } from '@/components/GameCanvas';
import { PROJECT } from '@/constants/project';

export default function App() {
  return (
    <main className="h-dvh w-full overflow-hidden bg-[#080c0a]">
      <h1 className="sr-only">{PROJECT.title}</h1>
      <p id="game-controls" className="sr-only">
        {PROJECT.tagline} First visit: opening cinematic, Space, Enter or Escape skips, A enables audio, M toggles mute. Press Enter on the menu to start, use WASD or arrow keys to move, Shift to sprint, E to collect nearby resources, 1 to use food, 2 for water, 3 for medical supplies, F for flashlight, R to rest in the safehouse, Q for the radio, G to save in the safehouse, M to mute, and Escape to return to the menu. Menu: arrows select, Enter activates, C continues, O opens settings, I opens credits, and P replays the intro. When the run ends, Enter restarts the game.
      </p>
      <GameCanvas />
    </main>
  );
}
