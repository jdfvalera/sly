import type { Store, WithId } from './backend';
import { DIFFICULTY_ODDS, MISSIONS, type MissionTemplate } from './missions';

export type GameStatus = 'lobby' | 'playing' | 'ended';

export interface Settings {
  handSize: number;
  targetScore: number; // 0 = no limit, host ends the game
  swaps: number;
}

export interface Game {
  hostUid: string;
  status: GameStatus;
  settings: Settings;
  createdAt: number;
  startedAt?: number;
  endedAt?: number;
  winnerUid?: string | null;
}

export interface Player {
  name: string;
  score: number;
  swapsLeft: number;
  joinedAt: number;
}

export interface Mission {
  key: string; // unique per dealt card
  templateId: string;
  text: string;
  points: number;
  targetUid?: string;
}

export interface Hand {
  missions: Mission[];
  used: string[]; // template ids already dealt to this player
}

export interface GotEvent {
  /** 'got': byUid completed a mission on targetUid. 'caught': byUid was caught by targetUid. */
  kind?: 'got' | 'caught';
  byUid: string;
  targetUid: string;
  text: string;
  points: number;
  at: number;
  undone?: boolean;
}

export const DEFAULT_SETTINGS: Settings = { handSize: 3, targetScore: 12, swaps: 2 };

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
const randomCode = () =>
  Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

const gamePath = (code: string) => `games/${code}`;
const playerPath = (code: string, uid: string) => `games/${code}/players/${uid}`;
const handPath = (code: string, uid: string) => `games/${code}/hands/${uid}`;
const eventPath = (code: string, id: string) => `games/${code}/events/${id}`;
export const paths = { gamePath, playerPath, handPath, eventPath };

export async function createGame(store: Store, name: string, settings: Settings): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = randomCode();
    let created = false;
    await store.transact(async (tx) => {
      if (await tx.get(gamePath(code))) return;
      const game: Game = { hostUid: store.uid, status: 'lobby', settings, createdAt: Date.now(), winnerUid: null };
      tx.set(gamePath(code), game);
      created = true;
    });
    if (created) {
      await joinGame(store, code, name);
      return code;
    }
  }
  throw new Error('Could not find a free game code, try again.');
}

export async function joinGame(store: Store, code: string, name: string): Promise<void> {
  const game = await store.get<Game>(gamePath(code));
  if (!game) throw new Error(`No game with code ${code}.`);
  const existing = await store.get<Player>(playerPath(code, store.uid));
  if (existing) {
    if (existing.name !== name) await store.update(playerPath(code, store.uid), { name });
    return;
  }
  if (game.status === 'ended') throw new Error('That game has already ended.');
  const player: Player = { name, score: 0, swapsLeft: game.settings.swaps, joinedAt: Date.now() };
  await store.set(playerPath(code, store.uid), player);
}

export async function startGame(store: Store, code: string) {
  await store.update(gamePath(code), { status: 'playing', startedAt: Date.now() });
}

export async function endGame(store: Store, code: string) {
  await store.update(gamePath(code), { status: 'ended', endedAt: Date.now() });
}

export async function kickPlayer(store: Store, code: string, uid: string) {
  await store.transact(async (tx) => {
    tx.delete(playerPath(code, uid));
  });
}

function draw(hand: Hand, players: WithId<Player>[], me: string): Mission | null {
  const others = players.filter((p) => p.id !== me);
  const inHand = new Set(hand.missions.map((m) => m.templateId));
  const usable = (m: MissionTemplate) => !inHand.has(m.id) && (others.length > 0 || !m.text.includes('{target}'));

  // Unseen missions per difficulty; a difficulty whose deck is used up gets reshuffled.
  const levels = ([1, 2, 3] as const).map((points) => {
    const pool = MISSIONS.filter((m) => m.points === points && usable(m));
    let fresh = pool.filter((m) => !hand.used.includes(m.id));
    if (fresh.length === 0 && pool.length > 0) {
      const ids = new Set(pool.map((m) => m.id));
      hand.used = hand.used.filter((id) => !ids.has(id));
      fresh = pool;
    }
    return { points, fresh };
  }).filter((l) => l.fresh.length > 0);
  if (levels.length === 0) return null;

  // Pick a difficulty by its odds, then a random mission within it.
  const total = levels.reduce((sum, l) => sum + DIFFICULTY_ODDS[l.points], 0);
  let r = Math.random() * total;
  const level = levels.find((l) => (r -= DIFFICULTY_ODDS[l.points]) < 0) ?? levels[levels.length - 1];
  const t = level.fresh[Math.floor(Math.random() * level.fresh.length)];

  hand.used.push(t.id);
  const mission: Mission = {
    key: Math.random().toString(36).slice(2, 10),
    templateId: t.id,
    text: t.text,
    points: t.points,
  };
  if (t.text.includes('{target}')) {
    const target = others[Math.floor(Math.random() * others.length)];
    mission.targetUid = target.id;
    mission.text = t.text.replace('{target}', target.name);
  }
  return mission;
}

/** Deal a starting hand, or top it up after the hand size changed. Safe to call repeatedly. */
export async function ensureHand(store: Store, code: string, players: WithId<Player>[], handSize: number) {
  await store.transact(async (tx) => {
    const hand = (await tx.get<Hand>(handPath(code, store.uid))) ?? { missions: [], used: [] };
    if (hand.missions.length >= handSize) return;
    while (hand.missions.length < handSize) {
      const m = draw(hand, players, store.uid);
      if (!m) break;
      hand.missions.push(m);
    }
    tx.set(handPath(code, store.uid), hand);
  });
}

export async function swapMission(store: Store, code: string, key: string, players: WithId<Player>[]) {
  await store.transact(async (tx) => {
    const hand = await tx.get<Hand>(handPath(code, store.uid));
    const me = await tx.get<Player>(playerPath(code, store.uid));
    if (!hand || !me) throw new Error('You are not in this game.');
    if (me.swapsLeft <= 0) throw new Error('No swaps left.');
    const i = hand.missions.findIndex((m) => m.key === key);
    if (i < 0) return;
    const next = draw(hand, players, store.uid);
    if (!next) throw new Error('No missions left to swap in.');
    hand.missions[i] = next;
    tx.set(handPath(code, store.uid), hand);
    tx.update(playerPath(code, store.uid), { swapsLeft: me.swapsLeft - 1 });
  });
}

/** Report a completed mission. Returns true if this won the game. */
export async function completeMission(
  store: Store,
  code: string,
  key: string,
  targetUid: string,
  players: WithId<Player>[],
): Promise<boolean> {
  let won = false;
  const eventId = store.newId();
  await store.transact(async (tx) => {
    const game = await tx.get<Game>(gamePath(code));
    const hand = await tx.get<Hand>(handPath(code, store.uid));
    const me = await tx.get<Player>(playerPath(code, store.uid));
    if (!game || !hand || !me) throw new Error('You are not in this game.');
    if (game.status !== 'playing') throw new Error('The game is not running.');
    const i = hand.missions.findIndex((m) => m.key === key);
    if (i < 0) throw new Error('That mission is no longer in your hand.');
    const mission = hand.missions[i];

    hand.missions.splice(i, 1);
    const next = draw(hand, players, store.uid);
    if (next) hand.missions.splice(i, 0, next);
    const score = me.score + mission.points;

    const event: GotEvent = { byUid: store.uid, targetUid, text: mission.text, points: mission.points, at: Date.now() };
    tx.set(handPath(code, store.uid), hand);
    tx.update(playerPath(code, store.uid), { score });
    tx.set(eventPath(code, eventId), event);
    if (game.settings.targetScore > 0 && score >= game.settings.targetScore) {
      tx.update(gamePath(code), { status: 'ended', winnerUid: store.uid, endedAt: Date.now() });
      won = true;
    }
  });
  return won;
}

/** Report getting caught: lose the mission's points and draw a new one. */
export async function caughtMission(
  store: Store,
  code: string,
  key: string,
  catcherUid: string,
  players: WithId<Player>[],
): Promise<number> {
  let lost = 0;
  const eventId = store.newId();
  await store.transact(async (tx) => {
    const game = await tx.get<Game>(gamePath(code));
    const hand = await tx.get<Hand>(handPath(code, store.uid));
    const me = await tx.get<Player>(playerPath(code, store.uid));
    if (!game || !hand || !me) throw new Error('You are not in this game.');
    if (game.status !== 'playing') throw new Error('The game is not running.');
    const i = hand.missions.findIndex((m) => m.key === key);
    if (i < 0) throw new Error('That mission is no longer in your hand.');
    const mission = hand.missions[i];

    hand.missions.splice(i, 1);
    const next = draw(hand, players, store.uid);
    if (next) hand.missions.splice(i, 0, next);
    lost = mission.points;

    const event: GotEvent = {
      kind: 'caught', byUid: store.uid, targetUid: catcherUid, text: mission.text, points: mission.points, at: Date.now(),
    };
    tx.set(handPath(code, store.uid), hand);
    tx.update(playerPath(code, store.uid), { score: me.score - mission.points });
    tx.set(eventPath(code, eventId), event);
  });
  return lost;
}

/** Host only: reverse a reported mission or catch (for disputes). */
export async function undoEvent(store: Store, code: string, eventId: string) {
  await store.transact(async (tx) => {
    const ev = await tx.get<GotEvent>(eventPath(code, eventId));
    if (!ev || ev.undone) return;
    const p = await tx.get<Player>(playerPath(code, ev.byUid));
    tx.update(eventPath(code, eventId), { undone: true });
    const delta = ev.kind === 'caught' ? ev.points : -ev.points;
    if (p) tx.update(playerPath(code, ev.byUid), { score: p.score + delta });
  });
}

export function ranked(players: WithId<Player>[]) {
  return [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
}
