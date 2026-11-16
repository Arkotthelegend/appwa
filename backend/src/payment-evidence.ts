import { createHash } from 'node:crypto';
import { BadRequestException, HttpException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import sharp from 'sharp';
import type { UploadedImage } from './assets';
import { ENV, type Environment } from './config';

export const maxEvidenceBytes = 5 * 1024 * 1024;
const formats: Record<string, string> = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };

export async function checkEvidence(file: UploadedImage | undefined, limit: number) {
  if ((file?.buffer.length ?? 0) > limit) throw new HttpException('Screenshot exceeds the configured size limit', 413);
  if (!file?.buffer.length || !Object.hasOwn(formats, file.mimetype)) {
    throw new BadRequestException('Choose a JPEG, PNG or WebP screenshot');
  }
  try {
    const decoder = sharp(file.buffer, { limitInputPixels: 16_000_000, failOn: 'warning' });
    const info = await decoder.metadata();
    if (info.format !== formats[file.mimetype] || (info.pages ?? 1) !== 1) throw new Error();
    // Decode fully and strip metadata. Lossless WebP preserves receipt text.
    const bytes = await decoder.rotate().webp({ lossless: true }).toBuffer();
    if (bytes.length > limit) throw new Error();
    return { bytes, hash: createHash('sha256').update(bytes).digest('hex') };
  } catch {
    throw new BadRequestException('Choose a readable static screenshot that fits the size limit after processing');
  }
}

@Injectable()
export class EvidenceStore {
  constructor(@Inject(ENV) private readonly env: Environment) {}

  async put(path: string, bytes: Buffer) {
    await this.call('object/payment-evidence/' + path, 'POST', new Uint8Array(bytes), {
      'Content-Type': 'image/webp', 'Cache-Control': 'max-age=0', 'x-upsert': 'true',
    });
  }

  async get(path: string) {
    const response = await this.call('object/authenticated/payment-evidence/' + path, 'GET');
    return Buffer.from(await response.arrayBuffer());
  }

  async remove(path: string) {
    try { await this.call('object/payment-evidence/' + path, 'DELETE'); }
    catch (error) { if (!(error instanceof NotFoundException)) throw error; }
  }

  private async call(path: string, method: string, body?: BodyInit, headers?: Record<string, string>) {
    if (!this.env.SUPABASE_STORAGE_URL || !this.env.SUPABASE_STORAGE_KEY) {
      throw new ServiceUnavailableException('Evidence storage is temporarily unavailable');
    }
    const key = this.env.SUPABASE_STORAGE_KEY;
    let response: Response;
    try {
      response = await fetch(this.env.SUPABASE_STORAGE_URL + '/storage/v1/' + path, {
        method, body, headers: { apikey: key, ...(!key.startsWith('sb_secret_') && { Authorization: 'Bearer ' + key }), ...headers },
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20_000),
      });
    } catch { throw new ServiceUnavailableException('Evidence storage is temporarily unavailable'); }
    if (method !== 'POST' && [400, 404].includes(response.status)) {
      const payload = await response.json().catch(() => null);
      if (['NoSuchKey', 'not_found'].includes(payload?.code ?? payload?.error) ||
          (payload?.statusCode === '404' && payload?.message === 'Object not found')) {
        throw new NotFoundException('Screenshot unavailable');
      }
    }
    if (!response.ok) throw new ServiceUnavailableException('Evidence storage is temporarily unavailable');
    return response;
  }
}
