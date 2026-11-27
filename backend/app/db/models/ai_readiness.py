from sqlalchemy import Column, Integer, String, Text, Boolean, ForeignKey, DateTime, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.types import UserDefinedType
from app.db.base import Base


class VectorType(UserDefinedType):
    """Untyped pgvector column allowing configurable embedding dimensions per model version."""
    cache_ok = True

    def get_col_spec(self, **kw):
        return "vector"


class TicketEmbedding(Base):
    """Placeholder schema for future ticket/conversation/resolution semantic embeddings (Phase 2 RAG)."""
    __tablename__ = "ticket_embeddings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id", ondelete="CASCADE"), nullable=False, index=True)
    source_type = Column(String(30), nullable=False)  # 'ticket_body' | 'thread' | 'resolution'
    source_record_id = Column(Integer, nullable=True)
    chunk_index = Column(Integer, nullable=False, default=0)
    content_hash = Column(String(64), nullable=True)
    model_name = Column(String(100), nullable=False)
    model_version = Column(String(50), nullable=False, default="v1")
    dimensions = Column(Integer, nullable=False)
    embedding = Column(VectorType, nullable=True)
    processing_status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class KnowledgeDocument(Base):
    """Master catalog of approved support documents, FAQs, and guides for future RAG retrieval."""
    __tablename__ = "knowledge_documents"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String(255), nullable=False)
    doc_type = Column(String(50), nullable=False)  # 'faq' | 'guide' | 'sop' | 'policy'
    department_id = Column(Integer, ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True)
    source_uri = Column(Text, nullable=True)
    raw_content = Column(Text, nullable=True)
    is_approved = Column(Boolean, nullable=False, default=False)
    is_active = Column(Boolean, nullable=False, default=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class KnowledgeDocumentChunk(Base):
    """Chunked slices of approved knowledge documents for vector indexing."""
    __tablename__ = "knowledge_document_chunks"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    document_id = Column(Integer, ForeignKey("knowledge_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False, default=0)
    chunk_text = Column(Text, nullable=False)
    token_count = Column(Integer, nullable=True)
    doc_metadata = Column("metadata", JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class KnowledgeEmbedding(Base):
    """Placeholder schema for future knowledge document chunk embeddings (Phase 2 RAG)."""
    __tablename__ = "knowledge_embeddings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    chunk_id = Column(Integer, ForeignKey("knowledge_document_chunks.id", ondelete="CASCADE"), nullable=False, index=True)
    model_name = Column(String(100), nullable=False)
    model_version = Column(String(50), nullable=False, default="v1")
    dimensions = Column(Integer, nullable=False)
    embedding = Column(VectorType, nullable=True)
    processing_status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
