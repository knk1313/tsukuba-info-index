export function isClickedButton(
  pending: boolean,
  submitted: FormData | null,
  name: string | undefined,
  value: string | number | readonly string[] | undefined,
): boolean {
  if (!pending) return false;
  if (!name) return true;
  return submitted?.get(name) === String(value ?? "");
}
