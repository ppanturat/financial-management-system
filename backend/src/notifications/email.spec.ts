import { createTransport } from 'nodemailer';
import { buildEmail, sendEmail, smtpConfig } from './email.js';
import type { NotifyEvent } from './notifications.types.js';

const sendMail = vi.fn(async () => undefined);
vi.mock('nodemailer', () => ({
  createTransport: vi.fn(() => ({ sendMail })),
}));

const env = { SMTP_HOST: 'h', SMTP_USER: 'u@x.test', SMTP_PASS: 'p' };
const event: NotifyEvent = {
  action: 'REJECTED',
  docType: 'QUOTATION',
  docId: 'doc-1',
  docNumber: 'Q-20261212-0001',
  actorId: 'admin-1',
  ownerId: 'owner-1',
  reason: 'Wrong price',
};
const summary = { customerName: 'ABC', total: { toFixed: () => '1234567.50' } };

describe('smtpConfig', () => {
  it.each(['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'])(
    'is null without %s',
    (name) => {
      expect(smtpConfig({ ...env, [name]: ' ' })).toBeNull();
    },
  );

  it('defaults the port and sender, and trims the APP_URL slash', () => {
    expect(smtpConfig({ ...env, APP_URL: 'https://app.test/' })).toMatchObject({
      port: 465,
      from: 'u@x.test',
      appUrl: 'https://app.test',
    });
  });
});

describe('buildEmail', () => {
  it('lists the document, customer, total, reason and link', () => {
    expect(buildEmail(event, summary, 'https://app.test')).toEqual({
      subject: 'Q-20261212-0001 was rejected',
      text: [
        'Q-20261212-0001 was rejected.',
        '',
        'Document: Quotation Q-20261212-0001',
        'Customer: ABC',
        'Total: THB 1,234,567.50',
        'Reason: Wrong price',
        '',
        'Open it: https://app.test/quotations/doc-1',
      ].join('\n'),
    });
  });

  it('has no link without APP_URL', () => {
    expect(buildEmail(event, summary).text).not.toContain('Open it');
  });
});

describe('sendEmail', () => {
  it('uses TLS on 465, the 5 s timeouts and one message to all', async () => {
    await sendEmail(smtpConfig(env)!, ['a@x.test', 'b@x.test'], {
      subject: 's',
      text: 't',
    });
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        secure: true,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 5000,
      }),
    );
    expect(sendMail).toHaveBeenCalledWith({
      from: 'u@x.test',
      to: ['a@x.test', 'b@x.test'],
      subject: 's',
      text: 't',
    });
  });
});
