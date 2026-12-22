"use client";

import { cn, summarizeServiceNames } from "@/lib/utils";
import { APPOINTMENT_STATUS_CONFIG } from "@/features/appointments/status-config";
import type {
  AppointmentListItem,
  AppointmentPermissionsContext,
  AppointmentTenantContext,
} from "@/features/appointments/types";
import { AppointmentDetailPopover } from "./appointment-detail-popover";

export interface AppointmentBlockStyle {
  top: string;
  height: string;
  left?: string;
  width?: string;
}

const MIN_CARD_HEIGHT_PX = 46;

interface AppointmentBlockProps {
  appointment: AppointmentListItem;
  style: AppointmentBlockStyle;
  permissions: AppointmentPermissionsContext;
  tenant: AppointmentTenantContext;
  compact?: boolean;
}

/**
 * Sharp calendar time-grid appointment card.
 * `border-l-[3px]` is intentionally reserved ONLY for calendar AppointmentBlock cards.
 */
export function AppointmentBlock({
  appointment,
  style,
  permissions,
  tenant,
  compact = false,
}: AppointmentBlockProps) {
  const config = APPOINTMENT_STATUS_CONFIG[appointment.status];

  return (
    <AppointmentDetailPopover
      appointment={appointment}
      permissions={permissions}
      tenant={tenant}
    >
      <button
        type="button"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "bg-card hover:bg-muted/50 absolute flex flex-col justify-center gap-0.5 overflow-hidden rounded-none border border-border/80 border-l-[3px] px-2 py-1 text-left shadow-2xs transition-colors duration-150 hover:z-20 focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-border dark:shadow-none",
          config.accentClassName,
          config.isVoided && "opacity-55"
        )}
        style={{ ...style, minHeight: MIN_CARD_HEIGHT_PX }}
      >
        <div className="flex items-center gap-1.5">
          <span
            className={cn("h-1.5 w-1.5 shrink-0 rounded-full", config.dotClassName)}
            aria-hidden="true"
          />
          <p
            className={cn(
              "min-w-0 flex-1 truncate text-[13px] leading-tight font-semibold text-foreground",
              config.isVoided && "line-through"
            )}
          >
            {appointment.customerName}
          </p>
          <span className="shrink-0 text-[10px] leading-tight font-medium text-muted-foreground tabular-nums">
            {compact
              ? appointment.startTime
              : `${appointment.startTime}–${appointment.endTime}`}
          </span>
        </div>
        <p className="truncate pl-3 text-[11px] leading-tight text-muted-foreground">
          {summarizeServiceNames(appointment.services)}
        </p>
      </button>
    </AppointmentDetailPopover>
  );
}
