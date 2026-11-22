import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { CreateEmptyCourtUseCase } from '../../application/use-cases/create-empty-court.use-case.js'
import {
  type CreateEmptyCourtBody,
  createEmptyCourtSchema,
} from './create-empty-court.schema.js'

@Controller('admin/court')
export class AdminCourtController {
  constructor(
    private readonly createEmptyCourtUseCase: CreateEmptyCourtUseCase,
  ) {}

  @Post()
  @HttpCode(201)
  async createEmptyCourt(
    @Body({ schema: createEmptyCourtSchema }) body: CreateEmptyCourtBody,
  ): Promise<void> {
    await this.createEmptyCourtUseCase.execute(body)
  }
}
