import { z } from "zod";

// ---- Inbound form input ----
export const leadInputSchema = z.object({
  company: z.string().trim().min(1, "Company name is required").max(200),
  website: z
    .string()
    .trim()
    .min(1, "Website is required")
    .refine((val) => {
      try {
        // Accept bare domains too (e.g. "acme.com") by prefixing a scheme.
        const withScheme = /^https?:\/\//i.test(val) ? val : `https://${val}`;
        new URL(withScheme);
        return true;
      } catch {
        return false;
      }
    }, "Enter a valid website (e.g. acme.com or https://acme.com)"),
  service: z.string().trim().min(1, "Service of interest is required").max(200),
  budget: z.string().trim().max(100).optional().or(z.literal("")),
  goal: z.string().trim().min(1, "Goal is required").max(1000),
});

export type LeadInput = z.infer<typeof leadInputSchema>;

// ---- LLM structured output ----
// This is what we force Gemini's response schema to match. Validating it again
// on our side (rather than trusting the API) guards against the model drifting
// off-schema on an edge case.
export const qualificationResultSchema = z.object({
  qualification: z.enum(["HIGH", "MEDIUM", "LOW"]),
  confidence: z.number().int().min(0).max(100),
  reasoning: z.array(z.string()).min(1).max(6),
  missingInfo: z.array(z.string()).max(6),
  nextAction: z.string().min(1).max(300),
  // Multi-factor scores
  budgetFitScore: z.number().int().min(0).max(100).optional(),
  goalClarityScore: z.number().int().min(0).max(100).optional(),
  websiteCredibilityScore: z.number().int().min(0).max(100).optional(),
});

export type QualificationResult = z.infer<typeof qualificationResultSchema>;
