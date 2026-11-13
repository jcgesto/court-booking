import { Injectable } from '@nestjs/common'

@Injectable()
export class CreateCheckoutSessionService {
  public execute(): boolean {
    return true
  }
}
