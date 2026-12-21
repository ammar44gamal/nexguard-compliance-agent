"""Pydantic v2 schemas for the 3-stage NexGuard compliance workflow."""

from typing import Literal, Optional
from pydantic import BaseModel, Field


class CompanyProfile(BaseModel):
    """Company profile metadata collected in Stage 1."""

    legal_name: Optional[str] = None
    industry: str = "unknown"
    country_region: str = "unknown"
    employee_bucket: Literal["<50", "50-249", "250+", "unknown"] = "unknown"
    revenue_bucket: Optional[str] = None
    processes: list[str] = Field(default_factory=list)
    critical_assets: list[str] = Field(default_factory=list)
    vendors: list[str] = Field(default_factory=list)
    controls: list[dict] = Field(default_factory=list)


class PDFValidationResult(BaseModel):
    """Result of Stage 1 PDF file validation and LLM relevance gate."""

    is_valid_file: bool
    is_relevant: bool
    document_type: str = "unknown"
    reason: str
    page_count: int = 0
    char_count: int = 0
    sanitized_text_preview: str = ""


class QuestionAnswer(BaseModel):
    """Answer to a single scoping question."""

    question_id: str
    key: str
    answer: Optional[bool] = None
    source: Literal["pdf", "existing_framework", "consultant", "unanswered"] = "unanswered"
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    evidence_quote: Optional[str] = None


class FrameworkRecommendation(BaseModel):
    """A compliance framework recommendation or existing selection."""

    name: str
    priority: Literal["mandatory", "recommended"]
    category: Literal["software", "privacy", "governance", "hardware"]
    status: Literal["existing", "suggested", "approved", "rejected"]
    reason: str
    triggered_by: list[str] = Field(default_factory=list)


class SessionState(BaseModel):
    """Serializable session state tying Stage 1, 2, and 3 together."""

    session_id: str
    company_profile: Optional[CompanyProfile] = None
    pdf_validation: Optional[PDFValidationResult] = None
    existing_frameworks: list[str] = Field(default_factory=list)
    answers: list[QuestionAnswer] = Field(default_factory=list)
    recommendations: list[FrameworkRecommendation] = Field(default_factory=list)
    generated_policies: dict[str, str] = Field(default_factory=dict)
    compliance_report: Optional[str] = None
    information_gaps: list[dict] = Field(default_factory=list)
