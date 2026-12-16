export const FREE_CREDIT_SECONDS = 60;

export function creditCostForDuration(durationSeconds: number, rate = 1): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || !Number.isFinite(rate) || rate < 0) {
    throw new Error("Video duration and credit rate must be positive, finite numbers");
  }

  return Math.max(1, Math.ceil(durationSeconds * rate));
}

export function canSpendCredits(balanceSeconds: number, isAdmin: boolean, costSeconds: number): boolean {
  if (!Number.isInteger(costSeconds) || costSeconds < 1) {
    throw new Error("Credit cost must be a positive whole number");
  }

  return isAdmin || balanceSeconds >= costSeconds;
}
