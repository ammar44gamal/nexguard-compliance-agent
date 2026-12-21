"""Unified policy drafts and report generator grounded in RAG controls."""

from app.config import get_gemini_client, settings
from app.core.rag_store import get_crosswalk_summary, retrieve_controls
from app.schemas import CompanyProfile


def generate_policy_draft(
    profile: CompanyProfile,
    approved_frameworks: list[str],
    existing_frameworks: list[str],
    policy_topic: str = "Information Security & Compliance Policy",
) -> dict:
    """Generate a grounded Markdown policy draft using only approved and existing frameworks."""
    active_frameworks = list(
        dict.fromkeys([fw.strip() for fw in (approved_frameworks + existing_frameworks) if fw.strip()])
    )
    retrieved = retrieve_controls(
        frameworks=active_frameworks,
        query=f"{policy_topic} requirements controls for {profile.industry}",
        top_k=12,
    )
    crosswalk = get_crosswalk_summary(existing_frameworks, approved_frameworks)

    controls_block = "\n\n".join(
        f"[{item['metadata'].get('control_id', 'UNKNOWN')}] "
        f"({item['metadata'].get('framework', 'Unknown')})\n{item['text']}"
        for item in retrieved
    ) or "No matching control clauses found in the local standards store."

    covered_lines: list[str] = []
    for fw, items in crosswalk.get("covered", {}).items():
        for entry in items:
            covered_lines.append(
                f"- {fw}: {entry['target_control']} already covered by {entry['covered_by']} ({entry['note']})"
            )
    gap_lines: list[str] = []
    for fw, ids in crosswalk.get("delta_gaps", {}).items():
        if ids:
            gap_lines.append(f"- {fw}: {', '.join(ids)}")

    system_instruction = (
        "You are a senior cybersecurity compliance consultant drafting a practical, "
        "audit-ready Markdown policy. "
        f"Start the document with the exact H1 heading: '# {policy_topic}'. "
        "Use ONLY the provided retrieved control clauses and crosswalk summary. "
        "Cite exact control IDs inline (e.g., [GDPR-Art32], [PCI-3.5], [CRA-AnnexI-1]). "
        "Do NOT invent or hallucinate control IDs that are not in the retrieved controls. "
        "Explicitly include a section distinguishing Already Covered Controls (from existing "
        "frameworks) versus New Delta Gaps to Close. "
        "If company controls with status Implemented / Partial / Not in place are provided, "
        "reflect those real gaps in the policy actions. "
        "Do NOT reference any unapproved frameworks."
    )

    wizard_context_lines: list[str] = []
    if profile.legal_name:
        wizard_context_lines.append(f"- Legal Name: {profile.legal_name}")
    if profile.critical_assets:
        wizard_context_lines.append(f"- Critical Assets: {', '.join(profile.critical_assets)}")
    if profile.processes:
        wizard_context_lines.append(f"- Key Processes: {', '.join(profile.processes)}")
    if profile.vendors:
        wizard_context_lines.append(f"- Key Vendors: {', '.join(profile.vendors)}")
    if profile.controls:
        wizard_context_lines.append("- Current Controls Status:")
        for ctrl in profile.controls:
            name = ctrl.get("name") or ctrl.get("control") or "Unnamed Control"
            status = ctrl.get("status") or "Unknown"
            wizard_context_lines.append(f"  - {name}: {status}")
    wizard_context = ("\n" + "\n".join(wizard_context_lines)) if wizard_context_lines else ""

    user_input = (
        f"Policy Topic: {policy_topic}\n\n"
        f"Company Profile:\n"
        f"- Industry: {profile.industry}\n"
        f"- Country/Region: {profile.country_region}\n"
        f"- Employee Bucket: {profile.employee_bucket}\n"
        f"- Revenue Bucket: {profile.revenue_bucket or 'unknown'}"
        f"{wizard_context}\n\n"
        f"Existing Frameworks: {', '.join(existing_frameworks) or 'None'}\n"
        f"Approved Target Frameworks: {', '.join(approved_frameworks) or 'None'}\n\n"
        f"Crosswalk — Already Covered:\n"
        + ("\n".join(covered_lines) if covered_lines else "- None")
        + "\n\nCrosswalk — Delta Gaps:\n"
        + ("\n".join(gap_lines) if gap_lines else "- None")
        + "\n\nRetrieved Control Clauses:\n"
        + controls_block
    )

    client = get_gemini_client()
    interaction = client.interactions.create(
        model=settings.GEMINI_MODEL,
        input=user_input,
        system_instruction=system_instruction,
        generation_config={"thinking_level": "medium"},
    )
    markdown = (interaction.output_text or "").strip()
    expected_h1 = f"# {policy_topic}"
    if not markdown.startswith(expected_h1):
        lines = markdown.splitlines()
        if lines and lines[0].startswith("# "):
            lines[0] = expected_h1
            markdown = "\n".join(lines)
        else:
            markdown = f"{expected_h1}\n\n{markdown}" if markdown else expected_h1

    retrieved_ids = list(
        dict.fromkeys(
            item["metadata"].get("control_id", "")
            for item in retrieved
            if item["metadata"].get("control_id")
        )
    )
    cited_controls = [cid for cid in retrieved_ids if cid in markdown]

    return {
        "topic": policy_topic,
        "markdown": markdown,
        "cited_controls": cited_controls,
        "crosswalk_summary": crosswalk,
    }
