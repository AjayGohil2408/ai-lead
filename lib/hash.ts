import { createHash } from "crypto";
import { LeadInput } from "./schema";

// Normalize + hash lead input so an identical resubmission can reuse a
// cached qualification instead of paying for another LLM call.
export function hashLeadInput(input: LeadInput): string {
  const normalized = JSON.stringify({
    company: input.company.trim().toLowerCase(),
    website: input.website.trim().toLowerCase(),
    service: input.service.trim().toLowerCase(),
    budget: (input.budget || "").trim().toLowerCase(),
    goal: input.goal.trim().toLowerCase(),
  });
  return createHash("sha256").update(normalized).digest("hex");
}
