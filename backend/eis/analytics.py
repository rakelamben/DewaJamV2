import math
from collections import defaultdict
from datetime import date, timedelta
from typing import Any


def to_float(value: Any, default: float = 0.0) -> float:
    try:
        if value is None or value == "":
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def to_int(value: Any, default: int = 0) -> int:
    try:
        if value is None or value == "":
            return default
        return int(float(value))
    except (TypeError, ValueError):
        return default


def evaluate_kpi_status(
    actual: float,
    target: float | None,
    warning: float | None = None,
    critical: float | None = None,
    direction: str = "higher",
) -> tuple[str, float | None, float | None]:
    """Evaluate Balanced Scorecard KPI status (green / yellow / red / unknown)."""
    if target is None:
        return "unknown", None, None

    if direction == "lower":
        achievement = (target / actual * 100.0) if actual > 0 else 100.0
        variance = target - actual
        if actual <= target:
            return "green", round(achievement, 2), round(variance, 2)
        if critical is not None and actual >= critical:
            return "red", round(achievement, 2), round(variance, 2)
        if warning is not None and actual <= warning:
            return "yellow", round(achievement, 2), round(variance, 2)
        return ("yellow" if critical is not None else "red"), round(achievement, 2), round(variance, 2)

    achievement = (actual / target * 100.0) if target > 0 else (100.0 if actual >= 0 else 0.0)
    variance = actual - target
    if actual >= target:
        return "green", round(achievement, 2), round(variance, 2)
    if critical is not None and actual <= critical:
        return "red", round(achievement, 2), round(variance, 2)
    if warning is not None and actual >= warning:
        return "yellow", round(achievement, 2), round(variance, 2)
    return ("yellow" if (warning is None and critical is not None) else "red"), round(achievement, 2), round(variance, 2)


def _score_quintile(value: float, sorted_values: list[float], *, reverse: bool = False) -> int:
    if not sorted_values:
        return 3
    if len(sorted_values) == 1:
        return 5 if not reverse else 5
    rank = 0
    for item in sorted_values:
        if item <= value:
            rank += 1
        else:
            break
    pct = rank / len(sorted_values)
    if reverse:
        pct = 1.0 - pct + (1.0 / len(sorted_values))
    score = int(math.ceil(pct * 5))
    return max(1, min(5, score))


def classify_rfm_segment(r_score: int, f_score: int, m_score: int) -> str:
    if r_score >= 4 and f_score >= 4 and m_score >= 4:
        return "Champions"
    if r_score >= 3 and f_score >= 3:
        return "Loyal"
    if r_score >= 4 and f_score <= 2:
        return "Potential"
    if r_score <= 2 and (f_score >= 3 or m_score >= 3):
        return "At Risk"
    return "Hibernating"


def compute_rfm_segments(
    transactions: list[dict[str, Any]],
    customers: list[dict[str, Any]],
    as_of_date: date,
) -> list[dict[str, Any]]:
    customer_names = {
        str(row.get("customer_id")): str(row.get("nama") or "Pelanggan")
        for row in customers
        if row.get("customer_id")
    }
    stats: dict[str, dict[str, Any]] = {}
    for trx in transactions:
        status = str(trx.get("status") or "").lower()
        if status in {"canceled", "cancelled", "batal", "failed"}:
            continue
        cid = str(trx.get("customer_id") or "")
        if not cid:
            continue
        raw_date = str(trx.get("tanggal_transaksi") or "")[:10]
        try:
            trx_date = date.fromisoformat(raw_date)
        except ValueError:
            continue
        amount = to_float(trx.get("total_harga"), 0.0)
        entry = stats.setdefault(
            cid,
            {"last_date": trx_date, "frequency": 0, "monetary": 0.0},
        )
        if trx_date > entry["last_date"]:
            entry["last_date"] = trx_date
        entry["frequency"] += 1
        entry["monetary"] += amount

    if not stats:
        return []

    raw_rows = []
    for cid, item in stats.items():
        recency_days = max(0, (as_of_date - item["last_date"]).days)
        raw_rows.append(
            {
                "customer_id": cid,
                "customer_name": customer_names.get(cid, f"Customer {cid[:8]}"),
                "recency_days": recency_days,
                "frequency_count": int(item["frequency"]),
                "monetary_total": round(float(item["monetary"]), 2),
            }
        )

    recencies = sorted(row["recency_days"] for row in raw_rows)
    frequencies = sorted(row["frequency_count"] for row in raw_rows)
    monetaries = sorted(row["monetary_total"] for row in raw_rows)

    result: list[dict[str, Any]] = []
    for row in raw_rows:
        r_score = _score_quintile(row["recency_days"], recencies, reverse=True)
        f_score = _score_quintile(row["frequency_count"], frequencies, reverse=False)
        m_score = _score_quintile(row["monetary_total"], monetaries, reverse=False)
        segment = classify_rfm_segment(r_score, f_score, m_score)
        result.append(
            {
                **row,
                "r_score": r_score,
                "f_score": f_score,
                "m_score": m_score,
                "segment": segment,
            }
        )
    return sorted(result, key=lambda item: (-item["monetary_total"], item["recency_days"]))


def _next_period_bounds(last_start: date, periode_tipe: str, step: int) -> tuple[date, date]:
    if periode_tipe == "quarterly":
        total_months = (last_start.year * 12 + (last_start.month - 1)) + step * 3
        year, month0 = divmod(total_months, 12)
        start = date(year, month0 + 1, 1)
        end_months = total_months + 3
        ey, em0 = divmod(end_months, 12)
        end = date(ey, em0 + 1, 1) - timedelta(days=1)
        return start, end

    total_months = (last_start.year * 12 + (last_start.month - 1)) + step
    year, month0 = divmod(total_months, 12)
    start = date(year, month0 + 1, 1)
    end_months = total_months + 1
    ey, em0 = divmod(end_months, 12)
    end = date(ey, em0 + 1, 1) - timedelta(days=1)
    return start, end


def compute_forecast(
    history: list[tuple[date, float]],
    *,
    periode_tipe: str = "monthly",
    method: str = "moving_average",
    periods_ahead: int = 3,
    window: int = 3,
    alpha: float = 0.35,
) -> list[dict[str, Any]]:
    """Pure-Python Moving Average & Exponential Smoothing forecasting."""
    if not history:
        return []
    ordered = sorted(history, key=lambda pair: pair[0])
    values = [float(v) for _, v in ordered]
    last_start = ordered[-1][0]

    mean_val = sum(values) / len(values)
    variance = sum((v - mean_val) ** 2 for v in values) / max(1, len(values))
    std_dev = math.sqrt(variance)

    forecasts: list[dict[str, Any]] = []
    if method == "exponential_smoothing":
        level = values[0]
        for v in values[1:]:
            level = alpha * v + (1.0 - alpha) * level
        base_pred = level
        for step in range(1, periods_ahead + 1):
            p_start, p_end = _next_period_bounds(last_start, periode_tipe, step)
            margin = max(std_dev * 0.75 * math.sqrt(step), abs(base_pred) * 0.08)
            forecasts.append(
                {
                    "periode_mulai": p_start.isoformat(),
                    "periode_selesai": p_end.isoformat(),
                    "forecast_value": round(max(0.0, base_pred), 2),
                    "lower_bound": round(max(0.0, base_pred - margin), 2),
                    "upper_bound": round(max(0.0, base_pred + margin), 2),
                }
            )
        return forecasts

    # Moving Average
    working = list(values)
    eff_window = max(1, min(window, len(working)))
    for step in range(1, periods_ahead + 1):
        pred = sum(working[-eff_window:]) / eff_window
        working.append(pred)
        p_start, p_end = _next_period_bounds(last_start, periode_tipe, step)
        margin = max(std_dev * 0.75 * math.sqrt(step), abs(pred) * 0.08)
        forecasts.append(
            {
                "periode_mulai": p_start.isoformat(),
                "periode_selesai": p_end.isoformat(),
                "forecast_value": round(max(0.0, pred), 2),
                "lower_bound": round(max(0.0, pred - margin), 2),
                "upper_bound": round(max(0.0, pred + margin), 2),
            }
        )
    return forecasts


def simulate_what_if(
    product_facts: list[dict[str, Any]],
    assumptions: list[dict[str, Any]],
) -> dict[str, Any]:
    """Simulate revenue, cost, and profit under price/discount/cost/quantity assumptions."""
    grouped: dict[str, dict[str, Any]] = {}
    for row in product_facts:
        pid = str(row.get("product_id") or "")
        if not pid:
            continue
        item = grouped.setdefault(
            pid,
            {
                "product_id": pid,
                "product_name": str(row.get("product_name") or pid),
                "category": str(row.get("category") or "Tanpa Kategori"),
                "qty": 0.0,
                "revenue": 0.0,
                "cost": 0.0,
            },
        )
        item["qty"] += to_float(row.get("quantity_sold"), 0.0)
        item["revenue"] += to_float(row.get("revenue"), 0.0)
        item["cost"] += to_float(row.get("total_cost"), 0.0)

    base_rev = 0.0
    base_cost = 0.0
    proj_rev = 0.0
    proj_cost = 0.0
    by_category: dict[str, dict[str, float]] = defaultdict(
        lambda: {"base_revenue": 0.0, "projected_revenue": 0.0, "base_profit": 0.0, "projected_profit": 0.0}
    )

    for prod in grouped.values():
        qty = prod["qty"]
        rev = prod["revenue"]
        cost = prod["cost"]
        unit_price = rev / qty if qty > 0 else 0.0
        unit_cost = cost / qty if qty > 0 else 0.0

        new_qty = qty
        new_unit_price = unit_price
        new_unit_cost = unit_cost

        for asm in assumptions:
            target_pid = asm.get("product_id")
            target_cat = asm.get("kategori")
            if target_pid and str(target_pid) != prod["product_id"]:
                continue
            if target_cat and str(target_cat).strip().lower() != prod["category"].strip().lower():
                continue

            atype = str(asm.get("assumption_type") or "")
            pct = to_float(asm.get("nilai_persen"), 0.0)
            nom = asm.get("nilai_nominal")
            nom_val = to_float(nom, 0.0) if nom is not None else 0.0

            if atype == "price_change":
                new_unit_price = max(0.0, new_unit_price * (1.0 + pct / 100.0) + nom_val)
            elif atype == "discount_change":
                new_unit_price = max(0.0, new_unit_price * (1.0 - abs(pct) / 100.0) - abs(nom_val))
            elif atype == "cost_change":
                new_unit_cost = max(0.0, new_unit_cost * (1.0 + pct / 100.0) + nom_val)
            elif atype == "quantity_change":
                new_qty = max(0.0, new_qty * (1.0 + pct / 100.0) + nom_val)

        p_rev = new_qty * new_unit_price
        p_cost = new_qty * new_unit_cost

        base_rev += rev
        base_cost += cost
        proj_rev += p_rev
        proj_cost += p_cost

        cat = by_category[prod["category"]]
        cat["base_revenue"] += rev
        cat["projected_revenue"] += p_rev
        cat["base_profit"] += rev - cost
        cat["projected_profit"] += p_rev - p_cost

    base_profit = base_rev - base_cost
    proj_profit = proj_rev - proj_cost
    return {
        "base_revenue": round(base_rev, 2),
        "base_cost": round(base_cost, 2),
        "base_profit": round(base_profit, 2),
        "projected_revenue": round(proj_rev, 2),
        "projected_cost": round(proj_cost, 2),
        "projected_profit": round(proj_profit, 2),
        "delta_revenue": round(proj_rev - base_rev, 2),
        "delta_profit": round(proj_profit - base_profit, 2),
        "base_margin_pct": round((base_profit / base_rev * 100.0) if base_rev > 0 else 0.0, 2),
        "projected_margin_pct": round((proj_profit / proj_rev * 100.0) if proj_rev > 0 else 0.0, 2),
        "by_category": [
            {
                "category": cat_name,
                "base_revenue": round(vals["base_revenue"], 2),
                "projected_revenue": round(vals["projected_revenue"], 2),
                "base_profit": round(vals["base_profit"], 2),
                "projected_profit": round(vals["projected_profit"], 2),
            }
            for cat_name, vals in sorted(by_category.items(), key=lambda x: -x[1]["projected_revenue"])
        ],
    }


def build_exception_candidates(
    *,
    rules: list[dict[str, Any]],
    inventory_snapshots: list[dict[str, Any]],
    product_facts: list[dict[str, Any]],
    sales_facts: list[dict[str, Any]],
    pending_workflows: list[dict[str, Any]],
    supplier_purchases: list[dict[str, Any]],
    as_of_date: date,
) -> list[dict[str, Any]]:
    """Evaluate active exception rules and produce deduplicated exception candidates."""
    rule_map = {str(r.get("kode_rule")): r for r in rules if r.get("is_active", True)}
    candidates: list[dict[str, Any]] = []

    # 1. LOW_STOCK
    if "LOW_STOCK" in rule_map:
        rule = rule_map["LOW_STOCK"]
        for inv in inventory_snapshots:
            qty = to_int(inv.get("stock_quantity"), 0)
            rop = to_int(inv.get("reorder_point"), 0) or to_int(inv.get("minimum_stock"), 5)
            if qty <= rop:
                severity = "critical" if qty <= 0 else str(rule.get("severity_default") or "warning")
                pid = str(inv.get("product_id"))
                candidates.append(
                    {
                        "rule_id": rule.get("rule_id"),
                        "severity": severity,
                        "title": f"Stok {'Habis' if qty <= 0 else 'Rendah'}: {inv.get('product_name')}",
                        "description": f"Stok tersisa {qty} unit (batas reorder point: {rop} unit).",
                        "reference_table": "tps_toko_jam.products",
                        "reference_id": pid,
                        "dedupe_key": f"LOW_STOCK:{pid}:{as_of_date.isoformat()}",
                        "context": {
                            "product_name": inv.get("product_name"),
                            "category": inv.get("category"),
                            "stock_quantity": qty,
                            "reorder_point": rop,
                            "inventory_value": to_float(inv.get("inventory_value")),
                        },
                    }
                )

    # 2. NEGATIVE_MARGIN
    if "NEGATIVE_MARGIN" in rule_map:
        rule = rule_map["NEGATIVE_MARGIN"]
        by_prod: dict[str, dict[str, Any]] = {}
        for row in product_facts:
            pid = str(row.get("product_id"))
            entry = by_prod.setdefault(
                pid,
                {"name": row.get("product_name"), "revenue": 0.0, "cost": 0.0, "profit": 0.0},
            )
            entry["revenue"] += to_float(row.get("revenue"))
            entry["cost"] += to_float(row.get("total_cost"))
            entry["profit"] += to_float(row.get("profit"))
        for pid, agg in by_prod.items():
            if agg["profit"] < 0:
                candidates.append(
                    {
                        "rule_id": rule.get("rule_id"),
                        "severity": str(rule.get("severity_default") or "critical"),
                        "title": f"Margin Negatif: {agg['name']}",
                        "description": f"Akumulasi profit produk bernilai negatif (Rp {agg['profit']:,.0f}).",
                        "reference_table": "tps_toko_jam.products",
                        "reference_id": pid,
                        "dedupe_key": f"NEGATIVE_MARGIN:{pid}:{as_of_date.isoformat()[:7]}",
                        "context": agg,
                    }
                )

    # 3. HIGH_CANCELLATION
    if "HIGH_CANCELLATION" in rule_map and sales_facts:
        rule = rule_map["HIGH_CANCELLATION"]
        threshold = to_float((rule.get("parameter") or {}).get("cancellation_rate_percent"), 10.0)
        total_trx = sum(to_int(r.get("transaction_count")) for r in sales_facts)
        total_cancel = sum(to_int(r.get("cancelled_transaction_count")) for r in sales_facts)
        denom = total_trx + total_cancel
        cancel_rate = (total_cancel / denom * 100.0) if denom > 0 else 0.0
        if cancel_rate >= threshold and total_cancel > 0:
            candidates.append(
                {
                    "rule_id": rule.get("rule_id"),
                    "severity": str(rule.get("severity_default") or "warning"),
                    "title": f"Tingkat Pembatalan Tinggi ({cancel_rate:.1f}%)",
                    "description": f"Terdapat {total_cancel} transaksi batal dari {denom} total transaksi (ambang batas {threshold:.1f}%).",
                    "reference_table": "eis_toko_jam.sales_daily_facts",
                    "reference_id": None,
                    "dedupe_key": f"HIGH_CANCELLATION:{as_of_date.isoformat()[:7]}",
                    "context": {"cancelled": total_cancel, "total": denom, "rate_percent": round(cancel_rate, 2)},
                }
            )

    # 4. PENDING_WORKFLOW
    if "PENDING_WORKFLOW" in rule_map:
        rule = rule_map["PENDING_WORKFLOW"]
        max_days = to_int((rule.get("parameter") or {}).get("max_pending_days"), 3)
        for wf in pending_workflows:
            if str(wf.get("current_status") or "").lower() != "pending":
                continue
            if str(wf.get("tipe_request") or "").lower() == "branch_replenishment":
                continue
            created_str = str(wf.get("created_at") or "")[:10]
            try:
                created_dt = date.fromisoformat(created_str)
            except ValueError:
                continue
            age_days = (as_of_date - created_dt).days
            if age_days >= max_days:
                rid = str(wf.get("request_id"))
                candidates.append(
                    {
                        "rule_id": rule.get("rule_id"),
                        "severity": "critical" if age_days >= max_days * 2 else str(rule.get("severity_default") or "warning"),
                        "title": f"Workflow Tertunda {age_days} Hari: {wf.get('title') or wf.get('tipe_request')}",
                        "description": f"Pengajuan persetujuan belum diproses sejak {created_str}.",
                        "reference_table": "oas_toko_jam.workflow_requests",
                        "reference_id": rid,
                        "dedupe_key": f"PENDING_WORKFLOW:{rid}",
                        "context": {"age_days": age_days, "tipe_request": wf.get("tipe_request")},
                    }
                )

    # 5. LATE_SUPPLIER_PO
    if "LATE_SUPPLIER_PO" in rule_map:
        rule = rule_map["LATE_SUPPLIER_PO"]
        for po in supplier_purchases:
            status = str(po.get("status") or "").lower()
            if status in {"diterima", "dibatalkan"}:
                continue
            est_str = str(po.get("tanggal_estimasi_terima") or "")[:10]
            if not est_str:
                continue
            try:
                est_dt = date.fromisoformat(est_str)
            except ValueError:
                continue
            if as_of_date > est_dt:
                late_days = (as_of_date - est_dt).days
                pid = str(po.get("purchase_id"))
                candidates.append(
                    {
                        "rule_id": rule.get("rule_id"),
                        "severity": "critical" if late_days >= 7 else str(rule.get("severity_default") or "warning"),
                        "title": f"PO Supplier Terlambat {late_days} Hari: {po.get('no_po')}",
                        "description": f"Estimasi penerimaan {est_str} telah terlewati dengan status '{status}'.",
                        "reference_table": "tps_toko_jam.supplier_purchases",
                        "reference_id": pid,
                        "dedupe_key": f"LATE_SUPPLIER_PO:{pid}",
                        "context": {"no_po": po.get("no_po"), "late_days": late_days, "status": status},
                    }
                )

    return candidates
