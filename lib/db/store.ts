import type {
  AnalyticsEvent,
  Assessment,
  AssessmentTopic,
  Claim,
  DiagnosticResponse,
  ResumeRecord,
  RoleId,
  ScoreFlag,
  Seniority,
  Session,
  TopicScore,
  Turn,
} from "@/lib/types";

export type NewSession = {
  targetRole?: RoleId | null;
  seniority?: Seniority | null;
  company?: string | null;
  consentAnalytics?: boolean;
  resumeFilename?: string | null;
  resumeText?: string | null;
  resumeRedacted?: string | null;
};

export type NewClaim = Omit<Claim, "createdAt">;
export type NewResume = Omit<ResumeRecord, "id" | "createdAt">;
export type NewAssessment = {
  sessionId: string;
  kind: Assessment["kind"];
  baselineAssessmentId: string | null;
  role: RoleId;
  seniority: Seniority;
  company: string | null;
  focusTopicIds: string[];
};
export type NewDiagnosticResponse = Omit<DiagnosticResponse, "id" | "createdAt">;
export type NewTurn = Omit<Turn, "id" | "createdAt">;
export type NewTopicScore = Omit<TopicScore, "id" | "createdAt">;
export type NewFlag = Omit<ScoreFlag, "id" | "createdAt">;

export interface ClaimReadyStore {
  readonly driver: "postgres" | "file";

  createSession(input: NewSession): Promise<Session>;
  getSession(id: string): Promise<Session | null>;
  getSessionByToken(token: string): Promise<Session | null>;
  updateSession(id: string, patch: Partial<Omit<Session, "id" | "token" | "createdAt">>): Promise<Session | null>;
  deleteSession(id: string): Promise<void>;

  insertResume(input: NewResume): Promise<ResumeRecord>;
  getResumeBySession(sessionId: string): Promise<ResumeRecord | null>;

  insertClaims(claims: NewClaim[]): Promise<void>;
  listClaims(sessionId: string): Promise<Claim[]>;
  updateClaim(id: string, patch: Partial<Pick<Claim, "label" | "detail" | "kind" | "status">>): Promise<Claim | null>;
  deleteClaims(sessionId: string, ids: string[]): Promise<void>;

  createAssessment(input: NewAssessment): Promise<Assessment>;
  getAssessment(id: string): Promise<Assessment | null>;
  listAssessments(sessionId: string): Promise<Assessment[]>;
  updateAssessment(
    id: string,
    patch: Partial<Pick<Assessment, "status" | "completedAt" | "readinessScore" | "summary" | "focusTopicIds">>,
  ): Promise<Assessment | null>;

  insertAssessmentTopics(rows: AssessmentTopic[]): Promise<void>;
  listAssessmentTopics(assessmentId: string): Promise<AssessmentTopic[]>;

  insertDiagnosticResponses(rows: NewDiagnosticResponse[]): Promise<void>;
  listDiagnosticResponses(assessmentId: string): Promise<DiagnosticResponse[]>;

  insertTurn(input: NewTurn): Promise<Turn>;
  listTurns(assessmentId: string): Promise<Turn[]>;
  getTurn(id: string): Promise<Turn | null>;

  replaceTopicScores(assessmentId: string, scores: NewTopicScore[]): Promise<TopicScore[]>;
  listTopicScores(assessmentId: string): Promise<TopicScore[]>;
  getTopicScore(id: string): Promise<TopicScore | null>;

  insertFlag(input: NewFlag): Promise<ScoreFlag>;
  listFlags(assessmentId: string): Promise<ScoreFlag[]>;

  insertEvent(sessionId: string | null, name: string, properties: Record<string, unknown>): Promise<void>;
  listEvents(sessionId: string): Promise<AnalyticsEvent[]>;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(): string {
  return crypto.randomUUID();
}

export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
