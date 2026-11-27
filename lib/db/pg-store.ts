import { Pool } from "pg";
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

const globalForPool = globalThis as unknown as { __claimreadyPool?: Pool };

function getPool(): Pool {
  if (!globalForPool.__claimreadyPool) {
    globalForPool.__claimreadyPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 4,
      idleTimeoutMillis: 15_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForPool.__claimreadyPool;
}

async function one<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const result = await getPool().query(sql, params);
  return (result.rows[0] as T | undefined) ?? null;
}

async function many<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await getPool().query(sql, params);
  return result.rows as T[];
}

type Row = Record<string, any>;

const iso = (value: Date | string | null): string | null =>
  value === null ? null : value instanceof Date ? value.toISOString() : new Date(value).toISOString();

function mapSession(row: Row): Session {
  return {
    id: row.id,
    token: row.token,
    createdAt: iso(row.created_at)!,
    updatedAt: iso(row.updated_at)!,
    lastSeenAt: iso(row.last_seen_at)!,
    targetRole: row.target_role,
    seniority: row.seniority,
    company: row.company,
    status: row.status,
    consentAnalytics: row.consent_analytics,
    resumeFilename: row.resume_filename,
    resumeText: row.resume_text,
    resumeRedacted: row.resume_redacted,
  };
}

function mapResume(row: Row): ResumeRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    filename: row.filename,
    mimeType: row.mime_type,
    rawText: row.raw_text,
    redactedText: row.redacted_text,
    parseSource: row.parse_source,
    createdAt: iso(row.created_at)!,
  };
}

function mapClaim(row: Row): Claim {
  return {
    id: row.id,
    sessionId: row.session_id,
    kind: row.kind,
    label: row.label,
    detail: row.detail,
    sourceSnippet: row.source_snippet,
    confidence: row.confidence,
    origin: row.origin,
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: iso(row.created_at)!,
  };
}

function mapAssessment(row: Row): Assessment {
  return {
    id: row.id,
    sessionId: row.session_id,
    kind: row.kind,
    baselineAssessmentId: row.baseline_assessment_id,
    role: row.role,
    seniority: row.seniority,
    company: row.company,
    status: row.status,
    focusTopicIds: row.focus_topic_ids ?? [],
    startedAt: iso(row.started_at)!,
    completedAt: iso(row.completed_at),
    readinessScore: row.readiness_score === null ? null : Number(row.readiness_score),
    summary: row.summary,
  };
}

function mapTopicRow(row: Row): AssessmentTopic {
  return {
    assessmentId: row.assessment_id,
    topicId: row.topic_id,
    label: row.label,
    weight: Number(row.weight),
    targetLevel: row.target_level,
    curriculumShare: Number(row.curriculum_share),
    frequencyShare: Number(row.frequency_share),
  };
}

function mapDiagnostic(row: Row): DiagnosticResponse {
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    itemId: row.item_id,
    topicId: row.topic_id,
    selectedIndex: row.selected_index,
    isCorrect: row.is_correct,
    createdAt: iso(row.created_at)!,
  };
}

function mapTurn(row: Row): Turn {
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    topicId: row.topic_id,
    turnNumber: row.turn_number,
    speaker: row.speaker,
    content: row.content,
    probeDepth: row.probe_depth,
    inputMode: row.input_mode,
    coachNote: row.coach_note,
    createdAt: iso(row.created_at)!,
  };
}

function mapScore(row: Row): TopicScore {
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    topicId: row.topic_id,
    label: row.label,
    kind: row.kind,
    competenceLevel: Number(row.competence_level),
    weight: Number(row.weight),
    gapSize: Number(row.gap_size),
    priority: Number(row.priority),
    evidenceTurnId: row.evidence_turn_id,
    evidenceQuote: row.evidence_quote,
    rubricNote: row.rubric_note,
    targetLevel: row.target_level,
    createdAt: iso(row.created_at)!,
  };
}

function mapFlag(row: Row): ScoreFlag {
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    topicScoreId: row.topic_score_id,
    reasonCategory: row.reason_category,
    reasonText: row.reason_text,
    createdAt: iso(row.created_at)!,
  };
}

function mapEvent(row: Row): AnalyticsEvent {
  return {
    id: row.id,
    sessionId: row.session_id,
    name: row.name,
    properties: row.properties ?? {},
    createdAt: iso(row.created_at)!,
  };
}

export class PostgresStore implements ClaimReadyStore {
  readonly driver = "postgres" as const;

  async createSession(input: NewSession): Promise<Session> {
    const id = newId();
    const token = newToken();
    const timestamp = nowIso();
    const row = await one<Row>(
      `insert into sessions
        (id, token, created_at, updated_at, last_seen_at, target_role, seniority, company, status,
         consent_analytics, resume_filename, resume_text, resume_redacted)
       values ($1,$2,$3,$3,$3,$4,$5,$6,'draft',$7,$8,$9,$10)
       returning *`,
      [
        id,
        token,
        timestamp,
        input.targetRole ?? null,
        input.seniority ?? null,
        input.company ?? null,
        input.consentAnalytics ?? true,
        input.resumeFilename ?? null,
        input.resumeText ?? null,
        input.resumeRedacted ?? null,
      ],
    );
    return mapSession(row!);
  }

  async getSession(id: string): Promise<Session | null> {
    const row = await one<Row>("select * from sessions where id = $1", [id]);
    return row ? mapSession(row) : null;
  }

  async getSessionByToken(token: string): Promise<Session | null> {
    const row = await one<Row>("select * from sessions where token = $1", [token]);
    return row ? mapSession(row) : null;
  }

  async updateSession(
    id: string,
    patch: Partial<Omit<Session, "id" | "token" | "createdAt">>,
  ): Promise<Session | null> {
    const columns: Record<string, string> = {
      updatedAt: "updated_at",
      lastSeenAt: "last_seen_at",
      targetRole: "target_role",
      seniority: "seniority",
      company: "company",
      status: "status",
      consentAnalytics: "consent_analytics",
      resumeFilename: "resume_filename",
      resumeText: "resume_text",
      resumeRedacted: "resume_redacted",
    };
    const sets: string[] = [];
    const values: unknown[] = [];
    for (const [key, column] of Object.entries(columns)) {
      if (key in patch) {
        values.push((patch as Record<string, unknown>)[key]);
        sets.push(`${column} = $${values.length}`);
      }
    }
    sets.push("updated_at = now()");
    if (values.length === 0) return this.getSession(id);
    values.push(id);
    const row = await one<Row>(
      `update sessions set ${sets.join(", ")} where id = $${values.length} returning *`,
      values,
    );
    return row ? mapSession(row) : null;
  }

  async deleteSession(id: string): Promise<void> {
    await getPool().query("delete from sessions where id = $1", [id]);
  }

  async insertResume(input: NewResume): Promise<ResumeRecord> {
    const row = await one<Row>(
      `insert into resumes (id, session_id, filename, mime_type, raw_text, redacted_text, parse_source)
       values ($1,$2,$3,$4,$5,$6,$7) returning *`,
      [newId(), input.sessionId, input.filename, input.mimeType, input.rawText, input.redactedText, input.parseSource],
    );
    return mapResume(row!);
  }

  async getResumeBySession(sessionId: string): Promise<ResumeRecord | null> {
    const row = await one<Row>(
      "select * from resumes where session_id = $1 order by created_at desc limit 1",
      [sessionId],
    );
    return row ? mapResume(row) : null;
  }

  async insertClaims(claims: NewClaim[]): Promise<void> {
    for (const claim of claims) {
      await getPool().query(
        `insert into claims
          (id, session_id, kind, label, detail, source_snippet, confidence, origin, status, sort_order)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          claim.id || newId(),
          claim.sessionId,
          claim.kind,
          claim.label,
          claim.detail,
          claim.sourceSnippet,
          claim.confidence,
          claim.origin,
          claim.status,
          claim.sortOrder,
        ],
      );
    }
  }

  async listClaims(sessionId: string): Promise<Claim[]> {
    const rows = await many<Row>("select * from claims where session_id = $1 order by sort_order asc, created_at asc", [
      sessionId,
    ]);
    return rows.map(mapClaim);
  }

  async updateClaim(
    id: string,
    patch: Partial<Pick<Claim, "label" | "detail" | "kind" | "status">>,
  ): Promise<Claim | null> {
    const columns: Record<string, string> = { label: "label", detail: "detail", kind: "kind", status: "status" };
    const sets: string[] = [];
    const values: unknown[] = [];
    for (const [key, column] of Object.entries(columns)) {
      if (key in patch) {
        values.push((patch as Record<string, unknown>)[key]);
        sets.push(`${column} = $${values.length}`);
      }
    }
    if (values.length === 0) {
      const row = await one<Row>("select * from claims where id = $1", [id]);
      return row ? mapClaim(row) : null;
    }
    values.push(id);
    const row = await one<Row>(
      `update claims set ${sets.join(", ")} where id = $${values.length} returning *`,
      values,
    );
    return row ? mapClaim(row) : null;
  }

  async deleteClaims(sessionId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await getPool().query("delete from claims where session_id = $1 and id = any($2::uuid[])", [sessionId, ids]);
  }

  async createAssessment(input: NewAssessment): Promise<Assessment> {
    const row = await one<Row>(
      `insert into assessments
        (id, session_id, kind, baseline_assessment_id, role, seniority, company, status, focus_topic_ids)
       values ($1,$2,$3,$4,$5,$6,$7,'diagnostic',$8) returning *`,
      [
        newId(),
        input.sessionId,
        input.kind,
        input.baselineAssessmentId,
        input.role,
        input.seniority,
        input.company,
        input.focusTopicIds,
      ],
    );
    return mapAssessment(row!);
  }

  async getAssessment(id: string): Promise<Assessment | null> {
    const row = await one<Row>("select * from assessments where id = $1", [id]);
    return row ? mapAssessment(row) : null;
  }

  async listAssessments(sessionId: string): Promise<Assessment[]> {
    const rows = await many<Row>("select * from assessments where session_id = $1 order by started_at asc", [sessionId]);
    return rows.map(mapAssessment);
  }

  async updateAssessment(
    id: string,
    patch: Partial<Pick<Assessment, "status" | "completedAt" | "readinessScore" | "summary" | "focusTopicIds">>,
  ): Promise<Assessment | null> {
    const columns: Record<string, string> = {
      status: "status",
      completedAt: "completed_at",
      readinessScore: "readiness_score",
      summary: "summary",
      focusTopicIds: "focus_topic_ids",
    };
    const sets: string[] = [];
    const values: unknown[] = [];
    for (const [key, column] of Object.entries(columns)) {
      if (key in patch) {
        values.push((patch as Record<string, unknown>)[key]);
        sets.push(`${column} = $${values.length}`);
      }
    }
    if (values.length === 0) return this.getAssessment(id);
    values.push(id);
    const row = await one<Row>(
      `update assessments set ${sets.join(", ")} where id = $${values.length} returning *`,
      values,
    );
    return row ? mapAssessment(row) : null;
  }

  async insertAssessmentTopics(rows: AssessmentTopic[]): Promise<void> {
    const client = await getPool().connect();
    try {
      await client.query("begin");
      if (rows.length > 0) {
        await client.query("delete from assessment_topics where assessment_id = $1", [rows[0].assessmentId]);
        for (const row of rows) {
          await client.query(
            `insert into assessment_topics
              (assessment_id, topic_id, label, weight, target_level, curriculum_share, frequency_share)
             values ($1,$2,$3,$4,$5,$6,$7)`,
            [row.assessmentId, row.topicId, row.label, row.weight, row.targetLevel, row.curriculumShare, row.frequencyShare],
          );
        }
      }
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async listAssessmentTopics(assessmentId: string): Promise<AssessmentTopic[]> {
    const rows = await many<Row>("select * from assessment_topics where assessment_id = $1", [assessmentId]);
    return rows.map(mapTopicRow);
  }

  async insertDiagnosticResponses(rows: NewDiagnosticResponse[]): Promise<void> {
    for (const row of rows) {
      await getPool().query(
        `insert into diagnostic_responses (id, assessment_id, item_id, topic_id, selected_index, is_correct)
         values ($1,$2,$3,$4,$5,$6)
         on conflict (assessment_id, item_id) do update
           set selected_index = excluded.selected_index, is_correct = excluded.is_correct`,
        [newId(), row.assessmentId, row.itemId, row.topicId, row.selectedIndex, row.isCorrect],
      );
    }
  }

  async listDiagnosticResponses(assessmentId: string): Promise<DiagnosticResponse[]> {
    const rows = await many<Row>(
      "select * from diagnostic_responses where assessment_id = $1 order by created_at asc",
      [assessmentId],
    );
    return rows.map(mapDiagnostic);
  }

  async insertTurn(input: NewTurn): Promise<Turn> {
    const row = await one<Row>(
      `insert into interview_turns
        (id, assessment_id, topic_id, turn_number, speaker, content, probe_depth, input_mode, coach_note)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
      [
        newId(),
        input.assessmentId,
        input.topicId,
        input.turnNumber,
        input.speaker,
        input.content,
        input.probeDepth,
        input.inputMode,
        input.coachNote,
      ],
    );
    return mapTurn(row!);
  }

  async listTurns(assessmentId: string): Promise<Turn[]> {
    const rows = await many<Row>(
      "select * from interview_turns where assessment_id = $1 order by turn_number asc",
      [assessmentId],
    );
    return rows.map(mapTurn);
  }

  async getTurn(id: string): Promise<Turn | null> {
    const row = await one<Row>("select * from interview_turns where id = $1", [id]);
    return row ? mapTurn(row) : null;
  }

  async replaceTopicScores(assessmentId: string, scores: NewTopicScore[]): Promise<TopicScore[]> {
    const client = await getPool().connect();
    try {
      await client.query("begin");
      await client.query("delete from topic_scores where assessment_id = $1", [assessmentId]);
      const created: TopicScore[] = [];
      for (const score of scores) {
        const result = await client.query(
          `insert into topic_scores
            (id, assessment_id, topic_id, label, kind, competence_level, weight, gap_size, priority,
             evidence_turn_id, evidence_quote, rubric_note, target_level)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
          [
            newId(),
            assessmentId,
            score.topicId,
            score.label,
            score.kind,
            score.competenceLevel,
            score.weight,
            score.gapSize,
            score.priority,
            score.evidenceTurnId,
            score.evidenceQuote,
            score.rubricNote,
            score.targetLevel,
          ],
        );
        created.push(mapScore(result.rows[0]));
      }
      await client.query("commit");
      return created;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  async listTopicScores(assessmentId: string): Promise<TopicScore[]> {
    const rows = await many<Row>(
      "select * from topic_scores where assessment_id = $1 order by priority desc, weight desc",
      [assessmentId],
    );
    return rows.map(mapScore);
  }

  async getTopicScore(id: string): Promise<TopicScore | null> {
    const row = await one<Row>("select * from topic_scores where id = $1", [id]);
    return row ? mapScore(row) : null;
  }

  async insertFlag(input: NewFlag): Promise<ScoreFlag> {
    const row = await one<Row>(
      `insert into score_flags (id, assessment_id, topic_score_id, reason_category, reason_text)
       values ($1,$2,$3,$4,$5) returning *`,
      [newId(), input.assessmentId, input.topicScoreId, input.reasonCategory, input.reasonText],
    );
    return mapFlag(row!);
  }

  async listFlags(assessmentId: string): Promise<ScoreFlag[]> {
    const rows = await many<Row>("select * from score_flags where assessment_id = $1 order by created_at desc", [
      assessmentId,
    ]);
    return rows.map(mapFlag);
  }

  async insertEvent(sessionId: string | null, name: string, properties: Record<string, unknown>): Promise<void> {
    await getPool().query("insert into analytics_events (id, session_id, name, properties) values ($1,$2,$3,$4)", [
      newId(),
      sessionId,
      name,
      properties,
    ]);
  }

  async listEvents(sessionId: string): Promise<AnalyticsEvent[]> {
    const rows = await many<Row>("select * from analytics_events where session_id = $1 order by created_at asc", [
      sessionId,
    ]);
    return rows.map(mapEvent);
  }
}
