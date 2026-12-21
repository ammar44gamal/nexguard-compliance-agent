import { motion } from "framer-motion";
import { Check, Lock, ShieldCheck } from "lucide-react";

interface TopNavProps {
  activeStage: 1 | 2 | 3;
  onSelectStage: (stage: 1 | 2 | 3) => void;
  stage1Complete: boolean;
  stage2Complete: boolean;
  stage3Complete: boolean;
}

const STAGES: Array<{ id: 1 | 2 | 3; label: string }> = [
  { id: 1, label: "Stage 1 — Intake & Extraction" },
  { id: 2, label: "Stage 2 — Scoping & Approval Gate" },
  { id: 3, label: "Stage 3 — Policy Draft & Chat" },
];

export function TopNav({
  activeStage,
  onSelectStage,
  stage1Complete,
  stage2Complete,
  stage3Complete,
}: TopNavProps) {
  const completionMap: Record<1 | 2 | 3, boolean> = {
    1: stage1Complete,
    2: stage2Complete,
    3: stage3Complete,
  };

  const isStageLocked = (id: 1 | 2 | 3): boolean => {
    if (id === 2) return !stage1Complete;
    if (id === 3) return !stage2Complete;
    return false;
  };

  return (
    <header className="sticky top-4 z-30 mx-auto w-full max-w-[1440px] px-4 sm:px-6">
      <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E6B35A]/30 bg-[#E6B35A]/12 text-[#E6B35A]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-[#E5E7EB]">
              NexGuard Compliance Consultant Agent
            </h1>
            <p className="text-xs text-[#9CA3AF]">
              Automated Scoping · Deterministic Rules · Grounded Policy Generation
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-2" aria-label="Workflow stages">
          {STAGES.map((stage, idx) => {
            const isActive = activeStage === stage.id;
            const isDone = completionMap[stage.id];
            const isLocked = isStageLocked(stage.id);

            return (
              <div key={stage.id} className="flex items-center gap-2">
                <motion.button
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    if (!isLocked) onSelectStage(stage.id);
                  }}
                  title={
                    isLocked
                      ? `Complete Stage ${stage.id - 1} first`
                      : stage.label
                  }
                  whileHover={isLocked ? undefined : { y: -1 }}
                  whileTap={isLocked ? undefined : { scale: 0.98 }}
                  className={`relative flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
                    isLocked
                      ? "border-white/5 bg-[#11151B]/30 text-[#6B7280] opacity-50 cursor-not-allowed"
                      : isActive
                        ? "border-[#E6B35A]/60 bg-[#E6B35A]/15 text-[#F6D591] active-glow cursor-pointer"
                        : isDone
                          ? "border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7] hover:border-[#34D399]/55 cursor-pointer"
                          : "border-[#F5BF60]/12 bg-[#11151B]/50 text-[#9CA3AF] hover:border-[#F5BF60]/28 hover:text-[#E5E7EB] cursor-pointer"
                  }`}
                >
                  {isActive && !isLocked && (
                    <motion.span
                      layoutId="activeStagePill"
                      className="absolute inset-0 rounded-full border border-[#E6B35A]/60 bg-[#E6B35A]/10"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                    />
                  )}
                  <span
                    className={`relative z-10 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                      isLocked
                        ? "bg-white/5 text-[#6B7280]"
                        : isDone
                          ? "bg-[#34D399]/20 text-[#34D399]"
                          : isActive
                            ? "bg-[#E6B35A]/25 text-[#E6B35A]"
                            : "bg-white/5 text-[#9CA3AF]"
                    }`}
                  >
                    {isLocked ? (
                      <Lock className="h-3 w-3" />
                    ) : isDone ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    ) : (
                      stage.id
                    )}
                  </span>
                  <span className="relative z-10 whitespace-nowrap">{stage.label}</span>
                </motion.button>
                {idx < STAGES.length - 1 && (
                  <span className="hidden h-px w-4 bg-[#F5BF60]/20 md:inline-block" />
                )}
              </div>
            );
          })}
        </nav>
      </div>
    </header>
  );
}