-- ============================================================================
-- MARKETPLACE PRODUCT SEED DATA (SCRAPED FROM JAMTANGAN.COM) — DEWA JAM
-- Total produk: 20 SKU lintas 6 kategori
-- Jalankan di Supabase SQL Editor (idempotent dengan ON CONFLICT)
-- ============================================================================

create schema if not exists toko_jam;

alter table toko_jam.products
  add column if not exists specs jsonb not null default '{}'::jsonb,
  add column if not exists minimum_stok integer default 0,
  add column if not exists reorder_point integer default 0;

insert into toko_jam.products
  (product_id, nama_barang, kategori, harga, stok, deskripsi, gambar_url, tags, brand, minimum_stok, reorder_point, specs)
values
  (
    '2c8ab779-ce1d-5667-b9e2-33a3abcc9593',
    'Seiko 5 Sports SRP287K1 Automatic Black Dial Black Stainless Steel Strap',
    'Jam Tangan Pria',
    2983000,
    1,
    'Seiko 5 Sports SRP287K1 Automatic Black Dial Black Stainless Steel Strap. Spesifikasi utama: Seiko SRP287K1, gaya Sport, mesin automatic, diameter casing 46 mm, ketahanan air 10 ATM, tali stainless steel.',
    'https://assets.jamtangan.com/images/product/seiko/SRP287K1/1l.jpg',
    array['22mm', 'automatic', 'pria', 'seiko', 'sport', 'stainless_steel']::text[],
    'Seiko',
    3,
    6,
    '{"model_no": "SRP287K1", "movement": "automatic", "water_resistance_atm": 10, "strap_material": "stainless_steel", "case_material": "stainless_steel", "glass": "hardlex_crystal", "hypoallergenic": false, "case_diameter_mm": 46, "lug_width_mm": 22, "style": "sport"}'::jsonb
  ),
  (
    '27b78557-cc84-5125-98bd-7b46b34d67d8',
    'Seiko 5 Sports SRP670K1 Automatic Black Dial Black Stainless Steel Strap',
    'Jam Tangan Pria',
    2741000,
    3,
    'Seiko 5 Sports SRP670K1 Automatic Black Dial Black Stainless Steel Strap. Spesifikasi utama: Seiko SRP670K1, gaya Sport, mesin automatic, diameter casing 44 mm, ketahanan air 10 ATM, tali stainless steel.',
    'https://assets.jamtangan.com/images/product/seiko/SRP670K1/1l.jpg',
    array['22mm', 'automatic', 'pria', 'seiko', 'sport', 'stainless_steel']::text[],
    'Seiko',
    3,
    6,
    '{"model_no": "SRP670K1", "movement": "automatic", "water_resistance_atm": 10, "strap_material": "stainless_steel", "case_material": "stainless_steel", "glass": "hardlex_crystal", "hypoallergenic": false, "case_diameter_mm": 44, "lug_width_mm": 22, "style": "sport"}'::jsonb
  ),
  (
    '5776a781-b52e-5048-9568-0e55cceeea02',
    'Citizen Promaster BN0190-15E Marine Men Black Dial Black Rubber Strap',
    'Jam Tangan Pria',
    3485000,
    5,
    'Citizen Promaster BN0190-15E Marine Men Black Dial Black Rubber Strap. Spesifikasi utama: CITIZEN BN0190-15E, gaya Diver, mesin solar, diameter casing 44 mm, ketahanan air 20 ATM, tali rubber.',
    'https://assets.jamtangan.com/images/product/citizen/BN0190-15E/1l.jpg',
    array['200m', '22mm', 'citizen', 'diver', 'hypoallergenic', 'pria', 'rubber', 'solar']::text[],
    'CITIZEN',
    3,
    6,
    '{"model_no": "BN0190-15E", "movement": "solar", "water_resistance_atm": 20, "strap_material": "rubber", "case_material": "stainless_steel", "glass": "crystal_glass", "hypoallergenic": true, "case_diameter_mm": 44, "lug_width_mm": 22, "style": "diver"}'::jsonb
  ),
  (
    '5d0b5853-07d2-59d6-b9fc-4c703f0b18fc',
    'Citizen Promaster NY0040-09W Fugu Automatic Divers 200M Light Green Dial Black Rubber Strap',
    'Jam Tangan Pria',
    6500000,
    5,
    'Citizen Promaster NY0040-09W Fugu Automatic Divers 200M Light Green Dial Black Rubber Strap. Spesifikasi utama: CITIZEN NY0040-09W, gaya Diver, mesin automatic, diameter casing 42 mm, ketahanan air 20 ATM, tali rubber.',
    'https://assets.jamtangan.com/images/product/citizen/NY0040-09W/1l.jpg',
    array['200m', '20mm', 'automatic', 'citizen', 'diver', 'hypoallergenic', 'pria', 'rubber']::text[],
    'CITIZEN',
    2,
    4,
    '{"model_no": "NY0040-09W", "movement": "automatic", "water_resistance_atm": 20, "strap_material": "rubber", "case_material": "stainless_steel", "glass": "mineral_crystal", "hypoallergenic": true, "case_diameter_mm": 42, "lug_width_mm": 20, "style": "diver"}'::jsonb
  ),
  (
    '20c6af23-eba2-5d3d-a079-be52f1bc5550',
    'Seiko Prospex SUN049P1 Land Kinetic GMT Black Dial Stainless Steel Strap',
    'Jam Tangan Pria',
    4199000,
    5,
    'Seiko Prospex SUN049P1 Land Kinetic GMT Black Dial Stainless Steel Strap. Spesifikasi utama: Seiko SUN049P1, gaya Field, mesin quartz, diameter casing 45 mm, ketahanan air 10 ATM, tali stainless steel.',
    'https://assets.jamtangan.com/images/product/seiko/SUN049P1/1l.jpg',
    array['20mm', 'field', 'pria', 'quartz', 'seiko', 'stainless_steel']::text[],
    'Seiko',
    3,
    6,
    '{"model_no": "SUN049P1", "movement": "quartz", "water_resistance_atm": 10, "strap_material": "stainless_steel", "case_material": "stainless_steel", "glass": "hardlex_crystal", "hypoallergenic": false, "case_diameter_mm": 45, "lug_width_mm": 20, "style": "field"}'::jsonb
  ),
  (
    'ba2cb4e3-2087-53b0-b4bc-b674021ac5ff',
    'Casio General LQ-139L-4B2DF Ladies White Dial Pink Pastel Leather Band',
    'Jam Tangan Wanita',
    332000,
    5,
    'Casio General LQ-139L-4B2DF Ladies White Dial Pink Pastel Leather Band. Spesifikasi utama: Casio Standard LQ-139L-4B2DF, gaya Casual, mesin quartz, diameter casing 25 mm, ketahanan air 3 ATM, tali leather.',
    'https://assets.jamtangan.com/images/product/casio/LQ-139L-4B2DF/1l.jpg',
    array['11mm', 'casio standard', 'casual', 'hypoallergenic', 'leather', 'quartz', 'wanita']::text[],
    'Casio Standard',
    3,
    6,
    '{"model_no": "LQ-139L-4B2DF", "movement": "quartz", "water_resistance_atm": 3, "strap_material": "leather", "case_material": "plastic_/_resin", "glass": "resin_glass/spherical_glass", "hypoallergenic": true, "case_diameter_mm": 25, "lug_width_mm": 11, "style": "casual"}'::jsonb
  ),
  (
    'f2630840-c3f6-52a9-94d7-eb3788843260',
    'Casio General LQ-139L-6BDF Youth Ladies White Dial Purple Pastel Leather Band',
    'Jam Tangan Wanita',
    344000,
    5,
    'Casio General LQ-139L-6BDF Youth Ladies White Dial Purple Pastel Leather Band. Spesifikasi utama: Casio Standard LQ-139L-6BDF, gaya Casual, mesin quartz, diameter casing 25 mm, ketahanan air 3 ATM, tali leather.',
    'https://assets.jamtangan.com/images/product/casio/LQ-139L-6BDF/1l.jpg',
    array['11mm', 'casio standard', 'casual', 'hypoallergenic', 'leather', 'quartz', 'wanita']::text[],
    'Casio Standard',
    3,
    6,
    '{"model_no": "LQ-139L-6BDF", "movement": "quartz", "water_resistance_atm": 3, "strap_material": "leather", "case_material": "plastic_/_resin", "glass": "resin_glass/spherical_glass", "hypoallergenic": true, "case_diameter_mm": 25, "lug_width_mm": 11, "style": "casual"}'::jsonb
  ),
  (
    '5289bf88-59f3-528d-ada9-9bf1ffb11692',
    'Alexandre Christie AC 8493 LS LRGBA Ladies Black Dial Black Leather Strap',
    'Jam Tangan Wanita',
    980000,
    4,
    'Alexandre Christie AC 8493 LS LRGBA Ladies Black Dial Black Leather Strap. Spesifikasi utama: Alexandre Christie ACF-8493-LSLRGBA, gaya Dress, mesin quartz, diameter casing 32 mm, ketahanan air 3 ATM, tali leather.',
    'https://assets.jamtangan.com/images/product/alexandre-christie/ACF-8493-LSLRGBA/1l.jpg',
    array['alexandre christie', 'dress', 'leather', 'quartz', 'wanita']::text[],
    'Alexandre Christie',
    3,
    6,
    '{"model_no": "ACF-8493-LSLRGBA", "movement": "quartz", "water_resistance_atm": 3, "strap_material": "leather", "case_material": "stainless_steel", "glass": "mineral_crystal", "hypoallergenic": false, "case_diameter_mm": 32, "lug_width_mm": 20, "style": "dress"}'::jsonb
  ),
  (
    'fb24c72f-760a-55ac-878b-45b3e0a6706e',
    'Alexandre Christie AC 8493 LS LRGSL Ladies Silver Dial Brown Leather Strap',
    'Jam Tangan Wanita',
    980000,
    4,
    'Alexandre Christie AC 8493 LS LRGSL Ladies Silver Dial Brown Leather Strap. Spesifikasi utama: Alexandre Christie ACF-8493-LSLRGSL, gaya Dress, mesin quartz, diameter casing 32 mm, ketahanan air 3 ATM, tali leather.',
    'https://assets.jamtangan.com/images/product/alexandre-christie/ACF-8493-LSLRGSL/1l.jpg',
    array['alexandre christie', 'dress', 'leather', 'quartz', 'wanita']::text[],
    'Alexandre Christie',
    3,
    6,
    '{"model_no": "ACF-8493-LSLRGSL", "movement": "quartz", "water_resistance_atm": 3, "strap_material": "leather", "case_material": "stainless_steel", "glass": "mineral_crystal", "hypoallergenic": false, "case_diameter_mm": 32, "lug_width_mm": 20, "style": "dress"}'::jsonb
  ),
  (
    'a29d781a-c01e-5437-950a-29e16b35158a',
    'Garmin Forerunner 265 010-02810-50 Smartwatch Music Digital Dial Black Rubber Band',
    'Smartwatch',
    5999000,
    2,
    'Garmin Forerunner 265 010-02810-50 Smartwatch Music Digital Dial Black Rubber Band. Spesifikasi utama: GARMIN 010-02810-50, gaya Smart Watch, mesin smart, diameter casing 46 mm, ketahanan air 5 ATM, tali rubber.',
    'https://assets.jamtangan.com/images/product/garmin/010-02810-50/1l.jpg',
    array['22mm', 'garmin', 'hypoallergenic', 'rubber', 'smart', 'smart watch', 'smartwatch']::text[],
    'GARMIN',
    2,
    4,
    '{"model_no": "010-02810-50", "movement": "smart", "water_resistance_atm": 5, "strap_material": "rubber", "case_material": "polymer", "glass": "corning_gorilla_glass", "hypoallergenic": true, "case_diameter_mm": 46, "lug_width_mm": 22, "style": "smart watch"}'::jsonb
  ),
  (
    'b591acb5-556e-59fc-b85a-5ac751c7415d',
    'Garmin Forerunner 265S 010-02810-53 Smartwatch Music Digital Dial Black Rubber Strap',
    'Smartwatch',
    5999000,
    5,
    'Garmin Forerunner 265S 010-02810-53 Smartwatch Music Digital Dial Black Rubber Strap. Spesifikasi utama: GARMIN 010-02810-53, gaya Smart Watch, mesin smart, diameter casing 42 mm, ketahanan air 5 ATM, tali rubber.',
    'https://assets.jamtangan.com/images/product/garmin/010-02810-53/1l.jpg',
    array['18mm', 'garmin', 'hypoallergenic', 'rubber', 'smart', 'smart watch', 'smartwatch']::text[],
    'GARMIN',
    2,
    4,
    '{"model_no": "010-02810-53", "movement": "smart", "water_resistance_atm": 5, "strap_material": "rubber", "case_material": "polymer", "glass": "corning_gorilla_glass", "hypoallergenic": true, "case_diameter_mm": 42, "lug_width_mm": 18, "style": "smart watch"}'::jsonb
  ),
  (
    '5295d9ab-e5a5-5ed6-b5c5-2b4ee2c3a9d4',
    'Garmin Venu 3 010-02784-51 Smartwatch Digital Dial Black Silicone Band',
    'Smartwatch',
    6199000,
    5,
    'Garmin Venu 3 010-02784-51 Smartwatch Digital Dial Black Silicone Band. Spesifikasi utama: GARMIN 010-02784-51, gaya Smart Watch, mesin smart, diameter casing 45 mm, ketahanan air 5 ATM, tali rubber.',
    'https://assets.jamtangan.com/images/product/garmin/010-02784-51/1l.jpg',
    array['22mm', 'garmin', 'hypoallergenic', 'rubber', 'smart', 'smart watch', 'smartwatch']::text[],
    'GARMIN',
    2,
    4,
    '{"model_no": "010-02784-51", "movement": "smart", "water_resistance_atm": 5, "strap_material": "rubber", "case_material": "polymer", "glass": "corning_gorilla_glass", "hypoallergenic": true, "case_diameter_mm": 45, "lug_width_mm": 22, "style": "smart watch"}'::jsonb
  ),
  (
    'ced1e9d2-b05b-5c95-b0c0-03b620255f10',
    'Garmin Venu 3S 010-02785-50 Smartwatch Digital Dial Pebble Gray Silicone Band',
    'Smartwatch',
    6199000,
    5,
    'Garmin Venu 3S 010-02785-50 Smartwatch Digital Dial Pebble Gray Silicone Band. Spesifikasi utama: GARMIN 010-02785-50, gaya Smart Watch, mesin smart, diameter casing 41 mm, ketahanan air 5 ATM, tali rubber.',
    'https://assets.jamtangan.com/images/product/garmin/010-02785-50/1l.jpg',
    array['18mm', 'garmin', 'hypoallergenic', 'rubber', 'smart', 'smart watch', 'smartwatch']::text[],
    'GARMIN',
    2,
    4,
    '{"model_no": "010-02785-50", "movement": "smart", "water_resistance_atm": 5, "strap_material": "rubber", "case_material": "polymer", "glass": "corning_gorilla_glass", "hypoallergenic": true, "case_diameter_mm": 41, "lug_width_mm": 18, "style": "smart watch"}'::jsonb
  ),
  (
    '1ab09a9b-fbb7-5d3e-94dc-69febfa86078',
    'Tissot T-Classic T087.207.55.117.00 Automatic Mother Of Pearl Dial Titanium Strap',
    'Jam Tangan Luxury',
    8994000,
    1,
    'Tissot T-Classic T087.207.55.117.00 Automatic Mother Of Pearl Dial Titanium Strap. Spesifikasi utama: TISSOT T087.207.55.117.00, gaya Dress, mesin automatic, diameter casing 32 mm, ketahanan air 5 ATM, tali titanium.',
    'https://assets.jamtangan.com/images/product/tissot/T087.207.55.117.00/1l.jpg',
    array['22mm', 'automatic', 'dress', 'hypoallergenic', 'luxury', 'tissot', 'titanium']::text[],
    'TISSOT',
    2,
    4,
    '{"model_no": "T087.207.55.117.00", "movement": "automatic", "water_resistance_atm": 5, "strap_material": "titanium", "case_material": "titanium", "glass": "sapphire_crystal", "hypoallergenic": true, "case_diameter_mm": 32, "lug_width_mm": 22, "style": "dress"}'::jsonb
  ),
  (
    'c1af50c6-e306-5e61-a2cd-1be8ef2f49c4',
    'TISSOT T-Touch T075.220.17.047.00 Solar Digital Analog Blue Dial White Silicone Strap',
    'Jam Tangan Luxury',
    8159000,
    2,
    'TISSOT T-Touch T075.220.17.047.00 Solar Digital Analog Blue Dial White Silicone Strap. Spesifikasi utama: TISSOT T075.220.17.047.00, gaya Casual, mesin solar, diameter casing 38 mm, ketahanan air 10 ATM, tali rubber.',
    'https://assets.jamtangan.com/images/product/tissot/T075.220.17.047.00/1l.jpg',
    array['18mm', 'casual', 'hypoallergenic', 'luxury', 'rubber', 'solar', 'tissot']::text[],
    'TISSOT',
    2,
    4,
    '{"model_no": "T075.220.17.047.00", "movement": "solar", "water_resistance_atm": 10, "strap_material": "rubber", "case_material": "stainless_steel", "glass": "sapphire_crystal", "hypoallergenic": true, "case_diameter_mm": 38, "lug_width_mm": 18, "style": "casual"}'::jsonb
  ),
  (
    'c6e44207-05b2-5e4e-adaa-af0fa0e9b89b',
    'Hamilton Jazzmaster H32586881 Auto Chrono Men Grey Dial Grey Leather Strap',
    'Jam Tangan Luxury',
    22776000,
    1,
    'Hamilton Jazzmaster H32586881 Auto Chrono Men Grey Dial Grey Leather Strap. Spesifikasi utama: Hamilton H32586881, gaya Sport, mesin automatic, diameter casing 42 mm, ketahanan air 10 ATM, tali leather.',
    'https://assets.jamtangan.com/images/product/hamilton/H32586881/1l.jpg',
    array['22mm', 'automatic', 'hamilton', 'leather', 'luxury', 'sport']::text[],
    'Hamilton',
    2,
    4,
    '{"model_no": "H32586881", "movement": "automatic", "water_resistance_atm": 10, "strap_material": "leather", "case_material": "stainless_steel", "glass": "sapphire_crystal", "hypoallergenic": false, "case_diameter_mm": 42, "lug_width_mm": 22, "style": "sport"}'::jsonb
  ),
  (
    '03239727-6b72-5c60-a14f-46eafebe4caa',
    'Hamilton American Classic H38446730 Intra-Matic Auto Chrono Black Dial Black Leather Strap',
    'Jam Tangan Luxury',
    39500000,
    1,
    'Hamilton American Classic H38446730 Intra-Matic Auto Chrono Black Dial Black Leather Strap. Spesifikasi utama: Hamilton H38446730, gaya Sport, mesin automatic, diameter casing 40 mm, ketahanan air 10 ATM, tali leather.',
    'https://assets.jamtangan.com/images/product/hamilton/H38446730/1l.jpg',
    array['20mm', 'automatic', 'hamilton', 'leather', 'luxury', 'sport']::text[],
    'Hamilton',
    2,
    4,
    '{"model_no": "H38446730", "movement": "automatic", "water_resistance_atm": 10, "strap_material": "leather", "case_material": "stainless_steel", "glass": "sapphire_crystal", "hypoallergenic": false, "case_diameter_mm": 40, "lug_width_mm": 20, "style": "sport"}'::jsonb
  ),
  (
    '77ecb43e-4744-5b70-9874-4e7e3e7c13e9',
    'Strap Jam Tangan Martini Zulu ND-5D-5B-BM-22X22 22mm Burgundy Fabric 5 Ring - Black Buckle',
    'Strap & Aksesoris',
    107000,
    5,
    'Strap Jam Tangan Martini Zulu ND-5D-5B-BM-22X22 22mm Burgundy Fabric 5 Ring - Black Buckle. Spesifikasi utama: Martini ND-5D-5B-BM-22X22.',
    'https://assets.jamtangan.com/images/product/martini/ND-5D-5B-BM-22X22/1l.jpg',
    array['22mm', 'aksesoris', 'martini', 'nylon', 'quartz']::text[],
    'Martini',
    3,
    6,
    '{"model_no": "ND-5D-5B-BM-22X22", "movement": "quartz", "water_resistance_atm": 3, "strap_material": "nylon", "case_material": "stainless_steel", "glass": "mineral_crystal", "hypoallergenic": false, "lug_width_mm": 22, "accessory_type": "strap", "compatible_lug_width_mm": [22]}'::jsonb
  ),
  (
    '962b79a9-8a56-5e05-9095-3cd6c4017938',
    'Strap Jam Tangan Martini Zulu ND-5D-5B-BM-20X20 20mm Burgundy Fabric 5 Ring - Black Buckle',
    'Strap & Aksesoris',
    107000,
    5,
    'Strap Jam Tangan Martini Zulu ND-5D-5B-BM-20X20 20mm Burgundy Fabric 5 Ring - Black Buckle. Spesifikasi utama: Martini ND-5D-5B-BM-20X20.',
    'https://assets.jamtangan.com/images/product/martini/ND-5D-5B-BM-20X20/1l.jpg',
    array['20mm', 'aksesoris', 'martini', 'nylon', 'quartz']::text[],
    'Martini',
    3,
    6,
    '{"model_no": "ND-5D-5B-BM-20X20", "movement": "quartz", "water_resistance_atm": 3, "strap_material": "nylon", "case_material": "stainless_steel", "glass": "mineral_crystal", "hypoallergenic": false, "lug_width_mm": 20, "accessory_type": "strap", "compatible_lug_width_mm": [20]}'::jsonb
  ),
  (
    '4cbc4a3a-0704-5ce3-8c1f-f0fb6f3bd7fe',
    'Casio G-Shock Gravitymaster GA-1000-4ADR Master Of G Twin Sensor Digital Compass Orange Resin Band',
    'Jam Tangan Pria',
    3572000,
    5,
    'Casio G-Shock Gravitymaster GA-1000-4ADR Master Of G Twin Sensor Digital Compass Orange Resin Band. Spesifikasi utama: G-SHOCK GA-1000-4ADR, gaya Pilot, mesin quartz, diameter casing 52 mm, ketahanan air 20 ATM, tali rubber.',
    'https://assets.jamtangan.com/images/product/g-shock/GA-1000-4ADR/1l.jpg',
    array['200m', 'diver', 'g-shock', 'hypoallergenic', 'pilot', 'pria', 'quartz', 'rubber']::text[],
    'G-SHOCK',
    3,
    6,
    '{"model_no": "GA-1000-4ADR", "movement": "quartz", "water_resistance_atm": 20, "strap_material": "rubber", "case_material": "stainless_steel_and_resin", "glass": "mineral_crystal", "hypoallergenic": true, "case_diameter_mm": 52, "lug_width_mm": 20, "style": "pilot"}'::jsonb
  )
on conflict (product_id) do update set
  nama_barang = excluded.nama_barang,
  kategori = excluded.kategori,
  harga = excluded.harga,
  stok = excluded.stok,
  deskripsi = excluded.deskripsi,
  gambar_url = excluded.gambar_url,
  tags = excluded.tags,
  brand = excluded.brand,
  minimum_stok = excluded.minimum_stok,
  reorder_point = excluded.reorder_point,
  specs = excluded.specs,
  updated_at = now();

-- Estimasi HPP awal (65% dari harga jual) untuk produk yang belum memiliki HPP di MIS/EIS
insert into toko_jam.mis_product_costs (cost_id, product_id, harga_beli, berlaku_dari, catatan)
select gen_random_uuid(), p.product_id, round(p.harga * 0.65), current_date, 'Seed estimasi HPP dari katalog jamtangan.com'
from toko_jam.products p
where p.product_id in (
  '2c8ab779-ce1d-5667-b9e2-33a3abcc9593',
  '27b78557-cc84-5125-98bd-7b46b34d67d8',
  '5776a781-b52e-5048-9568-0e55cceeea02',
  '5d0b5853-07d2-59d6-b9fc-4c703f0b18fc',
  '20c6af23-eba2-5d3d-a079-be52f1bc5550',
  'ba2cb4e3-2087-53b0-b4bc-b674021ac5ff',
  'f2630840-c3f6-52a9-94d7-eb3788843260',
  '5289bf88-59f3-528d-ada9-9bf1ffb11692',
  'fb24c72f-760a-55ac-878b-45b3e0a6706e',
  'a29d781a-c01e-5437-950a-29e16b35158a',
  'b591acb5-556e-59fc-b85a-5ac751c7415d',
  '5295d9ab-e5a5-5ed6-b5c5-2b4ee2c3a9d4',
  'ced1e9d2-b05b-5c95-b0c0-03b620255f10',
  '1ab09a9b-fbb7-5d3e-94dc-69febfa86078',
  'c1af50c6-e306-5e61-a2cd-1be8ef2f49c4',
  'c6e44207-05b2-5e4e-adaa-af0fa0e9b89b',
  '03239727-6b72-5c60-a14f-46eafebe4caa',
  '77ecb43e-4744-5b70-9874-4e7e3e7c13e9',
  '962b79a9-8a56-5e05-9095-3cd6c4017938',
  '4cbc4a3a-0704-5ce3-8c1f-f0fb6f3bd7fe'
)
and not exists (
  select 1 from toko_jam.mis_product_costs c where c.product_id = p.product_id
);

notify pgrst, 'reload schema';
