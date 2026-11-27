import { z } from "zod";
import { geminiJson, aiMode } from "@/lib/ai/gemini";
import { ROLE_META, topicMapFor } from "@/lib/catalog";
import type { ClaimExtraction, ClaimKind, Confidence, RoleId } from "@/lib/types";

type DictionaryEntry = {
  label: string;
  aliases: string[];
  kind: "tool" | "skill";
  roles: RoleId[];
};

const ALL_ROLES: RoleId[] = ["product-manager", "data-analyst", "backend-engineer"];

const DICTIONARY: DictionaryEntry[] = [
  // Data
  { label: "SQL", aliases: ["sql", "postgresql", "postgres", "mysql", "bigquery", "redshift", "snowflake"], kind: "tool", roles: ["product-manager", "data-analyst", "backend-engineer"] },
  { label: "Python", aliases: ["python", "pandas", "numpy", "scikit-learn", "pyspark"], kind: "tool", roles: ["data-analyst", "backend-engineer"] },
  { label: "R", aliases: ["r studio", "rstudio"], kind: "tool", roles: ["data-analyst"] },
  { label: "Excel", aliases: ["excel", "spreadsheets", "google sheets"], kind: "tool", roles: ["product-manager", "data-analyst"] },
  { label: "Tableau", aliases: ["tableau"], kind: "tool", roles: ["data-analyst"] },
  { label: "Power BI", aliases: ["power bi", "powerbi"], kind: "tool", roles: ["data-analyst"] },
  { label: "Looker", aliases: ["looker", "looker studio"], kind: "tool", roles: ["data-analyst"] },
  { label: "dbt", aliases: ["dbt"], kind: "tool", roles: ["data-analyst"] },
  { label: "Airflow", aliases: ["airflow"], kind: "tool", roles: ["data-analyst", "backend-engineer"] },
  { label: "Spark", aliases: ["spark", "databricks"], kind: "tool", roles: ["data-analyst", "backend-engineer"] },
  { label: "Data Modeling", aliases: ["data modeling", "data modelling", "star schema", "dimensional model", "normalization"], kind: "skill", roles: ["data-analyst", "backend-engineer"] },
  { label: "ETL / Data Pipelines", aliases: ["etl", "elt", "data pipeline", "data pipelines", "ingestion"], kind: "skill", roles: ["data-analyst", "backend-engineer"] },
  { label: "A/B Testing", aliases: ["a/b test", "a/b testing", "ab testing", "split test", "experimentation"], kind: "skill", roles: ["product-manager", "data-analyst"] },
  { label: "Statistics", aliases: ["statistics", "statistical", "hypothesis test", "regression", "confidence interval"], kind: "skill", roles: ["data-analyst"] },
  { label: "Dashboards", aliases: ["dashboard", "dashboards", "reporting"], kind: "skill", roles: ["product-manager", "data-analyst"] },
  { label: "Data Visualization", aliases: ["data visualization", "data viz", "chart", "charts"], kind: "skill", roles: ["data-analyst"] },
  { label: "Machine Learning", aliases: ["machine learning", "ml model", "predictive model"], kind: "skill", roles: ["data-analyst", "backend-engineer"] },

  // Product
  { label: "Product Strategy", aliases: ["product strategy", "product vision", "product sense"], kind: "skill", roles: ["product-manager"] },
  { label: "Roadmapping", aliases: ["roadmap", "roadmapping", "okr", "okrs"], kind: "skill", roles: ["product-manager"] },
  { label: "Prioritization", aliases: ["prioritization", "prioritisation", "rice", "moscow", "trade-off"], kind: "skill", roles: ["product-manager"] },
  { label: "User Research", aliases: ["user research", "customer discovery", "usability test", "usability testing", "customer interview", "user interview"], kind: "skill", roles: ["product-manager"] },
  { label: "Wireframing", aliases: ["wireframe", "wireframing", "prototype", "prototyping"], kind: "skill", roles: ["product-manager"] },
  { label: "Go-to-Market", aliases: ["go-to-market", "go to market", "gtm", "positioning", "pricing"], kind: "skill", roles: ["product-manager"] },
  { label: "Product Analytics", aliases: ["product analytics", "amplitude", "mixpanel", "google analytics", "ga4", "funnel analysis", "cohort analysis"], kind: "skill", roles: ["product-manager", "data-analyst"] },
  { label: "Stakeholder Management", aliases: ["stakeholder management", "stakeholder", "stakeholders", "cross-functional", "cross functional"], kind: "skill", roles: ["product-manager", "data-analyst"] },
  { label: "Agile Delivery", aliases: ["agile", "scrum", "kanban", "sprint planning", "sprint"], kind: "skill", roles: ["product-manager", "backend-engineer"] },

  // Engineering
  { label: "Java", aliases: ["java", "spring boot", "spring"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Go", aliases: ["golang"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Node.js", aliases: ["node.js", "nodejs", "node"], kind: "tool", roles: ["backend-engineer"] },
  { label: "TypeScript", aliases: ["typescript"], kind: "tool", roles: ["backend-engineer"] },
  { label: "JavaScript", aliases: ["javascript"], kind: "tool", roles: ["backend-engineer"] },
  { label: "React", aliases: ["react", "next.js", "nextjs"], kind: "tool", roles: ["backend-engineer"] },
  { label: "REST APIs", aliases: ["rest api", "rest apis", "restful", "api design"], kind: "skill", roles: ["backend-engineer"] },
  { label: "GraphQL", aliases: ["graphql"], kind: "tool", roles: ["backend-engineer"] },
  { label: "gRPC", aliases: ["grpc"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Microservices", aliases: ["microservice", "microservices", "service-oriented"], kind: "skill", roles: ["backend-engineer"] },
  { label: "PostgreSQL", aliases: ["postgresql", "postgres"], kind: "tool", roles: ["backend-engineer"] },
  { label: "MongoDB", aliases: ["mongodb", "mongo"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Redis", aliases: ["redis", "memcached"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Kafka", aliases: ["kafka", "rabbitmq", "message queue", "pub/sub"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Docker", aliases: ["docker", "containerization", "containers"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Kubernetes", aliases: ["kubernetes", "k8s", "helm"], kind: "tool", roles: ["backend-engineer"] },
  { label: "AWS", aliases: ["aws", "amazon web services", "ec2", "s3", "lambda"], kind: "tool", roles: ["backend-engineer"] },
  { label: "GCP", aliases: ["gcp", "google cloud"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Azure", aliases: ["azure"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Terraform", aliases: ["terraform", "infrastructure as code", "iac"], kind: "tool", roles: ["backend-engineer"] },
  { label: "CI/CD", aliases: ["ci/cd", "cicd", "continuous integration", "continuous delivery", "github actions", "jenkins"], kind: "skill", roles: ["backend-engineer"] },
  { label: "Observability", aliases: ["observability", "monitoring", "prometheus", "grafana", "datadog", "tracing"], kind: "skill", roles: ["backend-engineer"] },
  { label: "System Design", aliases: ["system design", "distributed system", "distributed systems", "scalability", "high availability"], kind: "skill", roles: ["backend-engineer"] },
  { label: "Testing", aliases: ["unit test", "unit testing", "integration test", "test automation", "pytest", "jest"], kind: "skill", roles: ["backend-engineer"] },
  { label: "Security", aliases: ["security", "authentication", "authorization", "oauth", "encryption", "threat model"], kind: "skill", roles: ["backend-engineer"] },

  // Shared
  { label: "Jira", aliases: ["jira", "confluence"], kind: "tool", roles: ALL_ROLES },
  { label: "Figma", aliases: ["figma", "sketch"], kind: "tool", roles: ["product-manager"] },
  { label: "Git", aliases: ["git", "github", "gitlab"], kind: "tool", roles: ["backend-engineer"] },
  { label: "Agile / Scrum", aliases: ["agile", "scrum", "kanban"], kind: "skill", roles: ALL_ROLES },
  { label: "Project Management", aliases: ["project management", "program management", "delivery management"], kind: "skill", roles: ALL_ROLES },
  { label: "Mentoring", aliases: ["mentor", "mentoring", "mentored", "coaching"], kind: "skill", roles: ALL_ROLES },
  { label: "Public Speaking", aliases: ["public speaking", "presented to", "presentation", "conference talk"], kind: "skill", roles: ALL_ROLES },
  { label: "Negotiation", aliases: ["negotiation", "negotiated", "vendor management"], kind: "skill", roles: ALL_ROLES },
  { label: "Problem Solving", aliases: ["problem solving", "root cause", "troubleshooting"], kind: "skill", roles: ALL_ROLES },
  { label: "Leadership", aliases: ["leadership", "led a team", "team lead", "managed a team", "people management"], kind: "skill", roles: ALL_ROLES },
];

const TITLE_PATTERNS = [
  "senior product manager",
  "product manager",
  "associate product manager",
  "product owner",
  "data analyst",
  "senior data analyst",
  "business analyst",
  "data scientist",
  "analytics engineer",
  "backend engineer",
  "backend software engineer",
  "software engineer",
  "senior software engineer",
  "full stack engineer",
  "frontend engineer",
  "engineering manager",
  "technical lead",
  "consultant",
  "analyst",
  "intern",
];

const ACTION_VERBS = [
  "led", "launched", "built", "designed", "shipped", "improved", "reduced", "increased", "migrated",
  "automated", "scaled", "implemented", "developed", "created", "optimized", "delivered", "owned",
  "drove", "managed", "introduced", "rebuilt", "streamlined", "negotiated", "presented",
];

const SOFT_PATTERNS: Array<{ label: string; aliases: string[] }> = [
  { label: "Structured Communication", aliases: ["presented", "presentation", "communicated", "documentation", "wrote", "storytelling"] },
  { label: "Ownership & Accountability", aliases: ["owned", "ownership", "accountable", "led", "drove", "took responsibility"] },
  { label: "Trade-off & Ambiguity Navigation", aliases: ["trade-off", "tradeoff", "ambiguous", "ambiguity", "prioritized", "decision"] },
  { label: "Stakeholder Empathy", aliases: ["stakeholder", "cross-functional", "customer", "user", "collaborated", "partnered"] },
];

const SECTION_HEADINGS = [
  "summary", "profile", "objective", "experience", "work experience", "professional experience",
  "projects", "selected projects", "skills", "technical skills", "core skills", "education",
  "certifications", "awards", "publications", "volunteer", "leadership",
];

const EXPLICIT_MARKERS = [
  "proficient", "advanced", "expert", "experienced", "familiar", "using", "with", "built",
  "developed", "designed", "led", "managed", "shipped", "launched", "owned", "implemented",
  "created", "automated", "migrated", "optimized", "delivered",
];

function containsAlias(haystack: string, alias: string): boolean {
  const needle = alias.toLowerCase();
  if (!needle) return false;
  if (/^[a-z]{1,3}$/.test(needle)) {
    return new RegExp(`(^|[^a-z0-9])${needle}([^a-z0-9]|$)`, "i").test(haystack);
  }
  return haystack.includes(needle);
}

function sectionForLine(line: string): string | null {
  const cleaned = line.trim().replace(/[:\-–—]+$/g, "").toLowerCase();
  if (cleaned.length > 42) return null;
  const match = SECTION_HEADINGS.find((heading) => cleaned === heading || cleaned === `${heading}s`);
  return match ?? null;
}

function titleForLine(lineLower: string): string | null {
  for (const title of TITLE_PATTERNS) {
    if (containsAlias(lineLower, title)) return title;
  }
  return null;
}

function isExplicit(lineLower: string, section: string | null): boolean {
  if (section && section.includes("skill")) return true;
  return EXPLICIT_MARKERS.some((marker) => lineLower.includes(marker));
}

function snippetOf(line: string): string {
  return line.replace(/^[\s•\-*·]+/, "").trim().slice(0, 220);
}

type DraftClaim = {
  kind: ClaimKind;
  label: string;
  detail: string;
  sourceSnippet: string;
  confidence: Confidence;
};

export function extractClaimsDeterministic(text: string, role: RoleId | null): ClaimExtraction {
  const lines = text.split("\n").map((line) => line.trim());
  const sections: string[] = [];
  let currentSection: string | null = null;
  const drafts = new Map<string, DraftClaim>();

  const add = (draft: DraftClaim) => {
    const key = `${draft.kind}:${draft.label.toLowerCase()}`;
    const existing = drafts.get(key);
    if (!existing) {
      drafts.set(key, draft);
      return;
    }
    if (existing.confidence === "implied" && draft.confidence === "explicit") {
      drafts.set(key, draft);
    }
  };

  for (const line of lines) {
    if (!line) continue;
    const heading = sectionForLine(line);
    if (heading) {
      currentSection = heading;
      if (!sections.includes(heading)) sections.push(heading);
      continue;
    }
    if (line.length < 3) continue;

    const lower = line.toLowerCase();
    const snippet = snippetOf(line);
    const explicit = isExplicit(lower, currentSection);

    const title = titleForLine(lower);
    if (title) {
      add({
        kind: "role",
        label: title.replace(/\b\w/g, (char) => char.toUpperCase()),
        detail: snippet,
        sourceSnippet: snippet,
        confidence: "explicit",
      });
    }

    for (const entry of DICTIONARY) {
      if (role && !entry.roles.includes(role)) continue;
      if (!entry.aliases.some((alias) => containsAlias(lower, alias))) continue;
      add({
        kind: entry.kind,
        label: entry.label,
        detail: `Mentioned in your resume: "${snippet}"`,
        sourceSnippet: snippet,
        confidence: explicit ? "explicit" : "implied",
      });
    }

    const startsWithVerb = ACTION_VERBS.some((verb) => lower.startsWith(`${verb} `) || lower.includes(` ${verb} `));
    const hasMetric = /\d+(?:\.\d+)?\s?(?:%|percent|x|k\b|m\b|users|customers|hours|days|weeks|months)/i.test(line);
    const isBullet = /^[•\-*·]/.test(line);
    if ((startsWithVerb || isBullet) && line.length >= 45 && (hasMetric || startsWithVerb)) {
      const label = snippet.split(/[.,;:–—]/)[0].slice(0, 78);
      if (label.length >= 12) {
        add({
          kind: "project",
          label,
          detail: snippet,
          sourceSnippet: snippet,
          confidence: "explicit",
        });
      }
    }

    for (const soft of SOFT_PATTERNS) {
      if (!soft.aliases.some((alias) => containsAlias(lower, alias))) continue;
      add({
        kind: "soft",
        label: soft.label,
        detail: `Implied by: "${snippet}"`,
        sourceSnippet: snippet,
        confidence: "implied",
      });
    }
  }

  const kindOrder: Record<ClaimKind, number> = { role: 0, skill: 1, tool: 2, project: 3, soft: 4 };
  const claims = Array.from(drafts.values())
    .sort((a, b) => {
      if (a.confidence !== b.confidence) return a.confidence === "explicit" ? -1 : 1;
      return kindOrder[a.kind] - kindOrder[b.kind];
    })
    .slice(0, 26);

  return {
    claims,
    meta: {
      wordCount: text.split(/\s+/).filter(Boolean).length,
      sections,
      engine: "deterministic",
    },
  };
}

const llmClaimSchema = z.object({
  claims: z
    .array(
      z.object({
        kind: z.enum(["skill", "tool", "role", "project", "soft"]),
        label: z.string().min(1).max(90),
        detail: z.string().max(400).default(""),
        sourceSnippet: z.string().max(400).default(""),
        confidence: z.enum(["explicit", "implied"]),
      }),
    )
    .max(30),
});

const CLAIM_SYSTEM = `You extract structured claims from a candidate resume for an interview-readiness tool.
Rules:
- Only extract claims that are supported by the resume text. Never invent skills, tools, metrics, titles, or outcomes.
- A claim is a short label (max 90 chars) plus a detail.
- sourceSnippet MUST be copied verbatim from the resume text, max 240 chars. If you cannot quote it, omit the claim.
- kind: role (job title), skill (capability), tool (named technology), project (specific work/outcome), soft (implied soft skill).
- confidence: explicit when the resume states it directly; implied when it is only suggested by context.
- Do not score, judge, or rewrite the candidate. Extraction only.`;

function normalizeForMatch(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function verifySnippet(snippet: string, text: string): string | null {
  const clean = snippet.replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, " ").trim();
  if (clean.length < 4) return null;
  if (normalizeForMatch(text).includes(normalizeForMatch(clean))) return clean.slice(0, 240);
  return null;
}

export async function extractClaims(text: string, role: RoleId | null): Promise<ClaimExtraction> {
  const fallback = extractClaimsDeterministic(text, role);
  if (aiMode() !== "gemini") return fallback;

  const prompt = `Target role: ${role ? ROLE_META[role].label : "not selected yet"}
Resume text (PII redacted):
"""
${text.slice(0, 14_000)}
"""

Return JSON: { "claims": [ { "kind": "...", "label": "...", "detail": "...", "sourceSnippet": "...", "confidence": "explicit|implied" } ] }`;

  const result = await geminiJson(
    { system: CLAIM_SYSTEM, prompt, temperature: 0.1, maxOutputTokens: 2600, timeoutMs: 15_000 },
    llmClaimSchema,
  );

  if (!result) return fallback;

  const verified = result.claims
    .map((claim) => {
      const snippet = verifySnippet(claim.sourceSnippet ?? "", text);
      if (!snippet) return null;
      return {
        kind: claim.kind,
        label: claim.label.trim().slice(0, 90),
        detail: (claim.detail ?? "").trim() || `Mentioned in your resume: "${snippet}"`,
        sourceSnippet: snippet,
        confidence: claim.confidence,
      };
    })
    .filter((claim): claim is NonNullable<typeof claim> => claim !== null);

  if (verified.length < 3) return fallback;

  const seen = new Set<string>();
  const claims = verified.filter((claim) => {
    const key = `${claim.kind}:${claim.label.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    claims: claims.slice(0, 26),
    meta: {
      wordCount: text.split(/\s+/).filter(Boolean).length,
      sections: fallback.meta.sections,
      engine: "gemini",
    },
  };
}

/** Maps a claim to the role topics it plausibly provides evidence for. */
export function claimTopicIds(claimLabel: string, claimDetail: string, role: RoleId): string[] {
  const haystack = `${claimLabel} ${claimDetail}`.toLowerCase();
  const topics = topicMapFor(role);
  const matches: string[] = [];
  for (const topic of topics.values()) {
    if (topic.keywords.some((keyword) => haystack.includes(keyword.toLowerCase()))) matches.push(topic.id);
  }
  return matches;
}
