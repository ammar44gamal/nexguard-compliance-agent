import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, FileText, FileUp, Layers, XCircle } from "lucide-react";
import { createSessionFromProfile, extractFromSession, validatePdf } from "../api";
import type {
  CompanyProfile,
  FromProfileResponse,
  PDFValidationResult,
  PendingQuestion,
  QuestionAnswer,
  WizardEnvelope,
} from "../types";
import { ProfilingWizard } from "./ProfilingWizard";

const COMMON_FRAMEWORKS = [
  "ISO 27001",
  "SOC 2",
  "GDPR",
  "PCI DSS v4.0",
  "DORA",
  "HIPAA",
  "EU CRA",
  "NIS2",
];

const RECOGNIZED_FRAMEWORK_ALIASES: Record<string, string> = {
  "iso 27001": "ISO 27001",
  "iso/iec 27001": "ISO 27001",
  iso27001: "ISO 27001",
  "iso 27002": "ISO 27002",
  "iso/iec 27002": "ISO 27002",
  "iso 42001": "ISO 42001",
  "iso/iec 42001": "ISO 42001",
  "iso 42001 / eu ai act": "ISO 42001 / EU AI Act",
  "iso 22301": "ISO 22301",
  "iso/sae 21434": "ISO/SAE 21434",
  "soc 2": "SOC 2",
  soc2: "SOC 2",
  "soc 2 type i": "SOC 2",
  "soc 2 type ii": "SOC 2",
  "nist csf": "NIST CSF",
  "nist csf 2.0": "NIST CSF 2.0",
  "nist sp 800-53": "NIST SP 800-53",
  "nist 800-53": "NIST SP 800-53",
  "nist 800-171": "NIST 800-171",
  "nist sp 800-171": "NIST 800-171",
  "nist ssdf": "NIST SSDF",
  "nistir 8259": "NISTIR 8259",
  "cis controls": "CIS Controls v8",
  "cis controls v8": "CIS Controls v8",
  "cis v8": "CIS Controls v8",
  "pci dss": "PCI DSS v4.0",
  "pci dss v4": "PCI DSS v4.0",
  "pci dss v4.0": "PCI DSS v4.0",
  "pci-dss": "PCI DSS v4.0",
  gdpr: "GDPR",
  "gdpr readiness": "GDPR",
  "uk gdpr": "UK GDPR",
  hipaa: "HIPAA",
  coppa: "COPPA",
  dora: "DORA",
  nis2: "NIS2",
  "eu cra": "EU CRA",
  cra: "EU CRA",
  "eu ai act": "ISO 42001 / EU AI Act",
  cmmc: "CMMC",
  hitrust: "HITRUST",
  fedramp: "FedRAMP",
  ccpa: "CCPA/CPRA",
  cpra: "CCPA/CPRA",
  "ccpa/cpra": "CCPA/CPRA",
  cobit: "COBIT",
  "owasp asvs": "OWASP Top 10/ASVS",
  "owasp top 10": "OWASP Top 10/ASVS",
  "owasp top 10/asvs": "OWASP Top 10/ASVS",
  "owasp masvs": "OWASP MASVS",
  "csa star": "CSA STAR",
  "egypt pdpl": "Egypt PDPL Law 151",
  "egypt pdpl law 151": "Egypt PDPL Law 151",
  pdpl: "Egypt PDPL Law 151",
  "etsi en 303 645": "ETSI EN 303 645",
  "iec 62443": "IEC 62443",
};

function parseAdditionalFrameworks(raw: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const part of raw.split(",")) {
    const cleaned = part.trim().replace(/\s+/g, " ");
    if (!cleaned) continue;
    const canonical = RECOGNIZED_FRAMEWORK_ALIASES[cleaned.toLowerCase()];
    if (canonical) {
      if (!valid.includes(canonical)) valid.push(canonical);
    } else if (!invalid.includes(cleaned)) {
      invalid.push(cleaned);
    }
  }
  return { valid, invalid };
}

interface Stage1IntakeProps {
  apiUrl: string;
  resetKey: number;
  validation: PDFValidationResult | null;
  profile: CompanyProfile | null;
  answers: QuestionAnswer[];
  onWizardComplete: (res: FromProfileResponse) => void;
  onPdfValidation: (sessionId: string | null, validation: PDFValidationResult) => void;
  onPdfExtract: (profile: CompanyProfile, answers: QuestionAnswer[], pending: PendingQuestion[]) => void;
}

export function Stage1Intake({
  apiUrl,
  resetKey,
  validation,
  profile,
  answers,
  onWizardComplete,
  onPdfValidation,
  onPdfExtract,
}: Stage1IntakeProps) {
  const [intakeMode, setIntakeMode] = useState<"wizard" | "pdf">("wizard");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFws, setSelectedFws] = useState<string[]>([]);
  const [extraFwsText, setExtraFwsText] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function toggleFramework(fw: string) {
    setSelectedFws((prev) =>
      prev.includes(fw) ? prev.filter((item) => item !== fw) : [...prev, fw],
    );
  }

  const parsedExtras = useMemo(() => parseAdditionalFrameworks(extraFwsText), [extraFwsText]);
  const validCombinedFrameworks = useMemo(
    () => Array.from(new Set([...selectedFws, ...parsedExtras.valid])),
    [selectedFws, parsedExtras.valid],
  );

  async function handleFinalizeWizard(payload: WizardEnvelope) {
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setStatusMessage("Mapping profile and running scoping rules...");
    try {
      const res = await createSessionFromProfile(apiUrl, payload);
      onWizardComplete(res);
      setSuccessMessage(
        "Profile finalized and scoping rules evaluated! Switch to Stage 2 — Scoping & Approval Gate to review recommendations and approve frameworks.",
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to finalize profile.");
    } finally {
      setLoading(false);
      setStatusMessage(null);
    }
  }

  async function handleValidateAndExtract() {
    if (!selectedFile) return;
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setStatusMessage("Validating PDF with gatekeeper...");

    try {
      const valRes = await validatePdf(apiUrl, selectedFile, validCombinedFrameworks);
      onPdfValidation(valRes.session_id, valRes.validation);

      if (valRes.validation.is_valid_file && valRes.validation.is_relevant && valRes.session_id) {
        setStatusMessage("Extracting company profile and answering 28 scoping questions...");
        const extRes = await extractFromSession(apiUrl, valRes.session_id);
        onPdfExtract(extRes.company_profile, extRes.answers, extRes.pending_questions);
        setSuccessMessage("PDF validated and scoping extraction complete!");
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to validate or extract PDF.");
    } finally {
      setLoading(false);
      setStatusMessage(null);
    }
  }

  const answeredCount = answers.filter((a) => a.answer !== null).length;

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-6">
        <h2 className="text-xl font-semibold text-[#E5E7EB]">Stage 1 — Intake & Extraction</h2>

        {/* Intake mode radio toggle */}
        <div className="mt-4 flex flex-wrap gap-2.5">
          {[
            { id: "wizard" as const, label: "Structured Form (5-Step Wizard)", icon: Layers },
            { id: "pdf" as const, label: "Upload Requirements PDF", icon: FileUp },
          ].map(({ id, label, icon: Icon }) => {
            const active = intakeMode === id;
            return (
              <motion.button
                key={id}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setIntakeMode(id);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? "border-[#E6B35A]/60 bg-[#E6B35A]/15 text-[#F5D38E] active-glow"
                    : "border-[#F5BF60]/14 bg-[#11151B]/60 text-[#9CA3AF] hover:border-[#F5BF60]/30 hover:text-[#E5E7EB]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </motion.button>
            );
          })}
        </div>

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

        <div className="mt-6">
          <AnimatePresence mode="wait">
            {intakeMode === "wizard" ? (
              <motion.div
                key="wizard"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <ProfilingWizard key={resetKey} loading={loading} onFinalize={handleFinalizeWizard} />
              </motion.div>
            ) : (
              <motion.div
                key="pdf"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                <p className="text-sm text-[#9CA3AF]">
                  Upload a technical, architecture, or requirements PDF and declare any existing frameworks.
                </p>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6B35A]/35 bg-[#11151B]/50 p-8 text-center transition hover:border-[#E6B35A]/60 hover:bg-[#E6B35A]/[0.04]">
                  <FileText className="mb-2 h-8 w-8 text-[#E6B35A]" />
                  <span className="text-sm font-medium text-[#E5E7EB]">
                    {selectedFile ? selectedFile.name : "Requirements / Architecture PDF"}
                  </span>
                  <span className="mt-1 text-xs text-[#9CA3AF]">
                    {selectedFile
                      ? `${(selectedFile.size / 1024).toFixed(1)} KB — click to replace`
                      : "Click to select a PDF file"}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  />
                </label>

                <div>
                  <p className="mb-2 text-sm font-medium text-[#E5E7EB]">Existing Frameworks</p>
                  <div className="flex flex-wrap gap-2">
                    {COMMON_FRAMEWORKS.map((fw) => {
                      const active = selectedFws.includes(fw);
                      return (
                        <button
                          key={fw}
                          type="button"
                          onClick={() => toggleFramework(fw)}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                            active
                              ? "border-[#E6B35A]/60 bg-[#E6B35A]/16 text-[#F5D38E]"
                              : "border-[#F5BF60]/14 bg-[#11151B]/60 text-[#9CA3AF] hover:border-[#F5BF60]/30 hover:text-[#E5E7EB]"
                          }`}
                        >
                          {fw}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                    Additional Existing Frameworks (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={extraFwsText}
                    onChange={(e) => setExtraFwsText(e.target.value)}
                    placeholder="e.g., NIST CSF 2.0, CIS Controls v8, CCPA"
                    className="ng-input w-full px-3.5 py-2.5 text-sm"
                  />
                  {parsedExtras.invalid.length > 0 && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#E6B35A]/35 bg-[#E6B35A]/10 p-3 text-xs text-[#F5D38E]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E6B35A]" />
                      <span>
                        Warning: The following entries are not recognized compliance frameworks and
                        will not be considered: <strong>{parsedExtras.invalid.join(", ")}</strong>.
                        Valid frameworks kept:{" "}
                        <strong>
                          {validCombinedFrameworks.length > 0
                            ? validCombinedFrameworks.join(", ")
                            : "None"}
                        </strong>
                        .
                      </span>
                    </div>
                  )}
                </div>

                <motion.button
                  type="button"
                  whileHover={{ scale: selectedFile ? 1.01 : 1 }}
                  whileTap={{ scale: selectedFile ? 0.99 : 1 }}
                  disabled={!selectedFile || loading}
                  onClick={handleValidateAndExtract}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E6B35A] px-5 py-3 text-sm font-semibold text-[#11151B] shadow-lg shadow-[#E6B35A]/20 transition hover:bg-[#F0C26F] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <FileUp className="h-4 w-4" />
                  {loading ? statusMessage || "Processing..." : "Validate & Extract"}
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* PDF Validation Result */}
      {intakeMode === "pdf" && validation && (
        <div className="glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-[#E5E7EB]">PDF Validation Result</h3>
          {validation.is_valid_file && validation.is_relevant ? (
            <div className="mt-3 rounded-xl border border-[#34D399]/35 bg-[#34D399]/10 p-4 text-sm text-[#6EE7B7]">
              Accepted — <strong>{validation.document_type}</strong> ({validation.page_count} pages,{" "}
              {validation.char_count} chars)
              <p className="mt-1 text-xs text-[#A7F3D0]/85">{validation.reason}</p>
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-red-400/35 bg-red-500/10 p-4 text-sm text-red-200">
              Rejected ({validation.document_type}): {validation.reason}
            </div>
          )}
        </div>
      )}

      {/* Extracted Company Profile */}
      {intakeMode === "pdf" && profile && (
        <div className="glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-[#E5E7EB]">Extracted Company Profile</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Industry", value: profile.industry || "unknown" },
              { label: "Region", value: profile.country_region || "unknown" },
              { label: "Employees", value: profile.employee_bucket || "unknown" },
              { label: "Revenue", value: profile.revenue_bucket || "unknown" },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[#F5BF60]/12 bg-[#11151B]/60 p-3.5"
              >
                <p className="text-xs text-[#9CA3AF]">{item.label}</p>
                <p className="mt-1 text-sm font-semibold text-[#E5E7EB]">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Auto-Answered Questions */}
      {intakeMode === "pdf" && answers.length > 0 && (
        <div className="glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-[#E5E7EB]">
            Auto-Answered Questions ({answeredCount} / {answers.length})
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#F5BF60]/15 text-[#9CA3AF]">
                  <th className="py-2 pr-3 font-medium">ID</th>
                  <th className="py-2 pr-3 font-medium">Key</th>
                  <th className="py-2 pr-3 font-medium">Answer</th>
                  <th className="py-2 pr-3 font-medium">Source</th>
                  <th className="py-2 pr-3 font-medium">Confidence</th>
                  <th className="py-2 font-medium">Evidence Quote</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {answers.map((a) => (
                  <tr key={a.question_id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 font-medium text-[#E6B35A]">{a.question_id}</td>
                    <td className="py-2.5 pr-3 font-mono text-[#D1D5DB]">{a.key}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          a.answer === true
                            ? "bg-[#34D399]/15 text-[#6EE7B7]"
                            : a.answer === false
                              ? "bg-red-500/15 text-red-300"
                              : "bg-white/5 text-[#9CA3AF]"
                        }`}
                      >
                        {a.answer === true ? "Yes" : a.answer === false ? "No" : "—"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-[#9CA3AF]">{a.source}</td>
                    <td className="py-2.5 pr-3 text-[#D1D5DB]">{Number(a.confidence).toFixed(2)}</td>
                    <td className="py-2.5 text-[#9CA3AF]">{a.evidence_quote || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
