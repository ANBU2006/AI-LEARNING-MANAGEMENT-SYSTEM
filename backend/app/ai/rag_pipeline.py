import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import threading

import faiss
import numpy as np
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader
from sentence_transformers import SentenceTransformer

from app.core.config import settings
from app.ai.gemini_client import GeminiConfigurationError, gemini_client


class RAGPipeline:
    """
    Retrieval-Augmented Generation (RAG) pipeline:
    1. Extract text from uploaded PDFs via PyPDF.
    2. Split text into overlapping chunks via LangChain RecursiveCharacterTextSplitter.
    3. Generate L2-normalized embeddings via SentenceTransformers.
    4. Persist and query per-course vector indexes using FAISS (cosine similarity via IndexFlatIP).
    5. Generate grounded answers with citations via Google Gemini API.
    """

    def __init__(self) -> None:
        self._embedder: Optional[SentenceTransformer] = None
        self._lock = threading.Lock()

    def _get_embedder(self) -> SentenceTransformer:
        if self._embedder is None:
            with self._lock:
                if self._embedder is None:
                    self._embedder = SentenceTransformer(settings.EMBEDDING_MODEL)
        return self._embedder

    def _index_paths(self, course_id: int) -> Tuple[Path, Path]:
        base = settings.vector_store_path
        return (
            base / f"course_{course_id}.faiss",
            base / f"course_{course_id}_meta.json",
        )

    def _load_store(self, course_id: int) -> Tuple[Optional[faiss.Index], List[Dict[str, Any]]]:
        index_path, meta_path = self._index_paths(course_id)
        if not index_path.exists() or not meta_path.exists():
            return None, []
        index = faiss.read_index(str(index_path))
        with meta_path.open("r", encoding="utf-8") as f:
            metadata = json.load(f)
        return index, metadata

    def _save_store(self, course_id: int, index: faiss.Index, metadata: List[Dict[str, Any]]) -> None:
        index_path, meta_path = self._index_paths(course_id)
        faiss.write_index(index, str(index_path))
        with meta_path.open("w", encoding="utf-8") as f:
            json.dump(metadata, f, ensure_ascii=False, indent=2)

    def extract_pdf_pages(self, file_path: Path) -> List[Dict[str, Any]]:
        """Extract non-empty text per page from a PDF file."""
        reader = PdfReader(str(file_path))
        pages: List[Dict[str, Any]] = []
        for idx, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if text:
                pages.append({"page": idx, "text": text})
        return pages

    def ingest_pdf(
        self,
        course_id: int,
        document_id: int,
        file_name: str,
        file_path: Path,
    ) -> int:
        """
        Extract, chunk, embed, and add a PDF document into the course's FAISS index.
        Returns the total number of chunks created.
        """
        pages = self.extract_pdf_pages(file_path)
        if not pages:
            raise ValueError("No readable text could be extracted from the uploaded PDF.")

        splitter = RecursiveCharacterTextSplitter(
            chunk_size=settings.CHUNK_SIZE,
            chunk_overlap=settings.CHUNK_OVERLAP,
            separators=["\n\n", "\n", ". ", " ", ""],
        )

        new_chunks: List[Dict[str, Any]] = []
        for page_data in pages:
            split_texts = splitter.split_text(page_data["text"])
            for chunk_idx, chunk_text in enumerate(split_texts):
                cleaned = chunk_text.strip()
                if cleaned:
                    new_chunks.append(
                        {
                            "document_id": document_id,
                            "file_name": file_name,
                            "page": page_data["page"],
                            "chunk_index": chunk_idx,
                            "text": cleaned,
                        }
                    )

        if not new_chunks:
            raise ValueError("Document produced zero valid text chunks.")

        embedder = self._get_embedder()
        texts = [c["text"] for c in new_chunks]
        vectors = embedder.encode(texts, normalize_embeddings=True, convert_to_numpy=True)
        vectors = np.asarray(vectors, dtype="float32")
        dim = vectors.shape[1]

        with self._lock:
            index, metadata = self._load_store(course_id)
            if index is None:
                index = faiss.IndexFlatIP(dim)
                metadata = []
            index.add(vectors)
            metadata.extend(new_chunks)
            self._save_store(course_id, index, metadata)

        return len(new_chunks)

    def remove_document(self, course_id: int, document_id: int) -> None:
        """Remove all chunks belonging to a deleted document and rebuild the course FAISS index."""
        with self._lock:
            index, metadata = self._load_store(course_id)
            if not metadata:
                return
            remaining = [m for m in metadata if m.get("document_id") != document_id]
            index_path, meta_path = self._index_paths(course_id)

            if not remaining:
                if index_path.exists():
                    index_path.unlink()
                if meta_path.exists():
                    meta_path.unlink()
                return

            embedder = self._get_embedder()
            texts = [m["text"] for m in remaining]
            vectors = embedder.encode(texts, normalize_embeddings=True, convert_to_numpy=True)
            vectors = np.asarray(vectors, dtype="float32")
            new_index = faiss.IndexFlatIP(vectors.shape[1])
            new_index.add(vectors)
            self._save_store(course_id, new_index, remaining)

    def retrieve(
        self,
        course_id: int,
        query: str,
        top_k: int = 5,
        min_score: float = 0.25,
    ) -> List[Dict[str, Any]]:
        """Retrieve top-K relevant document chunks from FAISS for a query."""
        index, metadata = self._load_store(course_id)
        if index is None or not metadata or index.ntotal == 0:
            return []

        embedder = self._get_embedder()
        q_vec = embedder.encode([query], normalize_embeddings=True, convert_to_numpy=True)
        q_vec = np.asarray(q_vec, dtype="float32")

        k = min(top_k, index.ntotal)
        scores, indices = index.search(q_vec, k)

        results: List[Dict[str, Any]] = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or idx >= len(metadata):
                continue
            if float(score) < min_score:
                continue
            item = dict(metadata[idx])
            item["score"] = round(float(score), 4)
            results.append(item)
        return results

    def get_document_chunks(self, course_id: int, document_id: Optional[int] = None, limit: int = 18) -> List[Dict[str, Any]]:
        """Return stored chunks for summarization."""
        _, metadata = self._load_store(course_id)
        if document_id is not None:
            metadata = [m for m in metadata if m.get("document_id") == document_id]
        return metadata[:limit]

    def answer_rag_question(
        self,
        course_id: int,
        course_title: str,
        question: str,
        history: List[Dict[str, str]],
    ) -> Tuple[str, List[Dict[str, Any]]]:
        """Answer a student's question grounded strictly in retrieved course PDF chunks."""
        chunks = self.retrieve(course_id=course_id, query=question, top_k=5, min_score=0.25)
        if not chunks:
            return (
                f"I could not find relevant information in the uploaded materials for **{course_title}** "
                "to answer your question. Please verify that course PDFs covering this topic have been uploaded, "
                "or switch to **General AI Learning Assistance** mode for broader explanations.",
                [],
            )

        context_blocks = []
        sources: List[Dict[str, Any]] = []
        seen_sources = set()

        for i, chunk in enumerate(chunks, start=1):
            context_blocks.append(
                f"[Source {i}: {chunk['file_name']} (Page {chunk['page']})]\n{chunk['text']}"
            )
            source_key = (chunk["document_id"], chunk["page"])
            if source_key not in seen_sources:
                seen_sources.add(source_key)
                sources.append(
                    {
                        "document_id": chunk["document_id"],
                        "file_name": chunk["file_name"],
                        "page": chunk["page"],
                        "score": chunk["score"],
                        "snippet": chunk["text"][:220] + ("..." if len(chunk["text"]) > 220 else ""),
                    }
                )

        history_text = "\n".join(
            f"{m['role'].upper()}: {m['message']}" for m in history[-6:]
        )

        system_instruction = (
            "You are an expert AI Learning Assistant inside an LMS. "
            "Answer the student's question ONLY using the provided course document excerpts. "
            "Explain difficult concepts clearly in simple language, include practical examples when helpful, "
            "and cite source names and page numbers inline (e.g., [filename, Page X]). "
            "If the excerpts do not contain enough information to answer the question, explicitly say: "
            "'The uploaded course materials do not contain sufficient details to answer this question.' "
            "Do not fabricate facts outside the provided context."
        )

        prompt = (
            f"Course: {course_title}\n\n"
            f"Retrieved Course Material Context:\n"
            f"{chr(10).join(context_blocks)}\n\n"
            f"Recent Conversation History:\n{history_text or 'None'}\n\n"
            f"Student Question: {question}"
        )

        try:
            answer = gemini_client.generate_text(
                prompt=prompt,
                system_instruction=system_instruction,
                temperature=0.3,
            )
        except GeminiConfigurationError as exc:
            answer = (
                f"**AI Configuration Notice:** {exc}\n\n"
                "However, the RAG retrieval pipeline found these relevant sections in your course PDFs:\n\n"
                + "\n\n".join(
                    f"- **{s['file_name']} (Page {s['page']})**: {s['snippet']}"
                    for s in sources
                )
            )
        return answer, sources

    def answer_general_question(
        self,
        question: str,
        course_title: Optional[str],
        history: List[Dict[str, str]],
    ) -> str:
        """Answer general learning, conceptual, coding, or study-notes questions via Gemini."""
        history_text = "\n".join(
            f"{m['role'].upper()}: {m['message']}" for m in history[-8:]
        )
        system_instruction = (
            "You are a friendly, patient AI Tutor in an Intelligent Learning Management System. "
            "Explain concepts in simple, structured language with clear headings, bullet points, "
            "practical examples, and clean code snippets when relevant. "
            "Support requests for concept explanations, short revision notes, and programming help."
        )
        course_line = f"Current Course Context: {course_title}\n" if course_title else ""
        prompt = (
            f"{course_line}"
            f"Recent Conversation History:\n{history_text or 'None'}\n\n"
            f"Student Request: {question}"
        )
        return gemini_client.generate_text(
            prompt=prompt,
            system_instruction=system_instruction,
            temperature=0.5,
        )

    def summarize_material(
        self,
        course_id: int,
        title: str,
        document_id: Optional[int] = None,
        focus: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Generate a structured summary and key takeaways for uploaded PDF material."""
        chunks = self.get_document_chunks(course_id=course_id, document_id=document_id, limit=20)
        if not chunks:
            raise ValueError("No processed PDF chunks found to summarize.")

        combined = "\n\n".join(
            f"[{c['file_name']} - Page {c['page']}]\n{c['text']}" for c in chunks
        )
        focus_line = f"Special focus requested: {focus}\n" if focus else ""
        system_instruction = (
            "You are an academic study assistant. Summarize the provided course document excerpts "
            "into a clear study guide. Return valid JSON with keys: "
            "'summary' (string, 2-4 concise paragraphs) and 'key_points' (array of 5-8 concise bullet strings)."
        )
        prompt = (
            f"Document / Course Title: {title}\n"
            f"{focus_line}\n"
            f"Excerpts:\n{combined}"
        )
        data = gemini_client.generate_json(prompt=prompt, system_instruction=system_instruction)
        return {
            "title": title,
            "summary": str(data.get("summary", "")).strip(),
            "key_points": [str(p).strip() for p in data.get("key_points", []) if str(p).strip()],
        }


rag_pipeline = RAGPipeline()
