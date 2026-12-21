# NexGuard Compliance Consultant Agent

Standalone, modular Python microservice for automated compliance scoping, framework recommendation, and unified policy generation.

## Architecture (3-Stage Workflow)

1. **Stage 1 — Ingestion & Scoping (`pdf_validator.py`, `extractor.py`)**: Validates uploaded PDFs for relevance and auto-answers the 28 scoping questions against target frameworks.
2. **Stage 2 — Deterministic Rules & Delta (`rules_engine.py`)**: Evaluates scoping answers using deterministic rules (`data/rules.json`) and control crosswalks (`data/crosswalks/`) to recommend frameworks and compute compliance deltas.
3. **Stage 3 — Policy Generation & Grounded Q&A (`rag_store.py`, `policy_gen.py`, `chat.py`)**: Generates unified policy drafts and compliance reports grounded in official standards (`data/standards/`), with follow-up Q&A.
