import { type INestApplication, Module } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Access, AuthGuard, FirebaseAuth, FirebaseIdTokens, PermissionGuard } from './auth';
import { ENV, loadEnvironment, type Environment } from './config';
import { AccountDeletion } from './account-deletion';
import { Administration } from './administration';
import { Assets } from './assets';
import { AdminController, HealthController, IdentityController, PracticeController, WorkflowController } from './controllers';
import { Database } from './database';
import { ApiErrors } from './errors';
import { Practice } from './practice';
import { ProfilePhotoController, ProfilePhotoRateLimit, rankingPhotoVisibilityHeader } from './profile-photo';
import { Questions } from './questions';
import { Explanations } from './explanations';
import { Reports } from './reports';
import { LearningController } from './learning-controller';
import { LearningProgress } from './learning-progress';
import { LearningClock, LearningSessions } from './learning-sessions';
import { OfflineController, OfflineRateLimit } from './offline-controller';
import { OfflineCursors } from './offline-cursors';
import { OfflinePacks } from './offline-packs';
import { OfflineSync } from './offline-sync';
import { CompetitionAdmin } from './competition-admin';
import { CompetitionAdminController, CompetitionController, CompetitionRateLimit, rankingPhotosHeader } from './competition-controller';
import { CustomCompetitionAdminController, CustomCompetitionController } from './custom-competition-controller';
import { CustomCompetitions } from './custom-competitions';
import { CompetitionRankings } from './competition-rankings';
import { CompetitionReconcile } from './competition-reconcile';
import { Competitions } from './competitions';
import { Curriculum } from './curriculum';
import { DailyExamService } from './daily-exam';
import { DailyExamAdmin } from './daily-exam-admin';
import { DailyExamAdminController, DailyExamController, DailyExamSchedulerController } from './daily-exam-controller';
import { DailyExamGenerator } from './daily-exam-generator';
import { DailyExamScheduler } from './daily-exam-scheduler';
import { Entitlements } from './entitlements';
import { Membership } from './membership';
import { PaymentController, PaymentAdminController, PaymentRateLimit, ProductsController, EntitlementController } from './payment-controller';
import { EvidenceStore } from './payment-evidence';
import { Payments } from './payments';
import { Support, SupportAdminController, SupportController } from './support';
import { loadSupportAiConfig, SUPPORT_AI_ENV, SUPPORT_AI_PROVIDER, SupportAi, supportAiProvider } from './support-ai';
import { SupportChat } from './support-chat';
import { SupportKnowledge } from './support-knowledge';
import { GitHubImportController } from './github-import-controller';
import { GitHubQuestionImports } from './github-question-imports';
import { GitHubQuestionSource } from './github-question-source';
import { GrammarNotesAdminController, GrammarNotesController } from './grammar-controller';
import { NotesController } from './notes-controller';
import { AppReleaseController } from './app-release-controller';
import { AppTextController } from './app-text-controller';
import { AnnouncementsAdminController, Notifications, NotificationsController } from './notifications';
import { GrammarNotes } from './grammar-notes';
import { LegalController } from './legal-controller';

@Module({
  controllers: [NotesController, AppTextController, AppReleaseController, LegalController, HealthController, IdentityController, ProfilePhotoController, AdminController, GitHubImportController, WorkflowController, PracticeController, LearningController,
    OfflineController, CompetitionController, CompetitionAdminController,
    CustomCompetitionController, CustomCompetitionAdminController,
    DailyExamController, DailyExamAdminController, DailyExamSchedulerController,
    PaymentController, PaymentAdminController, ProductsController, EntitlementController, SupportController, SupportAdminController,
    GrammarNotesController, GrammarNotesAdminController,
    NotificationsController, AnnouncementsAdminController],
  providers: [
    { provide: ENV, useFactory: loadEnvironment },
    Database, AccountDeletion, Notifications, Questions, GitHubQuestionImports, GitHubQuestionSource, GrammarNotes, Practice, ProfilePhotoRateLimit, Explanations, Reports, Administration, Assets, FirebaseAuth, FirebaseIdTokens, Access, AuthGuard, PermissionGuard,
    Curriculum,
    LearningClock, LearningSessions, LearningProgress,
    OfflineRateLimit, OfflineCursors, OfflinePacks, OfflineSync,
    Competitions, CompetitionAdmin, CompetitionRateLimit, CompetitionRankings, CompetitionReconcile,
    CustomCompetitions,
    DailyExamGenerator, DailyExamScheduler, DailyExamService, DailyExamAdmin,
    Payments, Entitlements, Membership, EvidenceStore, PaymentRateLimit, Support, SupportKnowledge, SupportChat, SupportAi,
    { provide: SUPPORT_AI_ENV, useFactory: loadSupportAiConfig },
    { provide: SUPPORT_AI_PROVIDER, useFactory: supportAiProvider, inject: [SUPPORT_AI_ENV] },
  ],
})
export class AppModule {}

export function configureApp(app: INestApplication, config: Environment) {
  const expressApp = app.getHttpAdapter()?.getInstance?.();
  if (expressApp && typeof expressApp.set === 'function') {
    expressApp.set('trust proxy', 1);
  }
  app.use(helmet());
  let publicRateMinute = 0;
  const publicRateCounts = new Map<string, number>();
  app.use((request: Request, response: Response, next: NextFunction) => {
    if ((request.method === 'GET' || request.method === 'HEAD') &&
        /^\/v1\/(?:notes(?:\/|$)|app-text(?:\/|$)|app-release(?:\/|$))/.test(request.path)) {
      const minute = Math.floor(Date.now() / 60_000);
      if (minute !== publicRateMinute) {
        publicRateMinute = minute;
        publicRateCounts.clear();
      }
      const key = request.ip || request.socket.remoteAddress || 'unknown';
      const count = publicRateCounts.get(key) ?? 0;
      if (count >= 240 || (count === 0 && publicRateCounts.size >= 4096)) {
        response.status(429).json({
          statusCode: 429,
          code: 'RATE_LIMITED',
          message: 'Too many requests. Retry shortly.',
        });
        return;
      }
      publicRateCounts.set(key, count + 1);
    }
    next();
  });
  app.use('/v1/admin/notes', json({ limit: '5mb' }));
  app.use('/v1/admin/app-text', json({ limit: '1mb' }));
  app.use('/legal/delete-account', urlencoded({ extended: false, limit: '8kb' }));
  // Explicitly register global parsers after path-scoped limits: NestJS skips default
  // body parsers when any layer named jsonParser / urlencodedParser is already on router.stack.
  app.use(json());
  app.use(urlencoded({ extended: true }));
  app.use((_request: Request, response: Response, next: NextFunction) => {
    const requestId = randomUUID();
    response.locals.requestId = requestId;
    response.setHeader('X-Request-Id', requestId);
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.enableCors({
    origin: config.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'If-Match', rankingPhotosHeader, 'X-Reed-Support-Entry', 'X-Reed-Distribution'],
    exposedHeaders: ['X-Request-Id', 'ETag', rankingPhotoVisibilityHeader],
  });
  app.useGlobalFilters(new ApiErrors());
  if (config.ENABLE_SWAGGER) {
    const builder = new DocumentBuilder().setTitle('Myanmar Practice API').setVersion('1.0').addBearerAuth().build();
    SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, builder), {
      // Use the standalone spec with an OpenAPI client. Keep the API's strict CSP.
      ui: false,
      jsonDocumentUrl: '/docs/openapi.json',
    });
  }
}
