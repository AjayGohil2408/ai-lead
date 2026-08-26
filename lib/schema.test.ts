import { describe, it, expect } from "vitest";
import { qualificationResultSchema, leadInputSchema } from "./schema";

describe("qualificationResultSchema", () => {
  it("accepts a well-formed model response", () => {
    const valid = {
      qualification: "HIGH",
      confidence: 82,
      reasoning: ["Clear budget stated", "Goal matches service offered"],
      missingInfo: [],
      nextAction: "Schedule a discovery call within 48 hours",
    };
    expect(qualificationResultSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a qualification value outside the enum", () => {
    const invalid = {
      qualification: "SUPER_HIGH",
      confidence: 90,
      reasoning: ["x"],
      missingInfo: [],
      nextAction: "Call them",
    };
    expect(qualificationResultSchema.safeParse(invalid).success).toBe(false);
  });

  it("rejects confidence outside 0-100", () => {
    const invalid = {
      qualification: "LOW",
      confidence: 150,
      reasoning: ["x"],
      missingInfo: [],
      nextAction: "Follow up",
    };
    expect(qualificationResultSchema.safeParse(invalid).success).toBe(false);
  });

  it("rejects empty reasoning array", () => {
    const invalid = {
      qualification: "MEDIUM",
      confidence: 50,
      reasoning: [],
      missingInfo: [],
      nextAction: "Ask for budget",
    };
    expect(qualificationResultSchema.safeParse(invalid).success).toBe(false);
  });
});

describe("leadInputSchema", () => {
  it("accepts a bare domain without a scheme", () => {
    const result = leadInputSchema.safeParse({
      company: "Acme",
      website: "acme.com",
      service: "SEO",
      budget: "",
      goal: "Rank higher for local search",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a malformed website", () => {
    const result = leadInputSchema.safeParse({
      company: "Acme",
      website: "not a url at all!!",
      service: "SEO",
      goal: "Grow traffic",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a missing goal", () => {
    const result = leadInputSchema.safeParse({
      company: "Acme",
      website: "acme.com",
      service: "SEO",
      goal: "",
    });
    expect(result.success).toBe(false);
  });
});
