import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Account } from './account-session.js';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';
import sharp from 'sharp';
import { z } from 'zod';

export const PHOTO_DIR = Symbol('photo directory');
const payload = z.strictObject({
  photo: z.base64().min(4).max(90000).nullable(),
});

export function photoPath(directory: string, id: string) {
  return join(
    directory,
    createHash('sha256').update(id).digest('hex') + '.jpg',
  );
}

@Controller('auth/photo')
@UseGuards(ThrottlerGuard)
export class PhotoController {
  constructor(
    @Inject(PHOTO_DIR) private readonly directory: string | null,
    @Inject(PrismaService) private readonly db: PrismaService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async get(@CurrentUser() user: Account) {
    if (this.directory === null) {
      const row = await this.db.profilePhoto.findUnique({
        where: { userId: user.id },
        select: { jpeg: true },
      });
      return { photo: row ? Buffer.from(row.jpeg).toString('base64') : null };
    }
    try {
      return {
        photo: await readFile(photoPath(this.directory, user.id), 'base64'),
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        return { photo: null };
      throw error;
    }
  }

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async save(@CurrentUser() user: Account, @Body() body: unknown) {
    const parsed = payload.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Foto inválida.');
    const userId = user.id;
    if (parsed.data.photo === null) {
      if (this.directory === null) {
        await this.db.profilePhoto.deleteMany({ where: { userId } });
      } else {
        await rm(photoPath(this.directory, userId), { force: true });
      }
      return { photo: null };
    }
    const input = Buffer.from(parsed.data.photo, 'base64');
    if (input[0] !== 255 || input[1] !== 216 || input[2] !== 255)
      throw new BadRequestException('Use uma foto JPEG.');
    let jpeg: Buffer;
    try {
      jpeg = await sharp(input, {
        limitInputPixels: 512 * 512,
        failOn: 'warning',
      })
        .rotate()
        .resize(224, 224, { fit: 'cover' })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestException('Foto inválida.');
    }
    if (this.directory === null) {
      const bytes = new Uint8Array(jpeg);
      await this.db.profilePhoto.upsert({
        where: { userId },
        create: { userId, jpeg: bytes },
        update: { jpeg: bytes },
        select: { userId: true },
      });
      return { photo: jpeg.toString('base64') };
    }
    const file = photoPath(this.directory, userId);
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const temp = file + '.' + randomUUID();
    try {
      await writeFile(temp, jpeg, { flag: 'wx', mode: 0o600 });
      await rename(temp, file);
    } finally {
      await rm(temp, { force: true });
    }
    return { photo: jpeg.toString('base64') };
  }
}
