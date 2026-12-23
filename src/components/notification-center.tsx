"use client";

import * as React from "react";
import {
  Bell,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  PhoneOff,
  UserX,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useLiveEvents } from "@/hooks/use-live-events";
import { cn, formatDateTimeShort } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";

export interface NotificationItem {
  id: string;
  type:
    | "AUTO_COMPLETED"
    | "NEW_BOOKING"
    | "APPOINTMENT_CANCELLED"
    | "SUBSCRIPTION_WARNING"
    | "LINE_DISCONNECTED";
  groupId: string | null;
  title: string;
  message: string;
  metadata: unknown;
  status:
    | "UNREAD"
    | "ACKNOWLEDGED"
    | "RESOLVED_CANCELLED"
    | "RESOLVED_NO_SHOW";
  resolvedAt: string | null;
  createdAt: string;
}

interface NotificationCenterProps {
  initialItems: NotificationItem[];
  initialUnreadCount: number;
  canRevertAutoComplete: boolean;
}

const STATUS_LABEL: Record<NotificationItem["status"], string> = {
  UNREAD: "Bekliyor",
  ACKNOWLEDGED: "Onaylandı",
  RESOLVED_CANCELLED: "İptal Edildi",
  RESOLVED_NO_SHOW: "Gelmedi",
};

export function NotificationCenter({
  initialItems,
  initialUnreadCount,
  canRevertAutoComplete,
}: NotificationCenterProps) {
  const [items, setItems] = React.useState<NotificationItem[]>(initialItems);
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [open, setOpen] = React.useState(false);
  const [stackCollapsed, setStackCollapsed] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const fetchNotifications = React.useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?limit=30", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.items)) {
        setItems(data.items);
        setUnreadCount(Number(data.unreadCount ?? 0));
        if (typeof data.pendingConfirmationsCount === "number") {
          window.dispatchEvent(
            new CustomEvent("rt:pending-count", {
              detail: data.pendingConfirmationsCount,
            })
          );
        }
      }
    } catch {
      // Ignore transient polling failures
    }
  }, []);

  React.useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchNotifications();
      }
    }, 30_000);
    return () => window.clearInterval(id);
  }, [fetchNotifications]);

  useLiveEvents(["notifications"], () => void fetchNotifications());

  const handleResolve = async (
    notificationId: string,
    action: "acknowledge" | "no_show" | "cancelled"
  ) => {
    setBusyId(notificationId);
    try {
      const res = await fetch(`/api/notifications/${notificationId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "İşlem tamamlanamadı.");
        return;
      }

      if (action === "acknowledge") {
        toast.success("Bildirim onaylandı.");
      } else if (action === "no_show") {
        toast.success("Randevu 'Gelmedi' olarak düzeltildi ve ciro geri alındı.");
      } else {
        toast.success("Randevu 'İptal' olarak düzeltildi ve ciro geri alındı.");
      }

      await fetchNotifications();
    } catch {
      toast.error("Sunucuya ulaşılamadı.");
    } finally {
      setBusyId(null);
    }
  };

  const unreadAutoCompleted = React.useMemo(
    () =>
      items.filter(
        (item) => item.type === "AUTO_COMPLETED" && item.status === "UNREAD"
      ),
    [items]
  );

  const renderActions = (item: NotificationItem) => {
    const isBusy = busyId === item.id;
    if (item.status !== "UNREAD") {
      return (
        <Badge
          variant="secondary"
          className="h-5 px-2 text-[11px] font-medium"
        >
          {STATUS_LABEL[item.status]}
        </Badge>
      );
    }

    if (item.type === "AUTO_COMPLETED") {
      return (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="xs"
            variant="default"
            disabled={isBusy}
            onClick={() => void handleResolve(item.id, "acknowledge")}
            className="gap-1 bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90"
          >
            {isBusy ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Check className="h-3 w-3" />
            )}
            Tamam
          </Button>
          {canRevertAutoComplete ? (
            <>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={isBusy}
                onClick={() => void handleResolve(item.id, "no_show")}
                className="gap-1"
              >
                <UserX className="h-3 w-3" />
                Gelmedi
              </Button>
              <Button
                type="button"
                size="xs"
                variant="destructive"
                disabled={isBusy}
                onClick={() => void handleResolve(item.id, "cancelled")}
                className="gap-1"
              >
                <XCircle className="h-3 w-3" />
                İptal
              </Button>
            </>
          ) : null}
        </div>
      );
    }

    return (
      <div className="mt-2">
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={isBusy}
          onClick={() => void handleResolve(item.id, "acknowledge")}
          className="gap-1"
        >
          {isBusy ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Check className="h-3 w-3" />
          )}
          Okundu
        </Button>
      </div>
    );
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="relative h-8 w-8 text-muted-foreground hover:text-foreground"
            aria-label="Bildirim merkezi"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 ? (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground tabular-nums">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[360px] max-w-[calc(100vw-1rem)] p-0">
          <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Bildirimler</span>
              {unreadCount > 0 ? (
                <Badge variant="secondary" className="h-5 px-1.5 text-[11px] tabular-nums">
                  {unreadCount} yeni
                </Badge>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void fetchNotifications()}
            >
              Yenile
            </Button>
          </div>
          <ScrollArea className="max-h-[420px]">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <Bell className="mb-2 h-6 w-6 text-muted-foreground/60" />
                <p className="text-sm text-muted-foreground">
                  Henüz bildiriminiz bulunmuyor.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "px-4 py-3 transition-colors",
                      item.status === "UNREAD" ? "bg-muted/35" : "bg-popover"
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border/80 bg-muted/60 text-muted-foreground"
                      >
                        {item.type === "AUTO_COMPLETED" ? (
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                        ) : item.type === "LINE_DISCONNECTED" ? (
                          <PhoneOff className="h-3.5 w-3.5 text-destructive" />
                        ) : (
                          <Info className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-medium text-foreground">
                            {item.status === "UNREAD" ? (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                            ) : null}
                            <span className="truncate">{item.title}</span>
                          </p>
                          <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                            {formatDateTimeShort(item.createdAt).slice(11, 16)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {item.message}
                        </p>
                        {renderActions(item)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </PopoverContent>
      </Popover>

      {/* Persistent Top-Right Stack for Unacknowledged Auto-Completed Alerts */}
      {unreadAutoCompleted.length > 0 && !open ? (
        <aside
          aria-label="Otomatik tamamlanan randevu bildirimleri"
          className="fixed top-16 right-4 z-40 w-[340px] max-w-[calc(100vw-2rem)]"
        >
          <div className="overflow-hidden rounded-xl border border-border bg-card/95 shadow-lg backdrop-blur-md">
            <button
              type="button"
              onClick={() => setStackCollapsed((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 border-b border-border/70 bg-muted/40 px-3.5 py-2.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted/70"
            >
              <span className="flex items-center gap-2">
                <span className="flex h-1.5 w-1.5 rounded-full bg-brand-accent" />
                Otomatik Tamamlama ({unreadAutoCompleted.length})
              </span>
              {stackCollapsed ? (
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </button>
            {!stackCollapsed ? (
              <ScrollArea className="max-h-[45vh]">
                <div className="divide-y divide-border/60">
                  {unreadAutoCompleted.map((item) => (
                    <div key={item.id} className="px-3.5 py-3">
                      <p className="text-xs font-semibold text-foreground">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {item.message}
                      </p>
                      {renderActions(item)}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            ) : null}
          </div>
        </aside>
      ) : null}
    </>
  );
}
