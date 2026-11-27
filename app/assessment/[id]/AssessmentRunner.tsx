"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLE_META } from "@/lib/catalog";

type Item = {
  id: string;
  role: string;
  topicId: string;
  level: 1 | 2;
  type: "mcq" | "artifact";
  prompt: string;
  artifact?: string;
  options: string[];
};

type Response = {
  id: string;
  assessmentId: string;
  itemId: string;
  topicId: string;
  selectedIndex: number;
  isCorrect: boolean;
  createdAt: string;
};

type Turn = {
  id: string;
  assessmentId: string;
  topicId: string | null;
  turnNumber: number;
  speaker: "coach" | "candidate" | "system";
  content: string;
  probeDepth: number;
  inputMode: "text" | "stt" | "skip";
  coachNote: string | null;
  createdAt: string;
};

type Snapshot = {
  currentTopicId: string | null;
  currentTopicLabel: string | null;
  awaitingAnswer: boolean;
  probeDepth: number;
  turnsUsed: number;
  maxTurns: number;
  done: boolean;
  topics: Array<{ topicId: string; label: string; status: "pending" | "active" | "done" }>;
};

type RunnerState = {
  assessment: {
    id: string;
    kind: "baseline" | "reassessment";
    role: "product-manager" | "data-analyst" | "backend-engineer";
    seniority: "fresher" | "career-pivoter";
    company: string | null;
    status: "diagnostic" | "interview" | "complete";
  };
  session: { id: string };
  topics: Array<{ topicId: string; label: string; weight: number; targetLevel: number }>;
  items: Item[];
  responses: Response[];
  turns: Turn[];
  snapshot: Snapshot;
  diagnosticScore: { correct: number; total: number } | null;
  companyNote: string | null;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

type SpeechEventLike = {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

const OPTION_KEYS = ["A", "B", "C", "D", "E"];

function seniorityLabel(value: string): string {
  return value === "fresher" ? "Fresher" : "Career pivoter";
}

export default function AssessmentRunner({ initialState }: { initialState: RunnerState }) {
  const router = useRouter();
  const assessment = initialState.assessment;

  const [phase, setPhase] = useState<"diagnostic" | "interview">(
    initialState.assessment.status === "diagnostic" ? "diagnostic" : "interview",
  );
  const [error, setError] = useState<string | null>(null);

  // Diagnostic state
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [submittingDiagnostic, setSubmittingDiagnostic] = useState(false);
  const [diagnosticScore, setDiagnosticScore] = useState(initialState.diagnosticScore);

  // Interview state
  const [turns, setTurns] = useState<Turn[]>(initialState.turns);
  const [snapshot, setSnapshot] = useState<Snapshot>(initialState.snapshot);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [recording, setRecording] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [sttSupported, setSttSupported] = useState(true);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const sttBaseRef = useRef("");

  const items = initialState.items;
  const currentItem = items[index];
  const answeredCount = items.filter((item) => item.id in answers).length;
  const roleMeta = ROLE_META[assessment.role];

  const coachNoteFor = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const turn of initialState.turns) map.set(turn.id, turn.coachNote);
    return map;
  }, [initialState.turns]);

  useEffect(() => {
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    setSttSupported(Boolean(SpeechRecognition));
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns, streamingText, busy]);

  useEffect(() => {
    if (phase === "interview" && !busy && !finishing) {
      textareaRef.current?.focus();
    }
  }, [phase, busy, finishing]);

  async function submitDiagnostic() {
    if (answeredCount < items.length) {
      setError(`Answer all ${items.length} items before starting the interview.`);
      return;
    }
    setError(null);
    setSubmittingDiagnostic(true);
    try {
      const response = await fetch(`/api/assessments/${assessment.id}/diagnostic`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers, durationSec: 0 }),
      });
      const data = (await response.json()) as { state?: RunnerState; error?: string };
      if (!response.ok || !data.state) {
        setError(data.error ?? "Could not submit the objective check.");
        return;
      }
      setTurns(data.state.turns);
      setSnapshot(data.state.snapshot);
      setDiagnosticScore(data.state.diagnosticScore);
      setPhase("interview");
    } catch {
      setError("Network error while submitting the objective check.");
    } finally {
      setSubmittingDiagnostic(false);
    }
  }

  async function sendAnswer(payload: { content: string; inputMode: "text" | "stt"; skip: boolean }) {
    if (busy || finishing) return;
    setError(null);
    setBusy(true);
    setStreamingText("");
    setInput("");

    const tempId = `temp-${Date.now()}`;
    if (!payload.skip) {
      const optimistic: Turn = {
        id: tempId,
        assessmentId: assessment.id,
        topicId: snapshot.currentTopicId,
        turnNumber: turns.length + 1,
        speaker: "candidate",
        content: payload.content,
        probeDepth: snapshot.probeDepth,
        inputMode: payload.inputMode,
        coachNote: null,
        createdAt: new Date().toISOString(),
      };
      setTurns((prev) => [...prev, optimistic]);
    }

    let coachText = "";
    let completed = false;
    let reportUrl: string | null = null;

    try {
      const response = await fetch(`/api/assessments/${assessment.id}/turns`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setTurns((prev) => prev.filter((turn) => turn.id !== tempId));
        setError(data.error ?? "Could not send that answer.");
        setBusy(false);
        return;
      }
      if (!response.body) {
        setError("Your browser could not stream the coach response. Please try again.");
        setBusy(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let separator = buffer.indexOf("\n\n");
        while (separator >= 0) {
          const raw = buffer.slice(0, separator);
          buffer = buffer.slice(separator + 2);
          separator = buffer.indexOf("\n\n");

          const lines = raw.split("\n");
          const event = lines.find((line) => line.startsWith("event: "))?.slice(7);
          const dataLine = lines.find((line) => line.startsWith("data: "))?.slice(6);
          if (!event || !dataLine) continue;

          let data: {
            text?: string;
            snapshot?: Snapshot;
            done?: boolean;
            reportUrl?: string | null;
            coachTurnId?: string | null;
            coachNote?: string | null;
            coachTopicId?: string | null;
          };
          try {
            data = JSON.parse(dataLine);
          } catch {
            continue;
          }

          if (event === "meta" && data.snapshot) setSnapshot(data.snapshot);
          if (event === "delta" && data.text) {
            coachText += data.text;
            setStreamingText(coachText);
          }
          if (event === "done") {
            if (data.snapshot) setSnapshot(data.snapshot);
            completed = Boolean(data.done);
            reportUrl = data.reportUrl ?? null;
            if (coachText && data.coachTurnId) {
              const coachTurn: Turn = {
                id: data.coachTurnId,
                assessmentId: assessment.id,
                topicId: data.coachTopicId ?? null,
                turnNumber: turns.length + 2,
                speaker: "coach",
                content: coachText,
                probeDepth: 0,
                inputMode: "text",
                coachNote: data.coachNote ?? null,
                createdAt: new Date().toISOString(),
              };
              setTurns((prev) => [...prev, coachTurn]);
            }
          }
        }
      }

      setStreamingText("");

      if (completed) {
        setFinishing(true);
        setTimeout(() => router.push(reportUrl ?? `/report/${assessment.id}`), 1100);
      } else if (coachText) {
        textareaRef.current?.focus();
      }
    } catch {
      setTurns((prev) => prev.filter((turn) => turn.id !== tempId));
      setError("Network error while sending your answer. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function handleSubmitAnswer() {
    const content = input.trim();
    if (content.length < 2) {
      setError("Write a short answer, or use “Not sure / skip topic”.");
      return;
    }
    void sendAnswer({ content, inputMode: recording ? "stt" : "text", skip: false });
  }

  function handleSkip() {
    void sendAnswer({ content: "Not sure / skip topic.", inputMode: "text", skip: true });
  }

  function toggleStt() {
    if (!sttSupported) {
      setError("Speech input isn't supported in this browser. You can type your answer instead.");
      return;
    }
    if (recording) {
      recognitionRef.current?.stop();
      setRecording(false);
      return;
    }

    const holder = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = holder.SpeechRecognition ?? holder.webkitSpeechRecognition;
    if (!Recognition) {
      setSttSupported(false);
      setError("Speech input isn't supported in this browser. You can type your answer instead.");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    sttBaseRef.current = input;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result && result[0]) transcript += result[0].transcript;
      }
      const base = sttBaseRef.current.trim();
      setInput(base ? `${base} ${transcript}` : transcript);
    };
    recognition.onend = () => setRecording(false);
    recognition.onerror = () => setRecording(false);
    recognitionRef.current = recognition;
    setError(null);
    try {
      recognition.start();
      setRecording(true);
    } catch {
      setRecording(false);
      setError("Could not start speech input. Check your microphone permission and try again.");
    }
  }

  if (finishing) {
    return (
      <div className="container runner-page">
        <div className="runner-shell">
          <div className="card finishing">
            <div className="spinner" aria-hidden="true" />
            <h1 style={{ fontSize: "1.8rem", marginBottom: 8 }}>Scoring your evidence…</h1>
            <p className="muted">
              Every topic score is being matched to a verbatim quote from your transcript.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const doneCount = snapshot.topics.filter((topic) => topic.status === "done").length;

  return (
    <div className="container runner-page">
      <div className="runner-shell">
        <div className="runner-top">
          <div className="runner-title">
            <strong>
              {roleMeta.label} · {assessment.kind === "reassessment" ? "Reassessment" : "Baseline"}
            </strong>
            <span>
              {seniorityLabel(assessment.seniority)}
              {assessment.company ? ` · ${assessment.company} calibration` : ""}
            </span>
          </div>
          <div className="progress-track" aria-hidden="true">
            {(phase === "diagnostic" ? items.slice(0, 12) : snapshot.topics).map((entry, position) => {
              let state = "";
              if (phase === "diagnostic") {
                if (position < index) state = "done";
                else if (position === index) state = "active";
              } else {
                const topic = entry as Snapshot["topics"][number];
                state = topic.status === "done" ? "done" : topic.status === "active" ? "active" : "";
              }
              return <span className={`progress-seg ${state}`} key={position} />;
            })}
          </div>
          <div className="runner-progress-meta">
            {phase === "diagnostic" ? (
              <span>
                Check {Math.min(index + 1, items.length)} of {items.length}
              </span>
            ) : (
              <span>
                {doneCount}/{snapshot.topics.length} topics · {snapshot.turnsUsed}/{snapshot.maxTurns} answers
              </span>
            )}
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        {phase === "diagnostic" && currentItem && (
          <section className="card diag-wrap" aria-labelledby="diag-question">
            <div className="diag-progress">
              <span>Objective check · recognition vs application</span>
              <span>{answeredCount}/{items.length} answered</span>
            </div>
            <div className="diag-bar">
              <i style={{ width: `${(answeredCount / items.length) * 100}%` }} />
            </div>

            <div className="diag-question">
              <p className="eyebrow" style={{ marginBottom: 10 }}>
                {initialState.topics.find((topic) => topic.topicId === currentItem.topicId)?.label ??
                  "Diagnostic"}
              </p>
              <h2 id="diag-question">{currentItem.prompt}</h2>

              {currentItem.artifact && <pre className="artifact">{currentItem.artifact}</pre>}

              <div className="options" role="radiogroup" aria-labelledby="diag-question">
                {currentItem.options.map((option, optionIndex) => {
                  const selected = answers[currentItem.id] === optionIndex;
                  return (
                    <button
                      key={optionIndex}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`option ${selected ? "selected" : ""}`}
                      onClick={() => setAnswers({ ...answers, [currentItem.id]: optionIndex })}
                    >
                      <span className="option-key" aria-hidden="true">
                        {OPTION_KEYS[optionIndex] ?? optionIndex + 1}
                      </span>
                      <span className="option-text">{option}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="diag-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setError(null);
                  setIndex(Math.max(0, index - 1));
                }}
                disabled={index === 0}
              >
                ← Previous
              </button>

              <div className="row" style={{ gap: 10 }}>
                <span className="muted tiny">
                  {diagnosticScore
                    ? `Last check: ${diagnosticScore.correct}/${diagnosticScore.total} correct`
                    : "Knowledge is not competency — this only sets the baseline."}
                </span>
                {index < items.length - 1 ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      if (!(currentItem.id in answers)) {
                        setError("Choose an answer before moving on.");
                        return;
                      }
                      setError(null);
                      setIndex(index + 1);
                    }}
                  >
                    Next item <span aria-hidden="true">→</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={submitDiagnostic}
                    disabled={submittingDiagnostic}
                  >
                    {submittingDiagnostic ? "Starting interview…" : "Start the interview"}
                    {!submittingDiagnostic && <span aria-hidden="true">→</span>}
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {phase === "interview" && (
          <section className="card chat-card" aria-label="Adaptive interview">
            <div className="chat-scroll" ref={scrollRef} aria-live="polite">
              <div className="chat-msg system">
                <span className="chat-avatar" aria-hidden="true">
                  i
                </span>
                <div className="chat-bubble">
                  Adaptive interview. Strong answers move on quickly; thin answers get one concrete
                  follow-up. Skipping a topic is always allowed and only tells us where to focus.
                  {initialState.companyNote ? ` ${initialState.companyNote}` : ""}
                </div>
              </div>

              {turns.map((turn) => {
                if (turn.speaker === "system") {
                  return (
                    <div className="chat-msg system" key={turn.id}>
                      <span className="chat-avatar" aria-hidden="true">
                        i
                      </span>
                      <div className="chat-bubble">{turn.content}</div>
                    </div>
                  );
                }
                const isCoach = turn.speaker === "coach";
                const note = turn.coachNote ?? coachNoteFor.get(turn.id) ?? null;
                return (
                  <div className={`chat-msg ${isCoach ? "coach" : "user"}`} key={turn.id}>
                    <span className="chat-avatar" aria-hidden="true">
                      {isCoach ? "CR" : "You"}
                    </span>
                    <div>
                      <div className="chat-bubble">{turn.content}</div>
                      <div className="chat-msg-meta">
                        {turn.inputMode === "skip" && <span className="badge badge-neutral">skipped</span>}
                        {turn.inputMode === "stt" && <span className="badge badge-soft">voice</span>}
                        {isCoach && note && (
                          <details className="why">
                            <summary>Why this question</summary>
                            <p>{note}</p>
                          </details>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {busy && (
                <div className="chat-msg coach">
                  <span className="chat-avatar" aria-hidden="true">
                    CR
                  </span>
                  <div>
                    <div className="chat-bubble">
                      {streamingText || (
                        <span className="typing-dots" aria-label="Coach is thinking">
                          <i />
                          <i />
                          <i />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="composer">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    handleSubmitAnswer();
                  }
                }}
                placeholder={
                  snapshot.awaitingAnswer
                    ? "Answer with a real example: inputs, the decision, the constraint, the outcome."
                    : "The coach is preparing the next question…"
                }
                disabled={busy || !snapshot.awaitingAnswer}
                aria-label="Your answer"
              />
              <div className="composer-actions">
                <div className="composer-left">
                  <button
                    type="button"
                    className={`btn btn-outline btn-sm stt-btn ${recording ? "recording" : ""}`}
                    onClick={toggleStt}
                    disabled={busy || !snapshot.awaitingAnswer}
                  >
                    {recording ? "● Stop voice" : "🎙 Voice answer"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleSkip}
                    disabled={busy || !snapshot.awaitingAnswer}
                  >
                    Not sure / skip topic
                  </button>
                  <span className="composer-hint">
                    {snapshot.currentTopicLabel ? `Topic: ${snapshot.currentTopicLabel}` : "Wrapping up"}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSubmitAnswer}
                  disabled={busy || !snapshot.awaitingAnswer || input.trim().length < 2}
                >
                  {busy ? "Coach is reading…" : "Send answer"}
                  {!busy && <span aria-hidden="true">→</span>}
                </button>
              </div>
              <p className="composer-hint" style={{ marginTop: 8 }}>
                Ctrl/⌘ + Enter to send. Voice answers stay in your browser until you send them.
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
