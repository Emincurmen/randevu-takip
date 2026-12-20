import type { PaginationMeta } from "@/lib/pagination";

export interface ActivityLogItem {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  description: string;
  metadata: unknown;
  createdAt: string;
}

export interface LogActorOption {
  id: string;
  fullName: string;
}

export interface LogsApiResponse {
  ok: true;
  items: ActivityLogItem[];
  pagination: PaginationMeta;
}
