import { discussionMemoryEvent, practiceMemoryEvent } from "@/lib/backend/learning/memory-event";
import type { AssessmentAction } from "@/lib/assessment/contract";
import { answerDigest, assessmentPromptEvidence, createAssessment, evaluateReasoning, gradeObjective, presentAssessment, type AssessmentSession, type AssessmentEvidence } from "@/lib/backend/assessment";
import { appendDiscussion, BINARY_SEARCH_PRESET, extractFencedCode, type CodingTutorContext } from "@/lib/backend/coding-tutor-context";
import { CodingTutorRequestSchema, MAX_BODY_BYTES } from "@/lib/backend/coding-tutor-contract";
import { advanceLearningState, teachingGuidance } from "@/lib/backend/learning/state";
import { runCodingTutor } from "@/lib/backend/coding-tutor";
import { GeminiNotConfiguredError, GeminiUpstreamError } from "@/lib/backend/gemini";
import {
  checkRateLimit,
  commitCodingTutorContext,
  extractClientKey,
  getOrCreateServerSession,
  resetServerSession,
  type ServerSessionState,
} from "@/lib/backend/limits";
import { jsonError, jsonOk } from "@/lib/backend/response";

const MAX_CONCURRENT_GENERATIONS = 32;
const pending = new WeakSet<ServerSessionState>();
const assessmentPending = new WeakSet<ServerSessionState>();
let concurrentGenerations = 0;

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return { data: JSON.parse(text + decoder.decode()) as unknown };
  } finally {
    reader.releaseLock();
  }
}

function discussionResponse<T>(reply: T, context?: CodingTutorContext, switched = false) {
  const response = jsonOk(reply);
  response.headers.set("X-PadhAI-Active-Problem", String(Boolean(context)));
  if (context?.preset) response.headers.set("X-PadhAI-Preset", context.preset);
  if (context?.activeTopic) {
    response.headers.set("X-PadhAI-Topic", encodeURIComponent(context.activeTopic.toWellFormed()));
  }
  if (context?.languagePreference) {
    response.headers.set("X-PadhAI-Reply-Language", `${context.languagePreference.language}-${context.languagePreference.script}`);
  }
  if (switched) response.headers.set("X-PadhAI-Topic-Switched", "true");
  return response;
}

function inactiveSession(message: string) {
  const response = jsonError(message, 409);
  response.headers.set("X-PadhAI-Session-Unavailable", "true");
  return response;
}

function practiceFields(context?: CodingTutorContext) {
  return { assessment: context?.assessment, assessmentEvidence: context?.assessmentEvidence };
}

async function handleAssessment(input: AssessmentAction, session: ServerSessionState, context: CodingTutorContext, signal: AbortSignal) {
  const assessment = context.assessment;
  if (!assessment || assessment.id !== input.assessment_id || assessment.expiresAt <= Date.now()) {
    return jsonError("This practice card has expired or belongs to an earlier topic. You can request another.", 409);
  }

  function assessmentReply(next: AssessmentSession | undefined, evidence?: Omit<AssessmentEvidence, "question">) {
    const memoryEvent = input.action === "assess_answer" && input.remember && evidence
      ? practiceMemoryEvent(context.activeTopic, input.assessment_id, input.question_index, evidence) : undefined;
    return jsonOk({ mode: "assessment", assessment: next ? presentAssessment(next) : null, ...(memoryEvent ? { memoryEvent } : {}) });
  }

  function commit(next: AssessmentSession | undefined, evidence?: AssessmentEvidence) {
    if (signal.aborted) return jsonError("Tutor request was cancelled.", 408);
    const latest = session.codingTutor;
    if (!latest || latest.assessment !== assessment || !commitCodingTutorContext(session, {
      ...latest, assessment: next,
      assessmentEvidence: evidence ? [...(latest.assessmentEvidence ?? []), evidence].slice(-4) : latest.assessmentEvidence,
    })) {
      return jsonError("The session changed while practice was in progress.", 409);
    }
    return assessmentReply(next, evidence ? { concept: evidence.concept, difficulty: evidence.difficulty, outcome: evidence.outcome, method: evidence.method } : undefined);
  }

  if (input.action === "assess_dismiss") return commit(undefined);
  const { index, questions, results } = assessment;
  if (input.action === "assess_next" && input.question_index === index - 1) {
    return jsonOk({ mode: "assessment", assessment: presentAssessment(assessment) });
  }
  if (input.question_index !== index) return jsonError("This practice question is no longer current.", 409);
  if (input.action === "assess_next") {
    if (!results[index] || index + 1 >= questions.length) return jsonError("There is no next question yet.", 409);
    return commit({ ...assessment, index: index + 1 });
  }

  const question = questions[index];
  const digest = answerDigest(question, input.answer);
  if (!digest) return jsonError("Choose or enter an answer for this question.", 400);
  const previous = results[index];
  if (previous) {
    return previous.answerDigest === digest ? assessmentReply(assessment, { concept: question.concept, difficulty: question.difficulty, outcome: previous.result.outcome, method: previous.result.method })
      : jsonError("This answer was already evaluated. Request a new question to retry.", 409);
  }

  let result;
  if (question.type === "short") {
    if (concurrentGenerations >= MAX_CONCURRENT_GENERATIONS) {
      return jsonError("Tutor service is busy. Please retry shortly.", 503);
    }
    concurrentGenerations++;
    try {
      result = await evaluateReasoning(question, input.answer as string, signal, assessment.languagePreference);
    } finally {
      concurrentGenerations--;
    }
    if (!result) return jsonError("The tutor could not evaluate this answer. Retry or continue the discussion.", 502);
    if (assessment.expiresAt <= Date.now()) return jsonError("This practice card has expired. Request another question.", 409);
  } else result = gradeObjective(question, input.answer);

  const evidence = { question: assessmentPromptEvidence(question.prompt), concept: question.concept, difficulty: question.difficulty, outcome: result.outcome, method: result.method };
  return commit({ ...assessment, results: [...results, { answerDigest: digest, result }] }, evidence);
}

export async function POST(request: Request) {
  if (request.signal.aborted) return jsonError("Tutor request was cancelled.", 408);
  let body;
  try {
    body = await readBody(request);
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }
  if (!body) return jsonError("Request body exceeds 192 KiB.", 413);

  const parsed = CodingTutorRequestSchema.safeParse(body.data);
  if (!parsed.success) return jsonError("Invalid tutor request. Check action and allowed fields.", 400);
  const input = parsed.data;

  const rate = checkRateLimit(`coding:${extractClientKey(request).slice(0, 128)}`);
  if (!rate.allowed) {
    const response = jsonError("Rate limit exceeded. Please wait before retrying.", 429);
    response.headers.set("Retry-After", String(rate.retryAfterSeconds));
    return response;
  }

  if (input.action === "reset") {
    resetServerSession(input.session_id, "coding");
    return jsonOk({ ok: true, reset: true });
  }

  const { session, evicted } = getOrCreateServerSession(input.session_id, Date.now(), "coding");
  if (evicted) return inactiveSession("This session expired or was evicted. Start a new conversation to continue.");
  const previous = session.codingTutor;
  if (input.action === "assess_answer" || input.action === "assess_next" || input.action === "assess_dismiss") {
    if (!previous) return jsonError("This practice card is no longer available.", 409);
    if (pending.has(session) || assessmentPending.has(session)) return jsonError("A request is already in progress. Please retry shortly.", 409);
    assessmentPending.add(session);
    try {
      return await handleAssessment(input, session, previous, request.signal);
    } catch (error) {
      if (request.signal.aborted) return jsonError("Tutor request was cancelled.", 408);
      if (error instanceof GeminiUpstreamError) return jsonError(error.message, error.httpStatus);
      return jsonError("Assessment evaluation is unavailable. Please retry.", 503);
    } finally {
      assessmentPending.delete(session);
    }
  }
  if (pending.has(session)) return jsonError("A tutor request is already in progress for this session.", 409);
  if (!previous && (input.action === "get_solution" || input.expect_active)) {
    return inactiveSession(input.action === "get_solution"
      ? "No active problem is available. Discuss a problem before requesting its solution."
      : "The previous conversation is no longer available. Start a new conversation to continue.");
  }
  if (input.action === "discuss" && previous && (input.problem || input.preset || input.resume_memory)) {
    return jsonError("Reset the session before setting a new active problem.", 409);
  }
  if (concurrentGenerations >= MAX_CONCURRENT_GENERATIONS) {
    return jsonError("Tutor service is busy. Please retry shortly.", 503);
  }

  const updatedCode = input.action === "discuss"
    ? input.code ?? extractFencedCode(input.message)
    : undefined;
  const codeLanguage = input.action === "discuss" ? input.code_language : undefined;
  const context = input.action === "discuss"
    ? {
        ...previous,
        activeProblem: previous?.activeProblem
          ?? (input.preset ? BINARY_SEARCH_PRESET : input.problem ?? input.message),
        activeTopic: previous?.activeTopic ?? input.resume_memory?.topic,
        preset: previous?.preset ?? input.preset,
        learnerCode: updatedCode ?? previous?.learnerCode,
        learnerCodeLanguage: updatedCode === undefined ? previous?.learnerCodeLanguage : codeLanguage,
        history: previous?.history ?? [],
      }
    : previous!;

  pending.add(session);
  concurrentGenerations++;
  try {
    const turn = input.action === "discuss" ? {
      message: input.message,
      initialMessageIsCandidate: !previous && !input.problem && !input.preset,
      learnerCodeUpdated: updatedCode !== undefined,
      walkthroughRequested: input.walkthrough === true,
      resumeMemory: input.resume_memory,
    } : undefined;
    const output = await runCodingTutor(input.action, context, turn, request.signal);
    if (request.signal.aborted) return jsonError("Tutor request was cancelled.", 408);
    if (!output) return jsonError("The tutor returned an unusable reply. Please retry.", 502);

    if (output.mode === "discussion" && input.action === "discuss") {
      const { disposition, topic, learningUpdate, assessmentQuestions, languagePreference, ...reply } = output;
      if (disposition === "off_topic") {
        const correction = teachingGuidance(input.message, previous?.learning);
        if (previous && (languagePreference !== previous.languagePreference || correction.clearInference || JSON.stringify(correction.stated) !== JSON.stringify(previous.learning?.stated ?? {}))) {
          const corrected = { ...previous, languagePreference, ...practiceFields(session.codingTutor), learning: advanceLearningState(previous.learning, { message: input.message }, undefined, false) };
          if (!commitCodingTutorContext(session, corrected)) return jsonError("The session changed while the tutor was responding. Please retry.", 409);
          return discussionResponse(reply, corrected);
        }
        // An explicitly selected anchor is meaningful even if the accompanying turn is casual.
        const anchor = !previous && (input.problem || input.preset)
          ? { ...context, learnerCode: undefined, learnerCodeLanguage: undefined } : undefined;
        if (anchor && !commitCodingTutorContext(session, anchor)) {
          return jsonError("The session changed while the tutor was responding. Please retry.", 409);
        }
        return discussionResponse(reply, previous ?? anchor);
      }

      const switched = disposition === "switch_topic" && !!previous;
      const learningContext = switched
        ? {
          activeProblem: input.message,
          activeTopic: topic!,
          learnerCode: codeLanguage ? undefined : updatedCode,
          history: [],
        }
        : { ...context, activeTopic: context.activeTopic ?? topic ?? undefined };
      const learning = advanceLearningState(previous?.learning, {
        message: input.message, code: switched && codeLanguage ? undefined : updatedCode,
      }, learningUpdate, switched);
      const tutorText = [reply.feedback, reply.hint, reply.snippet].filter(Boolean).join("\n");
      const latestPractice = switched ? undefined : session.codingTutor;
      const assessment = assessmentQuestions ? createAssessment(assessmentQuestions, Date.now(), languagePreference)
        : latestPractice?.assessment && latestPractice.assessment.expiresAt > Date.now() ? latestPractice.assessment : undefined;
      if (!commitCodingTutorContext(session, appendDiscussion({ ...learningContext, languagePreference, learning, assessment, assessmentEvidence: latestPractice?.assessmentEvidence }, input.message, tutorText))) {
        return jsonError("The session changed while the tutor was responding. Please retry.", 409);
      }
      const priorMistakes = switched ? [] : previous?.learning?.misconceptions ?? [];
      const proposedMistake = learningUpdate?.misconception;
      const misconception = proposedMistake && (learning.misconceptions.includes(proposedMistake) ||
        (proposedMistake.status === "withdrawn" && priorMistakes.some((item) =>
          item.status === "open" && item.concept.toLowerCase() === proposedMistake.concept.toLowerCase() &&
          item.evidence.quote !== proposedMistake.evidence.quote) && !learning.misconceptions.some((item) =>
          item.concept.toLowerCase() === proposedMistake.concept.toLowerCase()))) ? proposedMistake : undefined;
      const memoryEvent = input.remember && !updatedCode
        ? discussionMemoryEvent(learningContext.activeTopic, { ...learningUpdate, misconception }, input.message) : undefined;
      return discussionResponse({ ...reply, ...(memoryEvent ? { memoryEvent } : {}), ...(assessmentQuestions && assessment ? { assessment: presentAssessment(assessment) } : {}) }, { ...learningContext, languagePreference }, switched);
    }

    if (output.mode !== "solution") return jsonError("Unexpected tutor mode.", 500);
    const { mode, edge_cases, visualization, walkthrough, ...latestSolution } = output;
    if (!commitCodingTutorContext(session, { ...context, ...practiceFields(session.codingTutor), latestSolution })) {
      return jsonError("The session changed while the tutor was responding. Please retry.", 409);
    }
    return jsonOk({ mode, ...latestSolution, edge_cases, ...(visualization ? { visualization } : {}), ...(walkthrough ? { walkthrough } : {}) });
  } catch (error) {
    if (request.signal.aborted) return jsonError("Tutor request was cancelled.", 408);
    if (error instanceof GeminiNotConfiguredError) {
      return jsonError("Tutor service is not configured. Set a valid GEMINI_API_KEY in .env.", 503);
    }
    if (error instanceof GeminiUpstreamError) return jsonError(error.message, error.httpStatus);
    return jsonError("Unexpected tutor service error.", 500);
  } finally {
    pending.delete(session);
    concurrentGenerations--;
  }
}
