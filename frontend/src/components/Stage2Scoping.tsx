import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Play,
  Shield,
  X,
  XCircle,
} from "lucide-react";
import { approveFrameworks, runScopingRules } from "../api";
import type {
  CompanyProfile,
  FrameworkRecommendation,
  InformationGap,
  PendingQuestion,
  QuestionAnswer,
} from "../types";

interface Stage2ScopingProps {
  apiUrl: string;
  sessionId: string | null;
  profile: CompanyProfile | null;
  answers: QuestionAnswer[];
  pendingQuestions: PendingQuestion[];
  informationGaps: InformationGap[];
  recommendations: FrameworkRecommendation[];
  onRecommendationsUpdate: (recs: FrameworkRecommendation[]) => void;
  onDecisionsConfirmed?: () => void;
}

export function Stage2Scoping({
  apiUrl,
  sessionId,
  profile,
  answers,
  pendingQuestions,
  informationGaps,
  recommendations,
  onRecommendationsUpdate,
  onDecisionsConfirmed,
}: Stage2ScopingProps) {
  const [choices, setChoices] = useState<Record<string, "Skip" | "Yes" | "No">>({});
  const [decisions, setDecisions] = useState<Record<string, "Approve" | "Reject">>({});
  const [showGaps, setShowGaps] = useState(true);
  const [loadingScope, setLoadingScope] = useState(false);
  const [loadingApprove, setLoadingApprove] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    const nextDecisions: Record<string, "Approve" | "Reject"> = {};
    for (const r of recommendations) {
      if (r.status !== "existing") {
        nextDecisions[r.name] = r.status === "rejected" ? "Reject" : "Approve";
      }
    }
    setDecisions(nextDecisions);
  }, [recommendations]);

  if (!sessionId || !profile) {
    return (
      <div className="glass-card rounded-2xl p-6">
        <h2 className="text-xl font-semibold text-[#E5E7EB]">
          Stage 2 — Scoping & Approval Gate
        </h2>
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#E6B35A]/25 bg-[#E6B35A]/10 p-4 text-sm text-[#F5D38E]">
          <Info className="h-4 w-4 shrink-0" />
          Complete Stage 1 (Validate & Extract) first.
        </div>
      </div>
    );
  }

  const existingAnswersMap: Record<string, boolean> = {};
  for (const a of answers) {
    if (a.answer !== null) {
      existingAnswersMap[a.question_id] = a.answer;
    }
  }

  const visiblePending: PendingQuestion[] = [];
  const localBoolChoices: Record<string, boolean | undefined> = {};
  for (const q of pendingQuestions) {
    if (q.depends_on) {
      const depVal = localBoolChoices[q.depends_on.question_id] ?? existingAnswersMap[q.depends_on.question_id];
      if (depVal !== undefined && depVal !== q.depends_on.value) {
        continue;
      }
    }
    visiblePending.push(q);
    const ch = choices[q.id];
    localBoolChoices[q.id] = ch === "Yes" ? true : ch === "No" ? false : undefined;
  }

  async function handleRunRules() {
    if (!sessionId) return;
    setLoadingScope(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const payloadAnswers = pendingQuestions
      .filter((q) => choices[q.id] === "Yes" || choices[q.id] === "No")
      .map((q) => ({
        question_id: q.id,
        key: q.key,
        answer: choices[q.id] === "Yes",
      }));

    try {
      const res = await runScopingRules(apiUrl, sessionId, payloadAnswers);
      onRecommendationsUpdate(res.recommendations);
      setSuccessMessage("Scoping rules evaluated.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to evaluate scoping rules.");
    } finally {
      setLoadingScope(false);
    }
  }

  async function handleConfirmDecisions() {
    if (!sessionId) return;
    setLoadingApprove(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const approvedNames: string[] = [];
    const rejectedNames: string[] = [];
    for (const r of recommendations) {
      if (r.status === "existing") continue;
      if ((decisions[r.name] ?? "Approve") === "Approve") {
        approvedNames.push(r.name);
      } else {
        rejectedNames.push(r.name);
      }
    }

    try {
      const res = await approveFrameworks(apiUrl, sessionId, approvedNames, rejectedNames);
      onRecommendationsUpdate(res.recommendations);
      setSuccessMessage("Decisions saved! Proceed to Stage 3.");
      onDecisionsConfirmed?.();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to save decisions.");
    } finally {
      setLoadingApprove(false);
    }
  }

  const existingRecs = recommendations.filter((r) => r.status === "existing");
  const nonExistingRecs = recommendations.filter((r) => r.status !== "existing");

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-6">
        <h2 className="text-xl font-semibold text-[#E5E7EB]">
          Stage 2 — Scoping & Approval Gate
        </h2>

        {errorMessage && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-400/35 bg-red-500/10 p-3.5 text-sm text-red-200">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#34D399]/35 bg-[#34D399]/10 p-3.5 text-sm text-[#6EE7B7]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {informationGaps.length > 0 && (
          <div className="mt-5 rounded-xl border border-[#E6B35A]/25 bg-[#E6B35A]/8">
            <button
              type="button"
              onClick={() => setShowGaps((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-[#F5D38E] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Information Gaps from Profiling Wizard ({informationGaps.length})
              </span>
              {showGaps ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showGaps && (
              <ul className="max-h-48 space-y-1.5 overflow-y-auto border-t border-[#E6B35A]/15 px-4 py-3 text-xs text-[#D1D5DB]">
                {informationGaps.map((gap) => (
                  <li key={`${gap.screen}-${gap.field}`}>
                    <strong className="text-[#E5E7EB]">{gap.field}</strong> ({gap.screen}):{" "}
                    {gap.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-6">
          <h3 className="text-base font-semibold text-[#E5E7EB]">
            Pending Scoping Questions ({pendingQuestions.length})
          </h3>

          {pendingQuestions.length === 0 ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#34D399]/30 bg-[#34D399]/10 p-3.5 text-sm text-[#6EE7B7]">
              <CheckCircle2 className="h-4 w-4" />
              All scoping questions have been answered automatically.
            </div>
          ) : (
            <div className="mt-3 max-h-[420px] space-y-3 overflow-y-auto pr-1">
              {visiblePending.map((q) => {
                const selected = choices[q.id] ?? "Skip";
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#F5BF60]/12 bg-[#11151B]/55 p-3.5"
                  >
                    <p className="text-sm text-[#E5E7EB]">
                      <strong className="text-[#E6B35A]">{q.id}</strong>{" "}
                      <span className="text-xs text-[#9CA3AF]">({q.category})</span> — {q.text}
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      {(["Skip", "Yes", "No"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setChoices((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`rounded-full border px-3.5 py-1 text-xs font-medium transition cursor-pointer ${
                            selected === opt
                              ? opt === "Yes"
                                ? "border-[#34D399]/60 bg-[#34D399]/16 text-[#6EE7B7]"
                                : opt === "No"
                                  ? "border-red-400/50 bg-red-500/15 text-red-200"
                                  : "border-[#E6B35A]/50 bg-[#E6B35A]/15 text-[#F5D38E]"
                              : "border-white/10 bg-white/[0.03] text-[#9CA3AF] hover:text-[#E5E7EB]"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <motion.button
            type="button"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            disabled={loadingScope}
            onClick={handleRunRules}
            className="mt-4 flex items-center gap-2 rounded-xl bg-[#E6B35A] px-5 py-2.5 text-sm font-semibold text-[#11151B] shadow-lg shadow-[#E6B35A]/20 transition hover:bg-[#F0C26F] cursor-pointer disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            {loadingScope ? "Evaluating deterministic framework rules..." : "Run Scoping Rules"}
          </motion.button>
        </div>
      </div>

      {/* Recommendations */}
      {recommendations.length > 0 && (
        <>
          <div className="glass-card rounded-2xl p-6">
            <h3 className="text-base font-semibold text-[#E5E7EB]">Existing Frameworks</h3>
            {existingRecs.length === 0 ? (
              <p className="mt-2 text-xs text-[#9CA3AF]">No existing frameworks declared.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2.5">
                {existingRecs.map((r) => (
                  <div
                    key={r.name}
                    className="flex items-center gap-2 rounded-xl border border-[#34D399]/25 bg-[#34D399]/10 px-3.5 py-2 text-sm text-[#E5E7EB]"
                  >
                    <Shield className="h-4 w-4 text-[#34D399]" />
                    <span className="font-semibold">{r.name}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-[#D1D5DB]">
                      {r.category}
                    </span>
                    <span className="text-xs text-[#9CA3AF]">
                      {r.priority === "mandatory" ? "🔴 Mandatory" : "🟡 Recommended"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card rounded-2xl p-6">
            <h3 className="text-base font-semibold text-[#E5E7EB]">
              Suggested Frameworks — Approval Gate
            </h3>
            {nonExistingRecs.length === 0 ? (
              <p className="mt-2 text-sm text-[#9CA3AF]">
                No additional frameworks triggered by the current scoping answers.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {nonExistingRecs.map((r) => {
                  const decision = decisions[r.name] ?? "Approve";
                  return (
                    <motion.div
                      key={r.name}
                      whileHover={{ y: -1 }}
                      className={`glass-card-hover flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center ${
                        decision === "Approve"
                          ? "border-[#34D399]/25 bg-[#11151B]/55"
                          : "border-red-400/20 bg-[#11151B]/45 opacity-80"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#E5E7EB]">{r.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              r.priority === "mandatory"
                                ? "bg-red-500/15 text-red-300"
                                : "bg-[#E6B35A]/15 text-[#F5D38E]"
                            }`}
                          >
                            {r.priority === "mandatory" ? "🔴 Mandatory" : "🟡 Recommended"}
                          </span>
                          <code className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-[#9CA3AF]">
                            {r.category}
                          </code>
                          <code className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-[#9CA3AF]">
                            status: {r.status}
                          </code>
                        </div>
                        <p className="text-xs text-[#D1D5DB]">{r.reason}</p>
                        <p className="text-[11px] text-[#9CA3AF]">
                          Triggered by:{" "}
                          {r.triggered_by.length > 0
                            ? r.triggered_by.map((t) => (
                                <code
                                  key={t}
                                  className="mr-1 rounded bg-[#E6B35A]/10 px-1.5 py-0.5 text-[#E6B35A]"
                                >
                                  {t}
                                </code>
                              ))
                            : "—"}
                        </p>
                      </div>

                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => setDecisions((prev) => ({ ...prev, [r.name]: "Approve" }))}
                          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                            decision === "Approve"
                              ? "border-[#34D399]/60 bg-[#34D399]/18 text-[#6EE7B7]"
                              : "border-white/10 bg-white/[0.03] text-[#9CA3AF] hover:text-[#E5E7EB]"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => setDecisions((prev) => ({ ...prev, [r.name]: "Reject" }))}
                          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                            decision === "Reject"
                              ? "border-red-400/60 bg-red-500/18 text-red-200"
                              : "border-white/10 bg-white/[0.03] text-[#9CA3AF] hover:text-[#E5E7EB]"
                          }`}
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </motion.div>
                  );
                })}

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  disabled={loadingApprove}
                  onClick={handleConfirmDecisions}
                  className="mt-2 flex items-center gap-2 rounded-xl bg-[#34D399] px-5 py-2.5 text-sm font-semibold text-[#11151B] shadow-lg shadow-[#34D399]/20 transition hover:bg-[#52E0AC] cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {loadingApprove ? "Saving consultant approval decisions..." : "Confirm Decisions"}
                </motion.button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
