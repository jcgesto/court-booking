import { DomainError } from '../../../shared/domain/domain.error.js'

export class OverlappingOperatingIntervalsError extends DomainError {
  readonly code = 'OVERLAPPING_OPERATING_INTERVALS'

  constructor() {
    super('Operating intervals cannot overlap.')
  }
}
