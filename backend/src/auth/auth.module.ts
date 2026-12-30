import { DatabaseSessions } from './database-sessions.js';
import { CloseAccountController } from './close-account.controller.js';
import { PhotoController, PHOTO_DIR } from './photo.controller.js';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SplitController } from '../farms/split.controller.js';
import { PasswordRecovery } from './password-recovery.js';
import { Module } from '@nestjs/common';
import { InvitationsController } from '../farms/invitations.controller.js';
import { InvitationsService } from '../farms/invitations.service.js';
import { SeasonsController } from '../farms/seasons.controller.js';
import { SalesController } from '../farms/sales.controller.js';
import { HarvestsController } from '../farms/harvests.controller.js';
import { MovementsController } from '../farms/movements.controller.js';
import { FarmsController } from '../farms/farms.controller.js';
import { AccountSession } from './account-session.js';
import { localOrigins, trustedOrigins } from '../local-expo.js';
import { AuthenticationModule } from '@nestjs/authentication';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

import { ThrottlerModule } from '@nestjs/throttler';
import { VerificationCodes } from './verification-codes.js';
import { VerificationMail } from './verification-mail.js';

@Module({
  imports: [
    PrismaModule,
    AuthenticationModule.forRoot({
      session: {
        trustedOrigins,
        cookie: {
          secure: !localOrigins.length,
          sameSite: 'strict',
          path: '/auth',
        },
        cookieName: 'agromanage_session',
        absoluteTtl: '7d',
        idleTtl: '1d',
      },
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }]),
  ],
  controllers: [
    AuthController,
    CloseAccountController,
    PhotoController,
    FarmsController,
    SplitController,
    MovementsController,
    HarvestsController,
    SalesController,
    SeasonsController,
    InvitationsController,
  ],
  providers: [
    AuthService,
    PasswordRecovery,
    {
      provide: PHOTO_DIR,
      useValue:
        process.env.NODE_ENV === 'production'
          ? null
          : process.env.PHOTO_DIR || join(homedir(), '.agromanage', 'photos'),
    },
    VerificationCodes,
    VerificationMail,
    ...(process.env.NODE_ENV === 'production' ? [DatabaseSessions] : []),
    AccountSession,
    InvitationsService,
  ],
})
export class AuthModule {}
