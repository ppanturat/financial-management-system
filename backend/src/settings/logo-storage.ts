import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export const LOGO_BUCKET = 'company-assets';
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const STORAGE_TIMEOUT_MS = 10_000;

/** The part of a multer file (memory storage) we use. Local type: @types/multer is not installed. */
export type UploadedLogo = {
  buffer: Buffer;
  size: number;
  mimetype: string;
  originalname: string;
};

export type LogoType = { ext: 'png' | 'jpg'; mime: 'image/png' | 'image/jpeg' };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG_SIGNATURE = [0xff, 0xd8, 0xff];

const startsWith = (bytes: Uint8Array, signature: number[]): boolean =>
  bytes.length >= signature.length && signature.every((b, i) => bytes[i] === b);

/** Looks at the first bytes, not at the client's Content-Type or file name. null = not a PNG or JPG. */
export function detectLogoType(bytes: Uint8Array): LogoType | null {
  if (startsWith(bytes, PNG_SIGNATURE)) return { ext: 'png', mime: 'image/png' };
  if (startsWith(bytes, JPG_SIGNATURE)) return { ext: 'jpg', mime: 'image/jpeg' };
  return null;
}

@Injectable()
export class LogoStorage {
  private readonly log = new Logger(LogoStorage.name);

  /** Uploads under a new name and returns the public URL. Never overwrites, so no cached old logo. */
  async upload(bytes: Uint8Array, type: LogoType): Promise<string> {
    const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, '');
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!baseUrl || !key) {
      this.log.error('SUPABASE_URL or SUPABASE_SECRET_KEY is not set');
      throw new ServiceUnavailableException('Logo upload is not configured');
    }

    const objectPath = `logo/${randomUUID()}.${type.ext}`;
    const headers: Record<string, string> = {
      apikey: key,
      'Content-Type': type.mime,
      'Cache-Control': 'max-age=31536000',
    };
    // Legacy service_role keys are JWTs and go in Authorization too; sb_secret_ keys are not JWTs.
    if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

    let res: Response;
    try {
      res = await fetch(`${baseUrl}/storage/v1/object/${LOGO_BUCKET}/${objectPath}`, {
        method: 'POST',
        headers,
        body: new Uint8Array(bytes),
        signal: AbortSignal.timeout(STORAGE_TIMEOUT_MS),
      });
    } catch (err) {
      this.log.error(`Storage upload failed: ${String(err)}`);
      throw new BadGatewayException('Could not reach file storage');
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      this.log.error(`Storage upload returned ${res.status}: ${detail}`);
      throw new BadGatewayException('File storage refused the upload');
    }
    return `${baseUrl}/storage/v1/object/public/${LOGO_BUCKET}/${objectPath}`;
  }
}
