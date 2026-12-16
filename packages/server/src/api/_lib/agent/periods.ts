export interface AllowancePeriod {
  id: string;
  startsAt: number;
  endsAt: number;
}

interface UtcParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function utcParts(epochMs: number): UtcParts {
  const date = new Date(epochMs);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthIndex(year: number, month: number): number {
  return year * 12 + month - 1;
}

function fromMonthIndex(value: number): { year: number; month: number } {
  return { year: Math.floor(value / 12), month: (value % 12) + 1 };
}

function boundaryFor(anchor: UtcParts, offset: number): number {
  const target = fromMonthIndex(monthIndex(anchor.year, anchor.month) + offset);
  const day = Math.min(anchor.day, daysInMonth(target.year, target.month));
  return Date.UTC(target.year, target.month - 1, day, anchor.hour, anchor.minute, anchor.second);
}

/** The month-long period containing `now`, counted from the day and time of `anchorAt`. */
export function monthlyPeriod(anchorAt: number, now: number): AllowancePeriod {
  const anchor = utcParts(anchorAt);
  const current = utcParts(now);
  let offset = Math.max(
    0,
    monthIndex(current.year, current.month) - monthIndex(anchor.year, anchor.month),
  );
  let startsAt = boundaryFor(anchor, offset);
  if (startsAt > now && offset > 0) {
    offset -= 1;
    startsAt = boundaryFor(anchor, offset);
  }
  const endsAt = boundaryFor(anchor, offset + 1);
  return { id: `${startsAt}:${endsAt}`, startsAt, endsAt };
}
