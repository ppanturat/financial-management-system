// Seeds one ADMIN user and company_settings row 1. Safe to run more than once.
// Run with: npm run db:seed (uses DIRECT_URL, falls back to DATABASE_URL).
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '../src/generated/prisma/client.js';

const BCRYPT_ROUNDS = 12;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function main(): Promise<void> {
  const connectionString = process.env.DIRECT_URL ?? required('DATABASE_URL');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  try {
    const email = required('SEED_ADMIN_EMAIL').trim().toLowerCase();
    const password = required('SEED_ADMIN_PASSWORD');
    const name = process.env.SEED_ADMIN_NAME ?? 'Admin';

    // Existing user: make sure it is an active ADMIN, but never reset the password.
    const admin = await prisma.user.upsert({
      where: { email },
      update: { role: 'ADMIN', isActive: true },
      create: {
        email,
        name,
        role: 'ADMIN',
        passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      },
    });

    // Placeholder values; the admin fills them in on the settings page. Never overwritten.
    await prisma.companySettings.upsert({
      where: { id: 1 },
      update: {},
      create: {
        id: 1,
        companyName: '',
        address: '',
        phone: '',
        email: '',
        taxId: '',
        logoUrl: '',
        bankName: '',
        bankAccountName: '',
        bankAccountNo: '',
        swiftCode: '',
        financeEmail: '',
      },
    });

    console.log(`Seeded admin ${admin.email} and company_settings row 1`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
