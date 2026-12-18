import { DateTime, Info } from "luxon";

export class DateRuleError extends Error {
  constructor(public readonly code: "INVALID_DATE_RANGE" | "BORROW_DURATION_EXCEEDED" | "BOOKING_WINDOW_EXCEEDED") {
    super(code);
  }
}

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = DateTime.fromISO(value, { zone: "utc" });
  return date.isValid && date.toISODate() === value;
}

export function communityToday(timezone: string, now?: DateTime): string {
  if (!Info.isValidIANAZone(timezone)) throw new DateRuleError("INVALID_DATE_RANGE");
  return (now ?? DateTime.utc()).setZone(timezone).toISODate()!;
}

export function dateRange(startDate: string, endDate: string, today: string, maxBorrowDays: number): string[] {
  if (![startDate, endDate, today].every(isCalendarDate) || !Number.isInteger(maxBorrowDays) || maxBorrowDays < 1 || maxBorrowDays > 14) {
    throw new DateRuleError("INVALID_DATE_RANGE");
  }
  const start = DateTime.fromISO(startDate, { zone: "utc" });
  const end = DateTime.fromISO(endDate, { zone: "utc" });
  const current = DateTime.fromISO(today, { zone: "utc" });
  const days = Math.round(end.diff(start, "days").days) + 1;
  if (days < 1 || start < current) throw new DateRuleError("INVALID_DATE_RANGE");
  if (days > maxBorrowDays) throw new DateRuleError("BORROW_DURATION_EXCEEDED");
  if (start.diff(current, "days").days > 29 || end.diff(current, "days").days > 29) {
    throw new DateRuleError("BOOKING_WINDOW_EXCEEDED");
  }
  return Array.from({ length: days }, (_, offset) => start.plus({ days: offset }).toISODate()!);
}

export function isOverdue(status: string, endDate: string, today: string): boolean {
  return (status === "CHECKED_OUT" || status === "RETURN_PENDING") && isCalendarDate(endDate) && isCalendarDate(today) && endDate < today;
}
