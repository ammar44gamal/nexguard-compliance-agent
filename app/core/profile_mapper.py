"""Map the 5-screen Company Profiling Wizard output.json envelope into NexGuard schemas."""

from typing import Any, Literal, Optional

from app.core.extractor import load_questions
from app.schemas import CompanyProfile, QuestionAnswer

CERTIFICATION_MAP: dict[str, str] = {
    "iso/iec 27001": "ISO 27001",
    "iso 27001": "ISO 27001",
    "pci dss": "PCI DSS v4.0",
    "pci dss v4.0": "PCI DSS v4.0",
    "pci dss v4": "PCI DSS v4.0",
    "soc 2 type ii": "SOC 2",
    "soc 2 type i": "SOC 2",
    "soc 2": "SOC 2",
    "gdpr readiness": "GDPR",
    "gdpr": "GDPR",
    "dora": "DORA",
    "hipaa": "HIPAA",
    "nis2": "NIS2",
    "eu cra": "EU CRA",
}

_SKIP_CERTS = {"none", "unknown", "n/a", ""}


def _unwrap(field: Any) -> tuple[Any, str]:
    """Unwrap an envelope field {value, status} or return a raw value as provided."""
    if isinstance(field, dict) and "value" in field:
        status = str(field.get("status", "provided")).strip().lower()
        return field.get("value"), status
    if field is None:
        return None, "unknown"
    return field, "provided"


def _as_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    text = str(value).strip()
    return [p.strip() for p in text.split(",") if p.strip()] if text else []


def map_employee_bucket(raw: Any) -> Literal["<50", "50-249", "250+", "unknown"]:
    """Map wizard employee ranges to NexGuard's employee_bucket enum."""
    if raw is None:
        return "unknown"
    normalized = str(raw).strip().lower().replace("–", "-").replace("—", "-").replace(",", "")
    if normalized in {"1-10", "11-50", "<50"}:
        return "<50"
    if normalized in {"51-250", "50-249"}:
        return "50-249"
    if normalized in {"251-1000", "1000+", "250+"}:
        return "250+"
    return "unknown"


def normalize_certifications(raw_certs: list[str]) -> list[str]:
    """Normalize wizard certification labels into NexGuard framework names."""
    result: list[str] = []
    for cert in raw_certs:
        cleaned = cert.strip()
        key = cleaned.lower()
        if key in _SKIP_CERTS:
            continue
        mapped = CERTIFICATION_MAP.get(key, cleaned)
        if mapped not in result:
            result.append(mapped)
    return result


def map_wizard_payload(
    payload: dict[str, Any],
) -> tuple[CompanyProfile, list[QuestionAnswer], list[str], list[dict]]:
    """Map a wizard output.json payload into (CompanyProfile, answers, existing_frameworks, information_gaps)."""
    profile_data = payload.get("profile", {}) or {}
    information_gaps = list(payload.get("informationGaps", []) or [])

    legal_name_val, legal_name_status = _unwrap(profile_data.get("legalName"))
    industry_val, industry_status = _unwrap(profile_data.get("industry"))
    regions_val, regions_status = _unwrap(
        profile_data.get("regions") or profile_data.get("countryRegion") or profile_data.get("country_region")
    )
    emp_val, emp_status = _unwrap(profile_data.get("employeeCount") or profile_data.get("employee_bucket"))
    rev_val, rev_status = _unwrap(profile_data.get("revenueBucket") or profile_data.get("revenue_bucket"))
    processes_val, _ = _unwrap(profile_data.get("processes"))
    assets_val, _ = _unwrap(profile_data.get("criticalAssets"))
    vendors_val, _ = _unwrap(profile_data.get("vendors"))
    controls_val, _ = _unwrap(profile_data.get("controls"))
    data_types_val, data_types_status = _unwrap(profile_data.get("dataTypes"))
    cross_border_val, cross_border_status = _unwrap(profile_data.get("crossBorderTransfers"))
    hosting_val, hosting_status = _unwrap(profile_data.get("hostingModel"))
    net_bounds_val, net_bounds_status = _unwrap(profile_data.get("networkBoundaries"))
    certs_val, certs_status = _unwrap(profile_data.get("certifications"))

    regions_list = _as_list(regions_val) if regions_status != "unknown" else []
    data_types_list = _as_list(data_types_val) if data_types_status != "unknown" else []
    net_bounds_list = _as_list(net_bounds_val) if net_bounds_status != "unknown" else []
    certs_list = _as_list(certs_val) if certs_status != "unknown" else []

    existing_frameworks = normalize_certifications(certs_list)

    company_profile = CompanyProfile(
        legal_name=str(legal_name_val).strip() if legal_name_val and legal_name_status != "unknown" else None,
        industry=str(industry_val).strip() if industry_val and industry_status != "unknown" else "unknown",
        country_region=", ".join(regions_list) if regions_list else "unknown",
        employee_bucket="unknown" if emp_status == "unknown" else map_employee_bucket(emp_val),
        revenue_bucket=str(rev_val).strip() if rev_val and rev_status != "unknown" else None,
        processes=_as_list(processes_val),
        critical_assets=_as_list(assets_val),
        vendors=_as_list(vendors_val),
        controls=controls_val if isinstance(controls_val, list) else [],
    )

    regions_lower = " ".join(regions_list).lower()
    data_lower = " ".join(data_types_list).lower()
    industry_lower = company_profile.industry.lower()
    hosting_lower = str(hosting_val or "").lower()
    net_lower = " ".join(net_bounds_list).lower()

    def _bool_from_presence(known: bool, condition: bool) -> Optional[bool]:
        if not known:
            return None
        return bool(condition)

    regions_known = regions_status != "unknown" and bool(regions_list)
    data_known = data_types_status != "unknown" and bool(data_types_list)
    industry_known = industry_status != "unknown" and company_profile.industry != "unknown"
    hosting_known = hosting_status != "unknown" and bool(str(hosting_val or "").strip())
    net_known = net_bounds_status != "unknown" and bool(net_bounds_list)

    mapped_values: dict[str, tuple[Optional[bool], str]] = {
        "geo_eu_eea": (
            _bool_from_presence(regions_known, any(k in regions_lower for k in ("eu", "eea", "europe", "germany", "france", "netherlands", "ireland", "spain", "italy"))),
            f"regions={regions_list}" if regions_known else "",
        ),
        "geo_egypt": (
            _bool_from_presence(regions_known, "egypt" in regions_lower),
            f"regions={regions_list}" if regions_known else "",
        ),
        "geo_us_ca_fed": (
            _bool_from_presence(regions_known, any(k in regions_lower for k in ("us", "usa", "united states", "california", "federal"))),
            f"regions={regions_list}" if regions_known else "",
        ),
        "geo_uk": (
            _bool_from_presence(regions_known, any(k in regions_lower for k in ("uk", "united kingdom", "britain"))),
            f"regions={regions_list}" if regions_known else "",
        ),
        "geo_cross_border": (
            (
                bool(cross_border_val)
                if isinstance(cross_border_val, bool)
                else str(cross_border_val).strip().lower() in {"yes", "true", "1"}
            )
            if cross_border_status != "unknown" and cross_border_val is not None
            else None,
            f"crossBorderTransfers={cross_border_val}" if cross_border_status != "unknown" else "",
        ),
        "data_pii": (
            _bool_from_presence(data_known, any(k in data_lower for k in ("pii", "personal", "customer", "employee"))),
            f"dataTypes={data_types_list}" if data_known else "",
        ),
        "data_payment_cards": (
            _bool_from_presence(data_known, any(k in data_lower for k in ("payment", "card", "pci", "pan"))),
            f"dataTypes={data_types_list}" if data_known else "",
        ),
        "data_healthcare_biometric": (
            _bool_from_presence(data_known, any(k in data_lower for k in ("health", "phi", "medical", "biometric"))),
            f"dataTypes={data_types_list}" if data_known else "",
        ),
        "data_finance_fintech": (
            _bool_from_presence(
                industry_known or data_known,
                any(k in industry_lower for k in ("fin", "bank", "insur", "payment"))
                or any(k in data_lower for k in ("financial", "banking")),
            ),
            f"industry={company_profile.industry}" if industry_known else "",
        ),
        "data_gov_critical_infra": (
            _bool_from_presence(
                industry_known,
                any(k in industry_lower for k in ("gov", "public", "energy", "telecom", "transport", "critical")),
            ),
            f"industry={company_profile.industry}" if industry_known else "",
        ),
        "arch_public_cloud": (
            _bool_from_presence(
                hosting_known,
                any(k in hosting_lower for k in ("cloud", "saas", "aws", "azure", "gcp", "hybrid")),
            ),
            f"hostingModel={hosting_val}" if hosting_known else "",
        ),
        "hw_physical_iot_gate": (
            _bool_from_presence(
                net_known,
                "ot / iot segments" in net_lower or "iot" in net_lower or "ot" in net_lower.split(),
            ),
            f"networkBoundaries={net_bounds_list}" if net_known else "",
        ),
    }

    questions_data = load_questions()
    answers: list[QuestionAnswer] = []
    for q in questions_data.get("questions", []):
        qid = q["id"]
        qkey = q["key"]
        if qkey in mapped_values and mapped_values[qkey][0] is not None:
            val, quote = mapped_values[qkey]
            answers.append(
                QuestionAnswer(
                    question_id=qid,
                    key=qkey,
                    answer=val,
                    source="consultant",
                    confidence=1.0,
                    evidence_quote=quote or "Provided via Company Profiling Wizard",
                )
            )
        else:
            answers.append(
                QuestionAnswer(
                    question_id=qid,
                    key=qkey,
                    answer=None,
                    source="unanswered",
                    confidence=0.0,
                    evidence_quote=None,
                )
            )

    return company_profile, answers, existing_frameworks, information_gaps
