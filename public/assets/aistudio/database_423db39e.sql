-- ============================================================================
-- PENYETAN 234 — SUPER APP
-- Skema Database MySQL / MariaDB untuk Laragon + phpMyAdmin
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `penyetan234_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `penyetan234_db`;

-- ============================================================================
-- 1. AUTENTIKASI, ALLOWLIST AKUN & SESI
-- ============================================================================

CREATE TABLE IF NOT EXISTS `allowed_accounts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(191) NOT NULL,
  `label` VARCHAR(120) NOT NULL DEFAULT '',
  `role` ENUM('user', 'admin', 'pimpinan') NOT NULL DEFAULT 'user',
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `added_by` VARCHAR(191) NOT NULL DEFAULT 'system',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_allowed_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(191) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `display_name` VARCHAR(120) NOT NULL,
  `role` ENUM('user', 'admin', 'pimpinan') NOT NULL DEFAULT 'user',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_login_at` DATETIME NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `token` VARCHAR(128) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_session_token` (`token`),
  KEY `idx_session_user` (`user_id`),
  CONSTRAINT `fk_session_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. MASTER KATEGORI BELANJA HARIAN
-- ============================================================================

CREATE TABLE IF NOT EXISTS `categories` (
  `id` VARCHAR(40) NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `rekap_title` VARCHAR(100) NOT NULL,
  `monthly_title` VARCHAR(100) NOT NULL,
  `cost_group` ENUM('bahan_baku_1', 'bahan_baku_2', 'gas_arang', 'supplies', 'lainnya') NOT NULL,
  `column_side` ENUM('left', 'right') NOT NULL DEFAULT 'left',
  `min_print_rows` INT UNSIGNED NOT NULL DEFAULT 5,
  `allow_inline_name_edit` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. BELANJA HARIAN & ITEM BELANJA
-- ============================================================================

CREATE TABLE IF NOT EXISTS `daily_shopping_sheets` (
  `id` VARCHAR(80) NOT NULL,
  `date_iso` DATE NOT NULL,
  `month_key` CHAR(7) NOT NULL, -- Format: YYYY-MM
  `date_label` VARCHAR(120) NOT NULL,
  `belanja_sore` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `bensin` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `parkir` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `uang_makan` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `modal_belanja` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `disusun_oleh` VARCHAR(100) NOT NULL DEFAULT '',
  `diperiksa_oleh` VARCHAR(100) NOT NULL DEFAULT '',
  `disetujui_oleh` VARCHAR(100) NOT NULL DEFAULT '',
  `updated_by` INT UNSIGNED NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sheet_date` (`date_iso`),
  KEY `idx_sheet_month` (`month_key`),
  CONSTRAINT `fk_sheet_user` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `daily_shopping_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sheet_id` VARCHAR(80) NOT NULL,
  `item_key` VARCHAR(100) NOT NULL, -- ID katalog / custom item
  `category_id` VARCHAR(40) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `unit` VARCHAR(40) NOT NULL DEFAULT 'pcs',
  `sisa` VARCHAR(40) NOT NULL DEFAULT '',
  `beli` VARCHAR(40) NOT NULL DEFAULT '',
  `jml` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `is_custom` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sheet_item` (`sheet_id`, `item_key`),
  KEY `idx_item_cat` (`category_id`),
  CONSTRAINT `fk_item_sheet` FOREIGN KEY (`sheet_id`) REFERENCES `daily_shopping_sheets` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_item_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. STOK AKHIR BULANAN, STOK MATANG & SAMBAL, MONITORING STOK HARIAN
-- ============================================================================

CREATE TABLE IF NOT EXISTS `monthly_stock_meta` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `item_key` VARCHAR(100) NOT NULL,
  `stok_awal` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `stok_awal_override` DECIMAL(12,3) NULL DEFAULT NULL,
  `pakai_target` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `stok_akhir_override` DECIMAL(12,3) NULL DEFAULT NULL,
  `harga_override` DECIMAL(15,2) NULL DEFAULT NULL,
  `custom_category_id` VARCHAR(40) NULL DEFAULT NULL,
  `custom_name` VARCHAR(150) NULL DEFAULT NULL,
  `custom_unit` VARCHAR(40) NULL DEFAULT NULL,
  `is_custom` TINYINT(1) NOT NULL DEFAULT 0,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_month_item` (`month_key`, `item_key`),
  KEY `idx_msm_month` (`month_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `matang_sambal_rows` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `row_key` VARCHAR(100) NOT NULL,
  `section` ENUM('matang', 'sambal', 'celupan') NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `unit` VARCHAR(40) NOT NULL DEFAULT 'porsi',
  `stok_awal_override` DECIMAL(12,3) NULL DEFAULT NULL,
  `pakai` DECIMAL(12,3) NULL DEFAULT NULL,
  `stok_akhir` DECIMAL(12,3) NULL DEFAULT NULL,
  `price` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `note` VARCHAR(255) NOT NULL DEFAULT '',
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ms_month_row` (`month_key`, `row_key`),
  KEY `idx_ms_month` (`month_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `monitoring_stok_templates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `item_key` VARCHAR(100) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mon_tpl` (`month_key`, `item_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `monitoring_stok_daily` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `day_num` TINYINT UNSIGNED NOT NULL, -- 1..31
  `item_key` VARCHAR(100) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `stok_awal` DECIMAL(12,3) NULL DEFAULT NULL,
  `buat` DECIMAL(12,3) NULL DEFAULT NULL,
  `stok_akhir` DECIMAL(12,3) NULL DEFAULT NULL,
  `plu` DECIMAL(12,3) NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mon_day_item` (`month_key`, `day_num`, `item_key`),
  KEY `idx_mon_month_day` (`month_key`, `day_num`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. BAHAN BAKU RUSAK & KONSUMSI KARYAWAN
-- ============================================================================

CREATE TABLE IF NOT EXISTS `karyawan_rusak_months` (
  `month_key` CHAR(7) NOT NULL,
  `karyawan_mess` INT UNSIGNED NOT NULL DEFAULT 0,
  `karyawan_luar_mess` INT UNSIGNED NOT NULL DEFAULT 0,
  `hari_mess` INT UNSIGNED NOT NULL DEFAULT 0,
  `hari_luar_mess` INT UNSIGNED NOT NULL DEFAULT 0,
  `beras_price_override` DECIMAL(15,2) NULL DEFAULT NULL,
  `gula_price_override` DECIMAL(15,2) NULL DEFAULT NULL,
  `teh_poci_price_override` DECIMAL(15,2) NULL DEFAULT NULL,
  `teh_gopek_price_override` DECIMAL(15,2) NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`month_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karyawan_rusak_rows` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `row_type` ENUM('bumbu', 'test_food', 'praktek', 'rusak') NOT NULL,
  `row_key` VARCHAR(100) NOT NULL,
  `linked_item_id` VARCHAR(100) NULL DEFAULT NULL,
  `cost_group` ENUM('bahan_baku_1', 'bahan_baku_2') NULL DEFAULT NULL,
  `name` VARCHAR(150) NOT NULL,
  `unit` VARCHAR(40) NOT NULL DEFAULT 'pcs',
  `qty` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `default_price` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `price_override` DECIMAL(15,2) NULL DEFAULT NULL,
  `note` VARCHAR(255) NOT NULL DEFAULT '',
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_kr_row` (`month_key`, `row_type`, `row_key`),
  CONSTRAINT `fk_kr_month` FOREIGN KEY (`month_key`) REFERENCES `karyawan_rusak_months` (`month_key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. DAFTAR HARGA MASTER & KONFIGURASI HPP MENU
-- ============================================================================

CREATE TABLE IF NOT EXISTS `daftar_harga_items` (
  `id` VARCHAR(100) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `unit` VARCHAR(40) NOT NULL DEFAULT 'pcs',
  `harga` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `harga_override` DECIMAL(15,2) NULL DEFAULT NULL,
  `porsi` DECIMAL(12,3) NULL DEFAULT NULL,
  `note` VARCHAR(255) NOT NULL DEFAULT '',
  `linked_item_id` VARCHAR(100) NULL DEFAULT NULL,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Menyimpan payload konfigurasi HPP Sayuran, Sambal, Lauk, Naskot secara fleksibel
CREATE TABLE IF NOT EXISTS `hpp_configs` (
  `config_type` ENUM('hpp_sayuran', 'hpp_sambal', 'hpp_lauk', 'hpp_naskot') NOT NULL,
  `payload_json` LONGTEXT NOT NULL,
  `updated_by` INT UNSIGNED NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`config_type`),
  CONSTRAINT `fk_hpp_user` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. MODUL KHUSUS PIMPINAN (GAJI, SLIP GAJI, ABSENSI, LEMBUR, IZIN/SAKIT)
-- ============================================================================

CREATE TABLE IF NOT EXISTS `pimpinan_payroll_months` (
  `month_key` CHAR(7) NOT NULL,
  -- Metadata Slip Gaji
  `slip_cabang` VARCHAR(120) NOT NULL DEFAULT 'PENYETAN 234 BANDUNG',
  `slip_bulan_label` VARCHAR(80) NOT NULL DEFAULT '',
  `slip_tanggal_cetak` VARCHAR(60) NOT NULL DEFAULT '',
  `slip_jabatan_penandatangan` VARCHAR(100) NOT NULL DEFAULT 'HRD / Pimpinan',
  `slip_nama_penandatangan` VARCHAR(100) NOT NULL DEFAULT '',
  -- Pengaturan Jurnal & Omset
  `holding_jamkes` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `omset_label` VARCHAR(100) NOT NULL DEFAULT 'Asumsi Omset',
  `asumsi_omset` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `rata_rata_hari` INT UNSIGNED NOT NULL DEFAULT 30,
  -- Metadata Absensi Bulanan
  `absen_period_label` VARCHAR(100) NOT NULL DEFAULT '',
  `absen_days_in_month` TINYINT UNSIGNED NOT NULL DEFAULT 30,
  `absen_start_weekday_idx` TINYINT UNSIGNED NOT NULL DEFAULT 0, -- 0=Min .. 6=Sab
  `updated_by` INT UNSIGNED NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`month_key`),
  CONSTRAINT `fk_payroll_user` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `pimpinan_payroll_employees` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `emp_key` VARCHAR(80) NOT NULL,
  `nama` VARCHAR(150) NOT NULL,
  `bagian` VARCHAR(100) NOT NULL DEFAULT '',
  `tgl_masuk` VARCHAR(40) NOT NULL DEFAULT '',
  `lepas_training` VARCHAR(40) NOT NULL DEFAULT '',
  `masa_kerja` VARCHAR(60) NOT NULL DEFAULT '',
  `kontrak_ke` INT UNSIGNED NOT NULL DEFAULT 0,
  -- Indikator Absensi
  `cnt_lembur` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `cnt_snd` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `cnt_sd` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `cnt_izin` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `cnt_alfa` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `cnt_tlt` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `cnt_jam` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `cnt_hari` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  -- Penghasilan
  `gaji_pokok` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_penyetaraan` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_lain` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_ops` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_istri` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_anak` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_masa_kerja` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_kslmtn` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_kasir` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_pulsa` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_komp_mess` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_t4_tinggal` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tunj_jamkes` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `lembur_rp` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tgl_merah_rp` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  -- Potongan
  `is_auto_zakat` TINYINT(1) NOT NULL DEFAULT 0,
  `pot_is_override` DECIMAL(15,2) NULL DEFAULT NULL,
  `pot_jamkes` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_hari` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_jam` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_telat` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_sakit` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_ijin` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_alfa` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_bon` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_hutang` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_bmt` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `pot_bpjs` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  -- Saldo & Keterangan
  `saldo_hut_kry` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `angs_bmt_ke` VARCHAR(60) NOT NULL DEFAULT '',
  `keterangan_kontrak` VARCHAR(150) NOT NULL DEFAULT '',
  `naskot_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_month_emp` (`month_key`, `emp_key`),
  CONSTRAINT `fk_emp_month` FOREIGN KEY (`month_key`) REFERENCES `pimpinan_payroll_months` (`month_key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `pimpinan_absensi_grid` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `emp_key` VARCHAR(80) NOT NULL,
  `day_num` TINYINT UNSIGNED NOT NULL, -- 1..31
  `status_code` ENUM('', 'OFF', 'IZIN', 'SD', 'SND', 'ALFA', 'CUTI', 'SO') NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_absen_cell` (`month_key`, `emp_key`, `day_num`),
  CONSTRAINT `fk_absen_month` FOREIGN KEY (`month_key`) REFERENCES `pimpinan_payroll_months` (`month_key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `pimpinan_lembur_rows` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `row_key` VARCHAR(80) NOT NULL,
  `tanggal` VARCHAR(40) NOT NULL DEFAULT '',
  `nama_karyawan` VARCHAR(150) NOT NULL DEFAULT '',
  `mulai` VARCHAR(20) NOT NULL DEFAULT '',
  `selesai` VARCHAR(20) NOT NULL DEFAULT '',
  `durasi_jam` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `alasan` VARCHAR(255) NOT NULL DEFAULT '',
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lembur_row` (`month_key`, `row_key`),
  CONSTRAINT `fk_lembur_month` FOREIGN KEY (`month_key`) REFERENCES `pimpinan_payroll_months` (`month_key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `pimpinan_izin_sakit_rows` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `month_key` CHAR(7) NOT NULL,
  `row_key` VARCHAR(80) NOT NULL,
  `tanggal` VARCHAR(40) NOT NULL DEFAULT '',
  `nama_karyawan` VARCHAR(150) NOT NULL DEFAULT '',
  `sakit` VARCHAR(40) NOT NULL DEFAULT '',
  `izin` VARCHAR(40) NOT NULL DEFAULT '',
  `alfa` VARCHAR(40) NOT NULL DEFAULT '',
  `alasan` VARCHAR(255) NOT NULL DEFAULT '',
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_izin_row` (`month_key`, `row_key`),
  CONSTRAINT `fk_izin_month` FOREIGN KEY (`month_key`) REFERENCES `pimpinan_payroll_months` (`month_key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 8. DATA SEED AWAL (KATEGORI & AKUN DEFAULT)
-- ============================================================================

INSERT INTO `categories`
  (`id`, `title`, `rekap_title`, `monthly_title`, `cost_group`, `column_side`, `min_print_rows`, `allow_inline_name_edit`, `sort_order`)
VALUES
  ('sayuran', 'SAYURAN', 'Sayuran', 'SAYURAN', 'bahan_baku_1', 'left', 74, 0, 1),
  ('minuman', 'MINUMAN', 'Buah dan Minuman', 'BUAH/MINUMAN', 'bahan_baku_1', 'right', 17, 0, 2),
  ('daging', 'DAGING/IKAN/FROZEN FOOD', 'Daging dan Ikan', 'DAGING/IKAN/TELUR', 'bahan_baku_1', 'left', 28, 0, 3),
  ('gudang', 'GUDANG', 'Gudang', 'GUDANG', 'bahan_baku_1', 'right', 34, 0, 4),
  ('es_softdrink', 'ES & SOFT DRINK', 'Es & Soft Drink', 'ES & SOFT DRINK', 'bahan_baku_1', 'right', 7, 0, 5),
  ('supplies', 'SUPPLIES', 'Supplies', 'SUPPLIES', 'supplies', 'right', 58, 0, 6),
  ('bumbu', 'BUMBU', 'Bumbu', 'BUMBU', 'bahan_baku_1', 'right', 16, 0, 7),
  ('biang', 'BIANG', 'Biang', 'BIANG', 'bahan_baku_2', 'right', 4, 0, 8),
  ('gas_arang', 'GAS & ARANG', 'Gas & Arang', 'GAS & ARANG', 'gas_arang', 'right', 3, 0, 9),
  ('sayuran_karyawan', 'SAYURAN KARYAWAN', 'Sayuran Karyawan', 'SAYURAN KARYAWAN', 'lainnya', 'left', 5, 1, 10),
  ('lain_lain', 'LAIN-LAIN', 'Lain-Lain', 'LAIN-LAIN', 'lainnya', 'left', 9, 1, 11)
ON DUPLICATE KEY UPDATE `title` = VALUES(`title`);

-- Catatan Password Seed:
-- Hash di bawah adalah bcrypt untuk password: "password123"
-- Segera ganti lewat menu "Akun Terpilih" setelah login!
INSERT INTO `allowed_accounts` (`email`, `label`, `role`, `active`, `added_by`) VALUES
  ('admin@penyetan234.local', 'Administrator Utama', 'admin', 1, 'system'),
  ('pimpinan@penyetan234.local', 'Pimpinan Cabang', 'pimpinan', 1, 'system'),
  ('operator@penyetan234.local', 'Operator Belanja', 'user', 1, 'system')
ON DUPLICATE KEY UPDATE `active` = 1;

INSERT INTO `users` (`email`, `password_hash`, `display_name`, `role`, `is_active`) VALUES
  ('admin@penyetan234.local', '$2b$10$DgKh5iOvgiJCNNFB228rCetmOA9PHHsPPEFzbx6GifOjUa9UDuAZ2', 'Admin 234', 'admin', 1),
  ('pimpinan@penyetan234.local', '$2b$10$DgKh5iOvgiJCNNFB228rCetmOA9PHHsPPEFzbx6GifOjUa9UDuAZ2', 'Pimpinan 234', 'pimpinan', 1),
  ('operator@penyetan234.local', '$2b$10$DgKh5iOvgiJCNNFB228rCetmOA9PHHsPPEFzbx6GifOjUa9UDuAZ2', 'Operator 234', 'user', 1)
ON DUPLICATE KEY UPDATE `is_active` = 1, `password_hash` = VALUES(`password_hash`);

SET FOREIGN_KEY_CHECKS = 1;
