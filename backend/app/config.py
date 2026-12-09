"""Limits for the stateless API and filesystem paths independent of cwd."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAX_UPLOAD = 10 * 1024 * 1024
MAX_PIXELS = 20_000_000
MAX_BODY = MAX_UPLOAD + 1024 * 1024
ANALYSIS_TIMEOUT = float(os.getenv("AST_ANALYSIS_TIMEOUT", "20"))
ENGINE_VERSION = "classical-1.1.0"
BUILD_VERSION = os.getenv("RENDER_GIT_COMMIT", "1.0.0")
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv("AST_ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]
