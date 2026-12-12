import type { AuthUser } from '../auth/index.js';
import { RealtimeController } from './realtime.controller.js';
import type { RealtimeService } from './realtime.service.js';

describe('RealtimeController', () => {
  it('GET /realtime/token returns the token for the logged-in user', async () => {
    const user: AuthUser = { id: 'u1', role: 'USER' };
    const result = { token: 't', expiresAt: '2026-12-12T04:00:00.000Z' };
    const realtime = { issueToken: vi.fn(async () => result) };
    const controller = new RealtimeController(
      realtime as unknown as RealtimeService,
    );
    await expect(controller.token(user)).resolves.toEqual(result);
    expect(realtime.issueToken).toHaveBeenCalledWith(user);
  });
});
