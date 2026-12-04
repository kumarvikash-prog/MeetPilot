import logging
import math
import os
from typing import Any

from dotenv import load_dotenv
from langchain_google_genai import GoogleGenerativeAIEmbeddings

from app.chunking import chunk_transcript
from app.error_logging import format_safe_error_meta
from app.schemas import EmbeddedChunk, EmbedQueryResponse, EmbedResponse

load_dotenv()

logger = logging.getLogger("meetpilot.ai.embeddings")

_DOCUMENT_TASK_TYPE = "RETRIEVAL_DOCUMENT"
_QUERY_TASK_TYPE = "RETRIEVAL_QUERY"


class EmbeddingError(Exception):
    """Raised when chunking or Gemini embedding fails."""


def _embedding_config() -> tuple[str, int]:
    model = os.environ.get("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")
    dimensions = int(os.environ.get("EMBEDDING_DIMENSIONS", "1536"))
    if dimensions <= 0:
        raise EmbeddingError("EMBEDDING_DIMENSIONS must be positive.")
    return model, dimensions


def _make_embeddings_client(
    model: str,
    dimensions: int,
    *,
    task_type: str = _DOCUMENT_TASK_TYPE,
) -> GoogleGenerativeAIEmbeddings:
    return GoogleGenerativeAIEmbeddings(
        model=model,
        task_type=task_type,
        output_dimensionality=dimensions,
    )


def _validate_vector(vec: Any, dimensions: int) -> list[float]:
    """Ensure an embedding vector has exact dimensionality and finite numeric values."""
    if not isinstance(vec, list) or len(vec) != dimensions:
        raise EmbeddingError(
            f"Expected {dimensions}-dimensional vector, got "
            f"{len(vec) if isinstance(vec, list) else type(vec).__name__}."
        )
    if not all(isinstance(v, (int, float)) and math.isfinite(float(v)) for v in vec):
        raise EmbeddingError("Embedding vector contains non-numeric or non-finite values.")
    return [float(v) for v in vec]


def embed_transcript(
    transcript: str,
    *,
    embeddings_client: Any = None,
) -> EmbedResponse:
    """Chunk transcript cleanly and embed each chunk at configured dimensions (D16, D39)."""
    model, dimensions = _embedding_config()
    chunks = chunk_transcript(transcript)
    if not chunks:
        raise EmbeddingError("Transcript produced no indexable chunks.")

    client = (
        embeddings_client
        if embeddings_client is not None
        else _make_embeddings_client(model, dimensions, task_type=_DOCUMENT_TASK_TYPE)
    )

    try:
        vectors = client.embed_documents(
            chunks,
            task_type=_DOCUMENT_TASK_TYPE,
            output_dimensionality=dimensions,
        )
    except Exception as exc:
        logger.warning(
            "embed provider_failed model=%s chunks=%d dimensions=%d %s",
            model,
            len(chunks),
            dimensions,
            format_safe_error_meta(exc),
        )
        raise EmbeddingError("Failed to generate document embeddings.") from exc

    if not isinstance(vectors, list) or len(vectors) != len(chunks):
        raise EmbeddingError("Embedding provider returned mismatched vector count.")

    embedded_chunks = [
        EmbeddedChunk(
            chunk_index=idx,
            content=content,
            embedding=_validate_vector(vec, dimensions),
        )
        for idx, (content, vec) in enumerate(zip(chunks, vectors, strict=True))
    ]

    return EmbedResponse(chunks=embedded_chunks, model=model, dimensions=dimensions)


def embed_query(
    question: str,
    *,
    embeddings_client: Any = None,
) -> EmbedQueryResponse:
    """Embed a single user question using RETRIEVAL_QUERY at configured dimensions (D16, D39)."""
    cleaned = question.strip()
    if not cleaned:
        raise EmbeddingError("Question must not be empty.")

    model, dimensions = _embedding_config()
    client = (
        embeddings_client
        if embeddings_client is not None
        else _make_embeddings_client(model, dimensions, task_type=_QUERY_TASK_TYPE)
    )

    try:
        vec = client.embed_query(
            cleaned,
            task_type=_QUERY_TASK_TYPE,
            output_dimensionality=dimensions,
        )
    except Exception as exc:
        logger.warning(
            "embed_query provider_failed model=%s dimensions=%d %s",
            model,
            dimensions,
            format_safe_error_meta(exc),
        )
        raise EmbeddingError("Failed to generate query embedding.") from exc

    return EmbedQueryResponse(
        embedding=_validate_vector(vec, dimensions),
        model=model,
        dimensions=dimensions,
    )
