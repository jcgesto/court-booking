import { Injectable } from '@nestjs/common'
import { CourtRepository } from '../domain/court/court.repository.js'
import { Court } from '../domain/court/court.entity.js'
import { CourtUuid } from '../domain/court/court-uuid.type.js'
import { InjectDrizzle } from '@nestjs/drizzle'
import type { Database } from '../../database/database.js'
import { courtMapper } from './court.mapper.js'
import { court } from '../infrastructure/court.table.js'

@Injectable()
export class DrizzleCourtRepository implements CourtRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findByUuid(uuid: CourtUuid): Promise<Court | null> {
    const row = await this.db.query.court.findFirst({
      where: { uuid },
      with: {
        reservations: { with: { customer: true } },
      },
    })
    return row ? courtMapper.toDomain(row) : null
  }

  async existsByName(name: string): Promise<boolean> {
    const court = await this.db.query.court.findFirst({
      where: { name },
    })
    return !!court
  }

  async save(entity: Court): Promise<void> {
    const row = courtMapper.toPersistence(entity)

    await this.db.insert(court).values(row)
  }

  delete(_entity: Court): Promise<void> {
    throw new Error('Method not implemented.')
  }
}
