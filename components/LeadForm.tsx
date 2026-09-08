"use client";

import { useState, FormEvent, useEffect, useRef } from "react";

type FormState = {
  company: string;
  website: string;
  service: string;
  budget: string;
  goal: string;
};

type Result = {
  qualification: "HIGH" | "MEDIUM" | "LOW";
  confidence: number;
  reasoning: string[];
  missingInfo: string[];
  nextAction: string;
  cached?: boolean;
};

type WebsiteVerificationStatus = "idle" | "checking" | "verified" | "invalid" | "error";

const EMPTY: FormState = { company: "", website: "", service: "", budget: "", goal: "" };

const QUAL_STYLES: Record<Result["qualification"], string> = {
  HIGH: "bg-green-100 text-green-800 border-green-300",
  MEDIUM: "bg-amber-100 text-amber-800 border-amber-300",
  LOW: "bg-red-100 text-red-800 border-red-300",
};

export default function LeadForm() {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "success">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [websiteStatus, setWebsiteStatus] = useState<WebsiteVerificationStatus>("idle");
  const [websiteMessage, setWebsiteMessage] = useState("");
  const [isHttps, setIsHttps] = useState(false);
  const debounceRef = useRef<NodeJS.Timeout>();

  const update = (field: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  // Real-time website verification with debounce
  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const website = form.website.trim();
    if (!website) {
      setWebsiteStatus("idle");
      setWebsiteMessage("");
      setIsHttps(false);
      return;
    }

    // Basic URL format check
    const urlPattern = /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/;
    if (!urlPattern.test(website)) {
      setWebsiteStatus("invalid");
      setWebsiteMessage("Invalid URL format");
      setIsHttps(false);
      return;
    }

    // Check HTTPS
    const hasHttps = website.startsWith('https://') || (!website.startsWith('http://'));
    setIsHttps(hasHttps);

    setWebsiteStatus("checking");
    setWebsiteMessage("Checking website...");

    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch("/api/verify-website", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: website }),
        });
        const data = await res.json();

        if (data.isLive && data.isHttps) {
          setWebsiteStatus("verified");
          setWebsiteMessage(`Website verified: ${data.title || 'Live website'}`);
        } else if (data.isLive && !data.isHttps) {
          setWebsiteStatus("invalid");
          setWebsiteMessage("Website is live but not using HTTPS");
        } else {
          setWebsiteStatus("invalid");
          setWebsiteMessage("Website is not accessible or fake");
        }
      } catch {
        setWebsiteStatus("error");
        setWebsiteMessage("Could not verify website");
      }
    }, 800); // 800ms debounce
  }, [form.website]);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!form.company.trim()) errors.company = "Company name is required";
    if (!form.website.trim()) errors.website = "Website is required";
    if (!form.service.trim()) errors.service = "Service of interest is required";
    if (!form.goal.trim()) errors.goal = "Goal is required";
    
    // Prevent submission if website is not verified
    if (form.website.trim() && websiteStatus === "invalid") {
      errors.website = "Please enter a valid, accessible website";
    }
    
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setStatus("loading");
    setErrorMessage("");
    setResult(null);

    try {
      const res = await fetch("/api/qualify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (!res.ok) {
        setStatus("error");
        setErrorMessage(data.error || "Something went wrong. Please try again.");
        return;
      }

      setResult(data);
      setStatus("success");
    } catch {
      setStatus("error");
      setErrorMessage("Couldn't reach the server. Check your connection and try again.");
    }
  };

  const retry = () => handleSubmit(new Event("submit") as unknown as FormEvent);

  return (
    <div className="max-w-xl mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-1">Lead Qualification</h1>
      <p className="text-sm text-gray-500 mb-6">
        Enter what you know about a prospect — the AI will qualify it and suggest a next step.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="Company" error={fieldErrors.company}>
          <input
            className="input"
            value={form.company}
            onChange={update("company")}
            placeholder="Acme Inc."
            disabled={status === "loading"}
          />
        </Field>

        <Field label="Website" error={fieldErrors.website}>
          <div className="relative">
            <input
              className="input pr-10"
              value={form.website}
              onChange={update("website")}
              placeholder="acme.com"
              disabled={status === "loading"}
            />
            {websiteStatus === "verified" && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <span className="text-green-500 text-sm font-medium">✓</span>
              </div>
            )}
            {websiteStatus === "invalid" && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <span className="text-red-500 text-sm font-medium">✗</span>
              </div>
            )}
            {websiteStatus === "checking" && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <div className="w-4 h-4 border-2 border-gray-300 border-t-blue-500 rounded-full animate-spin"></div>
              </div>
            )}
          </div>
          {websiteMessage && (
            <span className={`text-xs mt-1 block ${
              websiteStatus === "verified" ? "text-green-600" :
              websiteStatus === "invalid" ? "text-red-600" :
              websiteStatus === "checking" ? "text-gray-500" :
              "text-gray-500"
            }`}>
              {websiteMessage}
            </span>
          )}
          {!isHttps && form.website && websiteStatus !== "idle" && websiteStatus !== "checking" && (
            <span className="text-xs text-amber-600 mt-1 block">
              ⚠️ HTTPS not detected - consider using HTTPS for security
            </span>
          )}
        </Field>

        <Field label="Service of interest" error={fieldErrors.service}>
          <input
            className="input"
            value={form.service}
            onChange={update("service")}
            placeholder="Website redesign"
            disabled={status === "loading"}
          />
        </Field>

        <Field label="Budget (optional)">
          <input
            className="input"
            value={form.budget}
            onChange={update("budget")}
            placeholder="$5,000 - $10,000"
            disabled={status === "loading"}
          />
        </Field>

        <Field label="Goal" error={fieldErrors.goal}>
          <textarea
            className="input min-h-[90px]"
            value={form.goal}
            onChange={update("goal")}
            placeholder="What are they trying to achieve?"
            disabled={status === "loading"}
          />
        </Field>

        <button
          type="submit"
          disabled={status === "loading"}
          className="w-full bg-black text-white rounded-md py-2 font-medium disabled:opacity-50"
        >
          {status === "loading" ? "Qualifying..." : "Qualify lead"}
        </button>
      </form>

      {status === "loading" && (
        <p className="mt-4 text-sm text-gray-500 animate-pulse">Analyzing lead with AI…</p>
      )}

      {status === "error" && (
        <div className="mt-4 border border-red-300 bg-red-50 text-red-800 rounded-md p-4 text-sm">
          <p>{errorMessage}</p>
          <button onClick={retry} className="mt-2 underline font-medium">
            Retry
          </button>
        </div>
      )}

      {status === "success" && result && (
        <div className="mt-6 border rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span
              className={`px-3 py-1 rounded-full text-sm font-semibold border ${QUAL_STYLES[result.qualification]}`}
            >
              {result.qualification}
            </span>
            <span className="text-xs text-gray-500">{result.confidence}% confidence</span>
          </div>

          <div>
            <h3 className="text-sm font-medium mb-1">Why</h3>
            <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
              {result.reasoning.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>

          {result.missingInfo.length > 0 && (
            <div>
              <h3 className="text-sm font-medium mb-1">Missing information</h3>
              <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                {result.missingInfo.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="text-sm font-medium mb-1">Next action</h3>
            <p className="text-sm text-gray-700">{result.nextAction}</p>
          </div>

          {result.cached && (
            <p className="text-xs text-gray-400 italic">
              Reused a previous qualification for identical input.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <div className="mt-1">{children}</div>
      {error && <span className="text-xs text-red-600 mt-1 block">{error}</span>}
    </label>
  );
}
