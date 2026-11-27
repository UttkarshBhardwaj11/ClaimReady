-- ClaimReady schema (Postgres / Neon).
-- Run with: npm run db:setup  (or psql "$DATABASE_URL" -f scripts/schema.sql)

create table if not exists sessions (
  id uuid primary key,
  token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  target_role text,
  seniority text,
  company text,
  status text not null default 'draft',
  consent_analytics boolean not null default true,
  resume_filename text,
  resume_text text,
  resume_redacted text
);

create table if not exists resumes (
  id uuid primary key,
  session_id uuid not null references sessions(id) on delete cascade,
  filename text,
  mime_type text,
  raw_text text not null,
  redacted_text text not null,
  parse_source text not null,
  created_at timestamptz not null default now()
);

create table if not exists claims (
  id uuid primary key,
  session_id uuid not null references sessions(id) on delete cascade,
  kind text not null,
  label text not null,
  detail text not null default '',
  source_snippet text not null default '',
  confidence text not null,
  origin text not null default 'resume',
  status text not null default 'active',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists assessments (
  id uuid primary key,
  session_id uuid not null references sessions(id) on delete cascade,
  kind text not null,
  baseline_assessment_id uuid references assessments(id) on delete set null,
  role text not null,
  seniority text not null,
  company text,
  status text not null default 'diagnostic',
  focus_topic_ids text[] not null default '{}',
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  readiness_score numeric(5,1),
  summary text
);

create table if not exists assessment_topics (
  assessment_id uuid not null references assessments(id) on delete cascade,
  topic_id text not null,
  label text not null,
  weight numeric(6,4) not null,
  target_level integer not null,
  curriculum_share numeric(6,4) not null,
  frequency_share numeric(6,4) not null,
  primary key (assessment_id, topic_id)
);

create table if not exists diagnostic_responses (
  id uuid primary key,
  assessment_id uuid not null references assessments(id) on delete cascade,
  item_id text not null,
  topic_id text not null,
  selected_index integer not null,
  is_correct boolean not null,
  created_at timestamptz not null default now(),
  unique (assessment_id, item_id)
);

create table if not exists interview_turns (
  id uuid primary key,
  assessment_id uuid not null references assessments(id) on delete cascade,
  topic_id text,
  turn_number integer not null,
  speaker text not null,
  content text not null,
  probe_depth integer not null default 0,
  input_mode text not null default 'text',
  coach_note text,
  created_at timestamptz not null default now()
);

create table if not exists topic_scores (
  id uuid primary key,
  assessment_id uuid not null references assessments(id) on delete cascade,
  topic_id text not null,
  label text not null,
  kind text not null,
  competence_level numeric(3,1) not null,
  weight numeric(6,4) not null,
  gap_size numeric(3,1) not null,
  priority numeric(6,3) not null,
  evidence_turn_id uuid references interview_turns(id) on delete set null,
  evidence_quote text not null default '',
  rubric_note text not null default '',
  target_level integer not null,
  created_at timestamptz not null default now()
);

create table if not exists score_flags (
  id uuid primary key,
  assessment_id uuid not null references assessments(id) on delete cascade,
  topic_score_id uuid not null references topic_scores(id) on delete cascade,
  reason_category text not null,
  reason_text text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists analytics_events (
  id uuid primary key,
  session_id uuid references sessions(id) on delete cascade,
  name text not null,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists sessions_token_idx on sessions (token);
create index if not exists claims_session_idx on claims (session_id);
create index if not exists assessments_session_idx on assessments (session_id);
create index if not exists diagnostic_responses_assessment_idx on diagnostic_responses (assessment_id);
create index if not exists interview_turns_assessment_idx on interview_turns (assessment_id, turn_number);
create index if not exists topic_scores_assessment_idx on topic_scores (assessment_id);
create index if not exists analytics_events_session_idx on analytics_events (session_id);
create index if not exists analytics_events_name_idx on analytics_events (name);
