export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
}

export async function loadPage<T extends { total_count: number }>(
  page: number,
  limit: number,
  read: (limit: number, offset: number) => Promise<T[]>,
): Promise<Page<T>> {
  const items = await read(limit, (page - 1) * limit);
  const total = items[0]?.total_count ?? (page > 1 ? (await read(1, 0))[0]?.total_count : undefined) ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  if (items.length || page === 1) return { items, total, page, totalPages };
  return { items: total ? await read(limit, (totalPages - 1) * limit) : [], total, page: totalPages, totalPages };
}

export const READ_SIZE = 1000;

export async function readAll<T>(read: (from: number, to: number) => Promise<T[]>): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += READ_SIZE) {
    const rows = await read(from, from + READ_SIZE - 1);
    all.push(...rows);
    if (rows.length < READ_SIZE) return all;
  }
}
