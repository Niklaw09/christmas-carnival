// Arcade-style leaderboard: each game keeps ONLY its top 5 scores.
// Players type a name (or team name) every time they make the board, like an
// arcade machine. Nothing about the player is remembered on their device.
// This placeholder version stores the board locally with sample entries;
// the Supabase version will keep one shared board per game with the same methods.

export const BOARD_SIZE = 5;
export const NAME_MAX = 12;

// Blocked words (checked inside the name too, ignoring spaces and look-alike numbers)
const BLOCKED = ['FUCK', 'FUK', 'FCK', 'SHIT', 'SHT', 'BITCH', 'BTCH', 'ASS', 'DICK', 'DIK', 'COCK', 'CUNT', 'PUSSY', 'TIT', 'CUM', 'SEX', 'PORN',
  'FAG', 'NIG', 'NGR', 'KKK', 'NAZI', 'HITLER', 'RAPE', 'SLUT', 'WHORE', 'HOE', 'DAMN', 'PISS', 'KYS', 'RETARD', 'WTF', 'STFU', 'BOOB', 'PENIS', 'VAGINA', 'DILDO', 'JIZZ'];
const CLEAN_OK = ['CLASS', 'GLASS', 'PASS', 'BASS', 'MASS', 'ASSOC', 'HOMES', 'ESSEX', 'SUSSEX', 'TITLE', 'TITAN', 'SCUMB', 'DOCUMENT', 'COCKTAIL', 'HANCOCK', 'MIDDLESEX', 'CUMBERLAND', 'ASSET', 'ASSIST'];

export function cleanName(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9 &'.!-]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}
export function nameAllowed(name) {
  if (!name || name.length < 2) return false;
  let squish = name.replace(/[^A-Z0-9]/g, '').replace(/0/g, 'O').replace(/1/g, 'I').replace(/3/g, 'E').replace(/4/g, 'A').replace(/5/g, 'S').replace(/7/g, 'T');
  for (const ok of CLEAN_OK) squish = squish.split(ok).join('');
  return !BLOCKED.some(b => squish.includes(b));
}

// Sample board until Supabase is connected
// Sample boards (placeholder names) until the shared Supabase boards are connected
const SEED = {
  snowball: [['SUMMIT GROUP', 24], ['KAT M', 21], ['BIG BOB', 19], ['LAKE LIFE', 17], ['JMR', 15]],
  ringtoss: [['POCONO PROS', 9], ['KAT M', 8], ['ESCROW ED', 7], ['JMR', 6], ['ACE', 5]],
  duckpond: [['LAKE LIFE', 22], ['SUMMIT GROUP', 19], ['DUCK DUCK', 17], ['BIG BOB', 15], ['TMH', 14]],
  whack: [['KAT M', 18], ['ELF HUNTER', 16], ['POCONO PROS', 15], ['JMR', 13], ['SAM', 12]],
  claw: [['BIG BOB', 9], ['SUMMIT GROUP', 8], ['KAT M', 7], ['ACE', 6], ['LAKE LIFE', 5]],
  bowling: [['STRIKE ZONE', 38], ['POCONO PROS', 33], ['KAT M', 29], ['JMR', 26], ['BIG BOB', 22]],
  plinko: [['LAKE LIFE', 41], ['KAT M', 36], ['SUMMIT GROUP', 31], ['ACE', 27], ['TMH', 24]],
  chimney: [['SUMMIT GROUP', 17], ['KAT M', 15], ['LAKESIDE TEAM', 14], ['BIG BOB', 13], ['POCONO PROS', 12]],
  balloon: [['JMR', 16], ['POCONO PROS', 14], ['KAT M', 13], ['LAKE LIFE', 11], ['SAM', 10]],
  fishing: [['BIG BOB', 19], ['KAT M', 16], ['SUMMIT GROUP', 14], ['LEAD LORD', 12], ['ACE', 10]],
  race: [['KAT M', 121], ['RUDY R', 116], ['POCONO PROS', 109], ['JMR', 104], ['BIG BOB', 98]],
  wheel: [['SUMMIT GROUP', 46], ['KAT M', 41], ['LAKE LIFE', 37], ['ACE', 33], ['BIG BOB', 30]],
  newclient: [],
};

// ---- shared boards (Supabase); falls back to the sample boards if offline ----
import { Cloud } from './cloud.js';
let phase = null;   // 'practice' | 'contest' | 'closed'
export async function carnivalStatus() {
  try { const st = await Cloud.rpc('carnival_status'); phase = st.phase; return st; } catch { return null; }
}
export const boardTitle = () => phase === 'practice' ? 'PRACTICE TOP 5' : 'TOP 5';
const seed = (game) => (SEED[game] || []).map(([name, score], i) => ({ id: 'seed' + i, name, score }));

export const Leaderboard = {
  online: true,
  async top(game) {
    try { const rows = await Cloud.rpc('game_board', { p_game: game }); this.online = true; return rows.map((r, i) => ({ id: 'r' + i, name: r.name, score: r.score, guest: !!r.guest })); }
    catch { this.online = false; return seed(game); }
  },
  async champions() {
    try { return (await Cloud.rpc('champions_board')).map((r, i) => ({ id: 'c' + i, name: r.name, score: r.points })); } catch { return null; }
  },
  async daily() { try { return await Cloud.rpc('daily_board'); } catch { return []; } },
  async qualifies(game, score) {
    if (score <= 0) return false;
    const rows = await this.top(game);
    return rows.length < BOARD_SIZE || score > rows[rows.length - 1].score;
  },
  async toBeat(game) {
    const rows = await this.top(game);
    return rows.length < BOARD_SIZE ? 1 : rows[rows.length - 1].score + 1;
  },
  // rounds are opened on the server so a score can only be posted for a round that really happened
  async startRound(game) {
    if (Cloud.email) return { id: (await Cloud.rpc('start_round', { p_game: game })).round, guest: false };
    if (game === 'newclient') return null;                       // credit needs a real sign-in
    return { id: (await Cloud.rpc('start_guest_round', { p_game: game })).round, guest: true };
  },
  async submit(game, { name, score, round }) {
    if (!round) throw new Error('Sign in before your round to post scores');
    if (round.guest) {
      const ini = String(name || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
      if (!ini) throw new Error('Enter your initials');
      if (!nameAllowed(ini.padEnd(2, ini))) throw new Error('Let’s keep it merry — try other initials');
      await Cloud.rpc('submit_guest_score', { p_round: round.id, p_score: score, p_initials: ini });
      const rows = await this.top(game), i = rows.findIndex(r => r.guest && r.name === ini && r.score === score);
      return { rank: i + 1, row: { id: 'r' + i, name: ini, score }, made: i >= 0 };
    }
    name = cleanName(name);
    if (!nameAllowed(name)) throw new Error('Let’s keep it merry — try another name');
    const r = await Cloud.rpc('submit_score', { p_round: round.id, p_score: score, p_name: name });
    const rank = r.rank <= BOARD_SIZE ? r.rank : 0;
    return { rank, row: { id: 'r' + (rank - 1), name, score }, made: rank > 0 };
  },
};
