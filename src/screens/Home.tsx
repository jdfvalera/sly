import { useState } from 'react';
import type { Store } from '../backend';
import { createGame, DEFAULT_SETTINGS, joinGame, normalizeCode, type Settings } from '../game';
import { lastName, rememberName, type Session } from '../session';

export default function Home({ store, onEnter }: { store: Store; onEnter: (s: Session) => void }) {
  const initialCode = normalizeCode(new URLSearchParams(location.search).get('g') ?? '');
  const [mode, setMode] = useState<'join' | 'host'>('join');
  const [name, setName] = useState(lastName());
  const [code, setCode] = useState(initialCode);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanName = name.trim().slice(0, 20);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cleanName) return setError('Enter your name.');
    setBusy(true);
    setError(null);
    try {
      rememberName(cleanName);
      if (mode === 'host') {
        const c = await createGame(store, cleanName, settings);
        onEnter({ code: c, name: cleanName });
      } else {
        if (code.length !== 4) throw new Error('Game codes are 4 letters.');
        await joinGame(store, code, cleanName);
        onEnter({ code, name: cleanName });
      }
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const num = (k: keyof Settings) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setSettings({ ...settings, [k]: Number(e.target.value) });

  return (
    <main className="page home">
      <header className="hero">
        <div className="logo">🦊</div>
        <h1>Sly</h1>
        <p className="tagline">Secret missions. Sneaky friends. Get them before they get you.</p>
      </header>

      <div className="tabs">
        <button className={mode === 'join' ? 'active' : ''} onClick={() => setMode('join')}>Join a game</button>
        <button className={mode === 'host' ? 'active' : ''} onClick={() => setMode('host')}>Host a game</button>
      </div>

      <form className="card form" onSubmit={submit}>
        {mode === 'join' && (
          <label>
            Game code
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(normalizeCode(e.target.value))}
              placeholder="ABCD"
              autoCapitalize="characters"
              autoComplete="off"
              inputMode="text"
            />
          </label>
        )}
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sam" maxLength={20} autoComplete="nickname" />
        </label>

        {mode === 'host' && (
          <div className="settings">
            <label>
              Missions in hand
              <select value={settings.handSize} onChange={num('handSize')}>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label>
              Points to win
              <select value={settings.targetScore} onChange={num('targetScore')}>
                {[6, 9, 12, 15, 20, 30, 40, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                <option value={0}>No limit (I'll end it)</option>
              </select>
            </label>
            <label>
              Swaps per player
              <select value={settings.swaps} onChange={num('swaps')}>
                {[0, 1, 2, 3, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
        )}

        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? '…' : mode === 'host' ? 'Create game' : 'Join'}
        </button>
      </form>

      <section className="how">
        <h2>How to play</h2>
        <ol>
          <li>Everyone joins with the game code on their own phone.</li>
          <li>You get secret missions like "Get someone to sing a line of a song."</li>
          <li>Pull it off without them noticing, then tap <b>Got 'em!</b> and pick who you got.</li>
          <li>Easy missions are 1 point, medium 2, hard 3. Hard ones come up less often.</li>
          <li>Caught in the act? Tap <b>Caught 🦊</b>: you lose that mission's points and draw a new one.</li>
          <li>Stuck with an impossible one? Spend a swap. First to the target score wins.</li>
        </ol>
      </section>
    </main>
  );
}
