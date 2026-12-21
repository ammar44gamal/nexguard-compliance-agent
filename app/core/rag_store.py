"""ChromaDB vector store with metadata filtering and crosswalk lookup."""

import json
from pathlib import Path
import re
from typing import Optional

import chromadb
from chromadb.utils import embedding_functions

from app.config import get_gemini_client, settings

COLLECTION_NAME = "nexguard_standards"
GEMINI_EMBED_MODEL = "gemini-embedding-001"
_HEADING_RE = re.compile(r"^##\s+([^\s:]+)\s*:?\s*(.*)$", re.MULTILINE)


class _GeminiOrDefaultEF:
    """Embedding helper using Gemini embeddings with local Chroma fallback."""

    def __init__(self) -> None:
        self._default_ef = embedding_functions.DefaultEmbeddingFunction()
        self._use_gemini = bool(settings.GEMINI_API_KEY)

    def embed(self, texts: list[str]) -> tuple[list[list[float]], str]:
        if self._use_gemini:
            try:
                client = get_gemini_client()
                response = client.models.embed_content(
                    model=GEMINI_EMBED_MODEL,
                    contents=texts,
                )
                vectors = [list(emb.values) for emb in response.embeddings]
                if len(vectors) == len(texts):
                    return vectors, "gemini"
            except Exception as exc:
                print(f"[rag_store] Gemini embedding fallback to local default: {exc}")
                self._use_gemini = False
        return [list(v) for v in self._default_ef(texts)], "default"


_embedder = _GeminiOrDefaultEF()


def _get_client() -> chromadb.PersistentClient:
    Path(settings.CHROMA_PERSIST_DIR).mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)


def _get_collection(client: chromadb.PersistentClient, backend: Optional[str] = None):
    name = COLLECTION_NAME if not backend or backend == "default" else f"{COLLECTION_NAME}_{backend}"
    return client.get_or_create_collection(name=name)


def _parse_standard_markdown(path: Path) -> list[dict]:
    """Parse a standard markdown file into control chunks keyed by heading."""
    raw = path.read_text(encoding="utf-8").strip()
    if not raw:
        return []

    lines = raw.splitlines()
    framework = lines[0].lstrip("#").strip() if lines and lines[0].startswith("#") else path.stem
    matches = list(_HEADING_RE.finditer(raw))
    chunks: list[dict] = []

    if not matches:
        chunks.append(
            {
                "id": f"{path.stem}::full",
                "text": raw,
                "metadata": {
                    "framework": framework,
                    "control_id": path.stem.upper(),
                    "source_file": path.name,
                },
            }
        )
        return chunks

    for idx, match in enumerate(matches):
        control_id = match.group(1).strip()
        title = match.group(2).strip()
        start = match.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(raw)
        body = raw[start:end].strip()
        text = f"{framework} | {control_id}: {title}\n{body}".strip()
        chunks.append(
            {
                "id": f"{path.stem}::{control_id}",
                "text": text,
                "metadata": {
                    "framework": framework,
                    "control_id": control_id,
                    "source_file": path.name,
                },
            }
        )

    return chunks


def _active_backend(client: chromadb.PersistentClient) -> Optional[str]:
    existing = {c.name for c in client.list_collections()}
    if f"{COLLECTION_NAME}_gemini" in existing:
        return "gemini"
    if COLLECTION_NAME in existing:
        return "default"
    return None


def index_standards(force_reindex: bool = False) -> int:
    """Index all `data/standards/*.md` files into ChromaDB and return chunk count."""
    client = _get_client()
    standards_dir = Path(settings.STANDARDS_DIR)
    md_files = sorted(standards_dir.glob("*.md"))

    chunks: list[dict] = []
    for md_file in md_files:
        chunks.extend(_parse_standard_markdown(md_file))

    if not chunks:
        return 0

    existing_backend = _active_backend(client)
    if existing_backend and not force_reindex:
        col = _get_collection(client, existing_backend)
        if col.count() > 0:
            return col.count()

    texts = [c["text"] for c in chunks]
    embeddings, backend = _embedder.embed(texts)
    target_name = COLLECTION_NAME if backend == "default" else f"{COLLECTION_NAME}_{backend}"

    if force_reindex:
        for col_info in client.list_collections():
            if col_info.name in (COLLECTION_NAME, f"{COLLECTION_NAME}_gemini"):
                client.delete_collection(name=col_info.name)

    col = client.get_or_create_collection(name=target_name)
    col.upsert(
        ids=[c["id"] for c in chunks],
        documents=texts,
        metadatas=[c["metadata"] for c in chunks],
        embeddings=embeddings,
    )
    return len(chunks)


def retrieve_controls(
    frameworks: list[str],
    query: str,
    top_k: int = 8,
) -> list[dict]:
    """Retrieve top-k control chunks filtered strictly to the given frameworks."""
    if not frameworks or not query.strip():
        return []

    client = _get_client()
    backend = _active_backend(client)
    if backend is None:
        index_standards(force_reindex=False)
        backend = _active_backend(client)
        if backend is None:
            return []

    col = _get_collection(client, backend)
    if col.count() == 0:
        return []

    # Match query embedding dimension to the indexed collection backend
    if backend == "gemini":
        query_embeddings, used = _embedder.embed([query])
        if used != "gemini":
            return []
    else:
        default_ef = embedding_functions.DefaultEmbeddingFunction()
        query_embeddings = [list(v) for v in default_ef([query])]

    where_filter = (
        {"framework": frameworks[0]}
        if len(frameworks) == 1
        else {"framework": {"$in": frameworks}}
    )
    results = col.query(
        query_embeddings=query_embeddings,
        n_results=min(top_k, col.count()),
        where=where_filter,
        include=["documents", "metadatas", "distances"],
    )

    docs = (results.get("documents") or [[]])[0]
    metas = (results.get("metadatas") or [[]])[0]
    dists = (results.get("distances") or [[]])[0]

    return [
        {"text": doc, "metadata": meta, "distance": float(dist)}
        for doc, meta, dist in zip(docs, metas, dists)
    ]


def get_crosswalk_summary(
    existing_frameworks: list[str],
    target_frameworks: list[str],
) -> dict:
    """Return already-covered controls vs. delta gap controls from ISO 27001 crosswalk."""
    crosswalk_path = Path(settings.CROSSWALKS_DIR) / "iso27001_crosswalk.json"
    if not crosswalk_path.is_file():
        return {"base_framework": None, "covered": {}, "delta_gaps": {}}

    data = json.loads(crosswalk_path.read_text(encoding="utf-8"))
    base_fw = data.get("base_framework", "ISO 27001")
    existing_lower = {fw.strip().lower() for fw in existing_frameworks}
    has_base = base_fw.lower() in existing_lower

    mappings = data.get("mappings", {})
    covered: dict[str, list[dict]] = {}
    delta_gaps: dict[str, list[str]] = {}

    for target in target_frameworks:
        entry = mappings.get(target)
        if not entry:
            continue
        if has_base:
            covered[target] = entry.get("covered", [])
            delta_gaps[target] = entry.get("delta_gaps", [])
        else:
            covered[target] = []
            all_targets = [c["target_control"] for c in entry.get("covered", [])]
            delta_gaps[target] = list(dict.fromkeys(all_targets + entry.get("delta_gaps", [])))

    return {
        "base_framework": base_fw,
        "base_active": has_base,
        "covered": covered,
        "delta_gaps": delta_gaps,
    }
