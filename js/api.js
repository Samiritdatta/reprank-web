// Talks to the RepRank server (Supabase). All calls are Postgres functions in supabase/schema.sql.
// The server re-checks every activity and decides the XP that counts on the leaderboard.
import { CONFIG } from './config.js';

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function serverConfig(state) {
  const url = (state.server.url || CONFIG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (state.server.key || CONFIG.SUPABASE_ANON_KEY || '').trim();
  return { url, key, configured: !!(url && key) };
}

export async function rpc(state, fn, args = {}, { timeoutMs = 12000 } = {}) {
  const { url, key, configured } = serverConfig(state);
  if (!configured) throw new ApiError('not_configured', 0);
  const headers = { 'Content-Type': 'application/json', apikey: key };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // legacy anon JWT keys
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args), signal: ctrl.signal });
  } catch (e) {
    throw new ApiError('offline', 0);
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
  if (!res.ok) {
    const msg = (body && (body.message || body.error)) || `http_${res.status}`;
    throw new ApiError(String(msg), res.status, body && body.code);
  }
  return body;
}

const auth = (state) => ({ p_id: state.server.playerId, p_secret: state.server.secret });

export const api = {
  register: (state, name, color) => rpc(state, 'register_player', { p_name: name, p_color: color }),
  me: (state) => rpc(state, 'get_me', auth(state)),
  submit: (state, a) => rpc(state, 'submit_activity', {
    ...auth(state),
    p_client_id: a.id,
    p_kind: a.kind,
    p_amount: Math.round(a.amount),
    p_duration_ms: Math.round(a.durationMs || 0),
    p_confidence: a.confidence || 0,
    p_occurred_at: new Date(a.at).toISOString(),
    p_steps: Math.round(a.steps || 0),
  }),
  claimQuest: (state, a) => rpc(state, 'claim_quest', { ...auth(state), p_client_id: a.id, p_occurred_at: new Date(a.at).toISOString() }),
  leaderboard: (state, board) => rpc(state, 'get_leaderboard', { p_board: board, p_id: state.server.playerId, p_secret: state.server.secret }),
  addFriend: (state, code) => rpc(state, 'add_friend', { ...auth(state), p_code: code }),
  updateProfile: (state, name, color) => rpc(state, 'update_profile', { ...auth(state), p_name: name, p_color: color }),
  report: (state, targetName, reason) => rpc(state, 'report_player', { ...auth(state), p_target_name: targetName, p_reason: reason }),
  deletePlayer: (state) => rpc(state, 'delete_player', auth(state)),
  resetPlayer: (state) => rpc(state, 'reset_player', auth(state)),
};
