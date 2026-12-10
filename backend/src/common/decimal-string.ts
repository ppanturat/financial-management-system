import {
  buildMessage,
  ValidateBy,
  type ValidationOptions,
} from 'class-validator';
import { Prisma } from '../generated/prisma/client.js';

export interface DecimalStringOptions {
  /** Digits allowed before the point: numeric(12,2) has 10, numeric(5,2) has 3. */
  intDigits: number;
  /** Smallest allowed value (default `'0'`). */
  min?: string;
  /** When true the value must be greater than `min`, not equal to it. */
  minExclusive?: boolean;
  /** Largest allowed value (default: whatever `intDigits` allows). */
  max?: string;
}

/**
 * True for a non-negative decimal written as a string with at most 2 decimals
 * (`"10"`, `"10.5"`, `"10.50"`) that fits the limits in `options`.
 * Rejects JSON numbers (floats drift), signs, exponents, spaces and a third
 * decimal: the API answers 400 instead of silently rounding.
 */
export function isDecimalString(
  value: unknown,
  options: DecimalStringOptions,
): boolean {
  if (typeof value !== 'string') return false;
  if (!new RegExp(`^\\d{1,${options.intDigits}}(\\.\\d{1,2})?$`).test(value)) {
    return false;
  }
  const amount = new Prisma.Decimal(value);
  const min = new Prisma.Decimal(options.min ?? '0');
  if (options.minExclusive ? amount.lte(min) : amount.lt(min)) return false;
  return options.max === undefined || amount.lte(options.max);
}

/** class-validator decorator for money, quantity and rate fields sent as strings. */
export function IsDecimalString(
  options: DecimalStringOptions,
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  const min = options.min ?? '0';
  const bounds = [
    `${options.minExclusive ? 'greater than' : 'at least'} ${min}`,
    options.max === undefined ? '' : `at most ${options.max}`,
  ]
    .filter(Boolean)
    .join(' and ');
  return ValidateBy(
    {
      name: 'isDecimalString',
      constraints: [options],
      validator: {
        validate: (value: unknown) => isDecimalString(value, options),
        defaultMessage: buildMessage(
          (eachPrefix) =>
            `${eachPrefix}$property must be a string with up to ${options.intDigits} digits before the point and at most 2 decimals, ${bounds}`,
          validationOptions,
        ),
      },
    },
    validationOptions,
  );
}
