import os

from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY", "") or os.getenv(
    "SUPABASE_SERVICE_ROLE_KEY", ""
)
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")

# 7 standardized module database schemas (*_toko_jam)
SCHEMA_CORE = os.getenv("SUPABASE_SCHEMA_CORE", "core_toko_jam")
SCHEMA_TPS = os.getenv("SUPABASE_SCHEMA_TPS", "tps_toko_jam")
SCHEMA_OAS = os.getenv("SUPABASE_SCHEMA_OAS", "oas_toko_jam")
SCHEMA_KMS = os.getenv("SUPABASE_SCHEMA_KMS", "kms_toko_jam")
SCHEMA_MIS = os.getenv("SUPABASE_SCHEMA_MIS", "mis_toko_jam")
SCHEMA_ISS = os.getenv("SUPABASE_SCHEMA_ISS", "iss_toko_jam")
SCHEMA_EIS = os.getenv("SUPABASE_SCHEMA_EIS", "eis_toko_jam")

# Legacy alias kept for compatibility with external callers
SUPABASE_DB_SCHEMA = SCHEMA_CORE
