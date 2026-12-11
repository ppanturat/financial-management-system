import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { LogoStorage, type UploadedLogo } from './logo-storage.js';
import { SettingsService } from './settings.service.js';

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  companyName: 'ABC Co., Ltd.',
  address: '123 Road, Bangkok',
  phone: '02-123-4567',
  email: 'hello@abc.example',
  taxId: '0105500000000',
  logoUrl: '',
  headerText: null,
  footerText: 'Thank you',
  bankName: 'Example Bank',
  bankAccountName: 'ABC Co., Ltd.',
  bankAccountNo: '123-4-56789-0',
  swiftCode: 'EXAMTHBK',
  financeEmail: 'finance@abc.example',
  defaultVatRate: new Prisma.Decimal('7'),
  defaultQuoteValidDays: 30,
  createdAt: new Date('2026-12-10T00:00:00.000Z'),
  updatedAt: new Date('2026-12-11T10:00:00.000Z'),
  ...overrides,
});

const file = (buffer: Buffer): UploadedLogo => ({
  buffer,
  size: buffer.length,
  mimetype: 'image/png',
  originalname: 'logo.png',
});

const missingRow = () =>
  new Prisma.PrismaClientKnownRequestError('Record not found', {
    code: 'P2025',
    clientVersion: 'test',
  });

function setup() {
  const calls: string[] = [];
  const prisma = {
    companySettings: {
      findUnique: vi.fn(async (_args?: unknown) => row() as unknown),
      update: vi.fn(async (_args?: unknown) => {
        calls.push('db');
        return row();
      }),
    },
  };
  const logos = {
    upload: vi.fn(async (_bytes?: unknown, _type?: unknown) => {
      calls.push('storage');
      return 'https://abc.supabase.co/storage/v1/object/public/company-assets/logo/x.png';
    }),
  };
  const service = new SettingsService(
    prisma as unknown as PrismaService,
    logos as unknown as LogoStorage,
  );
  /** The argument of the first update call. */
  const updateArgs = () =>
    prisma.companySettings.update.mock.calls[0][0] as {
      where: { id: number };
      data: Record<string, unknown>;
    };
  return { prisma, logos, service, calls, updateArgs };
}

describe('SettingsService.getCompany', () => {
  it('maps the row: the rate is a 2-decimal string, the date is ISO', async () => {
    const { service } = setup();
    expect(await service.getCompany()).toMatchObject({
      companyName: 'ABC Co., Ltd.',
      logoUrl: '',
      headerText: null,
      defaultVatRate: '7.00',
      defaultQuoteValidDays: 30,
      updatedAt: '2026-12-11T10:00:00.000Z',
    });
  });

  it('reads row 1', async () => {
    const { service, prisma } = setup();
    await service.getCompany();
    expect(prisma.companySettings.findUnique).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it('answers 404 when row 1 is missing', async () => {
    const { service, prisma } = setup();
    prisma.companySettings.findUnique.mockResolvedValue(null);
    await expect(service.getCompany()).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('SettingsService.updateCompany', () => {
  it('updates row 1 with only the fields that were sent', async () => {
    const { service, updateArgs } = setup();
    await service.updateCompany({ companyName: 'New name', defaultQuoteValidDays: 14 });
    const { where, data } = updateArgs();
    expect(where).toEqual({ id: 1 });
    expect(data).toMatchObject({ companyName: 'New name', defaultQuoteValidDays: 14 });
    // Left out = undefined = Prisma keeps the stored value.
    expect(data.address).toBeUndefined();
    expect(data.headerText).toBeUndefined();
    expect(data.footerText).toBeUndefined();
  });

  it.each([
    ['null', null],
    ['""', ''],
  ])('clears headerText and footerText on %s', async (_label, value) => {
    const { service, updateArgs } = setup();
    await service.updateCompany({ headerText: value, footerText: value });
    expect(updateArgs().data).toMatchObject({ headerText: null, footerText: null });
  });

  it('keeps headerText text as it is', async () => {
    const { service, updateArgs } = setup();
    await service.updateCompany({ headerText: 'Hello' });
    expect(updateArgs().data.headerText).toBe('Hello');
  });

  it('returns the updated settings', async () => {
    const { service } = setup();
    expect((await service.updateCompany({ phone: '1' })).defaultVatRate).toBe('7.00');
  });

  it('answers 404 when row 1 is missing (P2025)', async () => {
    const { service, prisma } = setup();
    prisma.companySettings.update.mockRejectedValue(missingRow());
    await expect(service.updateCompany({ phone: '1' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('does not hide other database errors', async () => {
    const { service, prisma } = setup();
    const boom = new Error('connection lost');
    prisma.companySettings.update.mockRejectedValue(boom);
    await expect(service.updateCompany({ phone: '1' })).rejects.toBe(boom);
  });
});

describe('SettingsService.uploadLogo', () => {
  it('answers 400 when no file was sent', async () => {
    const { service, logos } = setup();
    await expect(service.uploadLogo(undefined)).rejects.toBeInstanceOf(BadRequestException);
    expect(logos.upload).not.toHaveBeenCalled();
  });

  it('answers 400 for a GIF labelled image/png and never calls Storage', async () => {
    const { service, logos, prisma } = setup();
    const gif = file(Buffer.from('GIF89a......', 'ascii'));
    await expect(service.uploadLogo(gif)).rejects.toBeInstanceOf(BadRequestException);
    expect(logos.upload).not.toHaveBeenCalled();
    expect(prisma.companySettings.update).not.toHaveBeenCalled();
  });

  it('uploads to Storage first, then saves the URL, and returns it', async () => {
    const { service, logos, calls, updateArgs } = setup();
    const result = await service.uploadLogo(file(PNG_BYTES));
    const url = 'https://abc.supabase.co/storage/v1/object/public/company-assets/logo/x.png';
    expect(result).toEqual({ logoUrl: url });
    expect(logos.upload).toHaveBeenCalledWith(PNG_BYTES, { ext: 'png', mime: 'image/png' });
    expect(calls).toEqual(['storage', 'db']);
    expect(updateArgs()).toEqual({ where: { id: 1 }, data: { logoUrl: url } });
  });

  it('leaves the database untouched when Storage fails', async () => {
    const { service, logos, prisma } = setup();
    logos.upload.mockRejectedValue(new Error('storage down'));
    await expect(service.uploadLogo(file(PNG_BYTES))).rejects.toThrow('storage down');
    expect(prisma.companySettings.update).not.toHaveBeenCalled();
  });

  it('answers 404 when row 1 is missing (P2025)', async () => {
    const { service, prisma } = setup();
    prisma.companySettings.update.mockRejectedValue(missingRow());
    await expect(service.uploadLogo(file(PNG_BYTES))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
