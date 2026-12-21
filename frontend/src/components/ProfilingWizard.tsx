import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import type { InformationGap, WizardEnvelope } from "../types";

const EMPLOYEE_BUCKETS = ["Unknown", "1–10", "11–50", "51–250", "251–1,000", "1,000+"];
const INDUSTRY_OPTIONS = [
  "Unknown",
  "Financial Services / Fintech",
  "Healthcare / MedTech",
  "SaaS / Technology",
  "E-commerce / Retail",
  "Energy / Utilities / Critical Infra",
  "Telecommunications",
  "Manufacturing / Industrial OT",
  "Automotive / Mobility",
  "Government / Public Sector",
  "Other",
];
const REGION_OPTIONS = ["EU / EEA", "Egypt", "United States", "United Kingdom", "MENA", "APAC", "Global"];
const DATA_TYPE_OPTIONS = [
  "PII (Customer / Employee)",
  "Payment Card Data (PAN/PCI)",
  "Healthcare / PHI / Biometric",
  "Financial / Banking Records",
  "Minors Data",
  "Public / Non-Sensitive",
];
const CERTIFICATION_OPTIONS = [
  "None",
  "Unknown",
  "ISO/IEC 27001",
  "SOC 2 Type II",
  "PCI DSS",
  "GDPR readiness",
  "HIPAA",
  "DORA",
  "NIS2",
];
const HOSTING_OPTIONS = [
  "Unknown",
  "Public Cloud (AWS/Azure/GCP)",
  "Hybrid Cloud",
  "Private Cloud / On-Prem",
  "SaaS Multi-Tenant",
];
const NETWORK_BOUNDARY_OPTIONS = [
  "Public Internet / Web APIs",
  "Corporate Office / VPN",
  "Cloud VPC / Private Subnets",
  "OT / IoT segments",
  "Partner / Third-Party Links",
];
const CONTROL_NAMES = [
  "Multi-Factor Authentication (MFA)",
  "Encryption at Rest & in Transit",
  "Vulnerability & Patch Management",
  "Centralized Logging & SIEM",
  "Incident Response Plan",
  "Backup & Disaster Recovery",
];
const CONTROL_STATUSES = ["Unknown", "Implemented", "Partial", "Not in place"];
const TENANT_BOUNDARY_OPTIONS = ["Single-tenant isolated", "Multi-tenant logical isolation", "Unknown"];
const AI_EGRESS_OPTIONS = ["No external AI egress", "Approved APIs only", "Open", "Unknown"];

interface ProfilingWizardProps {
  loading: boolean;
  onFinalize: (payload: WizardEnvelope) => void;
}

function MultiChipSelect({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  function toggle(option: string) {
    if (selected.includes(option)) {
      onChange(selected.filter((item) => item !== option));
    } else {
      onChange([...selected, option]);
    }
  }

  return (
    <div>
      <p className="mb-2 text-sm font-medium text-[#E5E7EB]">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const active = selected.includes(opt);
          return (
            <motion.button
              key={opt}
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => toggle(opt)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                active
                  ? "border-[#E6B35A]/60 bg-[#E6B35A]/16 text-[#F5D38E]"
                  : "border-[#F5BF60]/14 bg-[#11151B]/60 text-[#9CA3AF] hover:border-[#F5BF60]/30 hover:text-[#E5E7EB]"
              }`}
            >
              {opt}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

export function ProfilingWizard({ loading, onFinalize }: ProfilingWizardProps) {
  const [step, setStep] = useState(1);
  const [showPreview, setShowPreview] = useState(false);

  const [legalName, setLegalName] = useState("");
  const [industry, setIndustry] = useState("Unknown");
  const [regions, setRegions] = useState<string[]>([]);
  const [regionsUnknown, setRegionsUnknown] = useState(false);
  const [employeeBucket, setEmployeeBucket] = useState("Unknown");
  const [revenueBucket, setRevenueBucket] = useState("");

  const [dataTypes, setDataTypes] = useState<string[]>([]);
  const [dataTypesUnknown, setDataTypesUnknown] = useState(false);
  const [crossBorder, setCrossBorder] = useState<"Unknown" | "Yes" | "No">("Unknown");
  const [certifications, setCertifications] = useState<string[]>(["Unknown"]);

  const [hosting, setHosting] = useState("Unknown");
  const [netBoundaries, setNetBoundaries] = useState<string[]>([]);
  const [netUnknown, setNetUnknown] = useState(false);
  const [processes, setProcesses] = useState("");

  const [criticalAssets, setCriticalAssets] = useState("");
  const [vendors, setVendors] = useState("");
  const [controls, setControls] = useState<Record<string, string>>(() =>
    Object.fromEntries(CONTROL_NAMES.map((name) => [name, "Unknown"])),
  );

  const [documents, setDocuments] = useState("");
  const [tenantBoundary, setTenantBoundary] = useState("Single-tenant isolated");
  const [aiEgress, setAiEgress] = useState("No external AI egress");

  function buildPayload(): WizardEnvelope {
    const gaps: InformationGap[] = [];
    const track = (field: string, screen: number, isUnknown: boolean, reason: string) => {
      if (isUnknown) {
        gaps.push({ field, screen: `Screen ${screen}`, reason });
      }
    };

    const envelope = (value: unknown, isUnknown: boolean) => ({
      value: isUnknown ? null : value,
      status: isUnknown ? ("unknown" as const) : ("provided" as const),
    });

    const legalUnknown = !legalName.trim();
    const industryUnknown = industry === "Unknown";
    const regUnknown = regionsUnknown || regions.length === 0;
    const empUnknown = employeeBucket === "Unknown";
    const revUnknown = !revenueBucket.trim();

    track("legalName", 1, legalUnknown, "Company legal name not provided.");
    track("industry", 1, industryUnknown, "Industry marked Unknown.");
    track("regions", 1, regUnknown, "Operating regions not specified or marked Unknown.");
    track("employeeCount", 1, empUnknown, "Employee count bucket marked Unknown.");

    const dataUnknown = dataTypesUnknown || dataTypes.length === 0;
    const cbUnknown = crossBorder === "Unknown";
    const certsUnknown =
      certifications.length === 0 || (certifications.length === 1 && certifications[0] === "Unknown");

    track("dataTypes", 2, dataUnknown, "Processed data types not specified or marked Unknown.");
    track("crossBorderTransfers", 2, cbUnknown, "Cross-border transfer status marked Unknown.");
    track("certifications", 2, certsUnknown, "Existing certifications marked Unknown.");

    const hostingUnknown = hosting === "Unknown";
    const nbUnknown = netUnknown || netBoundaries.length === 0;
    const processList = processes.split(",").map((s) => s.trim()).filter(Boolean);

    track("hostingModel", 3, hostingUnknown, "Hosting model marked Unknown.");
    track("networkBoundaries", 3, nbUnknown, "Network boundaries not specified or marked Unknown.");

    const assetList = criticalAssets.split(",").map((s) => s.trim()).filter(Boolean);
    const vendorList = vendors.split(",").map((s) => s.trim()).filter(Boolean);
    const controlList = CONTROL_NAMES.map((name) => ({ name, status: controls[name] ?? "Unknown" }));
    for (const ctrl of controlList) {
      if (ctrl.status === "Unknown") {
        gaps.push({
          field: `controls.${ctrl.name}`,
          screen: "Screen 4",
          reason: "Control implementation status marked Unknown.",
        });
      }
    }

    const docList = documents.split(",").map((s) => s.trim()).filter(Boolean);
    const cbVal = crossBorder === "Yes" ? true : crossBorder === "No" ? false : null;

    return {
      profile: {
        legalName: envelope(legalName.trim(), legalUnknown),
        industry: envelope(industry, industryUnknown),
        regions: envelope(regions, regUnknown),
        employeeCount: envelope(employeeBucket, empUnknown),
        revenueBucket: envelope(revenueBucket.trim(), revUnknown),
        dataTypes: envelope(dataTypes, dataUnknown),
        crossBorderTransfers: envelope(cbVal, cbUnknown),
        certifications: envelope(certifications, certsUnknown),
        hostingModel: envelope(hosting, hostingUnknown),
        networkBoundaries: envelope(netBoundaries, nbUnknown),
        processes: envelope(processList, processList.length === 0),
        criticalAssets: envelope(assetList, assetList.length === 0),
        vendors: envelope(vendorList, vendorList.length === 0),
        controls: envelope(controlList, false),
      },
      informationGaps: gaps,
      documents: docList,
      tenantBoundary,
      aiEgress,
    };
  }

  const payload = step === 5 ? buildPayload() : null;

  return (
    <div className="space-y-5">
      {/* Progress Bar */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs text-[#9CA3AF]">
          <span className="font-medium text-[#E6B35A]">Profiling Wizard — Screen {step} of 5</span>
          <span>{step * 20}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#11151B]">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#E6B35A] to-[#F3CF87]"
            initial={false}
            animate={{ width: `${(step / 5) * 100}%` }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          />
        </div>
      </div>

      {/* Step Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="space-y-5"
        >
          {step === 1 && (
            <>
              <h3 className="text-lg font-semibold text-[#E5E7EB]">
                Screen 1 — Company Identity & Scale
              </h3>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">Legal Name</label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="e.g., Acme Financial Technologies Ltd."
                  className="ng-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">Industry</label>
                <select
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="ng-input w-full px-3.5 py-2.5 text-sm"
                >
                  {INDUSTRY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="bg-[#1A202A]">
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#E5E7EB]">
                  <input
                    type="checkbox"
                    checked={regionsUnknown}
                    onChange={(e) => setRegionsUnknown(e.target.checked)}
                    className="h-4 w-4 accent-[#E6B35A]"
                  />
                  Operating regions unknown
                </label>
                {!regionsUnknown && (
                  <MultiChipSelect
                    label="Operating / Data Subject Regions"
                    options={REGION_OPTIONS}
                    selected={regions}
                    onChange={setRegions}
                  />
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                    Employee Count
                  </label>
                  <select
                    value={employeeBucket}
                    onChange={(e) => setEmployeeBucket(e.target.value)}
                    className="ng-input w-full px-3.5 py-2.5 text-sm"
                  >
                    {EMPLOYEE_BUCKETS.map((opt) => (
                      <option key={opt} value={opt} className="bg-[#1A202A]">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                    Annual Revenue Bucket (optional)
                  </label>
                  <input
                    type="text"
                    value={revenueBucket}
                    onChange={(e) => setRevenueBucket(e.target.value)}
                    placeholder="e.g., $10M–$50M"
                    className="ng-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h3 className="text-lg font-semibold text-[#E5E7EB]">
                Screen 2 — Data, Transfers & Certifications
              </h3>
              <div className="space-y-3">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#E5E7EB]">
                  <input
                    type="checkbox"
                    checked={dataTypesUnknown}
                    onChange={(e) => setDataTypesUnknown(e.target.checked)}
                    className="h-4 w-4 accent-[#E6B35A]"
                  />
                  Data types processed unknown
                </label>
                {!dataTypesUnknown && (
                  <MultiChipSelect
                    label="Data Types Processed"
                    options={DATA_TYPE_OPTIONS}
                    selected={dataTypes}
                    onChange={setDataTypes}
                  />
                )}
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-[#E5E7EB]">
                  Cross-border data transfers?
                </p>
                <div className="flex flex-wrap gap-2">
                  {(["Unknown", "Yes", "No"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setCrossBorder(opt)}
                      className={`rounded-full border px-4 py-1.5 text-xs font-medium transition cursor-pointer ${
                        crossBorder === opt
                          ? "border-[#E6B35A]/60 bg-[#E6B35A]/16 text-[#F5D38E]"
                          : "border-[#F5BF60]/14 bg-[#11151B]/60 text-[#9CA3AF] hover:border-[#F5BF60]/30 hover:text-[#E5E7EB]"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <MultiChipSelect
                label="Current Certifications / Active Compliance"
                options={CERTIFICATION_OPTIONS}
                selected={certifications}
                onChange={setCertifications}
              />
            </>
          )}

          {step === 3 && (
            <>
              <h3 className="text-lg font-semibold text-[#E5E7EB]">
                Screen 3 — Architecture, Cloud & Network Boundaries
              </h3>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                  Primary Hosting Model
                </label>
                <select
                  value={hosting}
                  onChange={(e) => setHosting(e.target.value)}
                  className="ng-input w-full px-3.5 py-2.5 text-sm"
                >
                  {HOSTING_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="bg-[#1A202A]">
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#E5E7EB]">
                  <input
                    type="checkbox"
                    checked={netUnknown}
                    onChange={(e) => setNetUnknown(e.target.checked)}
                    className="h-4 w-4 accent-[#E6B35A]"
                  />
                  Network boundaries unknown
                </label>
                {!netUnknown && (
                  <MultiChipSelect
                    label="Network Boundaries"
                    options={NETWORK_BOUNDARY_OPTIONS}
                    selected={netBoundaries}
                    onChange={setNetBoundaries}
                  />
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                  Core Business / Engineering Processes (comma-separated)
                </label>
                <input
                  type="text"
                  value={processes}
                  onChange={(e) => setProcesses(e.target.value)}
                  placeholder="e.g., Payment Processing, Customer Onboarding, CI/CD"
                  className="ng-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <h3 className="text-lg font-semibold text-[#E5E7EB]">
                Screen 4 — Critical Assets, Vendors & Controls
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                    Critical Assets (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={criticalAssets}
                    onChange={(e) => setCriticalAssets(e.target.value)}
                    placeholder="e.g., Core API, Customer DB, HSM Cluster"
                    className="ng-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                    Key Vendors / Sub-processors (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={vendors}
                    onChange={(e) => setVendors(e.target.value)}
                    placeholder="e.g., AWS, Stripe, Datadog"
                    className="ng-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm font-medium text-[#E5E7EB]">
                  Current Security Controls Status
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {CONTROL_NAMES.map((name) => (
                    <div
                      key={name}
                      className="rounded-xl border border-[#F5BF60]/12 bg-[#11151B]/55 p-3"
                    >
                      <label className="mb-1.5 block text-xs font-medium text-[#E5E7EB]">
                        {name}
                      </label>
                      <select
                        value={controls[name]}
                        onChange={(e) =>
                          setControls((prev) => ({ ...prev, [name]: e.target.value }))
                        }
                        className="ng-input w-full px-3 py-1.5 text-xs"
                      >
                        {CONTROL_STATUSES.map((st) => (
                          <option key={st} value={st} className="bg-[#1A202A]">
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 5 && payload && (
            <>
              <h3 className="text-lg font-semibold text-[#E5E7EB]">
                Screen 5 — Review, Boundaries & Finalize
              </h3>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                  Supporting Documents Referenced (comma-separated, optional)
                </label>
                <input
                  type="text"
                  value={documents}
                  onChange={(e) => setDocuments(e.target.value)}
                  className="ng-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                    Tenant Boundary
                  </label>
                  <select
                    value={tenantBoundary}
                    onChange={(e) => setTenantBoundary(e.target.value)}
                    className="ng-input w-full px-3.5 py-2.5 text-sm"
                  >
                    {TENANT_BOUNDARY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-[#1A202A]">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[#E5E7EB]">
                    AI Egress Policy
                  </label>
                  <select
                    value={aiEgress}
                    onChange={(e) => setAiEgress(e.target.value)}
                    className="ng-input w-full px-3.5 py-2.5 text-sm"
                  >
                    {AI_EGRESS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-[#1A202A]">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {payload.informationGaps.length > 0 ? (
                <div className="rounded-xl border border-[#E6B35A]/30 bg-[#E6B35A]/10 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#F5D38E]">
                    <AlertCircle className="h-4 w-4" />
                    {payload.informationGaps.length} field(s) marked Unknown will be recorded as information gaps.
                  </div>
                  <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-[#D1D5DB]">
                    {payload.informationGaps.map((gap) => (
                      <li key={`${gap.screen}-${gap.field}`}>
                        <span className="font-semibold text-[#E5E7EB]">{gap.field}</span> ({gap.screen}): {gap.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-[#34D399]/30 bg-[#34D399]/10 p-4 text-sm text-[#6EE7B7]">
                  <CheckCircle2 className="h-4 w-4" />
                  All core profiling fields are populated.
                </div>
              )}

              <div className="rounded-xl border border-[#F5BF60]/12 bg-[#11151B]/60">
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium text-[#9CA3AF] hover:text-[#E5E7EB] cursor-pointer"
                >
                  <span>Preview output.json Envelope</span>
                  {showPreview ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {showPreview && (
                  <pre className="max-h-72 overflow-auto border-t border-[#F5BF60]/12 p-4 text-xs text-[#D1D5DB]">
                    {JSON.stringify(payload, null, 2)}
                  </pre>
                )}
              </div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                disabled={loading}
                onClick={() => onFinalize(payload)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E6B35A] px-5 py-3 text-sm font-semibold text-[#11151B] shadow-lg shadow-[#E6B35A]/20 transition hover:bg-[#F0C26F] cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {loading
                  ? "Mapping profile and running scoping rules..."
                  : "Finalize Profile & Run Recommendations"}
              </motion.button>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Wizard Navigation */}
      <div className="flex items-center justify-between border-t border-[#F5BF60]/12 pt-4">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="flex items-center gap-1.5 rounded-xl border border-[#F5BF60]/18 bg-[#11151B]/60 px-4 py-2 text-xs font-medium text-[#E5E7EB] transition hover:border-[#E6B35A]/45 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        ) : (
          <span />
        )}

        {step < 5 && (
          <button
            type="button"
            onClick={() => setStep((s) => s + 1)}
            className="flex items-center gap-1.5 rounded-xl bg-[#E6B35A]/15 border border-[#E6B35A]/45 px-4 py-2 text-xs font-medium text-[#F5D38E] transition hover:bg-[#E6B35A]/25 cursor-pointer"
          >
            Next
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
