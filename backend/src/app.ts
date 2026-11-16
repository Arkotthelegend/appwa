import { type INestApplication, Module } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Access, AuthGuard, FirebaseAuth, PermissionGuard } from './auth';
import { ENV, loadEnvironment, type Environment } from './config';
import { Administration } from './administration';
import { Assets } from './assets';
import { AdminController, HealthController, IdentityController, PracticeController, WorkflowController } from './controllers';
import { Database } from './database';
import { ApiErrors } from './errors';
import { Practice } from './practice';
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
import { CompetitionAdminController, CompetitionController, CompetitionRateLimit } from './competition-controller';
import { CompetitionRankings } from './competition-rankings';
import { CompetitionReconcile } from './competition-reconcile';
import { Competitions } from './competitions';
import { Entitlements } from './entitlements';
import { PaymentController, PaymentAdminController, PaymentRateLimit, ProductsController, EntitlementController } from './payment-controller';
import { EvidenceStore } from './payment-evidence';
import { Payments } from './payments';
import { Support, SupportAdminController, SupportController } from './support';

@Module({
  controllers: [HealthController, IdentityController, AdminController, WorkflowController, PracticeController, LearningController,
    OfflineController, CompetitionController, CompetitionAdminController,
    PaymentController, PaymentAdminController, ProductsController, EntitlementController, SupportController, SupportAdminController],
  providers: [
    { provide: ENV, useFactory: loadEnvironment },
    Database, Questions, Practice, Explanations, Reports, Administration, Assets, FirebaseAuth, Access, AuthGuard, PermissionGuard,
    LearningClock, LearningSessions, LearningProgress,
    OfflineRateLimit, OfflineCursors, OfflinePacks, OfflineSync,
    Competitions, CompetitionAdmin, CompetitionRateLimit, CompetitionRankings, CompetitionReconcile,
    Payments, Entitlements, EvidenceStore, PaymentRateLimit, Support,
  ],
})
export class AppModule {}

export function configureApp(app: INestApplication, config: Environment) {
  app.use(helmet());
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.enableCors({
    origin: config.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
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
