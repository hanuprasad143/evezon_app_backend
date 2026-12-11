-- Evezon schema (MySQL 8 / MariaDB 10.5+). Safe to run repeatedly.
-- scripts/migrate.js creates the database first, then runs this file.

CREATE TABLE IF NOT EXISTS warehouses (
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  name        VARCHAR(150) NOT NULL,
  district    VARCHAR(100) NOT NULL,
  state       VARCHAR(60)  NULL,
  capacity    DECIMAL(12,2) NOT NULL DEFAULT 0,
  address     VARCHAR(255) NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(40)  NOT NULL PRIMARY KEY,
  role          ENUM('admin','officer','manager','farmer') NOT NULL,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(160) NULL UNIQUE,
  phone         VARCHAR(15)  NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  village       VARCHAR(120) NULL,
  district      VARCHAR(100) NULL,
  state         VARCHAR(60)  NULL,
  address       VARCHAR(255) NULL,
  aadhaar       VARCHAR(20)  NULL,
  bank_name     VARCHAR(100) NULL,
  account_no    VARCHAR(30)  NULL,
  ifsc          VARCHAR(20)  NULL,
  officer_id    VARCHAR(40)  NULL,   -- farmer -> field officer
  warehouse_id  VARCHAR(40)  NULL,   -- manager -> warehouse
  enrolled_by   VARCHAR(40)  NULL,   -- 'self' or a user id
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_users_role (role),
  KEY ix_users_officer (officer_id),
  KEY ix_users_warehouse (warehouse_id),
  CONSTRAINT fk_users_officer   FOREIGN KEY (officer_id)   REFERENCES users(id)      ON DELETE SET NULL,
  CONSTRAINT fk_users_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS farms (
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  farmer_id   VARCHAR(40)  NOT NULL,
  name        VARCHAR(150) NOT NULL,
  area_acres  DECIMAL(10,2) NOT NULL,
  village     VARCHAR(120) NULL,
  soil        VARCHAR(40)  NULL,
  irrigation  VARCHAR(40)  NULL,
  lat         VARCHAR(30)  NULL,
  lng         VARCHAR(30)  NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_farms_farmer (farmer_id),
  CONSTRAINT fk_farms_farmer FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS crops (
  id               VARCHAR(40) NOT NULL PRIMARY KEY,
  farm_id          VARCHAR(40) NOT NULL,
  farmer_id        VARCHAR(40) NOT NULL,
  crop             VARCHAR(60) NOT NULL,
  variety          VARCHAR(80) NULL,
  area_acres       DECIMAL(10,2) NOT NULL,
  sowing_date      DATE NOT NULL,
  expected_harvest DATE NULL,
  expected_qty     DECIMAL(12,3) NOT NULL DEFAULT 0,
  status           VARCHAR(30) NOT NULL DEFAULT 'Sowing',
  registered_by    VARCHAR(40) NULL,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_crops_farm (farm_id),
  KEY ix_crops_farmer (farmer_id),
  CONSTRAINT fk_crops_farm   FOREIGN KEY (farm_id)   REFERENCES farms(id) ON DELETE CASCADE,
  CONSTRAINT fk_crops_farmer FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS crop_updates (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  crop_id     VARCHAR(40) NOT NULL,
  date        DATE NOT NULL,
  status      VARCHAR(30) NOT NULL,
  note        TEXT NULL,
  by_name     VARCHAR(120) NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_cu_crop (crop_id),
  CONSTRAINT fk_cu_crop FOREIGN KEY (crop_id) REFERENCES crops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS requests (
  id            VARCHAR(40) NOT NULL PRIMARY KEY,
  farmer_id     VARCHAR(40) NOT NULL,
  crop          VARCHAR(60) NOT NULL,
  qty           DECIMAL(12,3) NOT NULL,
  warehouse_id  VARCHAR(40) NOT NULL,
  date          DATE NOT NULL,
  note          VARCHAR(500) NULL,
  status        ENUM('Pending','Accepted','Rejected','Received') NOT NULL DEFAULT 'Pending',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_req_farmer (farmer_id),
  KEY ix_req_wh (warehouse_id),
  CONSTRAINT fk_req_farmer FOREIGN KEY (farmer_id)    REFERENCES users(id)      ON DELETE CASCADE,
  CONSTRAINT fk_req_wh     FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Goods received note: crop bought from a farmer into a warehouse. qty is in tonnes, rate in INR per kg.
CREATE TABLE IF NOT EXISTS grns (
  id            VARCHAR(40) NOT NULL PRIMARY KEY,
  warehouse_id  VARCHAR(40) NOT NULL,
  farmer_id     VARCHAR(40) NOT NULL,
  crop          VARCHAR(60) NOT NULL,
  variety       VARCHAR(80) NULL,
  grade         CHAR(1) NOT NULL,
  qty           DECIMAL(12,3) NOT NULL,
  rate          DECIMAL(12,2) NOT NULL,
  amount        DECIMAL(16,2) NOT NULL,          -- qty * 1000 * rate
  paid          DECIMAL(16,2) NOT NULL DEFAULT 0, -- sum of grn_payments (kept in step by the API)
  date          DATE NOT NULL,
  received_by   VARCHAR(40) NULL,
  request_id    VARCHAR(40) NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_grn_wh (warehouse_id),
  KEY ix_grn_farmer (farmer_id),
  CONSTRAINT fk_grn_wh     FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT,
  CONSTRAINT fk_grn_farmer FOREIGN KEY (farmer_id)    REFERENCES users(id)      ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS grn_payments (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  grn_id      VARCHAR(40) NOT NULL,
  date        DATE NOT NULL,
  amount      DECIMAL(16,2) NOT NULL,
  mode        VARCHAR(30) NOT NULL,
  txn         VARCHAR(100) NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_gp_grn (grn_id),
  CONSTRAINT fk_gp_grn FOREIGN KEY (grn_id) REFERENCES grns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sales (
  id              VARCHAR(40) NOT NULL PRIMARY KEY,
  warehouse_id    VARCHAR(40) NOT NULL,
  company         VARCHAR(100) NOT NULL,
  crop            VARCHAR(60) NOT NULL,
  qty             DECIMAL(12,3) NOT NULL,
  rate            DECIMAL(12,2) NOT NULL,
  amount          DECIMAL(16,2) NOT NULL,
  vehicle         VARCHAR(30) NULL,
  date            DATE NOT NULL,
  status          ENUM('Confirmed','Dispatched','Delivered','Cancelled') NOT NULL DEFAULT 'Confirmed',
  payment_status  ENUM('Unpaid','Partial','Paid') NOT NULL DEFAULT 'Unpaid',
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_sales_wh (warehouse_id),
  CONSTRAINT fk_sales_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Photos and videos: farmer / staff profile pictures, farm and crop cover photos, and crop-stage gallery.
-- Files live on disk (UPLOAD_DIR); this table only holds the metadata. Safe to run on an existing database.
CREATE TABLE IF NOT EXISTS media (
  id           VARCHAR(40)  NOT NULL PRIMARY KEY,
  owner_type   ENUM('user','farm','crop') NOT NULL,
  owner_id     VARCHAR(40)  NOT NULL,
  farmer_id    VARCHAR(40)  NULL,                    -- the farmer this belongs to (NULL for staff profile photos)
  purpose      ENUM('profile','cover','gallery') NOT NULL DEFAULT 'gallery',
  kind         ENUM('image','video') NOT NULL,
  mime         VARCHAR(80)  NOT NULL,
  file         VARCHAR(120) NOT NULL,                -- file name inside UPLOAD_DIR
  size_bytes   BIGINT UNSIGNED NOT NULL DEFAULT 0,
  stage        VARCHAR(30)  NULL,                    -- crop stage when the photo/video was taken
  caption      VARCHAR(255) NULL,
  uploaded_by  VARCHAR(40)  NULL,
  by_name      VARCHAR(120) NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_media_owner (owner_type, owner_id),
  KEY ix_media_farmer (farmer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Admin-editable pick lists (crops, soils, irrigation, grades, payment modes, states, buyer companies).
CREATE TABLE IF NOT EXISTS master_items (
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  category    VARCHAR(30)  NOT NULL,
  value       VARCHAR(100) NOT NULL,
  emoji       VARCHAR(16)  NULL,
  sort_order  INT          NOT NULL DEFAULT 0,
  active      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY ux_master (category, value),
  KEY ix_master_cat (category, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
