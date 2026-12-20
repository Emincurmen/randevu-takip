import type { UserRole } from "@prisma/client";
import type { PermissionKey, StaffPermissions } from "@/lib/permissions";
import type { PaginationMeta } from "@/lib/pagination";

export interface StaffListItem {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  avatarUrl: string | null;
  role: UserRole;
  isActive: boolean;
  isBookable: boolean;
  serviceIds: string[];
  serviceCount: number;
  permissions: StaffPermissions;
  permissionOverrides: Partial<Record<PermissionKey, boolean>>;
  overrideCount: number;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface StaffServiceOption {
  id: string;
  name: string;
  category: string;
  isActive: boolean;
}

export interface StaffPlanLimit {
  planName: string;
  currentActive: number;
  maxStaff: number;
}

export interface StaffApiResponse {
  ok: true;
  items: StaffListItem[];
  pagination: PaginationMeta;
  planLimit: StaffPlanLimit;
}
