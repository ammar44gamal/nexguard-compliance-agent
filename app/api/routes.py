"""FastAPI router wiring the 3-stage NexGuard compliance workflow."""

from typing import Optional
import uuid

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.config import get_gemini_client
from app.core.chat import answer_consultant_question
from app.core.extractor import extract_from_pdf_and_frameworks, get_pending_questions
from app.core.pdf_validator import validate_pdf
from app.core.policy_gen import generate_policy_draft
from app.core.profile_mapper import map_wizard_payload
from app.core.rules_engine import apply_consultant_decisions, evaluate_frameworks
from app.schemas import CompanyProfile, QuestionAnswer, SessionState

STANDARD_POLICY_TOPICS: tuple[str, ...] = (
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
)
_STANDARD_POLICY_TOPICS_LOWER = {t.lower(): t for t in STANDARD_POLICY_TOPICS}
_TOPIC_CHECK_MODEL = "gemini-3.5-flash-lite"

RECOGNIZED_FRAMEWORK_ALIASES: dict[str, str] = {
    "iso 27001": "ISO 27001",
    "iso/iec 27001": "ISO 27001",
    "iso27001": "ISO 27001",
    "iso 27002": "ISO 27002",
    "iso/iec 27002": "ISO 27002",
    "iso 42001": "ISO 42001",
    "iso/iec 42001": "ISO 42001",
    "iso 42001 / eu ai act": "ISO 42001 / EU AI Act",
    "iso 22301": "ISO 22301",
    "iso/sae 21434": "ISO/SAE 21434",
    "soc 2": "SOC 2",
    "soc2": "SOC 2",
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
    "gdpr": "GDPR",
    "gdpr readiness": "GDPR",
    "uk gdpr": "UK GDPR",
    "hipaa": "HIPAA",
    "coppa": "COPPA",
    "dora": "DORA",
    "nis2": "NIS2",
    "eu cra": "EU CRA",
    "cra": "EU CRA",
    "eu ai act": "ISO 42001 / EU AI Act",
    "cmmc": "CMMC",
    "hitrust": "HITRUST",
    "fedramp": "FedRAMP",
    "ccpa": "CCPA/CPRA",
    "cpra": "CCPA/CPRA",
    "ccpa/cpra": "CCPA/CPRA",
    "cobit": "COBIT",
    "owasp asvs": "OWASP Top 10/ASVS",
    "owasp top 10": "OWASP Top 10/ASVS",
    "owasp top 10/asvs": "OWASP Top 10/ASVS",
    "owasp masvs": "OWASP MASVS",
    "csa star": "CSA STAR",
    "egypt pdpl": "Egypt PDPL Law 151",
    "egypt pdpl law 151": "Egypt PDPL Law 151",
    "pdpl": "Egypt PDPL Law 151",
    "etsi en 303 645": "ETSI EN 303 645",
    "iec 62443": "IEC 62443",
}


def _validate_existing_frameworks(raw_items: list[str]) -> tuple[list[str], list[str]]:
    """Split framework entries into (canonical_valid, ignored_unrecognized)."""
    valid: list[str] = []
    ignored: list[str] = []
    for item in raw_items:
        cleaned = " ".join(item.strip().split())
        if not cleaned:
            continue
        canonical = RECOGNIZED_FRAMEWORK_ALIASES.get(cleaned.lower())
        if canonical:
            if canonical not in valid:
                valid.append(canonical)
        elif cleaned not in ignored:
            ignored.append(cleaned)
    return valid, ignored


class _TopicRelevanceCheck(BaseModel):
    is_valid: bool

router = APIRouter()

_sessions: dict[str, SessionState] = {}
_session_texts: dict[str, str] = {}


class ScopeAnswerItem(BaseModel):
    question_id: str
    key: str
    answer: bool


class ScopeRequest(BaseModel):
    answers: list[ScopeAnswerItem] = Field(default_factory=list)
    company_profile: Optional[CompanyProfile] = None


class ApproveRequest(BaseModel):
    approved_names: list[str] = Field(default_factory=list)
    rejected_names: list[str] = Field(default_factory=list)


class PolicyRequest(BaseModel):
    policy_topic: str = "Information Security Policy"


class ChatRequest(BaseModel):
    message: str


def _get_session_or_404(session_id: str) -> SessionState:
    session = _sessions.get(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")
    return session


@router.get("/health")
def health() -> dict:
    """Simple service health check."""
    return {"status": "ok", "service": "nexguard-compliance-agent"}


@router.post("/sessions/validate-pdf")
async def validate_pdf_endpoint(
    file: UploadFile = File(...),
    existing_frameworks: str = Form(""),
) -> dict:
    """Validate an uploaded PDF and create a session if relevant."""
    pdf_bytes = await file.read()
    raw_frameworks = [
        fw.strip() for fw in existing_frameworks.split(",") if fw.strip()
    ]
    parsed_frameworks, ignored_frameworks = _validate_existing_frameworks(raw_frameworks)
    validation, sanitized_text = validate_pdf(pdf_bytes)

    session_id: Optional[str] = None
    if validation.is_valid_file and validation.is_relevant:
        session_id = str(uuid.uuid4())
        _sessions[session_id] = SessionState(
            session_id=session_id,
            pdf_validation=validation,
            existing_frameworks=parsed_frameworks,
        )
        _session_texts[session_id] = sanitized_text

    return {
        "session_id": session_id,
        "validation": validation.model_dump(),
        "valid_frameworks": parsed_frameworks,
        "ignored_frameworks": ignored_frameworks,
    }


@router.post("/sessions/from-profile")
def from_profile_endpoint(payload: dict) -> dict:
    """Create a session from the 5-screen Company Profiling Wizard output.json payload."""
    profile, answers, existing_frameworks, information_gaps = map_wizard_payload(payload)
    pending = get_pending_questions(answers)
    recommendations = evaluate_frameworks(
        profile=profile,
        answers=answers,
        existing_frameworks=existing_frameworks,
    )

    session_id = str(uuid.uuid4())
    _sessions[session_id] = SessionState(
        session_id=session_id,
        company_profile=profile,
        existing_frameworks=existing_frameworks,
        answers=answers,
        recommendations=recommendations,
        information_gaps=information_gaps,
    )

    return {
        "session_id": session_id,
        "company_profile": profile.model_dump(),
        "answers": [a.model_dump() for a in answers],
        "pending_questions": pending,
        "existing_frameworks": existing_frameworks,
        "recommendations": [r.model_dump() for r in recommendations],
        "information_gaps": information_gaps,
    }


@router.post("/sessions/{session_id}/extract")
def extract_endpoint(session_id: str) -> dict:
    """Run Stage 1 extraction on the validated session PDF and existing frameworks."""
    session = _get_session_or_404(session_id)
    sanitized_text = _session_texts.get(session_id, "")
    if not sanitized_text:
        raise HTTPException(status_code=400, detail="No validated PDF text stored for this session.")

    profile, answers = extract_from_pdf_and_frameworks(
        sanitized_text=sanitized_text,
        existing_frameworks=session.existing_frameworks,
    )
    session.company_profile = profile
    session.answers = answers
    pending = get_pending_questions(answers)

    return {
        "session_id": session_id,
        "company_profile": profile.model_dump(),
        "answers": [a.model_dump() for a in answers],
        "pending_questions": pending,
    }


@router.post("/sessions/{session_id}/scope")
def scope_endpoint(session_id: str, payload: ScopeRequest) -> dict:
    """Apply consultant answers and run deterministic Stage 2 rules engine."""
    session = _get_session_or_404(session_id)
    if payload.company_profile is not None:
        session.company_profile = payload.company_profile
    if session.company_profile is None:
        session.company_profile = CompanyProfile()

    answer_map = {a.question_id: a for a in session.answers}
    for item in payload.answers:
        answer_map[item.question_id] = QuestionAnswer(
            question_id=item.question_id,
            key=item.key,
            answer=item.answer,
            source="consultant",
            confidence=1.0,
            evidence_quote="Provided by consultant",
        )
    session.answers = list(answer_map.values())

    recommendations = evaluate_frameworks(
        profile=session.company_profile,
        answers=session.answers,
        existing_frameworks=session.existing_frameworks,
    )
    session.recommendations = recommendations

    return {
        "session_id": session_id,
        "existing": [r.model_dump() for r in recommendations if r.status == "existing"],
        "suggested": [r.model_dump() for r in recommendations if r.status == "suggested"],
        "recommendations": [r.model_dump() for r in recommendations],
    }


@router.post("/sessions/{session_id}/approve")
def approve_endpoint(session_id: str, payload: ApproveRequest) -> dict:
    """Transition suggested frameworks to approved or rejected."""
    session = _get_session_or_404(session_id)
    session.recommendations = apply_consultant_decisions(
        recommendations=session.recommendations,
        approved_names=payload.approved_names,
        rejected_names=payload.rejected_names,
    )
    return {
        "session_id": session_id,
        "recommendations": [r.model_dump() for r in session.recommendations],
    }


def _validate_policy_topic(raw_topic: str) -> str:
    """Return canonical topic if valid, else raise HTTP 400 before full policy generation."""
    topic = raw_topic.strip()
    if len(topic) < 3:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid compliance or security policy topic (e.g., Data Retention Policy, Incident Response Policy).",
        )

    canonical = _STANDARD_POLICY_TOPICS_LOWER.get(topic.lower())
    if canonical is not None:
        return canonical

    client = get_gemini_client()
    try:
        interaction = client.interactions.create(
            model=_TOPIC_CHECK_MODEL,
            input=f"Is this a legitimate cybersecurity, privacy, governance, or compliance policy topic?\nTopic: {topic}",
            system_instruction=(
                "You are a strict input validator. Reply is_valid=true ONLY if the input is a "
                "legitimate cybersecurity, privacy, IT governance, risk, or regulatory compliance "
                "policy topic (e.g., 'Data Retention Policy', 'IoT Firmware Update Policy'). "
                "Reply is_valid=false for person names, greetings, random words, jokes, or gibberish."
            ),
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": _TopicRelevanceCheck.model_json_schema(),
            },
        )
        check = _TopicRelevanceCheck.model_validate_json(interaction.output_text)
        is_valid = check.is_valid
    except Exception:
        is_valid = False

    if not is_valid:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid compliance or security policy topic (e.g., Data Retention Policy, Incident Response Policy).",
        )
    return topic


@router.post("/sessions/{session_id}/policy")
def policy_endpoint(session_id: str, payload: PolicyRequest) -> dict:
    """Generate a grounded Stage 3 policy draft from existing + approved frameworks."""
    session = _get_session_or_404(session_id)
    if session.company_profile is None:
        raise HTTPException(status_code=400, detail="Company profile not available yet.")

    validated_topic = _validate_policy_topic(payload.policy_topic)

    approved = [r.name for r in session.recommendations if r.status == "approved"]
    draft = generate_policy_draft(
        profile=session.company_profile,
        approved_frameworks=approved,
        existing_frameworks=session.existing_frameworks,
        policy_topic=validated_topic,
    )
    session.generated_policies[validated_topic] = draft["markdown"]

    return {
        "session_id": session_id,
        **draft,
    }


@router.post("/sessions/{session_id}/chat")
def chat_endpoint(session_id: str, payload: ChatRequest) -> dict:
    """Answer a grounded consultant follow-up question."""
    session = _get_session_or_404(session_id)
    reply = answer_consultant_question(message=payload.message, session=session)
    return {
        "session_id": session_id,
        "reply": reply,
    }
