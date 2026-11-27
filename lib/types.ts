export type RoleId = "product-manager" | "data-analyst" | "backend-engineer";
export type Seniority = "fresher" | "career-pivoter";
export type ClaimKind = "skill" | "tool" | "role" | "project" | "soft";
export type Confidence = "explicit" | "implied";
export type ClaimOrigin = "resume" | "candidate";
export type ClaimStatus = "active" | "removed";

export type AssessmentKind = "baseline" | "reassessment";
export type AssessmentStatus = "diagnostic" | "interview" | "complete";
export type Speaker = "coach" | "candidate" | "system";
export type InputMode = "text" | "stt" | "skip";
export type TopicScoreKind = "technical" | "soft";

export type Session = {
  id: string;
  token: string;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
  targetRole: RoleId | null;
  seniority: Seniority | null;
  company: string | null;
  status: "draft" | "active" | "complete";
  consentAnalytics: boolean;
  resumeFilename: string | null;
  resumeText: string | null;
  resumeRedacted: string | null;
};

export type ResumeRecord = {
  id: string;
  sessionId: string;
  filename: string | null;
  mimeType: string | null;
  rawText: string;
  redactedText: string;
  parseSource: "pdf" | "docx" | "paste";
  createdAt: string;
};

export type Claim = {
  id: string;
  sessionId: string;
  kind: ClaimKind;
  label: string;
  detail: string;
  sourceSnippet: string;
  confidence: Confidence;
  origin: ClaimOrigin;
  status: ClaimStatus;
  sortOrder: number;
  createdAt: string;
};

export type Assessment = {
  id: string;
  sessionId: string;
  kind: AssessmentKind;
  baselineAssessmentId: string | null;
  role: RoleId;
  seniority: Seniority;
  company: string | null;
  status: AssessmentStatus;
  focusTopicIds: string[];
  startedAt: string;
  completedAt: string | null;
  readinessScore: number | null;
  summary: string | null;
};

export type AssessmentTopic = {
  assessmentId: string;
  topicId: string;
  label: string;
  weight: number;
  targetLevel: number;
  curriculumShare: number;
  frequencyShare: number;
};

export type DiagnosticResponse = {
  id: string;
  assessmentId: string;
  itemId: string;
  topicId: string;
  selectedIndex: number;
  isCorrect: boolean;
  createdAt: string;
};

export type Turn = {
  id: string;
  assessmentId: string;
  topicId: string | null;
  turnNumber: number;
  speaker: Speaker;
  content: string;
  probeDepth: number;
  inputMode: InputMode;
  coachNote: string | null;
  createdAt: string;
};

export type TopicScore = {
  id: string;
  assessmentId: string;
  topicId: string;
  label: string;
  kind: TopicScoreKind;
  competenceLevel: number;
  weight: number;
  gapSize: number;
  priority: number;
  evidenceTurnId: string | null;
  evidenceQuote: string;
  rubricNote: string;
  targetLevel: number;
  createdAt: string;
};

export type ScoreFlag = {
  id: string;
  assessmentId: string;
  topicScoreId: string;
  reasonCategory: string;
  reasonText: string;
  createdAt: string;
};

export type AnalyticsEvent = {
  id: string;
  sessionId: string | null;
  name: string;
  properties: Record<string, unknown>;
  createdAt: string;
};

export type RoleTopic = {
  id: string;
  label: string;
  blurb: string;
  curriculumShare: number;
  frequencyShare: number;
  weight: number;
  targetFresher: number;
  targetPivoter: number;
  scenarios: string[];
  keywords: string[];
  coachWhy: string;
};

export type CompanyProfile = {
  id: string;
  role: RoleId;
  name: string;
  emphasis: Array<{ topicId: string; multiplier: number }>;
  note: string;
};

export type DiagnosticItem = {
  id: string;
  role: RoleId;
  topicId: string;
  level: 1 | 2;
  type: "mcq" | "artifact";
  prompt: string;
  artifact?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type ClaimExtraction = {
  claims: Array<{
    kind: ClaimKind;
    label: string;
    detail: string;
    sourceSnippet: string;
    confidence: Confidence;
  }>;
  meta: {
    wordCount: number;
    sections: string[];
    engine: "deterministic" | "gemini";
  };
};

export type DiagnosticSelection = {
  items: DiagnosticItem[];
  topicIds: string[];
};
