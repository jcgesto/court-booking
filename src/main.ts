import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module.js'
import { appOptions, configureApp } from './app.setup.js'

async function bootstrap() {
  const app = await NestFactory.create(AppModule, appOptions)
  configureApp(app)
  // Without it, Nest ignores SIGTERM and SIGINT, so the database pool is never closed.
  app.enableShutdownHooks()
  await app.listen(process.env.PORT ?? 3000)
}
await bootstrap()
