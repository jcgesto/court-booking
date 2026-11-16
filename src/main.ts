import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module.js'
import { StandardSchemaValidationPipe } from '@nestjs/common'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  app.useGlobalPipes(new StandardSchemaValidationPipe({}))
  // Closes the database pool (and other resources) on SIGTERM/SIGINT.
  app.enableShutdownHooks()
  await app.listen(process.env.PORT ?? 3000)
}
await bootstrap()
