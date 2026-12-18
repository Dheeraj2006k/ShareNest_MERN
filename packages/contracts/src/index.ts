import { z } from "zod";

export const apiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    details: z
      .array(z.strictObject({ field: z.string(), message: z.string() }))
      .optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
