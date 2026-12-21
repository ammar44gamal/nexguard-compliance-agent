"""Deterministic framework suggestions and delta calculation."""

import json

from app.config import settings
from app.schemas import CompanyProfile, FrameworkRecommendation, QuestionAnswer


def load_rules() -> dict:
    """Load deterministic framework rules from JSON."""
    with open(settings.RULES_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _evaluate_rule_triggers(
    framework_name: str,
    triggers: list[str],
    profile: CompanyProfile,
    answer_by_key: dict[str, bool],
) -> list[str]:
    """Return matched trigger keys if the framework rule fires, else an empty list."""
    emp_triggers = [t for t in triggers if t.startswith("employee_bucket:")]
    geo_triggers = [t for t in triggers if t.startswith("geo_")]
    data_triggers = [t for t in triggers if t.startswith("data_")]
    hw_triggers = [t for t in triggers if t.startswith("hw_")]
    arch_triggers = [t for t in triggers if t.startswith("arch_")]
    biz_triggers = [t for t in triggers if t.startswith("biz_")]

    matched: list[str] = []

    # Employee bucket threshold check (mandatory gate for NIS2; advisory for GDPR Art. 30)
    if emp_triggers:
        emp_match = [t for t in emp_triggers if t.split(":", 1)[1] == profile.employee_bucket]
        if framework_name == "NIS2" and not emp_match:
            return []
        matched.extend(emp_match)

    # Geography triggers: at least one must be True (except ISO 42001 / EU AI Act where AI decision is primary)
    if geo_triggers:
        geo_match = [t for t in geo_triggers if answer_by_key.get(t) is True]
        if not geo_match and framework_name != "ISO 42001 / EU AI Act":
            return []
        matched.extend(geo_match)

    # Data sensitivity triggers: all listed must be True
    if data_triggers:
        if not all(answer_by_key.get(t) is True for t in data_triggers):
            return []
        matched.extend(data_triggers)

    # Hardware/IoT triggers: gate must be True and at least one specific hw_* trigger if present
    if hw_triggers:
        if "hw_physical_iot_gate" in hw_triggers and answer_by_key.get("hw_physical_iot_gate") is not True:
            return []
        specific_hw = [t for t in hw_triggers if t != "hw_physical_iot_gate"]
        hw_match = [t for t in specific_hw if answer_by_key.get(t) is True]
        if specific_hw and not hw_match:
            return []
        if "hw_physical_iot_gate" in hw_triggers:
            matched.append("hw_physical_iot_gate")
        matched.extend(hw_match)

    # Architecture triggers: all listed must be True
    if arch_triggers:
        if not all(answer_by_key.get(t) is True for t in arch_triggers):
            return []
        matched.extend(arch_triggers)

    # Business model triggers: if combined with other groups, all must be True; if standalone, any True
    if biz_triggers:
        biz_match = [t for t in biz_triggers if answer_by_key.get(t) is True]
        other_groups_present = bool(geo_triggers or data_triggers or hw_triggers or arch_triggers)
        if framework_name == "ISO 42001 / EU AI Act":
            if not biz_match:
                return []
        elif other_groups_present:
            if len(biz_match) != len(biz_triggers):
                return []
        else:
            if not biz_match:
                return []
        matched.extend(biz_match)

    return matched


def evaluate_frameworks(
    profile: CompanyProfile,
    answers: list[QuestionAnswer],
    existing_frameworks: list[str],
) -> list[FrameworkRecommendation]:
    """Deterministically evaluate frameworks and compute delta against existing ones."""
    rules = load_rules()
    answer_by_key = {a.key: a.answer for a in answers if a.answer is not None}
    existing_lower = {fw.strip().lower() for fw in existing_frameworks}

    recommendations: list[FrameworkRecommendation] = []
    for name, rule in rules.items():
        if name.lower() in existing_lower:
            recommendations.append(
                FrameworkRecommendation(
                    name=name,
                    priority=rule["priority"],
                    category=rule["category"],
                    status="existing",
                    reason="Already active per client declaration.",
                    triggered_by=[],
                )
            )
            continue

        matched = _evaluate_rule_triggers(
            framework_name=name,
            triggers=rule.get("triggers", []),
            profile=profile,
            answer_by_key=answer_by_key,
        )
        if matched:
            recommendations.append(
                FrameworkRecommendation(
                    name=name,
                    priority=rule["priority"],
                    category=rule["category"],
                    status="suggested",
                    reason=rule["reason_template"],
                    triggered_by=matched,
                )
            )

    return recommendations


def apply_consultant_decisions(
    recommendations: list[FrameworkRecommendation],
    approved_names: list[str],
    rejected_names: list[str],
) -> list[FrameworkRecommendation]:
    """Transition suggested frameworks to approved or rejected based on consultant input."""
    approved_set = {name.strip().lower() for name in approved_names}
    rejected_set = {name.strip().lower() for name in rejected_names}

    updated: list[FrameworkRecommendation] = []
    for rec in recommendations:
        if rec.status == "suggested":
            name_lower = rec.name.lower()
            if name_lower in approved_set:
                rec = rec.model_copy(update={"status": "approved"})
            elif name_lower in rejected_set:
                rec = rec.model_copy(update={"status": "rejected"})
        updated.append(rec)

    return updated
