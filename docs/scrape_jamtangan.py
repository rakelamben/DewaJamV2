r"""
Scraper Produk Jam Tangan dari https://www.jamtangan.com/
Menghasilkan data terstruktur sesuai model data `toko_jam.products` (Dewa Jam):
  - data/jamtangan_products.json
  - data/jamtangan_products.csv
  - data/jamtangan_products_seed.sql

Penggunaan:
  .\backend\.venv\Scripts\python.exe docs\scrape_jamtangan.py
"""

from __future__ import annotations

import csv
import html
import json
import re
import time
import uuid
from pathlib import Path
from typing import Any

import httpx

SITEMAP_READY_URL = "https://assets.jamtangan.com/sitemap/sitemap-ready.xml"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
}

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"

# Pola URL target untuk memastikan seluruh 6 kategori CHECK constraint toko_jam.products terwakili
CATEGORY_CANDIDATE_FILTERS: list[tuple[str, list[str], int]] = [
    (
        "Jam Tangan Pria",
        ["seiko-5-sports", "citizen-promaster", "casio-g-shock", "orient-kamasu", "seiko-prospex", "seiko-automatic"],
        5,
    ),
    (
        "Jam Tangan Wanita",
        ["ladies", "women", "baby-g", "sheen", "fossil-jacqueline", "alba-prestige"],
        4,
    ),
    (
        "Jam Tangan Anak-anak",
        ["kids", "kid-", "anak", "junior", "florence", "qnq-v"],
        3,
    ),
    (
        "Smartwatch",
        ["garmin-forerunner", "garmin-venu", "garmin-instinct", "amazfit", "suunto", "huawei-watch"],
        4,
    ),
    (
        "Jam Tangan Luxury",
        ["tissot-", "hamilton-", "mido-", "orient-star", "longines-", "oris-", "seiko-presage"],
        4,
    ),
    (
        "Strap & Aksesoris",
        ["watch-winder", "watch-box", "tali-jam", "hirsch-", "barton-", "hadley-roma", "strap-jam", "band-20", "band-22"],
        4,
    ),
]


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", " ", raw)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def parse_number_mm(val: str | None) -> float | None:
    if not val:
        return None
    m = re.search(r"(\d+(?:\.\d+)?)\s*mm", val.lower())
    if m:
        return float(m.group(1))
    m2 = re.search(r"(\d+(?:\.\d+)?)", val)
    return float(m2.group(1)) if m2 else None


def parse_water_atm(val: str | None) -> int:
    if not val:
        return 3
    low = val.lower()
    m_atm = re.search(r"(\d+)\s*(?:atm|bar)", low)
    if m_atm:
        return int(m_atm.group(1))
    m_meter = re.search(r"(\d+)\s*m(?:eter|eters)?", low)
    if m_meter:
        meters = int(m_meter.group(1))
        return max(1, meters // 10)
    return 3


def normalize_movement(val: str | None, name: str) -> str:
    joined = f"{val or ''} {name}".lower()
    if any(k in joined for k in ("smart", "garmin", "amazfit", "gps", "amoled", "wear os")):
        return "smart"
    if any(k in joined for k in ("solar", "eco-drive", "tough solar")):
        return "solar"
    if any(k in joined for k in ("automatic", "mechanical", "manual winding", "self-winding")):
        return "automatic"
    return "quartz"


def normalize_strap(val: str | None, name: str) -> str:
    joined = f"{val or ''} {name}".lower()
    if "titanium" in joined:
        return "titanium"
    if any(k in joined for k in ("leather", "kulit", "calf", "croco")):
        return "leather"
    if any(k in joined for k in ("rubber", "silicone", "resin", "fkm", "karet", "polyurethane")):
        return "rubber"
    if any(k in joined for k in ("nylon", "canvas", "nato", "fabric", "textile")):
        return "nylon"
    return "stainless_steel"


def resolve_category(
    hint_category: str,
    name: str,
    gender: str,
    price: float,
    is_watches: bool,
) -> str:
    low_name = name.lower()
    low_gender = gender.lower()

    if not is_watches or any(k in low_name for k in ("tali jam", "watch winder", "winder", "watch box", "kotak jam", "spring bar", "hirsch", "barton")):
        return "Strap & Aksesoris"
    if any(k in low_name for k in ("smartwatch", "garmin", "amazfit", "suunto", "coros", "huawei watch")):
        return "Smartwatch"
    if any(k in low_gender for k in ("anak", "kid", "child")) or any(k in low_name for k in ("kids", "anak", "junior")):
        return "Jam Tangan Anak-anak"
    if hint_category == "Jam Tangan Luxury" and price >= 4_500_000:
        return "Jam Tangan Luxury"
    if any(k in low_gender for k in ("wanita", "women", "female", "ladies")):
        return "Jam Tangan Wanita"
    if any(k in low_gender for k in ("pria", "men", "male")):
        if price >= 7_000_000 and any(b in low_name for b in ("tissot", "hamilton", "mido", "longines", "oris", "orient star")):
            return "Jam Tangan Luxury"
        return "Jam Tangan Pria"
    return hint_category


def extract_specs_dict(spec_groups: list[dict[str, Any]]) -> dict[str, str]:
    flat: dict[str, str] = {}
    for group in spec_groups:
        for row in group.get("data") or []:
            key = str(row.get("name") or "").strip()
            raw_val = (row.get("value") or {}).get("value")
            if isinstance(raw_val, list):
                val = ", ".join(str(x).strip() for x in raw_val if str(x).strip())
            else:
                val = str(raw_val or "").strip()
            if key and val and key not in flat:
                flat[key] = val
    return flat


def parse_product_page(url: str, html_text: str, hint_category: str) -> dict[str, Any] | None:
    m = re.search(r"window\.__cache\s*=\s*(\{.*?\});?\s*</script>", html_text, re.S)
    if not m:
        return None
    cache = json.loads(m.group(1))
    rq = cache.get("ROOT_QUERY") or {}

    pdp: dict[str, Any] = {}
    gallery: list[dict[str, Any]] = []
    prod_info: dict[str, Any] = {}

    for k, v in rq.items():
        if not isinstance(v, dict):
            continue
        if k.startswith("getPdp("):
            pdp = v.get("result") or {}
        elif k.startswith("getPdpGallery("):
            res = v.get("result")
            if isinstance(res, list):
                gallery = res
        elif k.startswith("getProductInformation("):
            prod_info = v.get("result") or {}

    name = str(pdp.get("productName") or "").strip()
    price = float(pdp.get("price") or 0)
    if not name or price <= 0:
        return None

    spec_groups = prod_info.get("specification") or []
    flat_specs = extract_specs_dict(spec_groups)
    is_watches = bool(prod_info.get("isWatches", True))

    brand_raw = pdp.get("brand")
    if isinstance(brand_raw, dict):
        brand = str(brand_raw.get("name") or "").strip()
    else:
        brand = str(brand_raw or "").strip()
    if not brand:
        brand = flat_specs.get("Brand") or name.split()[0]

    gender = flat_specs.get("Gender", "")
    category = resolve_category(hint_category, name, gender, price, is_watches)

    image_url: str | None = None
    for item in gallery:
        imgs = item.get("images") if isinstance(item, dict) else None
        if isinstance(imgs, dict):
            image_url = imgs.get("l") or imgs.get("m") or imgs.get("s")
            if image_url:
                break

    movement = normalize_movement(flat_specs.get("Movement"), name)
    strap_material = normalize_strap(flat_specs.get("Strap Material"), name)
    water_atm = parse_water_atm(flat_specs.get("Water Resistant"))
    case_diameter = parse_number_mm(flat_specs.get("Case Diameter"))
    lug_width = parse_number_mm(flat_specs.get("Lug Width") or str(pdp.get("lugWidth") or ""))
    case_material = flat_specs.get("Case Material", "Stainless Steel")
    glass = flat_specs.get("Glass Material", "Mineral Crystal")
    style = flat_specs.get("Style", "")
    model_no = flat_specs.get("Model No.") or str(pdp.get("sku") or "")

    hypoallergenic = any(
        k in f"{case_material} {strap_material} {name}".lower()
        for k in ("titanium", "rubber", "silicone", "resin", "ceramic")
    )

    specs_json: dict[str, Any] = {
        "model_no": model_no,
        "movement": movement,
        "water_resistance_atm": water_atm,
        "strap_material": strap_material,
        "case_material": case_material.lower().replace(" ", "_"),
        "glass": glass.lower().replace(" ", "_"),
        "hypoallergenic": hypoallergenic,
    }
    if case_diameter:
        specs_json["case_diameter_mm"] = int(round(case_diameter))
    if lug_width:
        specs_json["lug_width_mm"] = int(round(lug_width))
    elif category != "Strap & Aksesoris":
        specs_json["lug_width_mm"] = 20
    if style:
        specs_json["style"] = style.lower()
    if category == "Strap & Aksesoris":
        specs_json["accessory_type"] = "winder_and_care" if "winder" in name.lower() or "box" in name.lower() else "strap"
        if lug_width:
            specs_json["compatible_lug_width_mm"] = [int(round(lug_width))]
        else:
            specs_json["compatible_lug_width_mm"] = [20, 22]

    raw_desc = strip_html(pdp.get("description"))
    if len(raw_desc) < 25:
        parts = [f"{brand} {model_no}".strip()]
        if style:
            parts.append(f"gaya {style}")
        if category != "Strap & Aksesoris":
            parts.append(f"mesin {movement}")
            if case_diameter:
                parts.append(f"diameter casing {int(round(case_diameter))} mm")
            parts.append(f"ketahanan air {water_atm} ATM")
            parts.append(f"tali {strap_material.replace('_', ' ')}")
        deskripsi = f"{name}. Spesifikasi utama: {', '.join(parts)}."
    else:
        deskripsi = raw_desc[:600]

    tags_set = {
        brand.lower(),
        movement,
        strap_material,
        category.lower().split()[-1],
    }
    if style:
        tags_set.add(style.lower())
    if water_atm >= 20:
        tags_set.add("diver")
        tags_set.add("200m")
    if hypoallergenic:
        tags_set.add("hypoallergenic")
    if lug_width:
        tags_set.add(f"{int(round(lug_width))}mm")
    tags = sorted(t for t in tags_set if t and len(t) <= 30)

    raw_stock = int(pdp.get("stock") or 0)
    stock = raw_stock if raw_stock > 0 else 5
    min_stock = 3 if price < 5_000_000 else 2
    reorder_point = min_stock * 2

    product_id = str(uuid.uuid5(uuid.NAMESPACE_URL, url))
    return {
        "product_id": product_id,
        "nama_barang": name[:250],
        "kategori": category,
        "harga": int(round(price)),
        "stok": stock,
        "deskripsi": deskripsi,
        "gambar_url": image_url,
        "tags": tags,
        "brand": brand[:100],
        "minimum_stok": min_stock,
        "reorder_point": reorder_point,
        "specs": specs_json,
        "source_url": url,
    }


def sql_str(val: str | None) -> str:
    if val is None:
        return "null"
    escaped = val.replace("'", "''")
    return f"'{escaped}'"


def generate_seed_sql(products: list[dict[str, Any]]) -> str:
    lines = [
        "-- ============================================================================",
        "-- MARKETPLACE PRODUCT SEED DATA (SCRAPED FROM JAMTANGAN.COM) — DEWA JAM",
        f"-- Total produk: {len(products)} SKU lintas 6 kategori",
        "-- Jalankan di Supabase SQL Editor (idempotent dengan ON CONFLICT)",
        "-- ============================================================================",
        "",
        "create schema if not exists toko_jam;",
        "",
        "alter table toko_jam.products",
        "  add column if not exists specs jsonb not null default '{}'::jsonb,",
        "  add column if not exists minimum_stok integer default 0,",
        "  add column if not exists reorder_point integer default 0;",
        "",
        "insert into toko_jam.products",
        "  (product_id, nama_barang, kategori, harga, stok, deskripsi, gambar_url, tags, brand, minimum_stok, reorder_point, specs)",
        "values",
    ]
    value_blocks = []
    for p in products:
        tags_sql = "array[" + ", ".join(sql_str(t) for t in p["tags"]) + "]::text[]" if p["tags"] else "'{}'::text[]"
        specs_sql = sql_str(json.dumps(p["specs"], ensure_ascii=False)) + "::jsonb"
        block = (
            "  (\n"
            f"    {sql_str(p['product_id'])},\n"
            f"    {sql_str(p['nama_barang'])},\n"
            f"    {sql_str(p['kategori'])},\n"
            f"    {p['harga']},\n"
            f"    {p['stok']},\n"
            f"    {sql_str(p['deskripsi'])},\n"
            f"    {sql_str(p['gambar_url'])},\n"
            f"    {tags_sql},\n"
            f"    {sql_str(p['brand'])},\n"
            f"    {p['minimum_stok']},\n"
            f"    {p['reorder_point']},\n"
            f"    {specs_sql}\n"
            "  )"
        )
        value_blocks.append(block)
    lines.append(",\n".join(value_blocks))
    lines.extend(
        [
            "on conflict (product_id) do update set",
            "  nama_barang = excluded.nama_barang,",
            "  kategori = excluded.kategori,",
            "  harga = excluded.harga,",
            "  stok = excluded.stok,",
            "  deskripsi = excluded.deskripsi,",
            "  gambar_url = excluded.gambar_url,",
            "  tags = excluded.tags,",
            "  brand = excluded.brand,",
            "  minimum_stok = excluded.minimum_stok,",
            "  reorder_point = excluded.reorder_point,",
            "  specs = excluded.specs,",
            "  updated_at = now();",
            "",
            "-- Estimasi HPP awal (65% dari harga jual) untuk produk yang belum memiliki HPP di MIS/EIS",
            "insert into toko_jam.mis_product_costs (cost_id, product_id, harga_beli, berlaku_dari, catatan)",
            "select gen_random_uuid(), p.product_id, round(p.harga * 0.65), current_date, 'Seed estimasi HPP dari katalog jamtangan.com'",
            "from toko_jam.products p",
            "where p.product_id in (",
            "  " + ",\n  ".join(sql_str(p["product_id"]) for p in products),
            ")",
            "and not exists (",
            "  select 1 from toko_jam.mis_product_costs c where c.product_id = p.product_id",
            ");",
            "",
            "notify pgrst, 'reload schema';",
        ]
    )
    return "\n".join(lines) + "\n"


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Mengunduh sitemap produk ready: {SITEMAP_READY_URL}")

    with httpx.Client(headers=HEADERS, follow_redirects=True, timeout=20) as client:
        sm_resp = client.get(SITEMAP_READY_URL)
        sm_resp.raise_for_status()
        all_urls = re.findall(r"<loc>([^<]+)</loc>", sm_resp.text)
        print(f"Total URL di sitemap-ready.xml: {len(all_urls)}")

        selected: list[tuple[str, str]] = []
        seen_urls: set[str] = set()

        for cat_name, keywords, target_count in CATEGORY_CANDIDATE_FILTERS:
            matched_for_cat: list[str] = []
            # Ambil maks 2 URL per keyword agar brand & model beragam
            for kw in keywords:
                kw_hits = 0
                for u in all_urls:
                    if u in seen_urls:
                        continue
                    if kw in u.lower():
                        matched_for_cat.append(u)
                        seen_urls.add(u)
                        kw_hits += 1
                        if kw_hits >= 2 or len(matched_for_cat) >= target_count + 2:
                            break
                if len(matched_for_cat) >= target_count + 2:
                    break
            for u in matched_for_cat[: target_count + 2]:
                selected.append((cat_name, u))

        print(f"Kandidat terpilih untuk di-scrape: {len(selected)} halaman produk")
        products: list[dict[str, Any]] = []
        per_category_count: dict[str, int] = {}
        limits = {cat: limit for cat, _, limit in CATEGORY_CANDIDATE_FILTERS}

        for hint_cat, url in selected:
            if per_category_count.get(hint_cat, 0) >= limits[hint_cat]:
                continue
            try:
                resp = client.get(url)
                if resp.status_code != 200:
                    continue
                item = parse_product_page(url, resp.text, hint_cat)
                if not item:
                    continue
                actual_cat = item["kategori"]
                if per_category_count.get(actual_cat, 0) >= limits.get(actual_cat, 6) + 1:
                    continue
                products.append(item)
                per_category_count[actual_cat] = per_category_count.get(actual_cat, 0) + 1
                print(f"  [OK] [{actual_cat}] {item['nama_barang']} | Rp {item['harga']:,}")
                time.sleep(0.35)
            except Exception as exc:
                print(f"  [SKIP] {url}: {exc}")

    # Simpan JSON
    json_path = DATA_DIR / "jamtangan_products.json"
    json_path.write_text(json.dumps(products, ensure_ascii=False, indent=2), encoding="utf-8")

    # Simpan CSV
    csv_path = DATA_DIR / "jamtangan_products.csv"
    fieldnames = [
        "product_id",
        "nama_barang",
        "kategori",
        "brand",
        "harga",
        "stok",
        "minimum_stok",
        "reorder_point",
        "gambar_url",
        "tags",
        "specs",
        "deskripsi",
        "source_url",
    ]
    with csv_path.open("w", encoding="utf-8", newline="") as fp:
        writer = csv.DictWriter(fp, fieldnames=fieldnames)
        writer.writeheader()
        for p in products:
            writer.writerow(
                {
                    **p,
                    "tags": ", ".join(p["tags"]),
                    "specs": json.dumps(p["specs"], ensure_ascii=False),
                }
            )

    # Simpan SQL Seed
    sql_path = DATA_DIR / "jamtangan_products_seed.sql"
    sql_path.write_text(generate_seed_sql(products), encoding="utf-8")

    print("\n=== RINGKASAN HASIL SCRAPING ===")
    print(f"Total produk berhasil diambil: {len(products)}")
    for cat, cnt in sorted(per_category_count.items()):
        print(f"  - {cat}: {cnt} SKU")
    print(f"Output JSON : {json_path}")
    print(f"Output CSV  : {csv_path}")
    print(f"Output SQL  : {sql_path}")


if __name__ == "__main__":
    main()
