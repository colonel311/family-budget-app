import { z } from "zod";

const transactionKindSchema = z.enum([
  "expense",
  "income",
  "transfer",
  "cc_payment",
  "refund_offset",
]);

export const categorizationRuleInputSchema = z.object({
  pattern: z
    .string()
    .trim()
    .min(1, "Pattern is required")
    .transform((s) => s.toLowerCase()),
  matchField: z.enum(["merchant", "description"]).default("merchant"),
  bucket: z.string().trim().min(1, "Bucket is required"),
  kind: transactionKindSchema,
  priority: z.number().int().min(0).max(999_999).default(100),
});

export const categorizationRulePatchSchema =
  categorizationRuleInputSchema.partial();

export type CategorizationRuleInput = z.infer<
  typeof categorizationRuleInputSchema
>;