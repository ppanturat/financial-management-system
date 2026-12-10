import type { Role } from '../generated/prisma/client.js';

/** What the JWT guard puts on req.user and @CurrentUser() returns. */
export type AuthUser = { id: string; role: Role };

/** Access token claims. */
export type AccessTokenPayload = { sub: string; role: Role };

/** The `user` object from docs/api.md. */
export type UserDto = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  lineLinked: boolean;
};

export type AuthResponse = { accessToken: string; user: UserDto };
