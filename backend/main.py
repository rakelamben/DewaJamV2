from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from core.config import FRONTEND_ORIGIN
from core.routes import router as core_router
from dss.routes import router as dss_router
from eis.routes import router as eis_router
from es.routes import router as es_router
from kms.routes import router as kms_router
from routers.mis import router as mis_router
from routers.oas import router as oas_router
from store.routes import router as store_router
from tps.routes import router as tps_router

app = FastAPI(title="Dewa Jam Modular Enterprise API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(store_router)
app.include_router(core_router)
app.include_router(tps_router)
app.include_router(oas_router)
app.include_router(kms_router)
app.include_router(mis_router)
app.include_router(dss_router)
app.include_router(es_router)
app.include_router(eis_router)


@app.get("/")
def read_root():
    return {"message": "FastAPI backend berjalan"}
