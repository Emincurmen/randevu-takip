import type { AppointmentStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { APPOINTMENT_STATUS_CONFIG } from "@/features/appointments/status-config";

interface AppointmentStatusBadgeProps {
  status: AppointmentStatus;
  short?: boolean;
  className?: string;
}

export function AppointmentStatusBadge({
  status,
  short = false,
  className,
}: AppointmentStatusBadgeProps) {
  const meta = APPOINTMENT_STATUS_CONFIG[status];
  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 font-medium whitespace-nowrap",
        meta.badgeClassName,
        className
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 shrink-0 rounded-full", meta.dotClassName)}
        aria-hidden="true"
      />
      {short ? meta.shortLabel : meta.label}
    </Badge>
  );
}
