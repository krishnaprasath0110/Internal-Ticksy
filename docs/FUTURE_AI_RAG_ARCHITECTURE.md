# Future AI Smart Replies & RAG Architecture (Design & Readiness Blueprint)

> **Status:** Schema & architecture prepared (`pgvector` `0.8.5` extension active on PostgreSQL; tables provisioned and unpopulated). **No AI, LLM, or embedding runtime code executes in the current release.**

## 1. Objectives

In a future phase, Ticksy will provide agents with human-in-the-loop AI assistance powered by Retrieval-Augmented Generation (RAG) over PostgreSQL + `pgvector`:

1. **Similar Ticket Detection**: Automatically surface historically resolved tickets with semantically similar descriptions/threads when an agent opens an active ticket.
2. **Smart Reply Suggestions**: Generate context-aware reply drafts using retrieved historical resolutions and approved company Knowledge Base documents. **Agents must review, edit, and manually approve every AI draft before sending.**
3. **Semantic Historical Ticket Search**: Allow keyword + semantic vector similarity search across ticket descriptions, replies, and resolutions.

---

## 2. Database Schema Readiness (`pgvector`)

The `vector` PostgreSQL extension is enabled (`CREATE EXTENSION IF NOT EXISTS vector;`). All vector tables omit fixed dimension constraints at rest (`vector`) while tracking `dimensions INTEGER NOT NULL` per record so the organization can switch or upgrade embedding models (e.g., `768` / `1536` / `3072`) without destructive schema migrations.

### 2.1 `ticket_embeddings`
Stores chunked semantic embeddings derived from tickets and their resolutions.

| Column | Type | Purpose |
| :--- | :--- | :--- |
| `id` | `SERIAL PRIMARY KEY` | Row identifier |
| `ticket_id` | `INTEGER NOT NULL` | FK → `tickets.id` (`ON DELETE CASCADE`) |
| `source_type` | `VARCHAR(30) NOT NULL` | `'ticket'`, `'resolution'`, `'thread_summary'` |
| `source_record_id` | `INTEGER` | Optional thread/record ID |
| `chunk_index` | `INTEGER NOT NULL DEFAULT 0` | Chunk ordinal for long tickets |
| `content_hash` | `VARCHAR(64)` | SHA-256 checksum for incremental re-embedding |
| `model_name` | `VARCHAR(100) NOT NULL` | e.g. `text-embedding-004`, `text-embedding-3-small` |
| `model_version` | `VARCHAR(50) NOT NULL DEFAULT 'v1'` | Model generation tag |
| `dimensions` | `INTEGER NOT NULL` | Vector dimensionality for model partitioning |
| `embedding` | `vector` | `pgvector` dense vector |
| `processing_status` | `VARCHAR(20) NOT NULL DEFAULT 'pending'` | `'pending'`, `'ready'`, `'failed'` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | Audit timestamps |

### 2.2 `knowledge_documents` & `knowledge_document_chunks` & `knowledge_embeddings`
Supports curated FAQs, troubleshooting guides, and internal SOPs scoped optionally by `department_id`:

- `knowledge_documents`: Title, `doc_type`, `department_id`, `source_uri`, `raw_content`, `is_approved`, `is_active`, `created_by`, timestamps.
- `knowledge_document_chunks`: Splits approved docs into retrievable chunks (`chunk_index`, `chunk_text`, `token_count`, `metadata JSONB`).
- `knowledge_embeddings`: Stores vector embeddings linked to `knowledge_document_chunks.id` with model/version/dimensions/status metadata.

Once a single embedding model & dimension size is finalized in the AI phase, add partial HNSW indexes per `dimensions` expression (e.g., `CREATE INDEX ... USING hnsw ((embedding::vector(1536)) vector_cosine_ops) WHERE dimensions = 1536;`).

---

## 3. Planned RAG Pipeline (Future Phase)

```
New Ticket / Open Ticket
        │
        ▼
[1] Async Embedding Worker (when enabled later)
    • Generates embedding for ticket title + description
    • Writes ticket_embeddings row (processing_status = 'ready')
        │
        ▼
[2] Hybrid Retrieval Query (pgvector cosine distance `<=>`)
    • Top-K historical resolved tickets (same/all departments, filtered by dimensions & model_name)
    • Top-K approved knowledge_document_chunks (department-scoped + global FAQs)
        │
        ▼
[3] Agent Workspace (TicketView UI)
    • Panel A: "Similar Resolved Tickets" with resolution notes
    • Panel B: "Draft Smart Reply" button → populates editable reply textarea (never auto-sends)
```

---

## 4. Safety & Governance Rules

- **Human-in-the-Loop Mandatory**: AI suggestions only populate an editable draft box (`replyDraft`); actual outbound email/thread delivery always requires clicking Send by an authorized agent/manager.
- **Permission Filtering**: Semantic search and retrieved ticket snippets must respect caller RBAC (`Department Manager` / `Dept Agent` scoped to accessible departments, `Watcher` strictly read-only).
- **Zero Legacy ChromaDB**: All prior ChromaDB / eager auto-response calls have been removed; future vector workloads run directly inside PostgreSQL `pgvector`.
