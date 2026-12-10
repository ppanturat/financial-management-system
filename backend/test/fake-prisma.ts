import bcrypt from 'bcryptjs';

type FakeUser = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'ADMIN' | 'USER';
  isActive: boolean;
  lineUserId: string | null;
};
type FakeToken = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
};

/** Just enough of PrismaService for the auth flow, kept in memory. */
export function createFakePrisma() {
  const users: FakeUser[] = [];
  const tokens: FakeToken[] = [];
  const logs: { actorId: string; action: string }[] = [];
  let seq = 0;

  const prisma = {
    users,
    tokens,
    logs,
    addUser(
      u: Partial<FakeUser> & { email: string; password: string },
    ): FakeUser {
      const user: FakeUser = {
        id: `00000000-0000-0000-0000-00000000000${++seq}`,
        name: u.name ?? 'Test User',
        email: u.email,
        passwordHash: bcrypt.hashSync(u.password, 4),
        role: u.role ?? 'USER',
        isActive: u.isActive ?? true,
        lineUserId: u.lineUserId ?? null,
      };
      users.push(user);
      return user;
    },
    user: {
      findUnique: async ({
        where,
      }: {
        where: { email?: string; id?: string };
      }) =>
        users.find((u) =>
          where.email ? u.email === where.email : u.id === where.id,
        ) ?? null,
    },
    refreshToken: {
      create: async ({
        data,
      }: {
        data: Omit<FakeToken, 'id' | 'revokedAt'>;
      }) => {
        const row = { ...data, id: `t${++seq}`, revokedAt: null };
        tokens.push(row);
        return row;
      },
      findFirst: async ({ where }: { where: { tokenHash: string } }) => {
        const row = tokens.find((t) => t.tokenHash === where.tokenHash);
        return row
          ? { ...row, user: users.find((u) => u.id === row.userId)! }
          : null;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: Partial<FakeToken>;
        data: { revokedAt: Date };
      }) => {
        const hits = tokens.filter((t) =>
          Object.entries(where).every(
            ([k, v]) => t[k as keyof FakeToken] === v,
          ),
        );
        hits.forEach((t) => (t.revokedAt = data.revokedAt));
        return { count: hits.length };
      },
    },
    activityLog: {
      create: async ({
        data,
      }: {
        data: { actorId: string; action: string };
      }) => {
        logs.push(data);
        return data;
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> =>
      fn(prisma),
  };
  return prisma;
}
