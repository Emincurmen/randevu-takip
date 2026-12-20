import { z } from "zod";

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional().default(""),
  sortBy: z.string().trim().max(64).optional().default(""),
  sortDir: z.enum(["asc", "desc"]).optional().default("desc"),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export function parsePaginationParams(
  searchParams:
    | URLSearchParams
    | Record<string, string | string[] | undefined>
): PaginationQuery {
  const raw: Record<string, unknown> = {};
  if (searchParams instanceof URLSearchParams) {
    raw.page = searchParams.get("page") ?? undefined;
    raw.limit = searchParams.get("limit") ?? undefined;
    raw.search = searchParams.get("search") ?? undefined;
    raw.sortBy = searchParams.get("sortBy") ?? undefined;
    raw.sortDir = searchParams.get("sortDir") ?? undefined;
  } else {
    const pick = (v: string | string[] | undefined) =>
      Array.isArray(v) ? v[0] : v;
    raw.page = pick(searchParams.page);
    raw.limit = pick(searchParams.limit);
    raw.search = pick(searchParams.search);
    raw.sortBy = pick(searchParams.sortBy);
    raw.sortDir = pick(searchParams.sortDir);
  }
  const parsed = paginationQuerySchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return { page: 1, limit: 20, search: "", sortBy: "", sortDir: "desc" };
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number
): PaginationMeta {
  const safeLimit = Math.max(1, limit);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    page: safePage,
    limit: safeLimit,
    total,
    totalPages,
    hasNext: safePage < totalPages,
    hasPrev: safePage > 1,
  };
}
