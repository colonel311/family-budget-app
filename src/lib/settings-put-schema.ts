import { z } from "zod";
import { ACCOUNT_TYPES } from "@/db/schema";

const spendClassSchema = z.enum(["fixed", "variable"]);
const accountTypeSchema = z.enum(ACCOUNT_TYPES);

export const recurringBillInputSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Bill name is required"),
  bucket: z.string().trim().min(1, "Bucket is required"),
  expectedAmountCents: z.number().int(),
  expectedDayOfMonth: z
    .number()
    .int()
    .min(1, "Day must be 1–31")
    .max(31, "Day must be 1–31"),
});

export const sinkingFundInputSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Fund name is required"),
  bucket: z.string().trim().min(1, "Bucket is required"),
  monthlyReserveCents: z.number().int(),
});

export const categoryLimitInputSchema = z.object({
  bucket: z.string().trim().min(1),
  monthlyLimitCents: z.number().int(),
  spendClass: spendClassSchema.optional(),
});

export const accountInputSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Account name is required"),
  type: accountTypeSchema,
});

export const settingsPutSchema = z.object({
  monthlyNetCashTargetCents: z.number().int().optional(),
  categoryLimits: z.array(categoryLimitInputSchema).optional(),
  recurringBills: z.array(recurringBillInputSchema).optional(),
  sinkingFunds: z.array(sinkingFundInputSchema).optional(),
  accounts: z.array(accountInputSchema).optional(),
});

export type SettingsPutBody = z.infer<typeof settingsPutSchema>;
export type RecurringBillInput = z.infer<typeof recurringBillInputSchema>;
export type SinkingFundInput = z.infer<typeof sinkingFundInputSchema>;
export type AccountInput = z.infer<typeof accountInputSchema>;