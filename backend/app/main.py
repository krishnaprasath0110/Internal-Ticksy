from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, BackgroundTasks, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.executors.pool import ThreadPoolExecutor
import logging

from app.api.endpoints.api_router import api_router
from app.core.config import settings
from app.db.session import SessionLocal
from app.services.email_service import email_service
from app.repositories import settings_repository, ticket_repository

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(levelname)s: %(message)s',
)
logger = logging.getLogger(__name__)

# Reduce logging noise
logging.getLogger("apscheduler").setLevel(logging.WARNING)
logging.getLogger("urllib3").setLevel(logging.WARNING)
logging.getLogger("sqlalchemy").setLevel(logging.WARNING)
logging.getLogger("email").setLevel(logging.WARNING)
logging.getLogger("asyncio").setLevel(logging.WARNING)

EMAIL_PROCESSING_INTERVAL = 2  # minutes
EMAIL_CHECK_WINDOW_MINUTES = 1440  # look back 24h on UNSEEN deduplicated by Message-ID


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure enterprise RBAC, email tables, and pgvector readiness tables on startup (zero active AI calls)
    init_db = SessionLocal()
    try:
        settings_repository.ensure_schema_ready(init_db)
        settings_repository.get_settings(init_db)
    except Exception as e:
        init_db.rollback()
        logger.error(f"Error initializing database schema: {str(e)}")
    finally:
        init_db.close()

    executors = {'default': ThreadPoolExecutor(max_workers=2)}
    scheduler = AsyncIOScheduler(executors=executors)

    def process_emails_wrapper():
        import asyncio
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        try:
            loop.run_until_complete(email_service.process_email_replies(background_tasks=None))
        except Exception as e:
            logger.error(f"Error processing inbound emails: {str(e)}")
        finally:
            loop.close()

    def priority_escalation_wrapper():
        with SessionLocal() as db:
            try:
                ticket_repository.update_ticket_priority_by_frt(db)
            except Exception as e:
                logger.error(f"Error in FRT/SLA priority escalation job: {str(e)}")

    def delayed_tickets_wrapper():
        import asyncio
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        with SessionLocal() as db:
            try:
                loop.run_until_complete(ticket_repository.check_delayed_tickets(db))
            except Exception as e:
                logger.error(f"Error checking delayed/TAT tickets: {str(e)}")
            finally:
                loop.close()

    def auto_archive_wrapper():
        with SessionLocal() as db:
            try:
                ticket_repository.archive_resolved_tickets(db)
            except Exception as e:
                logger.error(f"Error in auto-archive job: {str(e)}")

    scheduler.add_job(
        process_emails_wrapper,
        'interval',
        minutes=EMAIL_PROCESSING_INTERVAL,
        max_instances=1,
        misfire_grace_time=300,
        executor='default'
    )
    scheduler.add_job(priority_escalation_wrapper, 'interval', minutes=10, max_instances=1, misfire_grace_time=300, executor='default')
    scheduler.add_job(delayed_tickets_wrapper, 'interval', minutes=15, max_instances=1, misfire_grace_time=300, executor='default')
    scheduler.add_job(auto_archive_wrapper, 'interval', minutes=60, max_instances=1, misfire_grace_time=300, executor='default')
    logger.info(f"Multi-inbox email (every {EMAIL_PROCESSING_INTERVAL}m) + SLA/TAT/FRT schedulers started.")

    scheduler.start()
    yield

    scheduler.shutdown()
    logger.info("Schedulers stopped")


app = FastAPI(
    title="Ticksy Enterprise Helpdesk API",
    description="Enterprise Helpdesk RBAC, Multi-Inbox Email Routing, and AI-Ready Ticketing API",
    version="3.0.0",
    lifespan=lifespan
)

# Global Exception Handlers (mirrors Spring Boot @RestControllerAdvice safety)
@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    logger.warning(f"Database integrity error on {request.url.path}: {exc}")
    return JSONResponse(
        status_code=409,
        content={"detail": "Conflict: duplicate record or invalid reference."}
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_error_handler(request: Request, exc: SQLAlchemyError):
    logger.error(f"Database error on {request.url.path}: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "A database error occurred. Changes were rolled back safely."}
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception(f"Unhandled error on {request.url.path}: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error."}
    )


# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"]
)

# Local attachment fallback storage
uploads_dir = Path(__file__).resolve().parents[1] / "uploads"
uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")

app.include_router(api_router)


@app.get('/')
def root():
    return {"message": "Welcome to Ticksy Internal Helpdesk!"}
