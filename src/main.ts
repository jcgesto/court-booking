import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module.js'
import { configureApp } from './app.setup.js'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  configureApp(app)
  // Closes the database pool (and other resources) on SIGTERM/SIGINT.
  app.enableShutdownHooks()
  await app.listen(process.env.PORT ?? 3000)
}
await bootstrap()
