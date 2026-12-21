"""Grounded follow-up Q&A over session state and active RAG controls."""

from app.config import get_gemini_client, settings
from app.core.rag_store import retrieve_controls
from app.schemas import SessionState


def answer_consultant_question(message: str, session: SessionState) -> str:
    """Answer a consultant question grounded in SessionState and approved/existing controls."""
    active_frameworks = list(
        dict.fromkeys(
            list(session.existing_frameworks)
            + [r.name for r in session.recommendations if r.status in ("existing", "approved")]
        )
    )
    retrieved = retrieve_controls(frameworks=active_frameworks, query=message, top_k=6)

    profile = session.company_profile
    profile_summary = (
        f"Industry={profile.industry}, Region={profile.country_region}, "
        f"Employees={profile.employee_bucket}, Revenue={profile.revenue_bucket or 'unknown'}"
        if profile
        else "Not yet extracted"
    )

    answered_lines = [
        f"- {a.question_id} ({a.key}): {a.answer} [source={a.source}]"
        for a in session.answers
        if a.answer is not None
    ]
    controls_block = "\n\n".join(
        f"[{item['metadata'].get('control_id', 'UNKNOWN')}] "
        f"({item['metadata'].get('framework', 'Unknown')})\n{item['text']}"
        for item in retrieved
    ) or "No matching control clauses retrieved."

    system_instruction = (
        "You are a concise, consultant-friendly NexGuard compliance assistant. "
        "Answer questions using ONLY the session context and retrieved control clauses. "
        "When referencing specific requirements, cite exact control IDs (e.g., [GDPR-Art32]). "
        "Do NOT invent control IDs. If the answer isn't supported by the session or retrieved "
        "controls, say so clearly."
    )

    user_input = (
        f"Company Profile: {profile_summary}\n"
        f"Active Frameworks (existing + approved): {', '.join(active_frameworks) or 'None'}\n\n"
        f"Answered Scoping Questions:\n"
        + ("\n".join(answered_lines) if answered_lines else "- None yet")
        + "\n\nRetrieved Controls:\n"
        + controls_block
        + f"\n\nConsultant Question: {message}"
    )

    client = get_gemini_client()
    interaction = client.interactions.create(
        model=settings.GEMINI_MODEL,
        input=user_input,
        system_instruction=system_instruction,
    )
    return interaction.output_text or ""
