import type { CallDispatchMode, CallProvider, CallQueueStatus, CallScheduleMode } from "@prisma/client";

export interface PbxCallDispatchJob {
  queueId: string;
  tenantId: string;
  groupId: string;
  customerPhone: string;
  provider: CallProvider;
  ivrPromptScript: string;
  dtmfConfirmKey: string;
  dtmfCancelKey: string;
  attemptCount: number;
  maxRetryCount: number;
  dispatchMode: CallDispatchMode;
  scheduleMode: CallScheduleMode;
}

export interface PbxWebhookPayload {
  tenantSlug?: string;
  externalCallId: string;
  queueId?: string;
  groupId?: string;
  status: CallQueueStatus;
  dtmfDigit?: string;
  errorMessage?: string;
  timestamp: string;
}
