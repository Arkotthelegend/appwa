export type SearchChanges = Record<string, string | undefined>;
export type QueueLocation = {
  search: URLSearchParams;
  updateSearch: (changes: SearchChanges, replace?: boolean) => void;
};

export function pickSearch(search: URLSearchParams, keys: readonly string[]) {
  return Object.fromEntries(keys.flatMap((key) => {
    const value = search.get(key);
    return value ? [[key, value]] : [];
  }));
}
