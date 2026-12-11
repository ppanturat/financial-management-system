import {
  BadGatewayException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { detectLogoType, LOGO_BUCKET, LogoStorage } from './logo-storage.js';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const ascii = (text: string) => Uint8Array.from(Buffer.from(text, 'ascii'));

describe('detectLogoType', () => {
  it('recognises a PNG by its signature', () => {
    expect(detectLogoType(PNG)).toEqual({ ext: 'png', mime: 'image/png' });
  });

  it('recognises a JPG by its signature', () => {
    expect(detectLogoType(JPG)).toEqual({ ext: 'jpg', mime: 'image/jpeg' });
  });

  it.each([
    ['a GIF', ascii('GIF89a......')],
    ['an empty file', new Uint8Array()],
    ['two bytes of a JPG signature', Uint8Array.from([0xff, 0xd8])],
    ['text', ascii('hello world, I am not an image')],
    ['a PNG signature cut short', PNG.slice(0, 7)],
  ])('rejects %s', (_label, bytes) => {
    expect(detectLogoType(bytes)).toBeNull();
  });
});

describe('LogoStorage.upload', () => {
  const storage = new LogoStorage();
  const fetchMock = vi.fn();
  const png = { ext: 'png', mime: 'image/png' } as const;
  const jpg = { ext: 'jpg', mime: 'image/jpeg' } as const;

  /** The url and init of the first fetch call. */
  const firstCall = () =>
    fetchMock.mock.calls[0] as [
      string,
      { method: string; headers: Record<string, string>; body: Uint8Array },
    ];

  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://abc.supabase.co/';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
  });

  it('uploads to the company-assets bucket and returns the public URL', async () => {
    const url = await storage.upload(PNG, png);

    const [uploadUrl, init] = firstCall();
    expect(uploadUrl).toMatch(
      new RegExp(
        `^https://abc\\.supabase\\.co/storage/v1/object/${LOGO_BUCKET}/logo/[0-9a-f-]{36}\\.png$`,
      ),
    );
    expect(init.method).toBe('POST');
    expect(init.headers.apikey).toBe('sb_secret_test');
    expect(init.headers['Content-Type']).toBe('image/png');
    expect(Array.from(init.body)).toEqual(Array.from(PNG));
    expect(url).toBe(
      uploadUrl.replace('/storage/v1/object/', '/storage/v1/object/public/'),
    );
  });

  it('does not send Authorization for a new-style sb_secret_ key', async () => {
    await storage.upload(PNG, png);
    expect(firstCall()[1].headers.Authorization).toBeUndefined();
  });

  it('also sends Authorization for a legacy JWT key', async () => {
    process.env.SUPABASE_SECRET_KEY = 'eyJhbGciOi.legacy.key';
    await storage.upload(PNG, png);
    expect(firstCall()[1].headers.Authorization).toBe('Bearer eyJhbGciOi.legacy.key');
  });

  it('uses a new object name every time and the right extension', async () => {
    const first = await storage.upload(PNG, png);
    const second = await storage.upload(JPG, jpg);
    expect(first).not.toBe(second);
    expect(second).toMatch(/\.jpg$/);
  });

  it.each([
    ['SUPABASE_URL', 'SUPABASE_URL'],
    ['SUPABASE_SECRET_KEY', 'SUPABASE_SECRET_KEY'],
  ])('answers 503 and never calls Storage when %s is missing', async (_l, name) => {
    delete process.env[name];
    await expect(storage.upload(PNG, png)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 502 when Storage refuses the upload', async () => {
    fetchMock.mockResolvedValue(new Response('Bucket not found', { status: 404 }));
    await expect(storage.upload(PNG, png)).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('answers 502 when Storage cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(storage.upload(PNG, png)).rejects.toBeInstanceOf(BadGatewayException);
  });
});
