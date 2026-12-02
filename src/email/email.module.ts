import { Module } from '@nestjs/common'
import { FileMailTransport, MailModule } from '@nestjs/mail'

// TODO: with several clubs, each club will set its own sender in its configuration.
const SENDER = 'Court Booking <reservations@court-booking.example>'

@Module({
  imports: [
    MailModule.forRoot({
      // TODO: a production transport (Amazon SES or SMTP); files are for development only.
      transport: new FileMailTransport({ directory: 'var/mail' }),
      from: SENDER,
    }),
  ],
})
export class EmailModule {}
