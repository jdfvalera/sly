import { useEffect, useMemo, useRef, useState } from 'react';
import type { Store, WithId } from '../backend';
import { DIFFICULTY_ODDS } from '../missions';
import {
  caughtMission, completeMission, endGame, ensureHand, kickPlayer, paths, ranked, startGame, swapMission, undoEvent,
  type Game, type GotEvent, type Hand, type Mission, type Player,
} from '../game';
import type { Session } from '../session';

interface Props { store: Store; session: Session; onLeave: () => void }

export default function GameView({ store, session, onLeave }: Props) {
  const { code } = session;
  const [game, setGame] = useState<Game | null | undefined>(undefined);
  const [players, setPlayers] = useState<WithId<Player>[]>([]);
  const [playersLoaded, setPlayersLoaded] = useState(false);
  const [events, setEvents] = useState<WithId<GotEvent>[]>([]);
  const [hand, setHand] = useState<Hand | null>(null);
  const [toast, setToast] = useState<{ kind: 'got' | 'caught'; text: string } | null>(null);

  useEffect(() => {
    const u1 = store.watchDoc<Game>(paths.gamePath(code), setGame);
    const u2 = store.watchCollection<Player>(`games/${code}/players`, (p) => { setPlayers(p); setPlayersLoaded(true); });
    const u3 = store.watchCollection<GotEvent>(`games/${code}/events`, (e) => setEvents(e.sort((a, b) => b.at - a.at)));
    const u4 = store.watchDoc<Hand>(paths.handPath(code, store.uid), setHand);
    return () => { u1(); u2(); u3(); u4(); };
  }, [store, code]);

  const me = players.find((p) => p.id === store.uid);
  const isHost = game?.hostUid === store.uid;
  const names = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p.name])), [players]);

  // Deal my hand once the game is running.
  const dealing = useRef(false);
  useEffect(() => {
    if (game?.status !== 'playing' || !me || dealing.current) return;
    if (hand && hand.missions.length >= game.settings.handSize) return;
    dealing.current = true;
    ensureHand(store, code, players, game.settings.handSize).finally(() => (dealing.current = false));
  }, [game?.status, game?.settings.handSize, me, hand, players, store, code]);

  // "You got got" notifications for new events that target me.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (seen.current === null) { seen.current = new Set(events.map((e) => e.id)); return; }
    for (const e of events) {
      if (seen.current.has(e.id)) continue;
      seen.current.add(e.id);
      if (e.targetUid !== store.uid || e.undone) continue;
      const who = names[e.byUid] ?? 'Someone';
      setToast(e.kind === 'caught'
        ? { kind: 'caught', text: `You caught ${who}! They were trying to: "${e.text}"` }
        : { kind: 'got', text: `${who} got you! "${e.text}"` });
      navigator.vibrate?.(200);
    }
  }, [events, names, store.uid]);

  if (game === undefined || !playersLoaded) return <div className="center"><div className="spinner" /></div>;
  if (game === null || !me) {
    return (
      <div className="center page">
        <p>{game === null ? `Game ${code} doesn't exist anymore.` : `You're not in game ${code}.`}</p>
        <button className="primary" onClick={onLeave}>Back</button>
      </div>
    );
  }

  return (
    <main className="page">
      <header className="topbar">
        <div>
          <span className="muted">Game</span> <b className="code">{code}</b>
        </div>
        <div className="me">{me.name} · <b>{me.score}</b> pts</div>
      </header>

      {toast && (
        <div className={`toast ${toast.kind}`} onClick={() => setToast(null)}>
          <b>{toast.kind === 'caught' ? '🦊 Nice catch!' : '😱 Got got!'}</b> {toast.text}
          <span className="muted"> (tap to dismiss)</span>
        </div>
      )}

      {game.status === 'lobby' && <Lobby {...{ store, code, game, players, isHost, onLeave }} />}
      {game.status === 'playing' && <Play {...{ store, code, game, players, me, hand, events, names, isHost }} />}
      {game.status === 'ended' && <Ended {...{ game, players, events, names, onLeave }} />}
    </main>
  );
}

function Lobby({ store, code, game, players, isHost, onLeave }: {
  store: Store; code: string; game: Game; players: WithId<Player>[]; isHost: boolean; onLeave: () => void;
}) {
  const link = `${location.origin}${location.pathname}?g=${code}`;
  const [copied, setCopied] = useState(false);
  const share = async () => {
    if (navigator.share) { navigator.share({ title: 'Join my Sly game', url: link }).catch(() => {}); return; }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const s = game.settings;
  return (
    <section>
      <div className="card center-text">
        <p className="muted">Tell everyone to join with code</p>
        <div className="big-code">{code}</div>
        <button onClick={share}>{copied ? 'Link copied!' : 'Share invite link'}</button>
        <p className="muted small">
          {s.handSize} missions each · {s.targetScore ? `first to ${s.targetScore} points` : 'no point limit'} · {s.swaps} swaps
        </p>
      </div>
      <h2>Players ({players.length})</h2>
      <ul className="list">
        {[...players].sort((a, b) => a.joinedAt - b.joinedAt).map((p) => (
          <li key={p.id}>
            <span>{p.name}{p.id === game.hostUid && <span className="tag">host</span>}{p.id === store.uid && <span className="tag">you</span>}</span>
            {isHost && p.id !== store.uid && <button className="link" onClick={() => kickPlayer(store, code, p.id)}>remove</button>}
          </li>
        ))}
      </ul>
      {isHost ? (
        <button className="primary" disabled={players.length < 2} onClick={() => startGame(store, code)}>
          {players.length < 2 ? 'Waiting for players…' : 'Start game'}
        </button>
      ) : (
        <p className="center-text muted">Waiting for the host to start…</p>
      )}
      <button className="link block" onClick={onLeave}>Leave</button>
    </section>
  );
}

function Play({ store, code, game, players, me, hand, events, names, isHost }: {
  store: Store; code: string; game: Game; players: WithId<Player>[]; me: WithId<Player>; hand: Hand | null;
  events: WithId<GotEvent>[]; names: Record<string, string>; isHost: boolean;
}) {
  const [tab, setTab] = useState<'missions' | 'scores' | 'feed'>('missions');
  const [reporting, setReporting] = useState<Mission | null>(null);
  const [caught, setCaught] = useState<Mission | null>(null);
  const [stamp, setStamp] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = events.filter((e) => !e.undone).length;

  const swap = async (m: Mission) => {
    if (!confirm(`Swap this mission? You have ${me.swapsLeft} swap${me.swapsLeft === 1 ? '' : 's'} left.`)) return;
    try { await swapMission(store, code, m.key, players); } catch (e) { setError((e as Error).message); }
  };

  return (
    <section>
      <div className="tabs">
        <button className={tab === 'missions' ? 'active' : ''} onClick={() => setTab('missions')}>Missions</button>
        <button className={tab === 'scores' ? 'active' : ''} onClick={() => setTab('scores')}>Scores</button>
        <button className={tab === 'feed' ? 'active' : ''} onClick={() => setTab('feed')}>Feed {live > 0 && <span className="badge">{live}</span>}</button>
      </div>
      {error && <p className="error" onClick={() => setError(null)}>{error}</p>}

      {tab === 'missions' && (
        <>
          <div className="row between">
            <p className="muted small">
              Keep these secret! {game.settings.targetScore ? `First to ${game.settings.targetScore} wins.` : ''}
              <br />Odds: {pct(1)} easy · {pct(2)} medium · {pct(3)} hard
            </p>
            <button className="link" onClick={() => setHidden(!hidden)}>{hidden ? 'Show' : 'Hide'}</button>
          </div>
          {!hand && <div className="spinner" />}
          {hand?.missions.map((m) => (
            <article key={m.key} className={`mission p${m.points}`}>
              <div className="pts">{m.points} pt{m.points > 1 ? 's' : ''}</div>
              <p className={hidden ? 'blur' : ''}>{m.text}</p>
              <div className="row">
                <button className="primary" onClick={() => setReporting(m)}>Got 'em!</button>
                <button className="caught-btn" onClick={() => setCaught(m)}>Caught 🦊</button>
              </div>
              {me.swapsLeft > 0 && (
                <button className="link swap" onClick={() => swap(m)}>Swap this mission ({me.swapsLeft} left)</button>
              )}
            </article>
          ))}
        </>
      )}

      {tab === 'scores' && <Scores players={players} me={me.id} />}
      {tab === 'feed' && <Feed {...{ events, names, canUndo: isHost, onUndo: (id) => undoEvent(store, code, id) }} />}

      {isHost && (
        <button className="link block" onClick={() => confirm('End the game for everyone?') && endGame(store, code)}>
          End game
        </button>
      )}

      {caught && (
        <ReportDialog
          caught
          mission={caught}
          players={players.filter((p) => p.id !== me.id)}
          onCancel={() => setCaught(null)}
          onConfirm={async (catcher) => {
            try {
              const lost = await caughtMission(store, code, caught.key, catcher, players);
              setStamp(lost);
              navigator.vibrate?.([100, 50, 100]);
              setTimeout(() => setStamp(null), 2600);
            } catch (e) {
              setError((e as Error).message);
            }
            setCaught(null);
          }}
        />
      )}

      {stamp !== null && (
        <div className="overlay stamp-overlay" onClick={() => setStamp(null)}>
          <div className="stamp">
            <div className="stamp-fox">🦊</div>
            <div className="stamp-text">GOT CAUGHT</div>
            <div className="stamp-pts">−{stamp} pt{stamp === 1 ? '' : 's'}</div>
          </div>
        </div>
      )}

      {reporting && (
        <ReportDialog
          mission={reporting}
          players={players.filter((p) => p.id !== me.id)}
          onCancel={() => setReporting(null)}
          onConfirm={async (target) => {
            try {
              await completeMission(store, code, reporting.key, target, players);
            } catch (e) {
              setError((e as Error).message);
            }
            setReporting(null);
          }}
        />
      )}
    </section>
  );
}

const pct = (p: 1 | 2 | 3) => `${Math.round(DIFFICULTY_ODDS[p] * 100)}%`;

function ReportDialog({ mission, players, onCancel, onConfirm, caught = false }: {
  mission: Mission; players: WithId<Player>[]; onCancel: () => void; onConfirm: (uid: string) => Promise<void>; caught?: boolean;
}) {
  const [target, setTarget] = useState(mission.targetUid ?? '');
  const [busy, setBusy] = useState(false);
  return (
    <div className="overlay" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{caught ? '🦊 Who caught you?' : 'Who did you get?'}</h3>
        <p className="muted">{mission.text}</p>
        <div className="choices">
          {players.map((p) => (
            <button key={p.id} className={target === p.id ? 'chosen' : ''} disabled={!caught && !!mission.targetUid && mission.targetUid !== p.id} onClick={() => setTarget(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
        <div className="row">
          <button onClick={onCancel}>Cancel</button>
          <button className={caught ? 'danger' : 'primary'} disabled={!target || busy} onClick={() => { setBusy(true); onConfirm(target); }}>
            {caught ? 'Lose' : 'Claim'} {mission.points} pt{mission.points > 1 ? 's' : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

function Scores({ players, me }: { players: WithId<Player>[]; me: string }) {
  return (
    <ol className="list scores">
      {ranked(players).map((p, i) => (
        <li key={p.id} className={p.id === me ? 'mine' : ''}>
          <span><span className="rank">{i + 1}</span>{p.name}</span>
          <b>{p.score}</b>
        </li>
      ))}
    </ol>
  );
}

function Feed({ events, names, canUndo, onUndo }: {
  events: WithId<GotEvent>[]; names: Record<string, string>; canUndo: boolean; onUndo: (id: string) => void;
}) {
  if (events.length === 0) return <p className="muted center-text">Nobody's been got yet. Stay alert.</p>;
  return (
    <ul className="list feed">
      {events.map((e) => (
        <li key={e.id} className={`${e.undone ? 'undone' : ''} ${e.kind === 'caught' ? 'caught' : ''}`}>
          {e.kind === 'caught' ? (
            <div>
              <span className="mini-stamp">🦊 GOT CAUGHT</span>
              <b>{names[e.byUid] ?? '?'}</b> got caught by <b>{names[e.targetUid] ?? '?'}</b> <span className="pts-loss">−{e.points}</span>
              <div className="muted small">Was trying to: {e.text}</div>
            </div>
          ) : (
            <div>
              <b>{names[e.byUid] ?? '?'}</b> got <b>{names[e.targetUid] ?? '?'}</b> <span className="pts-inline">+{e.points}</span>
              <div className="muted small">{e.text}</div>
            </div>
          )}
          {canUndo && !e.undone && (
            <button className="link" onClick={() => confirm(e.kind === 'caught' ? 'Undo this catch and give the points back?' : 'Undo this claim and remove the points?') && onUndo(e.id)}>undo</button>
          )}
          {e.undone && <span className="tag">undone</span>}
        </li>
      ))}
    </ul>
  );
}

function Ended({ game, players, events, names, onLeave }: {
  game: Game; players: WithId<Player>[]; events: WithId<GotEvent>[]; names: Record<string, string>; onLeave: () => void;
}) {
  const top = ranked(players)[0];
  const winner = game.winnerUid ? names[game.winnerUid] : top?.name;
  return (
    <section>
      <div className="card center-text">
        <div className="logo">🏆</div>
        <h2>{winner ? `${winner} wins!` : 'Game over'}</h2>
      </div>
      <h2>Final scores</h2>
      <Scores players={players} me="" />
      <h2>Every gotcha</h2>
      <Feed events={events} names={names} canUndo={false} onUndo={() => {}} />
      <button className="primary" onClick={onLeave}>New game</button>
    </section>
  );
}
