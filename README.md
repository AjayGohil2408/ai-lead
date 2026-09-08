# AI Lead Qualification Tool

A senior-level web app that takes basic inbound lead info and returns an AI-generated
qualification (High/Medium/Low), reasoning, missing-info flags, and a
recommended next action with multi-factor scoring and website verification.

**Live app:** _add your deployed URL here_
**Repo:** _add your GitHub URL here_

## Stack

- **Next.js 14 (App Router)** — one repo, API routes double as the backend, and
  it deploys to Vercel with zero server config. Kept the frontend/backend in
  one project deliberately; a separate API service would be over-engineering
  for a single-form tool.
- **OpenRouter API (GPT-4o-mini)** — provides access to multiple AI models with
  a unified API, supports constrained JSON response, and offers competitive pricing.
- **PostgreSQL via Prisma** — works unmodified against Neon or Supabase's free
  tiers. Prisma gives typed queries and a one-command migration story.
- **Zod** — validates form input server-side and re-validates the model's
  JSON output before it's persisted, so a schema-drifting response never
  reaches the database.
- **Vitest** — one focused test file on the highest-risk logic (parsing/
  validating LLM output), not a full suite. See "What I left out."

## Senior-level features

**Website verification.** The AI doesn't trust user input — it fetches the website
server-side, checks if it's live, extracts title/meta description, and feeds this
real evidence into the qualification decision. Down or abandoned websites
significantly lower credibility scores.

**Multi-factor scoring.** Instead of a single verdict, the AI scores three
independent factors (0-100):
- `budgetFitScore` — how realistic and appropriate the budget is for the service
- `goalClarityScore` — how concrete, achievable, and well-defined the goal is
- `websiteCredibilityScore` — how credible and active the business appears

This makes the qualification defensible in interviews ("how did it decide?")
and provides actionable insights for sales teams.

**Concurrency safety.** A unique constraint on `inputHash` at the database level
prevents duplicate submissions from race conditions — not just an app-level check.

**Structured logging.** Every AI call logs latency, cache hit/miss, website fetch
time, and errors. This enables intelligent discussion about cost/performance
instead of "it seemed fast enough."

## Technical decisions

**Structured output over free-text parsing.** The OpenRouter call requests JSON
response format with specific schema (qualification enum, confidence int,
reasoning array, missingInfo array, nextAction string, multi-factor scores),
so the model can't return anything the app can't handle. The response is
validated *again* on the server with Zod — belt and suspenders.

**The prompt lives in its own module** (`lib/gemini.ts`), versioned via a
`PROMPT_VERSION` constant that gets stored alongside every qualification
(`modelUsed` = `"openai/gpt-4o-mini:v3-multi-factor"`). If the prompt changes
later, old records stay traceable to the version that produced them.

**Raw model output is stored, not just the parsed fields.** The
`rawModelResponse` JSON column on `Qualification` exists purely for
debugging/auditing — if a qualification looks wrong later, you can see
exactly what the model returned without re-running it.

**Idempotency via input hashing with database constraint.** Identical
resubmissions (same company, website, service, budget, goal — normalized and
hashed) reuse the existing qualification instead of paying for another LLM
call. A unique constraint on `inputHash` prevents race conditions.

**Errors don't lose data.** The lead row is written *before* the AI call.
If the AI fails or times out, the lead is still saved and the UI shows a
retryable error — nothing the user typed is lost.

**Distinct UI states**, not just a spinner: idle → validating (inline field
errors) → loading (disabled form + "Analyzing…") → error (retryable, scoped
message) → success (qualification badge, reasoning, missing info, next
action, multi-factor scores, and a "reused a previous result" note when the cache hit).

## Database structure

Two tables, one relationship:

```
Lead
├─ id (cuid, PK)
├─ company
├─ website
├─ service
├─ budget (nullable — often given as a range or "flexible")
├─ goal
└─ createdAt

Qualification
├─ id (cuid, PK)
├─ leadId (FK → Lead, cascade delete)
├─ qualification (enum: HIGH | MEDIUM | LOW)
├─ confidence (int 0-100)
├─ reasoning (jsonb string[])
├─ missingInfo (jsonb string[])
├─ nextAction (text)
├─ budgetFitScore (int 0-100) — multi-factor: budget appropriateness
├─ goalClarityScore (int 0-100) — multi-factor: goal clarity
├─ websiteCredibilityScore (int 0-100) — multi-factor: website credibility
├─ websiteVerified (boolean) — whether website was live
├─ websiteStatusCode (int) — HTTP status from verification
├─ websiteTitle (text) — extracted page title
├─ websiteFetchTime (int) — milliseconds to fetch website
├─ modelUsed (e.g. "openai/gpt-4o-mini:v3-multi-factor")
├─ inputHash (sha256, unique constraint — powers idempotency)
├─ rawModelResponse (jsonb — full model output for auditability)
└─ createdAt
```

Kept as two tables rather than one because a lead can, in principle, be
re-qualified (prompt changes, retries, or future "re-run qualification"
button) without losing the qualification history — `Qualification` is
append-only per lead rather than a single mutable field on `Lead`.

See `prisma/schema.prisma` for the full schema, or run
`npx prisma studio` locally for a visual snapshot.

## Setup

### Prerequisites

- Node.js 18+ installed
- Git installed
- OpenRouter API key (get one at https://openrouter.ai/keys)
- PostgreSQL database (Supabase or Neon recommended for free tier)

### Git Configuration

```bash
# Initialize git repository (if not already done)
git init

# Add all files
git add .

# Commit initial setup
git commit -m "Initial commit: AI Lead Qualification Tool"

# Add remote repository (replace with your GitHub URL)
git remote add origin https://github.com/your-username/ai-lead-qualification-tool.git

# Push to main branch
git branch -M main
git push -u origin main
```

### Local Development Setup

```bash
# Install dependencies
npm install

# Copy environment variables template
cp .env.example .env

# Edit .env with your credentials:
# - DATABASE_URL: Your PostgreSQL connection string
# - OPENROUTER_API_KEY: Your OpenRouter API key

# Set up the database (run the SQL migration in Supabase SQL Editor)
# See the SQL below or run: npx prisma migrate dev (if npm is available)

# Generate Prisma client (if npm is available)
npx prisma generate

# Start development server
npm run dev
```

### Database Migration

Since npm may not be available in all environments, run this SQL in your
Supabase SQL Editor to create the tables:

```sql
-- Create enum for qualification levels
CREATE TYPE "QualificationLevel" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- Create Lead table
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "website" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "budget" TEXT,
    "goal" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- Create index on createdAt
CREATE INDEX "Lead_createdAt_idx" ON "Lead"("createdAt");

-- Create Qualification table with multi-factor scores and website verification
CREATE TABLE "Qualification" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "qualification" "QualificationLevel" NOT NULL,
    "confidence" INTEGER NOT NULL,
    "reasoning" JSONB NOT NULL,
    "missingInfo" JSONB NOT NULL,
    "nextAction" TEXT NOT NULL,
    "budgetFitScore" INTEGER,
    "goalClarityScore" INTEGER,
    "websiteCredibilityScore" INTEGER,
    "websiteVerified" BOOLEAN DEFAULT false,
    "websiteStatusCode" INTEGER,
    "websiteTitle" TEXT,
    "websiteFetchTime" INTEGER,
    "modelUsed" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "rawModelResponse" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Qualification_pkey" PRIMARY KEY ("id")
);

-- Create foreign key constraint
ALTER TABLE "Qualification" ADD CONSTRAINT "Qualification_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create indexes
CREATE INDEX "Qualification_leadId_idx" ON "Qualification"("leadId");
CREATE UNIQUE INDEX "Qualification_inputHash_key" ON "Qualification"("inputHash");
```

### Environment Variables

Create a `.env` file with:

```bash
DATABASE_URL="postgresql://user:password@host:5432/database?sslmode=require"
OPENROUTER_API_KEY="your-openrouter-api-key-here"
```

**For Supabase (recommended):** Use the pooler connection string for better performance and reliability in production:
1. Go to your Supabase project
2. Navigate to **Project Settings** → **Connect** → **ORMs** → **Prisma**
3. Copy the **Transaction Mode** connection string (ends with `:6543` and includes `pgbouncer=true`)
4. Format: `postgresql://postgres:[password]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true`

Get a free Postgres `DATABASE_URL` at https://neon.tech or https://supabase.com.
Get an OpenRouter API key at https://openrouter.ai/keys.

## What I left out, on purpose

The brief asked for a focused tool, not a platform, so I deliberately did not build:

- **Auth / multi-user** — no login; it's a single-team internal tool for this scope.
- **Retry-with-backoff on the LLM call** — a real 502 with a manual retry
  button is simpler and just as effective for this volume.
- **Streaming the AI response** — qualification is a short, single JSON
  object; streaming would add complexity without a real UX win here.
- **A lead list/dashboard view** — out of scope for "enter info, get a
  qualification." Would be the natural next feature if this became a real tool.
- **Full test suite** — one test file covers the part most likely to break
  silently (LLM output drifting off-schema). UI and CRUD are thin enough that
  manual verification was a better use of the time budget.
