export type PageLoadOptions<T> = {
  /** Rows asked per request; smaller pages survive slow or unstable connections. */
  pageSize?: number;
  /** Extra attempts for a page that fails before the whole load is rejected. */
  retries?: number;
  /** Called with all rows read so far after each page, for progressive display. */
  onProgress?: (rows: T[]) => void;
  /** Wait between attempts; injectable for tests. */
  wait?: (attempt: number) => Promise<void>;
};

const defaultWait = (attempt: number) => new Promise<void>(resolve => setTimeout(resolve, 600 * attempt));

/** Read all RLS-visible pages, including when the API returns less than requested. */
export async function loadShippingPages<T>(
  fetchPage: (from: number, to: number) => Promise<T[]>,
  options: PageLoadOptions<T> = {},
): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = options.pageSize ?? 500;
  const retries = options.retries ?? 0;
  const wait = options.wait ?? defaultWait;
  for (;;) {
    let page: T[] | undefined;
    for (let attempt = 0; page === undefined; attempt++) {
      try {
        page = await fetchPage(rows.length, rows.length + pageSize - 1);
      } catch (error) {
        if (attempt >= retries) throw error;
        await wait(attempt + 1);
      }
    }
    if (page.length === 0) return rows;
    rows.push(...page);
    options.onProgress?.([...rows]);
  }
}
