import type { CompanyProfile, RoleId, RoleTopic, Seniority } from "@/lib/types";

type TopicSeed = Omit<RoleTopic, "weight" | "targetFresher" | "targetPivoter">;

const PM_TOPICS: TopicSeed[] = [
  {
    id: "product-sense",
    label: "Product Sense & Discovery",
    blurb: "Frames user problems, chooses the right problem to solve, and defines a compelling solution direction.",
    curriculumShare: 0.18,
    frequencyShare: 0.2,
    scenarios: [
      "a product area you own where users drop off before completing the core job",
      "a feature request from a large customer that conflicts with your roadmap",
      "a mature product that is losing relevance with a younger audience",
    ],
    keywords: ["user", "problem", "segment", "pain", "solution", "hypothesis", "journey", "discovery", "outcome", "prototype"],
    coachWhy: "Product sense is the highest-frequency theme in PM loops. I want to hear how you frame a problem before jumping to a solution.",
  },
  {
    id: "prioritization",
    label: "Prioritization & Roadmapping",
    blurb: "Makes explicit trade-offs across impact, effort, risk, and dependencies, and can defend a sequence.",
    curriculumShare: 0.15,
    frequencyShare: 0.15,
    scenarios: [
      "three competing requests with similar stated urgency and one engineering team",
      "a committed roadmap item that is now clearly lower value than a new opportunity",
      "a quarterly plan that must absorb an unplanned compliance requirement",
    ],
    keywords: ["trade-off", "impact", "effort", "rice", "dependency", "sequence", "scope", "priority", "cost", "risk"],
    coachWhy: "Interviewers use prioritization to see whether you can defend a sequence, not just list features.",
  },
  {
    id: "metrics",
    label: "Metrics & Experimentation",
    blurb: "Defines trustworthy metrics, designs experiments, and interprets results without overclaiming.",
    curriculumShare: 0.15,
    frequencyShare: 0.18,
    scenarios: [
      "a headline metric that improved while a guardrail metric got worse",
      "an A/B test that is directionally positive but underpowered",
      "a launch where the north-star metric moved but retention did not",
    ],
    keywords: ["metric", "north star", "guardrail", "a/b", "significance", "sample", "cohort", "retention", "funnel", "causal"],
    coachWhy: "Metrics questions separate opinions from evidence. I'm listening for how you choose and interpret a measure.",
  },
  {
    id: "stakeholders",
    label: "Stakeholder Management",
    blurb: "Aligns engineering, design, sales, and leadership around a decision while preserving trust.",
    curriculumShare: 0.12,
    frequencyShare: 0.14,
    scenarios: [
      "a sales leader escalating a commitment you did not make",
      "engineering pushing back on a deadline you believe is necessary",
      "two senior stakeholders with incompatible definitions of success",
    ],
    keywords: ["stakeholder", "align", "escalate", "expectation", "trade-off", "buy-in", "communication", "decision", "trust", "disagreement"],
    coachWhy: "PM work is largely alignment work. This topic tests how you handle disagreement without losing the relationship.",
  },
  {
    id: "execution",
    label: "Execution & Delivery",
    blurb: "Breaks work down, surfaces risk early, and keeps delivery honest when reality changes.",
    curriculumShare: 0.12,
    frequencyShare: 0.12,
    scenarios: [
      "a launch slipping two weeks because of an integration dependency",
      "scope creep arriving after sprint planning",
      "a quality issue found during a staged rollout",
    ],
    keywords: ["scope", "milestone", "risk", "dependency", "rollout", "launch", "blocker", "mitigation", "sprint", "quality"],
    coachWhy: "Execution questions reveal whether you manage reality or just report status.",
  },
  {
    id: "technical",
    label: "Technical Fluency",
    blurb: "Asks precise questions about systems, data, and constraints without pretending to be the engineer.",
    curriculumShare: 0.1,
    frequencyShare: 0.08,
    scenarios: [
      "an API returning intermittent 429 responses during a launch",
      "a data pipeline that is one day behind for a dashboard",
      "a build-vs-buy decision for a notification service",
    ],
    keywords: ["api", "latency", "database", "cache", "rate limit", "pipeline", "schema", "build vs buy", "constraint", "reliability"],
    coachWhy: "You do not need to code, but you do need to reason about technical constraints with your team.",
  },
  {
    id: "research",
    label: "User Research",
    blurb: "Designs unbiased research, separates signal from anecdote, and turns findings into decisions.",
    curriculumShare: 0.1,
    frequencyShare: 0.07,
    scenarios: [
      "five interviews that all contradict your analytics",
      "a usability test where participants succeed but complain",
      "a research plan for a market you cannot access directly",
    ],
    keywords: ["interview", "bias", "sample", "usability", "insight", "synthesis", "observation", "question", "segment", "evidence"],
    coachWhy: "Research quality depends on method. I'm checking whether your conclusions could survive scrutiny.",
  },
  {
    id: "gtm",
    label: "Go-to-Market",
    blurb: "Connects positioning, pricing, and launch sequencing to a specific audience and channel.",
    curriculumShare: 0.08,
    frequencyShare: 0.06,
    scenarios: [
      "a launch with strong adoption but weak paid conversion",
      "a new tier priced below the cost of support",
      "a feature that sales loves and users ignore",
    ],
    keywords: ["positioning", "pricing", "launch", "channel", "adoption", "conversion", "segment", "messaging", "sales", "retention"],
    coachWhy: "A launch is a product decision too. I want to see how you connect audience, message, and measurement.",
  },
];

const DA_TOPICS: TopicSeed[] = [
  {
    id: "sql",
    label: "SQL & Query Design",
    blurb: "Writes correct, readable queries and can explain joins, grains, and window logic.",
    curriculumShare: 0.22,
    frequencyShare: 0.24,
    scenarios: [
      "a revenue-by-week query that double-counts refunds",
      "a cohort retention query that returns impossible values",
      "a ranking query where ties are being dropped",
    ],
    keywords: ["join", "grain", "window", "group by", "cte", "partition", "dedupe", "index", "query", "row_number"],
    coachWhy: "SQL is the highest-frequency skill in analyst screens. I'm listening for how you reason about grain and correctness.",
  },
  {
    id: "modeling",
    label: "Data Modeling",
    blurb: "Chooses sensible grains, keys, and relationships, and understands the cost of a bad model.",
    curriculumShare: 0.15,
    frequencyShare: 0.14,
    scenarios: [
      "an events table with duplicate rows from retries",
      "a star schema request from a BI team",
      "a slowly changing customer attribute that breaks historical reporting",
    ],
    keywords: ["grain", "primary key", "foreign key", "star schema", "dimension", "fact", "normalize", "cardinality", "scd", "relationship"],
    coachWhy: "Most reporting bugs are modeling bugs. This topic tests whether you design for the question, not just the table.",
  },
  {
    id: "stats",
    label: "Statistics & Experimentation",
    blurb: "Interprets uncertainty, power, and practical significance without p-hacking.",
    curriculumShare: 0.16,
    frequencyShare: 0.18,
    scenarios: [
      "an experiment with p = 0.08 and a positive lift",
      "a test that peeks at results daily",
      "a segment that looks significant only after slicing five ways",
    ],
    keywords: ["p-value", "power", "sample size", "confidence", "significance", "variance", "randomization", "multiple comparisons", "effect size", "bayesian"],
    coachWhy: "Experimentation questions test judgment under uncertainty, not memorized definitions.",
  },
  {
    id: "viz",
    label: "Visualization & Storytelling",
    blurb: "Chooses a chart and narrative that make the decision obvious and honest.",
    curriculumShare: 0.12,
    frequencyShare: 0.12,
    scenarios: [
      "a dashboard with 14 charts and no clear takeaway",
      "a metric that looks flat overall but hides two opposing segments",
      "an executive review where the key number is buried on slide nine",
    ],
    keywords: ["chart", "axis", "distribution", "segment", "narrative", "dashboard", "audience", "annotation", "comparison", "takeaway"],
    coachWhy: "Analysis only creates value when someone can act on it. I'm listening for the story and the chart choice.",
  },
  {
    id: "python",
    label: "Python & Pandas",
    blurb: "Uses code to clean, transform, and validate data reproducibly.",
    curriculumShare: 0.1,
    frequencyShare: 0.1,
    scenarios: [
      "a CSV with mixed date formats and duplicate customer ids",
      "a monthly refresh that must be reproducible by a teammate",
      "a dataframe join that silently inflates row counts",
    ],
    keywords: ["pandas", "dataframe", "merge", "groupby", "dtype", "null", "function", "notebook", "reproducible", "validation"],
    coachWhy: "Python questions are really about reproducibility. I want to know whether your analysis can be rerun and trusted.",
  },
  {
    id: "quality",
    label: "Data Quality & Validation",
    blurb: "Builds checks that catch bad data before a stakeholder does.",
    curriculumShare: 0.1,
    frequencyShare: 0.09,
    scenarios: [
      "a daily metric that jumps 40% overnight",
      "a pipeline that succeeds but loads zero rows",
      "a stakeholder reporting a number you cannot reproduce",
    ],
    keywords: ["validation", "null", "duplicate", "freshness", "reconciliation", "test", "alert", "lineage", "source of truth", "audit"],
    coachWhy: "Trust in analytics is built on data quality. This topic tests whether you look for failure before publishing.",
  },
  {
    id: "business",
    label: "Business Acumen",
    blurb: "Connects a metric to the underlying business model and a decision.",
    curriculumShare: 0.08,
    frequencyShare: 0.08,
    scenarios: [
      "a subscription business where logo churn improves but revenue churn worsens",
      "a marketplace with strong GMV growth and falling take rate",
      "a retention metric that looks healthy because of a definition change",
    ],
    keywords: ["revenue", "margin", "churn", "ltv", "cac", "take rate", "unit economics", "segment", "forecast", "decision"],
    coachWhy: "Analysts are judged on business impact. I'm checking whether you can connect the number to a decision.",
  },
  {
    id: "stakeholder",
    label: "Stakeholder Communication",
    blurb: "Clarifies ambiguous requests, sets expectations, and communicates uncertainty plainly.",
    curriculumShare: 0.07,
    frequencyShare: 0.05,
    scenarios: [
      "an executive asking for 'the number' by end of day with no definition",
      "a product manager who wants the analysis to support a predetermined answer",
      "a peer who disagrees with your methodology in a review",
    ],
    keywords: ["clarify", "expectation", "stakeholder", "deadline", "uncertainty", "scope", "audience", "recommendation", "pushback", "alignment"],
    coachWhy: "Analysts spend as much time managing requests as writing queries. This tests how you create clarity.",
  },
];

const BE_TOPICS: TopicSeed[] = [
  {
    id: "api",
    label: "API Design",
    blurb: "Designs predictable contracts with clear errors, versioning, and idempotency.",
    curriculumShare: 0.16,
    frequencyShare: 0.17,
    scenarios: [
      "a create endpoint that clients retry after timeouts",
      "a public API that needs a breaking field change",
      "a pagination design for a feed that changes constantly",
    ],
    keywords: ["endpoint", "idempotency", "status code", "versioning", "pagination", "contract", "rest", "schema", "error", "retry"],
    coachWhy: "API design is the most common backend interview surface. I'm listening for contract thinking, not just route names.",
  },
  {
    id: "storage",
    label: "Data Storage & Modeling",
    blurb: "Picks storage and schema based on access patterns, consistency, and growth.",
    curriculumShare: 0.15,
    frequencyShare: 0.14,
    scenarios: [
      "a write-heavy event log that must support fast user lookups",
      "a relational schema that is being pushed beyond its write capacity",
      "a cache that is serving stale account balances",
    ],
    keywords: ["index", "schema", "transaction", "normalization", "denormalization", "partition", "consistency", "access pattern", "cache", "storage"],
    coachWhy: "Storage decisions are hard to reverse. I'm checking whether you start from access patterns and constraints.",
  },
  {
    id: "reliability",
    label: "Reliability & Observability",
    blurb: "Defines SLOs, instruments systems, and debugs production under uncertainty.",
    curriculumShare: 0.14,
    frequencyShare: 0.15,
    scenarios: [
      "p99 latency doubling with no obvious error-rate change",
      "a dependency outage that takes down checkout",
      "an alert that fires every night but nobody owns it",
    ],
    keywords: ["slo", "sli", "latency", "error rate", "alert", "trace", "log", "metric", "on-call", "incident", "timeout", "circuit breaker"],
    coachWhy: "Reliability questions reveal whether you can operate what you build, not just ship it.",
  },
  {
    id: "distributed",
    label: "Distributed Systems",
    blurb: "Reasons about partial failure, ordering, duplication, and consistency trade-offs.",
    curriculumShare: 0.13,
    frequencyShare: 0.14,
    scenarios: [
      "a message processed twice because a consumer retried",
      "two services disagreeing about an order state",
      "a queue backing up during a traffic spike",
    ],
    keywords: ["idempotent", "at-least-once", "exactly-once", "eventual consistency", "partition", "replica", "consensus", "queue", "ordering", "duplicate"],
    coachWhy: "Distributed systems are where confident answers break. I'm listening for failure modes and invariants.",
  },
  {
    id: "performance",
    label: "Performance & Scalability",
    blurb: "Finds the bottleneck, measures before optimizing, and knows what will not scale.",
    curriculumShare: 0.12,
    frequencyShare: 0.13,
    scenarios: [
      "an endpoint doing an N+1 query per request",
      "a table that will hit 500M rows in a year",
      "a hot key that overloads one cache shard",
    ],
    keywords: ["n+1", "index", "cache", "throughput", "latency", "bottleneck", "load test", "shard", "batch", "complexity", "profile"],
    coachWhy: "Performance work is measurement work. I want to see how you find the bottleneck before changing code.",
  },
  {
    id: "testing",
    label: "Testing & CI/CD",
    blurb: "Builds a test strategy that catches real failures and keeps delivery safe.",
    curriculumShare: 0.1,
    frequencyShare: 0.1,
    scenarios: [
      "a flaky integration test blocking every deploy",
      "a critical path with no automated coverage",
      "a database migration that must ship with zero downtime",
    ],
    keywords: ["unit test", "integration", "end-to-end", "flaky", "coverage", "pipeline", "migration", "rollback", "contract test", "ci"],
    coachWhy: "Testing is a design signal. This topic tests whether you optimize for confidence, not coverage theater.",
  },
  {
    id: "security",
    label: "Security Fundamentals",
    blurb: "Threat-models inputs, secrets, and authorization boundaries by default.",
    curriculumShare: 0.1,
    frequencyShare: 0.09,
    scenarios: [
      "a user-supplied id used directly in a database query",
      "an internal admin endpoint reachable from the public internet",
      "a secret accidentally committed to a repository",
    ],
    keywords: ["injection", "parameterized", "authorization", "authentication", "secret", "encryption", "csrf", "least privilege", "validation", "threat model"],
    coachWhy: "Security is a baseline expectation at every level. I'm checking whether it shows up in your normal design process.",
  },
  {
    id: "code",
    label: "Code Quality & Review",
    blurb: "Writes code others can change and gives review feedback that improves the system.",
    curriculumShare: 0.1,
    frequencyShare: 0.08,
    scenarios: [
      "a pull request that works but duplicates business logic",
      "a reviewer who blocks a change on style preferences",
      "a deadline that tempts you to skip a refactor",
    ],
    keywords: ["readable", "refactor", "naming", "boundary", "review", "ownership", "tech debt", "abstraction", "simplicity", "maintainability"],
    coachWhy: "Code quality questions test judgment: what you optimize for when time is short.",
  },
];

const ROLE_TOPICS: Record<RoleId, TopicSeed[]> = {
  "product-manager": PM_TOPICS,
  "data-analyst": DA_TOPICS,
  "backend-engineer": BE_TOPICS,
};

export const ROLE_META: Record<RoleId, { label: string; short: string; tagline: string; icon: string }> = {
  "product-manager": {
    label: "Product Manager",
    short: "PM",
    tagline: "Problem framing, prioritization, metrics, and cross-functional delivery.",
    icon: "PM",
  },
  "data-analyst": {
    label: "Data Analyst",
    short: "DA",
    tagline: "SQL, modeling, experimentation, and decision-ready communication.",
    icon: "DA",
  },
  "backend-engineer": {
    label: "Backend Software Engineer",
    short: "BE",
    tagline: "APIs, storage, reliability, and distributed-system judgment.",
    icon: "BE",
  },
};

function computeTopics(role: RoleId): RoleTopic[] {
  const seeds = ROLE_TOPICS[role];
  return seeds.map((seed) => {
    const raw = 0.4 * seed.curriculumShare + 0.6 * seed.frequencyShare;
    const targetPivoter = raw >= 0.1 ? 4 : 3;
    return {
      ...seed,
      weight: Math.round(raw * 10000) / 10000,
      targetFresher: 3,
      targetPivoter,
    };
  });
}

export const TOPICS_BY_ROLE: Record<RoleId, RoleTopic[]> = {
  "product-manager": computeTopics("product-manager"),
  "data-analyst": computeTopics("data-analyst"),
  "backend-engineer": computeTopics("backend-engineer"),
};

export const ROLE_IDS: RoleId[] = ["product-manager", "data-analyst", "backend-engineer"];

export function isRoleId(value: unknown): value is RoleId {
  return typeof value === "string" && (ROLE_IDS as string[]).includes(value);
}

export function topicsFor(role: RoleId): RoleTopic[] {
  return TOPICS_BY_ROLE[role];
}

export function topicFor(role: RoleId, topicId: string): RoleTopic | undefined {
  return TOPICS_BY_ROLE[role].find((topic) => topic.id === topicId);
}

export function topicMapFor(role: RoleId): Map<string, RoleTopic> {
  return new Map(TOPICS_BY_ROLE[role].map((topic) => [topic.id, topic]));
}

export function targetLevel(topic: RoleTopic, seniority: Seniority): number {
  return seniority === "fresher" ? topic.targetFresher : topic.targetPivoter;
}

/**
 * Company calibration only nudges emphasis. The base weights stay locked to the
 * market signal; this is directional, not an insider question bank.
 */
export function effectiveWeights(role: RoleId, company: string | null): Map<string, number> {
  const topics = topicsFor(role);
  const profile = company ? COMPANIES.find((entry) => entry.role === role && entry.name === company) : undefined;
  const multipliers = new Map<string, number>();
  for (const emphasis of profile?.emphasis ?? []) multipliers.set(emphasis.topicId, emphasis.multiplier);
  const raw = topics.map((topic) => ({ id: topic.id, value: topic.weight * (multipliers.get(topic.id) ?? 1) }));
  const total = raw.reduce((sum, entry) => sum + entry.value, 0);
  return new Map(raw.map((entry) => [entry.id, Math.round((entry.value / total) * 10000) / 10000]));
}

export const COMPANIES: CompanyProfile[] = [
  { id: "pm-amazon", role: "product-manager", name: "Amazon", emphasis: [{ topicId: "metrics", multiplier: 1.14 }, { topicId: "execution", multiplier: 1.1 }], note: "Public PM loops lean on measurable outcomes and delivery ownership." },
  { id: "pm-google", role: "product-manager", name: "Google", emphasis: [{ topicId: "product-sense", multiplier: 1.14 }, { topicId: "research", multiplier: 1.08 }], note: "Public loops emphasize product sense and user insight." },
  { id: "pm-meta", role: "product-manager", name: "Meta", emphasis: [{ topicId: "metrics", multiplier: 1.12 }, { topicId: "prioritization", multiplier: 1.08 }], note: "Public loops emphasize experimentation and impact trade-offs." },
  { id: "pm-microsoft", role: "product-manager", name: "Microsoft", emphasis: [{ topicId: "stakeholders", multiplier: 1.12 }, { topicId: "execution", multiplier: 1.08 }], note: "Public loops emphasize cross-team alignment and delivery." },
  { id: "pm-stripe", role: "product-manager", name: "Stripe", emphasis: [{ topicId: "technical", multiplier: 1.12 }, { topicId: "product-sense", multiplier: 1.08 }], note: "Public loops emphasize technical fluency in developer-facing products." },
  { id: "pm-airbnb", role: "product-manager", name: "Airbnb", emphasis: [{ topicId: "research", multiplier: 1.12 }, { topicId: "product-sense", multiplier: 1.08 }], note: "Public loops emphasize user research and marketplace thinking." },
  { id: "pm-uber", role: "product-manager", name: "Uber", emphasis: [{ topicId: "metrics", multiplier: 1.12 }, { topicId: "execution", multiplier: 1.06 }], note: "Public loops emphasize marketplace metrics and operational execution." },
  { id: "pm-atlassian", role: "product-manager", name: "Atlassian", emphasis: [{ topicId: "prioritization", multiplier: 1.1 }, { topicId: "stakeholders", multiplier: 1.08 }], note: "Public loops emphasize roadmap judgment and collaboration." },
  { id: "pm-salesforce", role: "product-manager", name: "Salesforce", emphasis: [{ topicId: "stakeholders", multiplier: 1.12 }, { topicId: "gtm", multiplier: 1.08 }], note: "Public loops emphasize enterprise stakeholders and go-to-market." },
  { id: "pm-spotify", role: "product-manager", name: "Spotify", emphasis: [{ topicId: "research", multiplier: 1.1 }, { topicId: "metrics", multiplier: 1.06 }], note: "Public loops emphasize discovery and experimentation culture." },

  { id: "da-amazon", role: "data-analyst", name: "Amazon", emphasis: [{ topicId: "sql", multiplier: 1.12 }, { topicId: "business", multiplier: 1.1 }], note: "Public analyst loops emphasize SQL depth and business ownership." },
  { id: "da-google", role: "data-analyst", name: "Google", emphasis: [{ topicId: "stats", multiplier: 1.12 }, { topicId: "sql", multiplier: 1.06 }], note: "Public loops emphasize statistical rigor and query correctness." },
  { id: "da-meta", role: "data-analyst", name: "Meta", emphasis: [{ topicId: "stats", multiplier: 1.12 }, { topicId: "viz", multiplier: 1.08 }], note: "Public loops emphasize experimentation and product storytelling." },
  { id: "da-microsoft", role: "data-analyst", name: "Microsoft", emphasis: [{ topicId: "modeling", multiplier: 1.1 }, { topicId: "sql", multiplier: 1.08 }], note: "Public loops emphasize modeling and reliable reporting." },
  { id: "da-stripe", role: "data-analyst", name: "Stripe", emphasis: [{ topicId: "sql", multiplier: 1.12 }, { topicId: "quality", multiplier: 1.08 }], note: "Public loops emphasize precision and data trust." },
  { id: "da-airbnb", role: "data-analyst", name: "Airbnb", emphasis: [{ topicId: "stats", multiplier: 1.1 }, { topicId: "viz", multiplier: 1.08 }], note: "Public loops emphasize experimentation and narrative." },
  { id: "da-uber", role: "data-analyst", name: "Uber", emphasis: [{ topicId: "sql", multiplier: 1.12 }, { topicId: "business", multiplier: 1.08 }], note: "Public loops emphasize marketplace metrics and SQL." },
  { id: "da-deloitte", role: "data-analyst", name: "Deloitte", emphasis: [{ topicId: "viz", multiplier: 1.1 }, { topicId: "stakeholder", multiplier: 1.1 }], note: "Public loops emphasize client communication and presentation." },
  { id: "da-mckinsey", role: "data-analyst", name: "McKinsey", emphasis: [{ topicId: "business", multiplier: 1.12 }, { topicId: "viz", multiplier: 1.08 }], note: "Public loops emphasize business framing and executive storytelling." },
  { id: "da-spotify", role: "data-analyst", name: "Spotify", emphasis: [{ topicId: "stats", multiplier: 1.1 }, { topicId: "viz", multiplier: 1.08 }], note: "Public loops emphasize experimentation and insight communication." },

  { id: "be-amazon", role: "backend-engineer", name: "Amazon", emphasis: [{ topicId: "distributed", multiplier: 1.12 }, { topicId: "reliability", multiplier: 1.1 }], note: "Public loops emphasize scale, failure modes, and operational ownership." },
  { id: "be-google", role: "backend-engineer", name: "Google", emphasis: [{ topicId: "distributed", multiplier: 1.1 }, { topicId: "performance", multiplier: 1.1 }], note: "Public loops emphasize systems reasoning and efficiency." },
  { id: "be-meta", role: "backend-engineer", name: "Meta", emphasis: [{ topicId: "performance", multiplier: 1.12 }, { topicId: "storage", multiplier: 1.08 }], note: "Public loops emphasize high-throughput product infrastructure." },
  { id: "be-microsoft", role: "backend-engineer", name: "Microsoft", emphasis: [{ topicId: "api", multiplier: 1.1 }, { topicId: "testing", multiplier: 1.1 }], note: "Public loops emphasize API contracts and engineering rigor." },
  { id: "be-stripe", role: "backend-engineer", name: "Stripe", emphasis: [{ topicId: "api", multiplier: 1.12 }, { topicId: "security", multiplier: 1.08 }], note: "Public loops emphasize correctness, idempotency, and security." },
  { id: "be-uber", role: "backend-engineer", name: "Uber", emphasis: [{ topicId: "distributed", multiplier: 1.1 }, { topicId: "performance", multiplier: 1.1 }], note: "Public loops emphasize large-scale distributed systems." },
  { id: "be-netflix", role: "backend-engineer", name: "Netflix", emphasis: [{ topicId: "reliability", multiplier: 1.12 }, { topicId: "performance", multiplier: 1.08 }], note: "Public loops emphasize resilience and streaming-scale performance." },
  { id: "be-shopify", role: "backend-engineer", name: "Shopify", emphasis: [{ topicId: "api", multiplier: 1.1 }, { topicId: "storage", multiplier: 1.08 }], note: "Public loops emphasize commerce APIs and data integrity." },
  { id: "be-cloudflare", role: "backend-engineer", name: "Cloudflare", emphasis: [{ topicId: "security", multiplier: 1.12 }, { topicId: "reliability", multiplier: 1.08 }], note: "Public loops emphasize security and network reliability." },
  { id: "be-atlassian", role: "backend-engineer", name: "Atlassian", emphasis: [{ topicId: "code", multiplier: 1.1 }, { topicId: "testing", multiplier: 1.1 }], note: "Public loops emphasize maintainability and delivery confidence." },
];

export function companiesFor(role: RoleId): CompanyProfile[] {
  return COMPANIES.filter((company) => company.role === role);
}

export function companyFor(role: RoleId, name: string | null): CompanyProfile | undefined {
  if (!name) return undefined;
  return COMPANIES.find((company) => company.role === role && company.name === name);
}
