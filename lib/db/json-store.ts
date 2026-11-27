import { promises as fs } from "node:fs";
import path from "node:path";
import type {
  AnalyticsEvent,
  Assessment,
  AssessmentTopic,
  Claim,
  DiagnosticResponse,
  ResumeRecord,
  ScoreFlag,
  Session,
  TopicScore,
  Turn,
} from "@/lib/types";
import type {
  ClaimReadyStore,
  NewAssessment,
  NewClaim,
  NewDiagnosticResponse,
  NewFlag,
  NewResume,
  NewSession,
  NewTopicScore,
  NewTurn,
} from "@/lib/db/store";
import { newId, newToken, nowIso } from "@/lib/db/store";

type DbShape = {
  sessions: Session[];
  resumes: ResumeRecord[];
  claims: Claim[];
  assessments: Assessment[];
  assessmentTopics: AssessmentTopic[];
  diagnosticResponses: DiagnosticResponse[];
  turns: Turn[];
  topicScores: TopicScore[];
  flags: ScoreFlag[];
  events: AnalyticsEvent[];
};

function emptyDb(): DbShape {
  return {
    sessions: [],
    resumes: [],
    claims: [],
    assessments: [],
    assessmentTopics: [],
    diagnosticResponses: [],
    turns: [],
    topicScores: [],
    flags: [],
    events: [],
  };
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "claimready.json");

let queue: Promise<unknown> = Promise.resolve();

async function readDb(): Promise<DbShape> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<DbShape>;
    return { ...emptyDb(), ...parsed };
  } catch {
    return emptyDb();
  }
}

async function mutate<T>(fn: (db: DbShape) => T): Promise<T> {
  const run = queue.then(async () => {
    const db = await readDb();
    const result = fn(db);
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
    await fs.rename(tmp, DATA_FILE);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

export class FileStore implements ClaimReadyStore {
  readonly driver = "file" as const;

  async createSession(input: NewSession): Promise<Session> {
    const timestamp = nowIso();
    const session: Session = {
      id: newId(),
      token: newToken(),
      createdAt: timestamp,
      updatedAt: timestamp,
      lastSeenAt: timestamp,
      targetRole: input.targetRole ?? null,
      seniority: input.seniority ?? null,
      company: input.company ?? null,
      status: "draft",
      consentAnalytics: input.consentAnalytics ?? true,
      resumeFilename: input.resumeFilename ?? null,
      resumeText: input.resumeText ?? null,
      resumeRedacted: input.resumeRedacted ?? null,
    };
    await mutate((db) => {
      db.sessions.push(session);
    });
    return session;
  }

  async getSession(id: string): Promise<Session | null> {
    const db = await readDb();
    return db.sessions.find((session) => session.id === id) ?? null;
  }

  async getSessionByToken(token: string): Promise<Session | null> {
    const db = await readDb();
    return db.sessions.find((session) => session.token === token) ?? null;
  }

  async updateSession(
    id: string,
    patch: Partial<Omit<Session, "id" | "token" | "createdAt">>,
  ): Promise<Session | null> {
    return mutate((db) => {
      const session = db.sessions.find((entry) => entry.id === id);
      if (!session) return null;
      Object.assign(session, patch, { updatedAt: nowIso() });
      return session;
    });
  }

  async deleteSession(id: string): Promise<void> {
    await mutate((db) => {
      db.sessions = db.sessions.filter((entry) => entry.id !== id);
      db.resumes = db.resumes.filter((entry) => entry.sessionId !== id);
      db.claims = db.claims.filter((entry) => entry.sessionId !== id);
      const assessmentIds = new Set(db.assessments.filter((entry) => entry.sessionId === id).map((entry) => entry.id));
      db.assessments = db.assessments.filter((entry) => entry.sessionId !== id);
      db.assessmentTopics = db.assessmentTopics.filter((entry) => !assessmentIds.has(entry.assessmentId));
      db.diagnosticResponses = db.diagnosticResponses.filter((entry) => !assessmentIds.has(entry.assessmentId));
      db.turns = db.turns.filter((entry) => !assessmentIds.has(entry.assessmentId));
      db.topicScores = db.topicScores.filter((entry) => !assessmentIds.has(entry.assessmentId));
      db.flags = db.flags.filter((entry) => !assessmentIds.has(entry.assessmentId));
      db.events = db.events.filter((entry) => entry.sessionId !== id);
    });
  }

  async insertResume(input: NewResume): Promise<ResumeRecord> {
    const record: ResumeRecord = { ...input, id: newId(), createdAt: nowIso() };
    await mutate((db) => {
      db.resumes = db.resumes.filter((entry) => entry.sessionId !== input.sessionId);
      db.resumes.push(record);
    });
    return record;
  }

  async getResumeBySession(sessionId: string): Promise<ResumeRecord | null> {
    const db = await readDb();
    return db.resumes.filter((entry) => entry.sessionId === sessionId).at(-1) ?? null;
  }

  async insertClaims(claims: NewClaim[]): Promise<void> {
    await mutate((db) => {
      for (const claim of claims) {
        db.claims.push({ ...claim, id: claim.id || newId(), createdAt: nowIso() });
      }
    });
  }

  async listClaims(sessionId: string): Promise<Claim[]> {
    const db = await readDb();
    return db.claims
      .filter((entry) => entry.sessionId === sessionId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
  }

  async updateClaim(
    id: string,
    patch: Partial<Pick<Claim, "label" | "detail" | "kind" | "status">>,
  ): Promise<Claim | null> {
    return mutate((db) => {
      const claim = db.claims.find((entry) => entry.id === id);
      if (!claim) return null;
      Object.assign(claim, patch);
      return claim;
    });
  }

  async deleteClaims(sessionId: string, ids: string[]): Promise<void> {
    const remove = new Set(ids);
    await mutate((db) => {
      db.claims = db.claims.filter((entry) => entry.sessionId !== sessionId || !remove.has(entry.id));
    });
  }

  async createAssessment(input: NewAssessment): Promise<Assessment> {
    const assessment: Assessment = {
      ...input,
      id: newId(),
      status: "diagnostic",
      startedAt: nowIso(),
      completedAt: null,
      readinessScore: null,
      summary: null,
    };
    await mutate((db) => {
      db.assessments.push(assessment);
    });
    return assessment;
  }

  async getAssessment(id: string): Promise<Assessment | null> {
    const db = await readDb();
    return db.assessments.find((entry) => entry.id === id) ?? null;
  }

  async listAssessments(sessionId: string): Promise<Assessment[]> {
    const db = await readDb();
    return db.assessments
      .filter((entry) => entry.sessionId === sessionId)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  }

  async updateAssessment(
    id: string,
    patch: Partial<Pick<Assessment, "status" | "completedAt" | "readinessScore" | "summary" | "focusTopicIds">>,
  ): Promise<Assessment | null> {
    return mutate((db) => {
      const assessment = db.assessments.find((entry) => entry.id === id);
      if (!assessment) return null;
      Object.assign(assessment, patch);
      return assessment;
    });
  }

  async insertAssessmentTopics(rows: AssessmentTopic[]): Promise<void> {
    await mutate((db) => {
      const ids = new Set(rows.map((row) => row.assessmentId));
      db.assessmentTopics = db.assessmentTopics.filter((entry) => !ids.has(entry.assessmentId));
      db.assessmentTopics.push(...rows);
    });
  }

  async listAssessmentTopics(assessmentId: string): Promise<AssessmentTopic[]> {
    const db = await readDb();
    return db.assessmentTopics.filter((entry) => entry.assessmentId === assessmentId);
  }

  async insertDiagnosticResponses(rows: NewDiagnosticResponse[]): Promise<void> {
    await mutate((db) => {
      for (const row of rows) {
        db.diagnosticResponses = db.diagnosticResponses.filter(
          (entry) => !(entry.assessmentId === row.assessmentId && entry.itemId === row.itemId),
        );
        db.diagnosticResponses.push({ ...row, id: newId(), createdAt: nowIso() });
      }
    });
  }

  async listDiagnosticResponses(assessmentId: string): Promise<DiagnosticResponse[]> {
    const db = await readDb();
    return db.diagnosticResponses
      .filter((entry) => entry.assessmentId === assessmentId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async insertTurn(input: NewTurn): Promise<Turn> {
    const turn: Turn = { ...input, id: newId(), createdAt: nowIso() };
    await mutate((db) => {
      db.turns.push(turn);
    });
    return turn;
  }

  async listTurns(assessmentId: string): Promise<Turn[]> {
    const db = await readDb();
    return db.turns
      .filter((entry) => entry.assessmentId === assessmentId)
      .sort((a, b) => a.turnNumber - b.turnNumber);
  }

  async getTurn(id: string): Promise<Turn | null> {
    const db = await readDb();
    return db.turns.find((entry) => entry.id === id) ?? null;
  }

  async replaceTopicScores(assessmentId: string, scores: NewTopicScore[]): Promise<TopicScore[]> {
    const rows: TopicScore[] = scores.map((score) => ({ ...score, id: newId(), createdAt: nowIso() }));
    await mutate((db) => {
      db.topicScores = db.topicScores.filter((entry) => entry.assessmentId !== assessmentId);
      db.topicScores.push(...rows);
    });
    return rows;
  }

  async listTopicScores(assessmentId: string): Promise<TopicScore[]> {
    const db = await readDb();
    return db.topicScores
      .filter((entry) => entry.assessmentId === assessmentId)
      .sort((a, b) => b.priority - a.priority || b.weight - a.weight);
  }

  async getTopicScore(id: string): Promise<TopicScore | null> {
    const db = await readDb();
    return db.topicScores.find((entry) => entry.id === id) ?? null;
  }

  async insertFlag(input: NewFlag): Promise<ScoreFlag> {
    const flag: ScoreFlag = { ...input, id: newId(), createdAt: nowIso() };
    await mutate((db) => {
      db.flags.push(flag);
    });
    return flag;
  }

  async listFlags(assessmentId: string): Promise<ScoreFlag[]> {
    const db = await readDb();
    return db.flags.filter((entry) => entry.assessmentId === assessmentId);
  }

  async insertEvent(sessionId: string | null, name: string, properties: Record<string, unknown>): Promise<void> {
    await mutate((db) => {
      db.events.push({ id: newId(), sessionId, name, properties, createdAt: nowIso() });
    });
  }

  async listEvents(sessionId: string): Promise<AnalyticsEvent[]> {
    const db = await readDb();
    return db.events
      .filter((entry) => entry.sessionId === sessionId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
}
