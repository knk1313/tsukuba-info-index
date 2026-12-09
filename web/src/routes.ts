export function withBase(path: string): string {
  return path;
}

export function articlePath(id: string): string {
  return `/n/${encodeURIComponent(id)}`;
}

export function adminPath(sub: string): string {
  return `/settings${sub}`;
}
