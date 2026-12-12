/**
 * Dev only: listen to the private realtime topics of one user (D18).
 *   npm run realtime:listen -- <email> <password>
 * Logs in to the local backend, gets GET /realtime/token, subscribes to
 * user:<id> and admins (private) and prints each `changed` event.
 * Needs SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env.
 * The admins topic only delivers to an ADMIN; for a USER it stays silent.
 */
import 'dotenv/config';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';

const API = process.env.REALTIME_LISTEN_API ?? 'http://localhost:3001';

async function main(): Promise<void> {
  const [email, password] = process.argv.slice(2);
  if (!email || !password) {
    console.error('Usage: npm run realtime:listen -- <email> <password>');
    process.exit(1);
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    console.error(
      'Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env',
    );
    process.exit(1);
  }

  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!login.ok)
    throw new Error(`Login failed: ${login.status} ${await login.text()}`);
  const { accessToken, user } = (await login.json()) as {
    accessToken: string;
    user: { id: string; role: string; email: string };
  };

  const tokenRes = await fetch(`${API}/realtime/token`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!tokenRes.ok) {
    throw new Error(
      `GET /realtime/token failed: ${tokenRes.status} ${await tokenRes.text()}`,
    );
  }
  const { token, expiresAt } = (await tokenRes.json()) as {
    token: string;
    expiresAt: string;
  };
  console.log(
    `Logged in as ${user.email} (${user.role}), token valid until ${expiresAt}`,
  );

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await supabase.realtime.setAuth(token);

  const channels: RealtimeChannel[] = [`user:${user.id}`, 'admins'].map(
    (topic) =>
      supabase
        .channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, (message) => {
          console.log(
            `${new Date().toISOString()} [${topic}]`,
            JSON.stringify(message.payload),
          );
        })
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') console.log(`Subscribed to ${topic}`);
          else if (
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            console.error(
              `Subscribe ${topic}: ${status}${err ? ` - ${err.message}` : ''}`,
            );
          }
        }),
  );

  console.log('Listening. Ctrl+C to stop.');
  process.on('SIGINT', () => {
    void Promise.all(channels.map((c) => supabase.removeChannel(c))).finally(
      () => process.exit(0),
    );
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
