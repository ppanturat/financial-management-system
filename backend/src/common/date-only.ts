import {
  buildMessage,
  ValidateBy,
  type ValidationOptions,
} from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Postgres has no year 0, and a year like 0050 is a typo, not a business date. */
const MIN_YEAR = 1900;

/**
 * True only for a real calendar date written exactly as `YYYY-MM-DD`.
 * The round trip at the end matters: `new Date('2026-02-30T00:00:00Z')` does
 * not fail, it silently becomes 2 March, so a regex or a parse alone would
 * store the wrong day.
 */
export function isDateOnly(value: unknown): boolean {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) return false;
  if (Number(value.slice(0, 4)) < MIN_YEAR) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && formatDateOnly(date) === value;
}

/**
 * `YYYY-MM-DD` to the Date Prisma wants for a `@db.Date` column: midnight UTC,
 * so the calendar day never shifts with the server's timezone.
 */
export function toDateOnly(value: string): Date {
  if (!isDateOnly(value)) {
    throw new Error(`Not a real YYYY-MM-DD date: ${value}`);
  }
  return new Date(`${value}T00:00:00.000Z`);
}

/** A `@db.Date` value (midnight UTC) back to `YYYY-MM-DD` for the API. */
export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** class-validator decorator: the property must satisfy `isDateOnly`. */
export function IsDateOnly(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isDateOnly',
      validator: {
        validate: (value: unknown) => isDateOnly(value),
        defaultMessage: buildMessage(
          (eachPrefix) =>
            `${eachPrefix}$property must be a real date written as YYYY-MM-DD`,
          options,
        ),
      },
    },
    options,
  );
}
