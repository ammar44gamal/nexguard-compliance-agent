import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Info,
  PenLine,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";
import { generatePolicyDraft, sendChatMessage } from "../api";
import type { ChatMessage, FrameworkRecommendation, PolicyDraft } from "../types";

const STANDARD_POLICY_TOPICS = [
  "Information Security Policy",
  "Access Control & Identity Management Policy",
  "Data Protection & Privacy Policy",
  "Encryption & Cryptography Policy",
  "Incident Response & Breach Notification Policy",
  "Secure Development & Change Management Policy",
  "Logging, Monitoring & Audit Policy",
  "Business Continuity & Disaster Recovery Policy",
  "Third-Party & Vendor Security Policy",
  "Acceptable Use & Remote Work Policy",
  "Security Awareness & Training Policy",
  "AI Governance & Acceptable Use Policy",
] as const;

const CUSTOM_OPTION = "__custom__";

const FRAMEWORK_TOPIC_MAP: Array<{ match: string[]; topics: string[] }> = [
  {
    match: ["gdpr", "uk gdpr", "ccpa", "cpra", "pdpl", "hipaa", "coppa"],
    topics: ["Data Protection & Privacy Policy"],
  },
  {
    match: ["pci dss"],
    topics: ["Encryption & Cryptography Policy", "Logging, Monitoring & Audit Policy"],
  },
  {
    match: ["eu cra", "cra", "owasp", "asvs", "masvs", "ssdf"],
    topics: ["Secure Development & Change Management Policy"],
  },
  {
    match: ["iso 42001", "eu ai act", "ai act"],
    topics: ["AI Governance & Acceptable Use Policy"],
  },
  {
    match: ["dora", "iso 22301"],
    topics: [
      "Business Continuity & Disaster Recovery Policy",
      "Incident Response & Breach Notification Policy",
    ],
  },
  {
    match: ["iso 27001", "soc 2", "nis2", "800-53", "fedramp"],
    topics: ["Information Security Policy", "Access Control & Identity Management Policy"],
  },
  {
    match: ["csa star", "soc 2"],
    topics: ["Third-Party & Vendor Security Policy"],
  },
];

interface Stage3PolicyChatProps {
  apiUrl: string;
  sessionId: string | null;
  recommendations: FrameworkRecommendation[];
  policyDraft: PolicyDraft | null;
  chatHistory: ChatMessage[];
  onPolicyDraft: (draft: PolicyDraft) => void;
  onAddChatMessage: (msg: ChatMessage) => void;
}

export function Stage3PolicyChat({
  apiUrl,
  sessionId,
  recommendations,
  policyDraft,
  chatHistory,
  onPolicyDraft,
  onAddChatMessage,
}: Stage3PolicyChatProps) {
  const [selectedOption, setSelectedOption] = useState<string>(STANDARD_POLICY_TOPICS[0]);
  const [customTopic, setCustomTopic] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [loadingPolicy, setLoadingPolicy] = useState(false);
  const [showCrosswalk, setShowCrosswalk] = useState(true);
  const [chatInput, setChatInput] = useState("");
  const [loadingChat, setLoadingChat] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const approved = useMemo(
    () => recommendations.filter((r) => r.status === "approved").map((r) => r.name),
    [recommendations],
  );
  const existing = useMemo(
    () => recommendations.filter((r) => r.status === "existing").map((r) => r.name),
    [recommendations],
  );

  const recommendedTopics = useMemo(() => {
    const activeLower = approved.map((name) => name.toLowerCase());
    const set = new Set<string>();
    for (const fw of activeLower) {
      for (const mapping of FRAMEWORK_TOPIC_MAP) {
        if (mapping.match.some((m) => fw.includes(m))) {
          for (const topic of mapping.topics) {
            set.add(topic);
          }
        }
      }
    }
    return set;
  }, [approved]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  if (!sessionId) {
    return (
      <div className="glass-card rounded-2xl p-6">
        <h2 className="text-xl font-semibold text-[#E5E7EB]">
          Stage 3 — Policy Draft & Consultant Chat
        </h2>
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#E6B35A]/25 bg-[#E6B35A]/10 p-4 text-sm text-[#F5D38E]">
          <Info className="h-4 w-4 shrink-0" />
          Complete Stages 1 and 2 first.
        </div>
      </div>
    );
  }

  const isCustom = selectedOption === CUSTOM_OPTION;
  const effectiveTopic = isCustom ? customTopic.trim() : selectedOption;

  async function handleGeneratePolicy() {
    if (!sessionId) return;
    if (!effectiveTopic) {
      setErrorMessage(
        "Please enter a valid compliance or security policy topic (e.g., Data Retention Policy, Incident Response Policy).",
      );
      return;
    }

    setLoadingPolicy(true);
    setErrorMessage(null);
    try {
      const draft = await generatePolicyDraft(apiUrl, sessionId, effectiveTopic);
      onPolicyDraft(draft);
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Failed to generate policy draft.";
      setErrorMessage(raw.replace(/^Backend returned \d+:\s*/, ""));
    } finally {
      setLoadingPolicy(false);
    }
  }

  function handleDownload() {
    if (!policyDraft) return;
    const blob = new Blob([policyDraft.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(policyDraft.topic || "policy").toLowerCase().replace(/\s+/g, "_")}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleSendChat(e: FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !sessionId || loadingChat) return;

    setChatInput("");
    onAddChatMessage({ role: "user", content: trimmed });
    setLoadingChat(true);
    setErrorMessage(null);
    try {
      const res = await sendChatMessage(apiUrl, sessionId, trimmed);
      onAddChatMessage({ role: "assistant", content: res.reply });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to get a response from the backend.";
      onAddChatMessage({ role: "assistant", content: msg });
    } finally {
      setLoadingChat(false);
    }
  }

  const coveredEntries = Object.entries(policyDraft?.crosswalk_summary?.covered ?? {});
  const gapEntries = Object.entries(policyDraft?.crosswalk_summary?.delta_gaps ?? {});

  return (
    <div className="space-y-5">
      <div className="glass-card relative z-30 rounded-2xl p-6">
        <h2 className="text-xl font-semibold text-[#E5E7EB]">
          Stage 3 — Policy Draft & Consultant Chat
        </h2>
        <p className="mt-1.5 text-xs text-[#9CA3AF]">
          Active frameworks — Existing:{" "}
          <span className="text-[#E5E7EB]">{existing.length ? existing.join(", ") : "None"}</span> |
          Approved:{" "}
          <span className="text-[#34D399]">{approved.length ? approved.join(", ") : "None"}</span>
        </p>

        <div className="mt-5 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">Policy Topic</label>
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                className="ng-input flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm cursor-pointer"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {isCustom ? (
                    <>
                      <PenLine className="h-4 w-4 shrink-0 text-[#E6B35A]" />
                      <span className="truncate text-[#F5D38E]">Custom Topic...</span>
                    </>
                  ) : (
                    <>
                      <span className="truncate text-[#E5E7EB]">{selectedOption}</span>
                      {recommendedTopics.has(selectedOption) && (
                        <span className="shrink-0 rounded-full border border-[#34D399]/35 bg-[#34D399]/12 px-2 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
                          Recommended
                        </span>
                      )}
                    </>
                  )}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform ${
                    dropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {dropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="absolute left-0 right-0 z-50 mt-2 max-h-80 overflow-y-auto rounded-xl border border-[#F5BF60]/22 bg-[#161B23] p-1.5 shadow-2xl"
                  >
                    {STANDARD_POLICY_TOPICS.map((topic) => {
                      const active = selectedOption === topic;
                      const isRec = recommendedTopics.has(topic);
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => {
                            setSelectedOption(topic);
                            setDropdownOpen(false);
                            setErrorMessage(null);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition cursor-pointer ${
                            active
                              ? "bg-[#E6B35A]/15 text-[#F5D38E]"
                              : "text-[#D1D5DB] hover:bg-white/[0.05] hover:text-[#E5E7EB]"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Check
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active ? "text-[#E6B35A] opacity-100" : "opacity-0"
                              }`}
                            />
                            <span className="truncate">{topic}</span>
                          </span>
                          {isRec && (
                            <span className="shrink-0 rounded-full border border-[#E6B35A]/35 bg-[#E6B35A]/12 px-2 py-0.5 text-[10px] font-semibold text-[#F5D38E]">
                              Recommended
                            </span>
                          )}
                        </button>
                      );
                    })}

                    <div className="my-1 border-t border-[#F5BF60]/12" />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOption(CUSTOM_OPTION);
                        setDropdownOpen(false);
                        setErrorMessage(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition cursor-pointer ${
                        isCustom
                          ? "bg-[#E6B35A]/15 text-[#F5D38E]"
                          : "text-[#E6B35A] hover:bg-[#E6B35A]/10"
                      }`}
                    >
                      <PenLine className="h-3.5 w-3.5 shrink-0" />
                      <span>Custom Topic...</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {isCustom && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden"
              >
                <label className="mb-1.5 block text-xs font-medium text-[#9CA3AF]">
                  Custom Policy Topic
                </label>
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => {
                    setCustomTopic(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="e.g., IoT Firmware Update Policy"
                  className="ng-input w-full px-3.5 py-2.5 text-sm"
                />
              </motion.div>
            )}
          </AnimatePresence>

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-400/35 bg-red-500/10 p-3.5 text-sm text-red-200">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <motion.button
            type="button"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            disabled={loadingPolicy}
            onClick={handleGeneratePolicy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E6B35A] px-5 py-2.5 text-sm font-semibold text-[#11151B] shadow-lg shadow-[#E6B35A]/20 transition hover:bg-[#F0C26F] cursor-pointer disabled:opacity-60 sm:w-auto"
          >
            <Sparkles className="h-4 w-4" />
            {loadingPolicy ? "Generating grounded policy draft..." : "Generate Policy Draft"}
          </motion.button>
        </div>
      </div>

      {/* Policy Draft Output */}
      {policyDraft && (
        <div className="glass-card relative z-20 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#9CA3AF]">Cited Controls:</span>
              {policyDraft.cited_controls.length > 0 ? (
                policyDraft.cited_controls.map((c) => (
                  <code
                    key={c}
                    className="rounded-md border border-[#E6B35A]/25 bg-[#E6B35A]/12 px-2 py-0.5 text-[11px] font-medium text-[#F5D38E]"
                  >
                    {c}
                  </code>
                ))
              ) : (
                <span className="text-xs text-[#9CA3AF]">None</span>
              )}
            </div>

            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-2 rounded-xl border border-[#34D399]/35 bg-[#34D399]/12 px-3.5 py-2 text-xs font-semibold text-[#6EE7B7] transition hover:bg-[#34D399]/20 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download Policy (.md)
            </button>
          </div>

          {/* Crosswalk Summary */}
          <div className="rounded-xl border border-[#F5BF60]/14 bg-[#11151B]/55">
            <button
              type="button"
              onClick={() => setShowCrosswalk((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-[#E5E7EB] cursor-pointer"
            >
              <span>Crosswalk Summary (Covered vs. Delta Gaps)</span>
              {showCrosswalk ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showCrosswalk && (
              <div className="grid gap-4 border-t border-[#F5BF60]/12 p-4 sm:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#34D399]">Already Covered</p>
                  {coveredEntries.some(([, items]) => items.length > 0) ? (
                    <ul className="space-y-1.5 text-xs text-[#D1D5DB]">
                      {coveredEntries.flatMap(([fw, items]) =>
                        items.map((item) => (
                          <li key={`${fw}-${item.target_control}-${item.covered_by}`}>
                            <strong>{fw}</strong>{" "}
                            <code className="text-[#6EE7B7]">{item.target_control}</code> ←{" "}
                            <code className="text-[#9CA3AF]">{item.covered_by}</code>
                          </li>
                        )),
                      )}
                    </ul>
                  ) : (
                    <p className="text-xs text-[#9CA3AF]">None</p>
                  )}
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#E6B35A]">Delta Gaps</p>
                  {gapEntries.some(([, ids]) => ids.length > 0) ? (
                    <ul className="space-y-1.5 text-xs text-[#D1D5DB]">
                      {gapEntries
                        .filter(([, ids]) => ids.length > 0)
                        .map(([fw, ids]) => (
                          <li key={fw}>
                            <strong>{fw}:</strong>{" "}
                            {ids.map((id) => (
                              <code
                                key={id}
                                className="mr-1 rounded bg-[#E6B35A]/12 px-1.5 py-0.5 text-[#F5D38E]"
                              >
                                {id}
                              </code>
                            ))}
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[#9CA3AF]">None</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Rendered Markdown */}
          <div className="policy-markdown rounded-xl border border-[#F5BF60]/12 bg-[#11151B]/50 p-6">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{policyDraft.markdown}</ReactMarkdown>
          </div>
        </div>
      )}

      {/* Consultant Q&A Chat */}
      <div className="glass-card relative z-10 rounded-2xl p-6">
        <h3 className="text-base font-semibold text-[#E5E7EB]">Consultant Q&A Chat</h3>

        <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
          {chatHistory.length === 0 ? (
            <p className="rounded-xl border border-white/5 bg-[#11151B]/45 p-4 text-xs text-[#9CA3AF]">
              Ask a follow-up question about your scoping or controls...
            </p>
          ) : (
            chatHistory.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    msg.role === "user"
                      ? "bg-[#E6B35A]/18 text-[#F5D38E] border border-[#E6B35A]/30"
                      : "bg-[#11151B]/75 text-[#E5E7EB] border border-[#F5BF60]/12 policy-markdown"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  ) : (
                    msg.content
                  )}
                </div>
              </div>
            ))
          )}
          {loadingChat && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-[#F5BF60]/12 bg-[#11151B]/75 px-4 py-2.5 text-xs text-[#9CA3AF]">
                Thinking...
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleSendChat} className="mt-4 flex gap-2.5">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Ask a follow-up question about your scoping or controls..."
            className="ng-input flex-1 px-4 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={!chatInput.trim() || loadingChat}
            className="flex items-center gap-2 rounded-xl bg-[#E6B35A] px-4 py-2.5 text-sm font-semibold text-[#11151B] transition hover:bg-[#F0C26F] cursor-pointer disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}