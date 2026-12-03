from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, Field


class EtlSyncBody(BaseModel):
    date_from: date | None = None
    date_to: date | None = None
    snapshot_date: date | None = None
    run_kpi_refresh: bool = True
    run_exception_scan: bool = True
    run_rfm_snapshot: bool = True


class KpiTargetUpsertBody(BaseModel):
    kpi_id: str
    periode_tipe: Literal["daily", "weekly", "monthly", "quarterly", "yearly"] = "monthly"
    periode_mulai: date
    periode_selesai: date
    scope_type: Literal["company", "channel", "category", "brand", "product", "supplier"] = "company"
    scope_value: str = "all"
    nilai_target: float = Field(ge=0)
    nilai_peringatan: float | None = Field(default=None, ge=0)
    nilai_kritis: float | None = Field(default=None, ge=0)


class ExceptionStatusBody(BaseModel):
    status: Literal["open", "acknowledged", "resolved", "dismissed"]


class ForecastGenerateBody(BaseModel):
    metric_code: Literal["EIS_TOTAL_REVENUE", "EIS_GROSS_PROFIT", "EIS_TRANSACTION_COUNT"] = "EIS_TOTAL_REVENUE"
    periode_tipe: Literal["monthly", "quarterly"] = "monthly"
    method: Literal["moving_average", "exponential_smoothing"] = "moving_average"
    periods_ahead: int = Field(default=3, ge=1, le=6)
    window: int = Field(default=3, ge=2, le=12)
    alpha: float = Field(default=0.35, gt=0.0, lt=1.0)
    scope_type: str = "company"
    scope_value: str = "all"


class WhatIfAssumptionInput(BaseModel):
    assumption_type: Literal["price_change", "discount_change", "cost_change", "quantity_change"]
    product_id: str | None = None
    kategori: str | None = None
    nilai_persen: float | None = 0.0
    nilai_nominal: float | None = None
    catatan: str | None = None


class WhatIfScenarioCreateBody(BaseModel):
    kode: str = Field(min_length=2, max_length=80)
    nama: str = Field(min_length=3, max_length=150)
    deskripsi: str | None = None
    periode_mulai: date
    periode_selesai: date
    assumptions: list[WhatIfAssumptionInput] = Field(min_length=1)


class WhatIfStatusBody(BaseModel):
    status: Literal["draft", "calculated", "approved", "archived"]


class DecisionLogCreateBody(BaseModel):
    judul: str = Field(min_length=3, max_length=200)
    tanggal_keputusan: date | None = None
    keputusan: str = Field(min_length=5)
    alasan: str | None = None
    sumber_temuan: str | None = None
    reference_table: str | None = None
    reference_id: str | None = None
    prioritas: Literal["low", "normal", "high", "critical"] = "normal"
    tindak_lanjut: str | None = None
    due_date: date | None = None
    assigned_to: str | None = None


class DecisionLogUpdateBody(BaseModel):
    status: Literal["open", "in_progress", "completed", "cancelled"] | None = None
    prioritas: Literal["low", "normal", "high", "critical"] | None = None
    tindak_lanjut: str | None = None
    due_date: date | None = None
    assigned_to: str | None = None


class BriefingCreateBody(BaseModel):
    judul: str = Field(min_length=3, max_length=200)
    periode_mulai: date
    periode_selesai: date
    tipe_periode: Literal["weekly", "monthly", "quarterly", "yearly"] = "monthly"
    ringkasan: str | None = None
    highlights: list[Any] | None = None
    risks: list[Any] | None = None
    recommendations: list[Any] | None = None
    auto_populate: bool = True


class BriefingStatusBody(BaseModel):
    status: Literal["draft", "published", "archived"]
    ringkasan: str | None = None
