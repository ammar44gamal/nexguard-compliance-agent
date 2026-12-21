import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import { DEFAULT_API_BASE_URL } from "./api";
import { Sidebar } from "./components/Sidebar";
import { Stage1Intake } from "./components/Stage1Intake";
import { Stage2Scoping } from "./components/Stage2Scoping";
import { Stage3PolicyChat } from "./components/Stage3PolicyChat";
import { TopNav } from "./components/TopNav";
import type {
  ChatMessage,
  CompanyProfile,
  FrameworkRecommendation,
  FromProfileResponse,
  InformationGap,
  PDFValidationResult,
  PendingQuestion,
  PolicyDraft,
  QuestionAnswer,
} from "./types";

export function App() {
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_BASE_URL);
  const [activeStage, setActiveStage] = useState<1 | 2 | 3>(1);
  const [resetKey, setResetKey] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [validation, setValidation] = useState<PDFValidationResult | null>(null);
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [answers, setAnswers] = useState<QuestionAnswer[]>([]);
  const [pendingQuestions, setPendingQuestions] = useState<PendingQuestion[]>([]);
  const [recommendations, setRecommendations] = useState<FrameworkRecommendation[]>([]);
  const [informationGaps, setInformationGaps] = useState<InformationGap[]>([]);
  const [policyDraft, setPolicyDraft] = useState<PolicyDraft | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);

  const stage1Complete = Boolean(sessionId && profile);
  const stage2Complete = recommendations.some((r) => r.status === "approved");
  const stage3Complete = Boolean(policyDraft);

  function goToStage(stage: 1 | 2 | 3) {
    setActiveStage(stage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSelectStage(stage: 1 | 2 | 3) {
    if (stage === 2 && !stage1Complete) return;
    if (stage === 3 && !stage2Complete) return;
    goToStage(stage);
  }

  function handleReset() {
    setSessionId(null);
    setValidation(null);
    setProfile(null);
    setAnswers([]);
    setPendingQuestions([]);
    setRecommendations([]);
    setInformationGaps([]);
    setPolicyDraft(null);
    setChatHistory([]);
    goToStage(1);
    setResetKey((k) => k + 1);
    setToastMessage("Session reset");
  }

  function handleWizardComplete(res: FromProfileResponse) {
    setSessionId(res.session_id);
    setValidation(null);
    setProfile(res.company_profile);
    setAnswers(res.answers);
    setPendingQuestions(res.pending_questions);
    setRecommendations(res.recommendations);
    setInformationGaps(res.information_gaps);
    setPolicyDraft(null);
    setChatHistory([]);
    goToStage(2);
  }

  function handlePdfValidation(newSessionId: string | null, result: PDFValidationResult) {
    setSessionId(newSessionId);
    setValidation(result);
    setProfile(null);
    setAnswers([]);
    setPendingQuestions([]);
    setRecommendations([]);
    setInformationGaps([]);
    setPolicyDraft(null);
    setChatHistory([]);
  }

  function handlePdfExtract(
    newProfile: CompanyProfile,
    newAnswers: QuestionAnswer[],
    newPending: PendingQuestion[],
  ) {
    setProfile(newProfile);
    setAnswers(newAnswers);
    setPendingQuestions(newPending);
    goToStage(2);
  }

  return (
    <div className="min-h-screen pb-14 pt-4">
      <TopNav
        activeStage={activeStage}
        onSelectStage={handleSelectStage}
        stage1Complete={stage1Complete}
        stage2Complete={stage2Complete}
        stage3Complete={stage3Complete}
      />

      <main className="mx-auto mt-6 flex w-full max-w-[1440px] flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-start">
        <Sidebar
          apiUrl={apiUrl}
          onApiUrlChange={setApiUrl}
          sessionId={sessionId}
          hasExtract={Boolean(profile)}
          recommendations={recommendations}
          answers={answers}
          informationGaps={informationGaps}
          hasPolicy={Boolean(policyDraft)}
          onReset={handleReset}
        />

        <section className="min-w-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeStage}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.24, ease: "easeOut" }}
            >
              {activeStage === 1 && (
                <Stage1Intake
                  key={resetKey}
                  apiUrl={apiUrl}
                  resetKey={resetKey}
                  validation={validation}
                  profile={profile}
                  answers={answers}
                  onWizardComplete={handleWizardComplete}
                  onPdfValidation={handlePdfValidation}
                  onPdfExtract={handlePdfExtract}
                />
              )}
              {activeStage === 2 && (
                <Stage2Scoping
                  apiUrl={apiUrl}
                  sessionId={sessionId}
                  profile={profile}
                  answers={answers}
                  pendingQuestions={pendingQuestions}
                  informationGaps={informationGaps}
                  recommendations={recommendations}
                  onRecommendationsUpdate={setRecommendations}
                  onDecisionsConfirmed={() => goToStage(3)}
                />
              )}
              {activeStage === 3 && (
                <Stage3PolicyChat
                  apiUrl={apiUrl}
                  sessionId={sessionId}
                  recommendations={recommendations}
                  policyDraft={policyDraft}
                  chatHistory={chatHistory}
                  onPolicyDraft={setPolicyDraft}
                  onAddChatMessage={(msg) => setChatHistory((prev) => [...prev, msg])}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </main>

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl border border-[#34D399]/35 bg-[#1A202A]/95 px-4 py-2.5 text-sm font-medium text-[#6EE7B7] shadow-xl backdrop-blur-md"
          >
            <CheckCircle2 className="h-4 w-4 text-[#34D399]" />
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;