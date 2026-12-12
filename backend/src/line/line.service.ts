import { randomInt } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { replyLine } from '../notifications/line.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LinkCodeResponse, LineWebhookBody } from './line.types.js';

export const LINK_CODE_TTL_MS = 10 * 60 * 1000;
// No 0/O, 1/I/L: easy to read off the screen and type into LINE.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const CODE_PATTERN = new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`);

export function newLinkCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++)
    code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

@Injectable()
export class LineService {
  private readonly logger = new Logger(LineService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** A new code replaces the old one. Retries if another user holds the same unexpired code. */
  async createLinkCode(
    userId: string,
    now = new Date(),
  ): Promise<LinkCodeResponse> {
    let code = newLinkCode();
    for (let i = 0; i < 5; i++) {
      const taken = await this.prisma.user.findFirst({
        where: {
          lineLinkCode: code,
          lineLinkExpiresAt: { gt: now },
          NOT: { id: userId },
        },
        select: { id: true },
      });
      if (!taken) break;
      code = newLinkCode();
    }
    const expiresAt = new Date(now.getTime() + LINK_CODE_TTL_MS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { lineLinkCode: code, lineLinkExpiresAt: expiresAt },
    });
    return {
      code,
      expiresAt: expiresAt.toISOString(),
      addFriendUrl: process.env.LINE_ADD_FRIEND_URL?.trim() ?? '',
    };
  }

  async unlink(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lineUserId: null, lineLinkCode: null, lineLinkExpiresAt: null },
    });
  }

  /** Links the sender of each text message that is an unexpired code. Never throws for one event. */
  async handleWebhook(body: LineWebhookBody, now = new Date()): Promise<void> {
    for (const event of body.events ?? []) {
      if (event.type !== 'message' || event.message?.type !== 'text') continue;
      const lineUserId = event.source?.userId;
      const code = event.message.text?.trim().toUpperCase() ?? '';
      if (!lineUserId || !CODE_PATTERN.test(code)) continue;
      try {
        await this.link(lineUserId, code, event.replyToken, now);
      } catch (error) {
        this.logger.error(
          `LINE link failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  private async link(
    lineUserId: string,
    code: string,
    replyToken: string | undefined,
    now: Date,
  ): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { lineLinkCode: code, lineLinkExpiresAt: { gt: now } },
      select: { id: true },
    });
    if (!user) return;
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lineUserId, lineLinkCode: null, lineLinkExpiresAt: null },
    });
    if (replyToken) await replyLine(replyToken, 'Linked');
  }
}
