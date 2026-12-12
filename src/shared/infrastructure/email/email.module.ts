import { Module } from '@nestjs/common'
import { FileMailTransport, MailModule } from '@nestjs/mail'

@Module({
  imports: [
    MailModule.forRoot({
      // TODO: a production transport (Amazon SES or SMTP); files are for development only.
      transport: new FileMailTransport({ directory: 'var/mail' }),
    }),
  ],
})
export class EmailModule {}
