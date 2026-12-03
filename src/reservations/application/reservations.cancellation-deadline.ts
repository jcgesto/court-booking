import { CancellationRequester } from './use-cases/cancellation-requester.enum.js'

// TODO: with several clubs, each club will set these hours in its configuration.
export const DEADLINE_IN_HOURS_BY_REQUESTER: Record<
  CancellationRequester,
  number
> = {
  [CancellationRequester.CUSTOMER]: 24,
  [CancellationRequester.CLUB]: 0,
}
