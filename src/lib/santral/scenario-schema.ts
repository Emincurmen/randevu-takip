import { z } from "zod";

const windowSchema = z.object({
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

export const scenarioInputSchema = z.object({
  name: z.string().trim().min(1, "Senaryoya bir ad ver.").max(100),
  isDefault: z.boolean().optional(),
  message: z.string().trim().min(1, "Okunacak metni yaz.").max(520),
  keys: z.record(
    z.string(),
    z.object({
      action: z.enum([
        "confirm",
        "cancel",
        "reschedule",
        "callback",
        "note",
        "transfer",
        "repeat",
        "opt_out",
      ]),
      label: z.string().trim().max(100).default(""),
      reply: z.string().trim().max(300).optional(),
      to: z.string().trim().max(32).optional(),
    })
  ),
  timing: z.discriminatedUnion("mode", [
    z.object({
      mode: z.literal("days_before"),
      days: z.number().int().min(1).max(30),
      window: windowSchema,
    }),
    z.object({
      mode: z.literal("same_day"),
      window: windowSchema,
      cutoff: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      prev_window: windowSchema,
    }),
    z.object({
      mode: z.literal("hours_before"),
      hours: z.number().int().min(1).max(72),
    }),
  ]),
  min_lead_minutes: z.number().int().min(0).max(1440),
  late: z.enum(["asap", "skip"]),
  on_no_key: z.enum(["none", "callback"]),
  on_unreachable: z.enum(["none", "callback"]),
});
