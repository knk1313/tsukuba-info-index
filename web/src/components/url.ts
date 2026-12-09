export function isHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export interface HiddenField {
  name: string;
  value: string;
}

export type QueryValues = Readonly<Record<string, string | readonly string[] | undefined>>;

export function hiddenFieldsFrom(params: QueryValues | URLSearchParams, exclude: readonly string[] = []): HiddenField[] {
  const entries: Array<[string, string]> =
    params instanceof URLSearchParams
      ? [...params.entries()]
      : Object.entries(params).flatMap(([name, value]) =>
          value === undefined ? [] : (typeof value === "string" ? [value] : value).map((v): [string, string] => [name, v]),
        );
  return entries.filter(([name]) => !exclude.includes(name)).map(([name, value]) => ({ name, value }));
}

export function valuesOf(values: QueryValues, name: string): readonly string[] {
  const value = values[name];
  if (value === undefined) return [];
  return typeof value === "string" ? [value] : value;
}
