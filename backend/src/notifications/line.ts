/**
 * LINE Messaging API (D13, D20). sendLine runs after commit, in parallel with the
 * email, with a 5 s timeout in the caller; a thrown error is logged there and never
 * fails the request.
 */
export const LINE_API = 'https://api.line.me/v2/bot/message';

function accessToken(): string {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('LINE_CHANNEL_ACCESS_TOKEN is not set');
  return token;
}

async function post(path: string, body: unknown): Promise<void> {
  const res = await fetch(`${LINE_API}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken()}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`LINE ${path} failed: ${res.status} ${text}`.trim());
  }
}

/** Push to one user, or multicast to several. Throws on a non-2xx response. */
export async function sendLine(
  lineUserIds: string[],
  message: string,
): Promise<void> {
  const ids = [...new Set(lineUserIds)];
  if (ids.length === 0) return;
  const messages = [{ type: 'text', text: message }];
  if (ids.length === 1) {
    await post('push', { to: ids[0], messages });
  } else {
    await post('multicast', { to: ids, messages });
  }
}

/** Answer a webhook event with its reply token. Throws on a non-2xx response. */
export async function replyLine(
  replyToken: string,
  text: string,
): Promise<void> {
  await post('reply', { replyToken, messages: [{ type: 'text', text }] });
}
