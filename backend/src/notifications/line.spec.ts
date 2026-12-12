import { LINE_API, replyLine, sendLine } from './line.js';

const fetchMock = vi.fn();
const ok = () => new Response('{}', { status: 200 });

beforeEach(() => {
  vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', 'test-token');
  fetchMock.mockReset().mockResolvedValue(ok());
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function call(i = 0) {
  const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit];
  return {
    url,
    headers: init.headers as Record<string, string>,
    body: JSON.parse(init.body as string) as unknown,
  };
}

describe('sendLine', () => {
  it('pushes a text message to one user with the access token', async () => {
    await sendLine(['U1'], 'Q-20261212-0001 was approved');
    const { url, headers, body } = call();
    expect(url).toBe(`${LINE_API}/push`);
    expect(headers.Authorization).toBe('Bearer test-token');
    expect(body).toEqual({
      to: 'U1',
      messages: [{ type: 'text', text: 'Q-20261212-0001 was approved' }],
    });
  });

  it('multicasts to several users, without duplicates', async () => {
    await sendLine(['U1', 'U2', 'U1'], 'x was submitted');
    const { url, body } = call();
    expect(url).toBe(`${LINE_API}/multicast`);
    expect(body).toEqual({
      to: ['U1', 'U2'],
      messages: [{ type: 'text', text: 'x was submitted' }],
    });
  });

  it('sends nothing for no ids', async () => {
    await sendLine([], 'x');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws on a 4xx with the status', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"message":"bad"}', { status: 400 }),
    );
    await expect(sendLine(['U1'], 'x')).rejects.toThrow(/400/);
  });

  it('throws without a token', async () => {
    vi.stubEnv('LINE_CHANNEL_ACCESS_TOKEN', '');
    await expect(sendLine(['U1'], 'x')).rejects.toThrow(
      /LINE_CHANNEL_ACCESS_TOKEN/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('replyLine', () => {
  it('replies with the reply token', async () => {
    await replyLine('r1', 'Linked');
    const { url, body } = call();
    expect(url).toBe(`${LINE_API}/reply`);
    expect(body).toEqual({
      replyToken: 'r1',
      messages: [{ type: 'text', text: 'Linked' }],
    });
  });
});
