import { useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Circle,
  RotateCcw,
  Shield,
} from "lucide-react";
import { checkHealth } from "../api";
import type { FrameworkRecommendation, InformationGap, QuestionAnswer } from "../types";

interface SidebarProps {
  apiUrl: string;
  onApiUrlChange: (url: string) => void;
  sessionId: string | null;
  hasExtract: boolean;
  recommendations: FrameworkRecommendation[];
  answers: QuestionAnswer[];
  informationGaps: InformationGap[];
  hasPolicy: boolean;
  onReset: () => void;
}

export function Sidebar({
  apiUrl,
  onApiUrlChange,
  sessionId,
  hasExtract,
  recommendations,
  answers,
  informationGaps,
  hasPolicy,
  onReset,
}: SidebarProps) {
  const [healthStatus, setHealthStatus] = useState<"idle" | "checking" | "online" | "offline">("idle");
  const [healthError, setHealthError] = useState<string | null>(null);

  const hasSession = Boolean(sessionId);
  const hasRecs = recommendations.length > 0;
  const hasApproved = recommendations.some((r) => r.status === "approved");

  const steps = [
    { label: "Stage 1: PDF Validated", done: hasSession },
    { label: "Stage 1: Extracted", done: hasExtract },
    { label: "Stage 2: Rules Evaluated", done: hasRecs },
    { label: "Stage 2: Frameworks Approved", done: hasApproved },
    { label: "Stage 3: Policy Generated", done: hasPolicy },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const readinessScore = Math.round((completedCount / steps.length) * 100);

  const totalQuestions = answers.length || 28;
  const answeredCount = answers.filter((a) => a.answer !== null).length;
  const answerPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const activeFrameworksCount = recommendations.filter(
    (r) => r.status === "existing" || r.status === "approved",
  ).length;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (readinessScore / 100) * circumference;

  async function handleHealthCheck() {
    setHealthStatus("checking");
    setHealthError(null);
    try {
      const res = await checkHealth(apiUrl);
      if (res.status === "ok") {
        setHealthStatus("online");
      } else {
        setHealthStatus("offline");
        setHealthError("Unexpected health response");
      }
    } catch (err) {
      setHealthStatus("offline");
      setHealthError(err instanceof Error ? err.message : "Backend offline");
    }
  }

  return (
    <aside className="flex w-full flex-col gap-4 lg:sticky lg:top-24 lg:w-80 lg:shrink-0">
      {/* Readiness Ring Card */}
      <div className="glass-card glass-card-hover rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#9CA3AF]">
              Readiness Score
            </p>
            <p className="mt-1 text-2xl font-semibold text-[#E5E7EB]">{readinessScore}%</p>
            <p className="text-xs text-[#9CA3AF]">
              {completedCount} of {steps.length} milestones complete
            </p>
          </div>
          <div className="relative flex h-24 w-24 items-center justify-center">
            <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="rgba(245, 191, 96, 0.12)"
                strokeWidth="7"
              />
              <motion.circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke={readinessScore === 100 ? "#34D399" : "#E6B35A"}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.7, ease: "easeOut" }}
              />
            </svg>
            <span className="absolute text-sm font-semibold text-[#E5E7EB]">
              {readinessScore}%
            </span>
          </div>
        </div>

        {/* Auto-answered question bar */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-[#9CA3AF]">Auto-Answered Questions</span>
            <span className="font-medium text-[#E5E7EB]">
              {answeredCount} / {totalQuestions}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#11151B]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#E6B35A] to-[#34D399]"
              initial={{ width: 0 }}
              animate={{ width: `${answerPercent}%` }}
              transition={{ duration: 0.55, ease: "easeOut" }}
            />
          </div>
        </div>

        {/* Mini metrics */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-[#F5BF60]/12 bg-[#11151B]/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
              <AlertTriangle className="h-3.5 w-3.5 text-[#E6B35A]" />
              <span>information_gaps</span>
            </div>
            <p className="mt-1 text-lg font-semibold text-[#E5E7EB]">{informationGaps.length}</p>
          </div>
          <div className="rounded-xl border border-[#34D399]/16 bg-[#11151B]/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
              <Shield className="h-3.5 w-3.5 text-[#34D399]" />
              <span>Active Frameworks</span>
            </div>
            <p className="mt-1 text-lg font-semibold text-[#E5E7EB]">{activeFrameworksCount}</p>
          </div>
        </div>
      </div>

      {/* 5-step Compliance Pipeline */}
      <div className="glass-card glass-card-hover rounded-2xl p-5">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
          Workflow Status
        </h2>
        <ul className="space-y-2.5">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2.5 text-sm">
              {step.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-[#6B7280]" />
              )}
              <span className={step.done ? "text-[#E5E7EB]" : "text-[#9CA3AF]"}>
                {step.label}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Backend Connection & Session Controls */}
      <div className="glass-card rounded-2xl p-5">
        <label className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">API Base URL</label>
        <input
          type="text"
          value={apiUrl}
          onChange={(e) => onApiUrlChange(e.target.value.replace(/\/+$/, ""))}
          className="ng-input w-full px-3 py-2 text-xs"
        />

        <button
          type="button"
          onClick={handleHealthCheck}
          disabled={healthStatus === "checking"}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#F5BF60]/20 bg-[#11151B]/60 px-3 py-2 text-xs font-medium text-[#E5E7EB] transition hover:border-[#E6B35A]/45 hover:bg-[#E6B35A]/10 cursor-pointer disabled:opacity-60"
        >
          <Activity className="h-3.5 w-3.5 text-[#E6B35A]" />
          {healthStatus === "checking" ? "Checking..." : "Check Backend Health"}
        </button>

        {healthStatus === "online" && (
          <p className="mt-2 rounded-lg border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-1.5 text-xs text-[#6EE7B7]">
            Backend is online
          </p>
        )}
        {healthStatus === "offline" && (
          <p className="mt-2 rounded-lg border border-red-400/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300">
            {healthError || "Backend unreachable"}
          </p>
        )}

        {sessionId && (
          <p className="mt-3 truncate text-[11px] text-[#9CA3AF]" title={sessionId}>
            Session ID: <code className="text-[#E6B35A]">{sessionId}</code>
          </p>
        )}

        <button
          type="button"
          onClick={onReset}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-[#9CA3AF] transition hover:border-red-400/35 hover:bg-red-500/10 hover:text-red-200 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Session
        </button>
      </div>
    </aside>
  );
}
