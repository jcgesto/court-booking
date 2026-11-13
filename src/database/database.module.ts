import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DrizzleModule } from '@nestjs/drizzle'
import { drizzle } from 'drizzle-orm/node-postgres'
import { postgresConnection } from './database.config.js'
import { relations } from './relations.js'

@Module({
  imports: [
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        drizzle,
        connection: postgresConnection((name) =>
          config.getOrThrow<string>(name),
        ),
        relations,
      }),
    }),
  ],
})
export class DatabaseModule {}
