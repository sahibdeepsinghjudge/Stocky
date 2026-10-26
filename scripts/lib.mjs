// Shared helpers for the local backend test scripts.
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const MAILPIT = 'http://127.0.0.1:54324';
// Local means this Mac: 127.0.0.1 or its private Wi-Fi address (for testing on a phone).
assert.ok(/\/\/(127\.0\.0\.1|localhost|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url ?? ''), 'Only run this against local Supabase');

export const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function codeFor(email) {
  for (let i = 0; i < 20; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const { messages = [] } = await res.json();
    if (messages.length) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
      const match = (msg.Text || msg.HTML).match(/\b(\d{6})\b/);
      if (match) return match[1];
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No code email for ${email}`);
}

export async function signUp(name) {
  const email = `${name.toLowerCase()}+${Date.now()}@stocky.test`;
  const sb = client();
  let { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  assert.ifError(error);
  const token = await codeFor(email);
  ({ error } = await sb.auth.verifyOtp({ email, token: '000000', type: 'email' }));
  assert.ok(error, 'A wrong code must be rejected');
  const { data, error: verifyError } = await sb.auth.verifyOtp({ email, token, type: 'email' });
  assert.ifError(verifyError);
  const uid = data.user.id;
  const profile = await sb.from('profiles').select('display_name, onboarded_at').eq('id', uid).single();
  assert.ifError(profile.error);
  assert.equal(profile.data.display_name, null, 'New profile starts without a name');
  const named = await sb.from('profiles').update({ display_name: name }).eq('id', uid);
  assert.ifError(named.error);
  return { sb, uid, email };
}

export const step = (label) => console.log(`✓ ${label}`);
