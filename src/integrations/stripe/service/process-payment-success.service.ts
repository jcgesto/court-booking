import { Injectable } from '@nestjs/common'

@Injectable()
export class ProcessPaymentSuccessService {
  public execute(): boolean {
    return true
  }
}
