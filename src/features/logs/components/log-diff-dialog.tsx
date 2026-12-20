"use client";

import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ACTIVITY_ACTION_LABELS_TR } from "@/lib/audit";
import { formatDateTimeShort } from "@/lib/utils";
import type { ActivityLogItem } from "../types";

interface LogDiffDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  log: ActivityLogItem | null;
}

const EXTRA_ACTION_LABELS: Record<string, string> = {
  user_permissions_updated: "Yetkiler Güncellendi",
  user_deleted: "Çalışan Silindi",
  data_deleted: "Toplu Veri Silindi",
};

export function getActionLabelTr(action: string): string {
  return (
    ACTIVITY_ACTION_LABELS_TR[action] ??
    EXTRA_ACTION_LABELS[action] ??
    action
  );
}

export function LogDiffDialog({ open, onOpenChange, log }: LogDiffDialogProps) {
  if (!log) return null;

  const meta =
    log.metadata && typeof log.metadata === "object" && !Array.isArray(log.metadata)
      ? (log.metadata as Record<string, unknown>)
      : null;

  const hasDiff = Boolean(meta && ("before" in meta || "after" in meta));
  const beforeData = meta?.before ?? null;
  const afterData = meta?.after ?? null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{getActionLabelTr(log.action)}</DialogTitle>
            <Badge variant="outline">{log.targetType}</Badge>
          </div>
          <DialogDescription>
            {log.actorName} · {formatDateTimeShort(log.createdAt)} ·{" "}
            <span className="font-medium text-foreground">{log.targetLabel}</span>
          </DialogDescription>
        </DialogHeader>

        <p className="text-sm">{log.description}</p>

        {hasDiff ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Önce (Before)
                </span>
              </div>
              <ScrollArea className="h-64 rounded-lg border bg-muted/40 p-3">
                <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">
                  {beforeData !== null
                    ? JSON.stringify(beforeData, null, 2)
                    : "Kayıt yok"}
                </pre>
              </ScrollArea>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-primary uppercase">
                  Sonra (After)
                </span>
              </div>
              <ScrollArea className="h-64 rounded-lg border bg-primary/5 p-3">
                <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">
                  {afterData !== null
                    ? JSON.stringify(afterData, null, 2)
                    : "Kayıt yok"}
                </pre>
              </ScrollArea>
            </div>
          </div>
        ) : meta ? (
          <div className="space-y-1.5">
            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Ek Bilgi (Metadata)
            </span>
            <ScrollArea className="h-60 rounded-lg border bg-muted/40 p-3">
              <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">
                {JSON.stringify(meta, null, 2)}
              </pre>
            </ScrollArea>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Bu işlem kaydı için detaylı değişiklik verisi bulunmuyor.
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
