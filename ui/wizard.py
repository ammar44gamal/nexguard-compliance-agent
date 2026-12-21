"""Reusable 5-screen Company Profiling Wizard emitting the output.json envelope."""

import json
from pathlib import Path
from typing import Any, Callable, Optional

import streamlit as st

EMPLOYEE_BUCKETS = ["Unknown", "1–10", "11–50", "51–250", "251–1,000", "1,000+"]
INDUSTRY_OPTIONS = [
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
]
REGION_OPTIONS = ["EU / EEA", "Egypt", "United States", "United Kingdom", "MENA", "APAC", "Global"]
DATA_TYPE_OPTIONS = [
    "PII (Customer / Employee)",
    "Payment Card Data (PAN/PCI)",
    "Healthcare / PHI / Biometric",
    "Financial / Banking Records",
    "Minors Data",
    "Public / Non-Sensitive",
]
CERTIFICATION_OPTIONS = [
    "None",
    "Unknown",
    "ISO/IEC 27001",
    "SOC 2 Type II",
    "PCI DSS",
    "GDPR readiness",
    "HIPAA",
    "DORA",
    "NIS2",
]
HOSTING_OPTIONS = ["Unknown", "Public Cloud (AWS/Azure/GCP)", "Hybrid Cloud", "Private Cloud / On-Prem", "SaaS Multi-Tenant"]
NETWORK_BOUNDARY_OPTIONS = [
    "Public Internet / Web APIs",
    "Corporate Office / VPN",
    "Cloud VPC / Private Subnets",
    "OT / IoT segments",
    "Partner / Third-Party Links",
]
CONTROL_NAMES = [
    "Multi-Factor Authentication (MFA)",
    "Encryption at Rest & in Transit",
    "Vulnerability & Patch Management",
    "Centralized Logging & SIEM",
    "Incident Response Plan",
    "Backup & Disaster Recovery",
]
CONTROL_STATUSES = ["Unknown", "Implemented", "Partial", "Not in place"]


def save_output_to_assets(payload: dict[str, Any], path: Path = Path("assets/output.json")) -> Path:
    """Save the wizard output.json payload to disk with clean UTF-8 formatting."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def _init_wizard_state() -> None:
    defaults: dict[str, Any] = {
        "wizard_step": 1,
        "wiz_legal_name": "",
        "wiz_industry": "Unknown",
        "wiz_regions": [],
        "wiz_regions_unknown": False,
        "wiz_employee_bucket": "Unknown",
        "wiz_revenue_bucket": "",
        "wiz_data_types": [],
        "wiz_data_types_unknown": False,
        "wiz_cross_border": "Unknown",
        "wiz_certifications": ["Unknown"],
        "wiz_hosting": "Unknown",
        "wiz_net_boundaries": [],
        "wiz_net_unknown": False,
        "wiz_processes": "",
        "wiz_critical_assets": "",
        "wiz_vendors": "",
        "wiz_controls": {name: "Unknown" for name in CONTROL_NAMES},
        "wiz_documents": "",
        "wiz_tenant_boundary": "Single-tenant isolated",
        "wiz_ai_egress": "No external AI egress",
    }
    for key, val in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = val


def _field_envelope(value: Any, is_unknown: bool) -> dict[str, Any]:
    return {"value": None if is_unknown else value, "status": "unknown" if is_unknown else "provided"}


def build_wizard_payload() -> dict[str, Any]:
    """Assemble the output.json envelope payload from wizard session state."""
    gaps: list[dict[str, str]] = []

    def track(field: str, screen: int, is_unknown: bool, reason: str) -> None:
        if is_unknown:
            gaps.append({"field": field, "screen": f"Screen {screen}", "reason": reason})

    legal_unknown = not st.session_state.wiz_legal_name.strip()
    industry_unknown = st.session_state.wiz_industry == "Unknown"
    regions_unknown = st.session_state.wiz_regions_unknown or not st.session_state.wiz_regions
    emp_unknown = st.session_state.wiz_employee_bucket == "Unknown"
    rev_unknown = not st.session_state.wiz_revenue_bucket.strip()

    track("legalName", 1, legal_unknown, "Company legal name not provided.")
    track("industry", 1, industry_unknown, "Industry marked Unknown.")
    track("regions", 1, regions_unknown, "Operating regions not specified or marked Unknown.")
    track("employeeCount", 1, emp_unknown, "Employee count bucket marked Unknown.")

    data_unknown = st.session_state.wiz_data_types_unknown or not st.session_state.wiz_data_types
    cb_unknown = st.session_state.wiz_cross_border == "Unknown"
    certs_list = list(st.session_state.wiz_certifications)
    certs_unknown = not certs_list or (len(certs_list) == 1 and certs_list[0] == "Unknown")

    track("dataTypes", 2, data_unknown, "Processed data types not specified or marked Unknown.")
    track("crossBorderTransfers", 2, cb_unknown, "Cross-border transfer status marked Unknown.")
    track("certifications", 2, certs_unknown, "Existing certifications marked Unknown.")

    hosting_unknown = st.session_state.wiz_hosting == "Unknown"
    net_unknown = st.session_state.wiz_net_unknown or not st.session_state.wiz_net_boundaries
    processes = [p.strip() for p in st.session_state.wiz_processes.split(",") if p.strip()]

    track("hostingModel", 3, hosting_unknown, "Hosting model marked Unknown.")
    track("networkBoundaries", 3, net_unknown, "Network boundaries not specified or marked Unknown.")

    assets = [a.strip() for a in st.session_state.wiz_critical_assets.split(",") if a.strip()]
    vendors = [v.strip() for v in st.session_state.wiz_vendors.split(",") if v.strip()]
    controls = [
        {"name": name, "status": status}
        for name, status in st.session_state.wiz_controls.items()
    ]
    for ctrl in controls:
        if ctrl["status"] == "Unknown":
            gaps.append({
                "field": f"controls.{ctrl['name']}",
                "screen": "Screen 4",
                "reason": "Control implementation status marked Unknown.",
            })

    documents = [d.strip() for d in st.session_state.wiz_documents.split(",") if d.strip()]

    cb_val: Optional[bool] = None
    if st.session_state.wiz_cross_border == "Yes":
        cb_val = True
    elif st.session_state.wiz_cross_border == "No":
        cb_val = False

    return {
        "profile": {
            "legalName": _field_envelope(st.session_state.wiz_legal_name.strip(), legal_unknown),
            "industry": _field_envelope(st.session_state.wiz_industry, industry_unknown),
            "regions": _field_envelope(list(st.session_state.wiz_regions), regions_unknown),
            "employeeCount": _field_envelope(st.session_state.wiz_employee_bucket, emp_unknown),
            "revenueBucket": _field_envelope(st.session_state.wiz_revenue_bucket.strip(), rev_unknown),
            "dataTypes": _field_envelope(list(st.session_state.wiz_data_types), data_unknown),
            "crossBorderTransfers": _field_envelope(cb_val, cb_unknown),
            "certifications": _field_envelope(certs_list, certs_unknown),
            "hostingModel": _field_envelope(st.session_state.wiz_hosting, hosting_unknown),
            "networkBoundaries": _field_envelope(list(st.session_state.wiz_net_boundaries), net_unknown),
            "processes": _field_envelope(processes, not processes),
            "criticalAssets": _field_envelope(assets, not assets),
            "vendors": _field_envelope(vendors, not vendors),
            "controls": _field_envelope(controls, False),
        },
        "informationGaps": gaps,
        "documents": documents,
        "tenantBoundary": st.session_state.wiz_tenant_boundary,
        "aiEgress": st.session_state.wiz_ai_egress,
    }


def render_profiling_wizard(on_finalize: Callable[[dict[str, Any]], None]) -> None:
    """Render the 5-screen Company Profiling Wizard."""
    _init_wizard_state()
    step = st.session_state.wizard_step
    st.progress(step / 5, text=f"Profiling Wizard — Screen {step} of 5")

    if step == 1:
        st.subheader("Screen 1 — Company Identity & Scale")
        st.session_state.wiz_legal_name = st.text_input(
            "Legal Name",
            value=st.session_state.wiz_legal_name,
            placeholder="e.g., Acme Financial Technologies Ltd.",
        )
        st.session_state.wiz_industry = st.selectbox(
            "Industry",
            options=INDUSTRY_OPTIONS,
            index=INDUSTRY_OPTIONS.index(st.session_state.wiz_industry),
        )
        st.session_state.wiz_regions_unknown = st.checkbox(
            "Operating regions unknown",
            value=st.session_state.wiz_regions_unknown,
        )
        if not st.session_state.wiz_regions_unknown:
            st.session_state.wiz_regions = st.multiselect(
                "Operating / Data Subject Regions",
                options=REGION_OPTIONS,
                default=st.session_state.wiz_regions,
            )
        st.session_state.wiz_employee_bucket = st.selectbox(
            "Employee Count",
            options=EMPLOYEE_BUCKETS,
            index=EMPLOYEE_BUCKETS.index(st.session_state.wiz_employee_bucket),
        )
        st.session_state.wiz_revenue_bucket = st.text_input(
            "Annual Revenue Bucket (optional)",
            value=st.session_state.wiz_revenue_bucket,
            placeholder="e.g., $10M–$50M",
        )

    elif step == 2:
        st.subheader("Screen 2 — Data, Transfers & Certifications")
        st.session_state.wiz_data_types_unknown = st.checkbox(
            "Data types processed unknown",
            value=st.session_state.wiz_data_types_unknown,
        )
        if not st.session_state.wiz_data_types_unknown:
            st.session_state.wiz_data_types = st.multiselect(
                "Data Types Processed",
                options=DATA_TYPE_OPTIONS,
                default=st.session_state.wiz_data_types,
            )
        st.session_state.wiz_cross_border = st.radio(
            "Cross-border data transfers?",
            options=["Unknown", "Yes", "No"],
            index=["Unknown", "Yes", "No"].index(st.session_state.wiz_cross_border),
            horizontal=True,
        )
        st.session_state.wiz_certifications = st.multiselect(
            "Current Certifications / Active Compliance",
            options=CERTIFICATION_OPTIONS,
            default=st.session_state.wiz_certifications,
        )

    elif step == 3:
        st.subheader("Screen 3 — Architecture, Cloud & Network Boundaries")
        st.session_state.wiz_hosting = st.selectbox(
            "Primary Hosting Model",
            options=HOSTING_OPTIONS,
            index=HOSTING_OPTIONS.index(st.session_state.wiz_hosting),
        )
        st.session_state.wiz_net_unknown = st.checkbox(
            "Network boundaries unknown",
            value=st.session_state.wiz_net_unknown,
        )
        if not st.session_state.wiz_net_unknown:
            st.session_state.wiz_net_boundaries = st.multiselect(
                "Network Boundaries",
                options=NETWORK_BOUNDARY_OPTIONS,
                default=st.session_state.wiz_net_boundaries,
            )
        st.session_state.wiz_processes = st.text_input(
            "Core Business / Engineering Processes (comma-separated)",
            value=st.session_state.wiz_processes,
            placeholder="e.g., Payment Processing, Customer Onboarding, CI/CD",
        )

    elif step == 4:
        st.subheader("Screen 4 — Critical Assets, Vendors & Controls")
        st.session_state.wiz_critical_assets = st.text_input(
            "Critical Assets (comma-separated)",
            value=st.session_state.wiz_critical_assets,
            placeholder="e.g., Core API, Customer DB, HSM Cluster",
        )
        st.session_state.wiz_vendors = st.text_input(
            "Key Vendors / Sub-processors (comma-separated)",
            value=st.session_state.wiz_vendors,
            placeholder="e.g., AWS, Stripe, Datadog",
        )
        st.markdown("**Current Security Controls Status**")
        for name in CONTROL_NAMES:
            current = st.session_state.wiz_controls.get(name, "Unknown")
            st.session_state.wiz_controls[name] = st.selectbox(
                name,
                options=CONTROL_STATUSES,
                index=CONTROL_STATUSES.index(current),
                key=f"wiz_ctrl_{name}",
            )

    elif step == 5:
        st.subheader("Screen 5 — Review, Boundaries & Finalize")
        st.session_state.wiz_documents = st.text_input(
            "Supporting Documents Referenced (comma-separated, optional)",
            value=st.session_state.wiz_documents,
        )
        st.session_state.wiz_tenant_boundary = st.selectbox(
            "Tenant Boundary",
            options=["Single-tenant isolated", "Multi-tenant logical isolation", "Unknown"],
            index=["Single-tenant isolated", "Multi-tenant logical isolation", "Unknown"].index(
                st.session_state.wiz_tenant_boundary
            ),
        )
        st.session_state.wiz_ai_egress = st.selectbox(
            "AI Egress Policy",
            options=["No external AI egress", "Approved APIs only", "Open", "Unknown"],
            index=["No external AI egress", "Approved APIs only", "Open", "Unknown"].index(
                st.session_state.wiz_ai_egress
            ),
        )

        payload = build_wizard_payload()
        gaps = payload["informationGaps"]
        if gaps:
            st.warning(f"{len(gaps)} field(s) marked Unknown will be recorded as information gaps.")
            for g in gaps:
                st.caption(f"- **{g['field']}** ({g['screen']}): {g['reason']}")
        else:
            st.success("All core profiling fields are populated.")

        with st.expander("Preview output.json Envelope"):
            st.json(payload)

        if st.button("Finalize Profile & Run Recommendations", type="primary"):
            saved_path = save_output_to_assets(payload)
            st.caption(f"Saved profile envelope to `{saved_path}`")
            on_finalize(payload)

    col_prev, _, col_next = st.columns([1, 3, 1])
    with col_prev:
        if step > 1 and st.button("← Back"):
            st.session_state.wizard_step = step - 1
            st.rerun()
    with col_next:
        if step < 5 and st.button("Next →"):
            st.session_state.wizard_step = step + 1
            st.rerun()
