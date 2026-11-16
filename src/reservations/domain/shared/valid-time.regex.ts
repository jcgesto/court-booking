// Reservation times must be on the hour or half-hour, and on second 0 (e.g., 10:00, 10:30, 11:00, etc.)
export const VALID_TIME_REGEX = /^([01]\d|2[0-3]):(00|30):00$/
