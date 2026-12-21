export interface CompanyProfile {
  legal_name?: string | null;
  industry: string;
  country_region: string;
  employee_bucket: "<50" | "50-249" | "250+" | "unknown";
  revenue_bucket?: string | null;
  processes?: string[];
  critical_assets?: string[];
  vendors?: string[];
  controls?: Array<{ name: string; status: string }>;
}

export interface PDFValidationResult {
  is_valid_file: boolean;
  is_relevant: boolean;
  document_type: string;
  reason: string;
  page_count: number;
  char_count: number;
  sanitized_text_preview: string;
}

export interface QuestionAnswer {
  question_id: string;
  key: string;
  answer: boolean | null;
  source: "pdf" | "existing_framework" | "consultant" | "unanswered";
  confidence: number;
  evidence_quote?: string | null;
}

export interface PendingQuestion {
  id: string;
  key: string;
  category: string;
  text: string;
  depends_on?: {
    question_id: string;
    value: boolean;
  } | null;
}

export interface FrameworkRecommendation {
  name: string;
  priority: "mandatory" | "recommended";
  category: "software" | "privacy" | "governance" | "hardware";
  status: "existing" | "suggested" | "approved" | "rejected";
  reason: string;
  triggered_by: string[];
}

export interface InformationGap {
  field: string;
  screen: string;
  reason: string;
}

export interface CrosswalkCoveredItem {
  target_control: string;
  covered_by: string;
  note: string;
}

export interface CrosswalkSummary {
  base_framework?: string | null;
  base_active?: boolean;
  covered: Record<string, CrosswalkCoveredItem[]>;
  delta_gaps: Record<string, string[]>;
}

export interface PolicyDraft {
  session_id: string;
  topic: string;
  markdown: string;
  cited_controls: string[];
  crosswalk_summary: CrosswalkSummary;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface WizardEnvelope {
  profile: Record<string, { value: unknown; status: "provided" | "unknown" }>;
  informationGaps: InformationGap[];
  documents: string[];
  tenantBoundary: string;
  aiEgress: string;
}

export interface ValidatePdfResponse {
  session_id: string | null;
  validation: PDFValidationResult;
  valid_frameworks?: string[];
  ignored_frameworks?: string[];
}

export interface ExtractResponse {
  session_id: string;
  company_profile: CompanyProfile;
  answers: QuestionAnswer[];
  pending_questions: PendingQuestion[];
}

export interface FromProfileResponse {
  session_id: string;
  company_profile: CompanyProfile;
  answers: QuestionAnswer[];
  pending_questions: PendingQuestion[];
  existing_frameworks: string[];
  recommendations: FrameworkRecommendation[];
  information_gaps: InformationGap[];
}

export interface ScopeResponse {
  session_id: string;
  existing: FrameworkRecommendation[];
  suggested: FrameworkRecommendation[];
  recommendations: FrameworkRecommendation[];
}

export interface ApproveResponse {
  session_id: string;
  recommendations: FrameworkRecommendation[];
}

export interface ChatResponse {
  session_id: string;
  reply: string;
}
