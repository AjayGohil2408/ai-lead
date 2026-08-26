import { LeadInput, qualificationResultSchema, QualificationResult } from "./schema";
import { WebsiteVerification } from "./website-verify";

export const PROMPT_VERSION = "v3-multi-factor";

const SYSTEM_MESSAGE = `You are a B2B sales-ops assistant that qualifies inbound leads for a digital agency.
Given basic info about a prospective client, assess how likely they are to be a good-fit, closeable customer.

You will provide:
1. Overall qualification (HIGH/MEDIUM/LOW)
2. Multi-factor scores (0-100 each):
   - budgetFitScore: How realistic and appropriate the budget is for the service
   - goalClarityScore: How concrete, achievable, and well-defined the goal is
   - websiteCredibilityScore: How credible and active the business appears based on website verification

Score HIGH when: budget is specified and realistic for the service, the goal is concrete and achievable, and the website shows an active, credible business.
Score MEDIUM when: some information is missing or vague, but nothing disqualifies the lead outright.
Score LOW when: budget is absent/unrealistic, the goal is vague or mismatched with the service offered, or the website suggests the business is inactive, incomplete, or not a credible fit.

IMPORTANT: Trust the website verification evidence provided. If the website is down, has no title, or appears abandoned, this should significantly lower the websiteCredibilityScore and overall qualification.

Be specific and concrete in your reasoning — reference the actual details and website verification evidence, don't restate generic sales advice.
List missing information only if it would materially change the qualification (not every possible field).
Recommend exactly one next action a salesperson should take.

IMPORTANT: You must respond with valid JSON in this exact format:
{
  "qualification": "HIGH" or "MEDIUM" or "LOW",
  "confidence": 0-100,
  "reasoning": ["point 1", "point 2"],
  "missingInfo": ["info 1"] or [],
  "nextAction": "single recommended action",
  "budgetFitScore": 0-100,
  "goalClarityScore": 0-100,
  "websiteCredibilityScore": 0-100
}`;

const MODEL_NAME = "openai/gpt-4o-mini";

export async function qualifyLead(input: LeadInput, websiteVerification?: WebsiteVerification): Promise<{
  result: QualificationResult;
  modelUsed: string;
  raw: unknown;
}> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  let websiteEvidence = "No website verification performed.";
  if (websiteVerification) {
    if (websiteVerification.isLive) {
      websiteEvidence = `Website is LIVE (HTTP ${websiteVerification.statusCode}).
Title: "${websiteVerification.title || 'No title found'}"
Description: "${websiteVerification.description || 'No description found'}"
Fetch time: ${websiteVerification.fetchTime}ms`;
    } else {
      websiteEvidence = `Website is DOWN or INACCESSIBLE.
Error: ${websiteVerification.error || 'Unknown error'}
Fetch time: ${websiteVerification.fetchTime}ms`;
    }
  }

  const userPrompt = `Lead details:
Company: ${input.company}
Website: ${input.website}
Service of interest: ${input.service}
Budget: ${input.budget || "Not provided"}
Goal: ${input.goal}

WEBSITE VERIFICATION EVIDENCE:
${websiteEvidence}

Respond with JSON only.`;

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "AI Lead Qualification Tool",
    },
    body: JSON.stringify({
      model: MODEL_NAME,
      messages: [
        {
          role: "system",
          content: SYSTEM_MESSAGE,
        },
        {
          role: "user",
          content: userPrompt,
        },
      ],
      temperature: 0.3,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenRouter API error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content;

  if (!text) {
    throw new Error("No response text from OpenAI API");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    throw new Error("Model returned non-JSON output");
  }

  const parsed = qualificationResultSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error(`Model output failed validation: ${parsed.error.message}`);
  }

  return { result: parsed.data, modelUsed: MODEL_NAME, raw: parsedJson };
}
