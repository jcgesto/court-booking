import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { AppController } from './app.controller.js'
import { DatabaseModule } from './database/database.module.js'
import { ReservationsModule } from './reservations/reservations.module.js'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    ReservationsModule,
  ],
  controllers: [AppController],
  providers: [],
})
export class AppModule {}
