import { formatCents } from "@/domain/money";

/**
 * Money in the closing animation: always reais and centavos, like everywhere else. The count-up passes values between
 * two amounts, in fractions of a centavo, so they are rounded to the centavo, never to the real.
 */
export const sceneMoney = (cents: number): string => formatCents(Math.round(cents));
