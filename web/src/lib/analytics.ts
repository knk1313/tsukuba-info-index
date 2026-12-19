const GA4_ID = /^G-[A-Z0-9]+$/;

export function gaMeasurementId(env: Record<string, string | undefined> = process.env): string | undefined {
  const value = env.GA_MEASUREMENT_ID?.trim();
  return value && GA4_ID.test(value) ? value : undefined;
}
