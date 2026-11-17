import 'reflect-metadata';
import 'dotenv/config';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule, configureApp } from './app';
import { ENV, type Environment } from './config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { abortOnError: false, logger: new ConsoleLogger({ json: true }) });
  const config = app.get<Environment>(ENV);
  configureApp(app, config);
  app.enableShutdownHooks();
  await app.listen(config.PORT, '0.0.0.0');
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error && error.message.startsWith('Invalid environment') ? error.message : 'API startup failed');
  process.exitCode = 1;
});
