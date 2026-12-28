import { queryOptions } from "@tanstack/react-query";
import { getJapaneseCards, getJapaneseSets } from "./japanese-quotes.functions";
import { QUOTE_CATEGORIES, quotePageSize, quoteSort } from "./japanese-quotes";
export const japaneseSetsOptions = () =>
  queryOptions({
    queryKey: ["japanese-sets"],
    queryFn: () => getJapaneseSets(),
    staleTime: 3600000,
  });
export function japaneseCardsOptions(search: {
  set?: string;
  q?: string;
  category?: string;
  page?: number;
  per?: number | undefined;
  sort?: string | undefined;
}) {
  const category = QUOTE_CATEGORIES.find((c) => c === search.category);
  const input = {
    ...(search.set ? { set: search.set } : {}),
    ...(search.q ? { q: search.q } : {}),
    ...(category ? { category } : {}),
    page: Math.max(1, Math.min(100, search.page ?? 1)),
    per: quotePageSize(search.per),
    sort: quoteSort(search.sort),
  };
  return queryOptions({
    queryKey: ["japanese-cards", input],
    queryFn: () => getJapaneseCards({ data: input }),
    staleTime: 3600000,
  });
}
