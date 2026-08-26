import { NextRequest, NextResponse } from "next/server";
import { leadInputSchema } from "@/lib/schema";
import { qualifyLead, PROMPT_VERSION } from "@/lib/gemini";
import { hashLeadInput } from "@/lib/hash";
import { prisma } from "@/lib/prisma";
import { verifyWebsite } from "@/lib/website-verify";
import { logAIMetrics, AIMetrics } from "@/lib/logger";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsedInput = leadInputSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsedInput.error.flatten() },
      { status: 422 }
    );
  }
  const input = parsedInput.data;
  const inputHash = hashLeadInput(input);
  const startTime = Date.now();

  try {
    // Idempotency: if this exact lead was already qualified, reuse it
    // instead of spending another LLM call.
    const cached = await prisma.qualification.findFirst({
      where: { inputHash },
      orderBy: { createdAt: "desc" },
      include: { lead: true },
    });
    if (cached) {
      const latency = Date.now() - startTime;
      logAIMetrics({
        modelUsed: cached.modelUsed,
        promptVersion: PROMPT_VERSION,
        latency,
        cached: true,
      });
      return NextResponse.json({ ...serialize(cached), cached: true }, { status: 200 });
    }

    // Verify website before AI call
    const websiteVerification = await verifyWebsite(input.website);
    console.log(`Website verification for ${input.website}:`, {
      isLive: websiteVerification.isLive,
      statusCode: websiteVerification.statusCode,
      title: websiteVerification.title,
      fetchTime: websiteVerification.fetchTime,
    });

    const lead = await prisma.lead.create({
      data: {
        company: input.company,
        website: input.website,
        service: input.service,
        budget: input.budget || null,
        goal: input.goal,
      },
    });

    let qualified;
    const aiStartTime = Date.now();
    try {
      qualified = await qualifyLead(input, websiteVerification);
    } catch (err) {
      const aiLatency = Date.now() - aiStartTime;
      logAIMetrics({
        modelUsed: "openai/gpt-4o-mini",
        promptVersion: PROMPT_VERSION,
        latency: aiLatency,
        cached: false,
        websiteFetchTime: websiteVerification.fetchTime,
        websiteLive: websiteVerification.isLive,
        error: err instanceof Error ? err.message : String(err),
      });
      console.error("AI API error:", err);
      // Lead is saved even if the AI call fails, so nothing is lost —
      // the UI surfaces a retryable error instead of losing the submission.
      return NextResponse.json(
        {
          error: "AI qualification failed. The lead was saved — you can retry.",
          leadId: lead.id,
          details: err instanceof Error ? err.message : String(err),
        },
        { status: 502 }
      );
    }

    const record = await prisma.qualification.create({
      data: {
        leadId: lead.id,
        qualification: qualified.result.qualification,
        confidence: qualified.result.confidence,
        reasoning: qualified.result.reasoning,
        missingInfo: qualified.result.missingInfo,
        nextAction: qualified.result.nextAction,
        budgetFitScore: qualified.result.budgetFitScore,
        goalClarityScore: qualified.result.goalClarityScore,
        websiteCredibilityScore: qualified.result.websiteCredibilityScore,
        websiteVerified: websiteVerification.isLive,
        websiteStatusCode: websiteVerification.statusCode,
        websiteTitle: websiteVerification.title,
        websiteFetchTime: websiteVerification.fetchTime,
        modelUsed: `${qualified.modelUsed}:${PROMPT_VERSION}`,
        inputHash,
        rawModelResponse: qualified.raw as any,
      },
      include: { lead: true },
    });

    const totalLatency = Date.now() - startTime;
    logAIMetrics({
      modelUsed: qualified.modelUsed,
      promptVersion: PROMPT_VERSION,
      latency: totalLatency,
      cached: false,
      websiteFetchTime: websiteVerification.fetchTime,
      websiteLive: websiteVerification.isLive,
    });

    return NextResponse.json({ ...serialize(record), cached: false }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Unexpected server error" }, { status: 500 });
  }
}

function serialize(record: any) {
  return {
    id: record.id,
    leadId: record.leadId,
    lead: record.lead,
    qualification: record.qualification,
    confidence: record.confidence,
    reasoning: record.reasoning,
    missingInfo: record.missingInfo,
    nextAction: record.nextAction,
    // Multi-factor scores
    budgetFitScore: record.budgetFitScore,
    goalClarityScore: record.goalClarityScore,
    websiteCredibilityScore: record.websiteCredibilityScore,
    // Website verification evidence
    websiteVerified: record.websiteVerified,
    websiteStatusCode: record.websiteStatusCode,
    websiteTitle: record.websiteTitle,
    websiteFetchTime: record.websiteFetchTime,
    modelUsed: record.modelUsed,
    createdAt: record.createdAt,
  };
}
