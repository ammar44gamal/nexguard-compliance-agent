"""Streamlit UI for the 3-stage NexGuard Compliance Consultant Agent workflow."""

import os
from typing import Any, Optional

import requests
import streamlit as st

from ui.wizard import render_profiling_wizard

DEFAULT_API_BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000")
COMMON_FRAMEWORKS = [
    "ISO 27001",
    "SOC 2",
    "GDPR",
    "PCI DSS v4.0",
    "DORA",
    "HIPAA",
    "EU CRA",
    "NIS2",
]


def _init_state() -> None:
    defaults: dict[str, Any] = {
        "session_id": None,
        "validation": None,
        "profile": None,
        "answers": [],
        "pending_questions": [],
        "recommendations": [],
        "information_gaps": [],
        "policy_draft": None,
        "chat_history": [],
    }
    for key, value in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = value


def _api_request(
    method: str,
    url: str,
    timeout: int = 120,
    **kwargs: Any,
) -> Optional[dict[str, Any]]:
    try:
        response = requests.request(method, url, timeout=timeout, **kwargs)
    except requests.exceptions.ConnectionError:
        st.error(
            f"Could not connect to the FastAPI backend at `{url}`. "
            "Make sure the server is running (`uvicorn app.main:app --reload`)."
        )
        return None
    except requests.exceptions.Timeout:
        st.error(f"Request to `{url}` timed out. Please try again.")
        return None
    except requests.exceptions.RequestException as exc:
        st.error(f"Network error calling backend: {exc}")
        return None

    if not response.ok:
        try:
            detail = response.json().get("detail", response.text)
        except ValueError:
            detail = response.text
        st.error(f"Backend returned {response.status_code}: {detail}")
        return None

    return response.json()


def _priority_badge(priority: str) -> str:
    return "🔴 Mandatory" if priority == "mandatory" else "🟡 Recommended"


def _render_sidebar(api_base_url: str) -> str:
    st.sidebar.title("NexGuard Agent")
    api_url = st.sidebar.text_input("API Base URL", value=api_base_url).rstrip("/")

    if st.sidebar.button("Check Backend Health", use_container_width=True):
        res = _api_request("GET", f"{api_url}/health", timeout=5)
        if res and res.get("status") == "ok":
            st.sidebar.success("Backend is online")

    st.sidebar.divider()
    st.sidebar.subheader("Workflow Status")
    has_session = bool(st.session_state.session_id)
    has_extract = bool(st.session_state.profile)
    has_recs = bool(st.session_state.recommendations)
    has_approved = any(r.get("status") == "approved" for r in st.session_state.recommendations)
    has_policy = bool(st.session_state.policy_draft)

    st.sidebar.write(f"{'✅' if has_session else '⬜'} Stage 1: PDF Validated")
    st.sidebar.write(f"{'✅' if has_extract else '⬜'} Stage 1: Extracted")
    st.sidebar.write(f"{'✅' if has_recs else '⬜'} Stage 2: Rules Evaluated")
    st.sidebar.write(f"{'✅' if has_approved else '⬜'} Stage 2: Frameworks Approved")
    st.sidebar.write(f"{'✅' if has_policy else '⬜'} Stage 3: Policy Generated")

    if st.session_state.session_id:
        st.sidebar.caption(f"Session ID: `{st.session_state.session_id}`")

    if st.sidebar.button("Reset Session", use_container_width=True):
        for key in (
            "session_id",
            "validation",
            "profile",
            "answers",
            "pending_questions",
            "recommendations",
            "information_gaps",
            "policy_draft",
            "chat_history",
        ):
            st.session_state[key] = None if key in ("session_id", "validation", "profile", "policy_draft") else []
        st.rerun()

    return api_url


def _render_stage_1(api_url: str) -> None:
    st.header("Stage 1 — Intake & Extraction")
    intake_mode = st.radio(
        "Intake Method",
        options=["Structured Form (5-Step Wizard)", "Upload Requirements PDF"],
        horizontal=True,
        key="intake_mode",
    )

    if intake_mode == "Structured Form (5-Step Wizard)":
        def _finalize_wizard(payload: dict[str, Any]) -> None:
            with st.spinner("Mapping profile and running scoping rules..."):
                res = _api_request(
                    "POST",
                    f"{api_url}/sessions/from-profile",
                    timeout=60,
                    json=payload,
                )
            if res:
                st.session_state.session_id = res.get("session_id")
                st.session_state.validation = None
                st.session_state.profile = res.get("company_profile")
                st.session_state.answers = res.get("answers", [])
                st.session_state.pending_questions = res.get("pending_questions", [])
                st.session_state.recommendations = res.get("recommendations", [])
                st.session_state.information_gaps = res.get("information_gaps", [])
                st.session_state.policy_draft = None
                st.session_state.chat_history = []
                st.success(
                    "Profile finalized and scoping rules evaluated! "
                    "Switch to **Stage 2 — Scoping & Approval Gate** to review recommendations and approve frameworks."
                )

        render_profiling_wizard(on_finalize=_finalize_wizard)
        return

    st.write("Upload a technical, architecture, or requirements PDF and declare any existing frameworks.")

    uploaded_file = st.file_uploader("Requirements / Architecture PDF", type=["pdf"])
    selected_fws = st.multiselect("Existing Frameworks", options=COMMON_FRAMEWORKS, default=[])
    extra_fws_text = st.text_input("Additional Existing Frameworks (comma-separated)", value="")

    all_existing = list(
        dict.fromkeys(
            selected_fws + [fw.strip() for fw in extra_fws_text.split(",") if fw.strip()]
        )
    )

    if st.button("Validate & Extract", type="primary", disabled=uploaded_file is None):
        st.session_state.validation = None
        st.session_state.session_id = None
        st.session_state.profile = None
        st.session_state.answers = []
        st.session_state.pending_questions = []
        st.session_state.recommendations = []
        st.session_state.policy_draft = None
        st.session_state.chat_history = []

        with st.spinner("Validating PDF with gatekeeper..."):
            val_res = _api_request(
                "POST",
                f"{api_url}/sessions/validate-pdf",
                timeout=90,
                files={"file": (uploaded_file.name, uploaded_file.getvalue(), "application/pdf")},
                data={"existing_frameworks": ", ".join(all_existing)},
            )

        if val_res:
            validation = val_res.get("validation", {})
            st.session_state.validation = validation
            st.session_state.session_id = val_res.get("session_id")

            if validation.get("is_valid_file") and validation.get("is_relevant") and st.session_state.session_id:
                with st.spinner("Extracting company profile and answering 28 scoping questions..."):
                    ext_res = _api_request(
                        "POST",
                        f"{api_url}/sessions/{st.session_state.session_id}/extract",
                        timeout=90,
                    )
                if ext_res:
                    st.session_state.profile = ext_res.get("company_profile")
                    st.session_state.answers = ext_res.get("answers", [])
                    st.session_state.pending_questions = ext_res.get("pending_questions", [])
                    st.success("PDF validated and scoping extraction complete!")

    validation = st.session_state.validation
    if validation:
        st.subheader("PDF Validation Result")
        if validation.get("is_valid_file") and validation.get("is_relevant"):
            st.success(
                f"Accepted — **{validation.get('document_type', 'unknown')}** "
                f"({validation.get('page_count', 0)} pages, {validation.get('char_count', 0)} chars)"
            )
            st.caption(validation.get("reason", ""))
        else:
            st.error(f"Rejected ({validation.get('document_type', 'invalid')}): {validation.get('reason', '')}")

    profile = st.session_state.profile
    if profile:
        st.subheader("Extracted Company Profile")
        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Industry", profile.get("industry") or "unknown")
        c2.metric("Region", profile.get("country_region") or "unknown")
        c3.metric("Employees", profile.get("employee_bucket") or "unknown")
        c4.metric("Revenue", profile.get("revenue_bucket") or "unknown")

    answers = st.session_state.answers
    if answers:
        answered = [a for a in answers if a.get("answer") is not None]
        st.subheader(f"Auto-Answered Questions ({len(answered)} / {len(answers)})")
        rows = [
            {
                "ID": a["question_id"],
                "Key": a["key"],
                "Answer": "Yes" if a["answer"] is True else ("No" if a["answer"] is False else "—"),
                "Source": a["source"],
                "Confidence": round(float(a.get("confidence", 0.0)), 2),
                "Evidence Quote": a.get("evidence_quote") or "",
            }
            for a in answers
        ]
        st.dataframe(rows, use_container_width=True, hide_index=True)


def _render_stage_2(api_url: str) -> None:
    st.header("Stage 2 — Scoping & Approval Gate")
    session_id = st.session_state.session_id
    if not session_id or not st.session_state.profile:
        st.info("Complete Stage 1 (Validate & Extract) first.")
        return

    pending = st.session_state.pending_questions
    info_gaps = st.session_state.information_gaps
    existing_answers_map = {
        a["question_id"]: a["answer"] for a in st.session_state.answers if a.get("answer") is not None
    }

    if info_gaps:
        with st.expander(f"Information Gaps from Profiling Wizard ({len(info_gaps)})", expanded=True):
            for gap in info_gaps:
                st.markdown(
                    f"- **{gap.get('field', 'unknown')}** ({gap.get('screen', '')}): "
                    f"{gap.get('reason', 'Marked Unknown')}"
                )

    st.subheader(f"Pending Scoping Questions ({len(pending)})")
    consultant_choices: dict[str, Optional[bool]] = {}

    if not pending:
        st.success("All scoping questions have been answered automatically.")
    else:
        for q in pending:
            dep = q.get("depends_on")
            if dep:
                dep_id = dep.get("question_id")
                req_val = dep.get("value")
                dep_val = consultant_choices.get(dep_id, existing_answers_map.get(dep_id))
                if dep_val is not None and dep_val != req_val:
                    continue

            choice = st.radio(
                f"**{q['id']}** ({q['category']}) — {q['text']}",
                options=["Skip", "Yes", "No"],
                horizontal=True,
                key=f"pending_{q['id']}",
            )
            consultant_choices[q["id"]] = True if choice == "Yes" else (False if choice == "No" else None)

    if st.button("Run Scoping Rules", type="primary"):
        payload_answers = [
            {
                "question_id": q["id"],
                "key": q["key"],
                "answer": consultant_choices[q["id"]],
            }
            for q in pending
            if consultant_choices.get(q["id"]) is not None
        ]
        with st.spinner("Evaluating deterministic framework rules..."):
            res = _api_request(
                "POST",
                f"{api_url}/sessions/{session_id}/scope",
                json={"answers": payload_answers},
            )
        if res:
            st.session_state.recommendations = res.get("recommendations", [])
            st.success("Scoping rules evaluated.")

    recommendations = st.session_state.recommendations
    if not recommendations:
        return

    existing = [r for r in recommendations if r.get("status") == "existing"]
    non_existing = [r for r in recommendations if r.get("status") != "existing"]

    st.divider()
    st.subheader("Existing Frameworks")
    if existing:
        for r in existing:
            st.markdown(f"- **{r['name']}** (`{r['category']}`) — {_priority_badge(r['priority'])}")
    else:
        st.caption("No existing frameworks declared.")

    st.subheader("Suggested Frameworks — Approval Gate")
    if not non_existing:
        st.info("No additional frameworks triggered by the current scoping answers.")
        return

    approved_names: list[str] = []
    rejected_names: list[str] = []
    for r in non_existing:
        status = r.get("status", "suggested")
        default_idx = 0 if status in ("suggested", "approved") else 1
        col_info, col_action = st.columns([4, 1.5])
        with col_info:
            triggers = ", ".join(f"`{t}`" for t in r.get("triggered_by", [])) or "—"
            st.markdown(
                f"**{r['name']}** · {_priority_badge(r['priority'])} · `{r['category']}` · status: `{status}`  \n"
                f"{r.get('reason', '')}  \n"
                f"Triggered by: {triggers}"
            )
        with col_action:
            decision = st.radio(
                f"Decision for {r['name']}",
                options=["Approve", "Reject"],
                index=default_idx,
                horizontal=True,
                label_visibility="collapsed",
                key=f"decision_{r['name']}",
            )
            if decision == "Approve":
                approved_names.append(r["name"])
            else:
                rejected_names.append(r["name"])

    if st.button("Confirm Decisions", type="primary"):
        with st.spinner("Saving consultant approval decisions..."):
            res = _api_request(
                "POST",
                f"{api_url}/sessions/{session_id}/approve",
                json={"approved_names": approved_names, "rejected_names": rejected_names},
            )
        if res:
            st.session_state.recommendations = res.get("recommendations", [])
            st.success("Decisions saved! Proceed to Stage 3.")


def _render_stage_3(api_url: str) -> None:
    st.header("Stage 3 — Policy Draft & Consultant Chat")
    session_id = st.session_state.session_id
    if not session_id:
        st.info("Complete Stages 1 and 2 first.")
        return

    approved = [r["name"] for r in st.session_state.recommendations if r.get("status") == "approved"]
    existing = [r["name"] for r in st.session_state.recommendations if r.get("status") == "existing"]
    st.caption(
        f"Active frameworks — Existing: {', '.join(existing) or 'None'} | "
        f"Approved: {', '.join(approved) or 'None'}"
    )

    policy_topic = st.text_input(
        "Policy Topic",
        value="Information Security & Compliance Policy",
    )

    if st.button("Generate Policy Draft", type="primary"):
        with st.spinner("Generating grounded policy draft from approved controls..."):
            res = _api_request(
                "POST",
                f"{api_url}/sessions/{session_id}/policy",
                timeout=90,
                json={"policy_topic": policy_topic},
            )
        if res:
            st.session_state.policy_draft = res

    draft = st.session_state.policy_draft
    if draft:
        cited = draft.get("cited_controls", [])
        if cited:
            st.write("**Cited Controls:** " + ", ".join(f"`{c}`" for c in cited))

        crosswalk = draft.get("crosswalk_summary", {})
        if crosswalk:
            with st.expander("Crosswalk Summary (Covered vs. Delta Gaps)", expanded=True):
                c_cov, c_gap = st.columns(2)
                with c_cov:
                    st.markdown("**Already Covered**")
                    covered = crosswalk.get("covered", {})
                    if covered:
                        for fw, items in covered.items():
                            for item in items:
                                st.markdown(
                                    f"- **{fw}** `{item['target_control']}` ← `{item['covered_by']}`"
                                )
                    else:
                        st.caption("None")
                with c_gap:
                    st.markdown("**Delta Gaps**")
                    gaps = crosswalk.get("delta_gaps", {})
                    if gaps:
                        for fw, ids in gaps.items():
                            if ids:
                                st.markdown(f"- **{fw}**: " + ", ".join(f"`{i}`" for i in ids))
                    else:
                        st.caption("None")

        markdown_text = draft.get("markdown", "")
        st.download_button(
            label="Download Policy (.md)",
            data=markdown_text,
            file_name=f"{draft.get('topic', 'policy').lower().replace(' ', '_')}.md",
            mime="text/markdown",
        )
        st.markdown(markdown_text)

    st.divider()
    st.subheader("Consultant Q&A Chat")
    for msg in st.session_state.chat_history:
        with st.chat_message(msg["role"]):
            st.markdown(msg["content"])

    prompt = st.chat_input("Ask a follow-up question about your scoping or controls...")
    if prompt:
        st.session_state.chat_history.append({"role": "user", "content": prompt})
        with st.chat_message("user"):
            st.markdown(prompt)
        with st.chat_message("assistant"):
            with st.spinner("Thinking..."):
                res = _api_request(
                    "POST",
                    f"{api_url}/sessions/{session_id}/chat",
                    timeout=90,
                    json={"message": prompt},
                )
            reply = res.get("reply", "") if res else "Unable to get a response from the backend."
            st.markdown(reply)
        st.session_state.chat_history.append({"role": "assistant", "content": reply})


def main() -> None:
    st.set_page_config(page_title="NexGuard Compliance Consultant Agent", layout="wide")
    _init_state()
    api_url = _render_sidebar(DEFAULT_API_BASE_URL)

    st.title("NexGuard Compliance Consultant Agent")
    tab1, tab2, tab3 = st.tabs(
        [
            "Stage 1 — Intake & Extraction",
            "Stage 2 — Scoping & Approval Gate",
            "Stage 3 — Policy Draft & Chat",
        ]
    )
    with tab1:
        _render_stage_1(api_url)
    with tab2:
        _render_stage_2(api_url)
    with tab3:
        _render_stage_3(api_url)


if __name__ == "__main__":
    main()
