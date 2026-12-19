-- =============================================================================
-- Penyetan 234 Super App — Skema PostgreSQL Supabase (Migrasi Bertahap)
-- =============================================================================
-- Cara pakai:
-- 1. Buka Supabase Dashboard -> SQL Editor -> New Query
-- 2. Tempel seluruh isi file ini lalu klik Run
-- 3. Isi Environment Variables di Vercel / .env lokal:
--      SUPABASE_URL=https://<project-ref>.supabase.co
--      SUPABASE_SERVICE_ROLE_KEY=<service_role_key>   (KHUSUS server, jangan VITE_*)
--      SUPABASE_MIGRATION_PHASE=1                    (1 = Tahap 1, 2 = Tahap 1+2, 3 = Semua)
--
-- Catatan Keamanan:
-- - Seluruh tabel mengaktifkan Row Level Security (RLS) TANPA policy publik
--   (`USING (true)` dilarang). Semua akses data melalui endpoint server
--   `/api/db/supabase` yang memverifikasi token Firebase Auth (RS256) dan peran
--   akun (admin, pimpinan, kasir, karyawan, user) sebelum menggunakan
--   service_role key di sisi server.
-- =============================================================================

-- Fungsi trigger untuk memperbarui kolom updated_at otomatis
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- TAHAP 1: Akun, Profil, Monitoring Peralatan & Monitoring Kebersihan
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.allowed_accounts (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  label text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'user'
    CHECK (role IN ('user', 'admin', 'pimpinan', 'kasir', 'karyawan')),
  active boolean NOT NULL DEFAULT true,
  added_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_allowed_accounts_email_lower
  ON public.allowed_accounts (lower(email));

CREATE TABLE IF NOT EXISTS public.user_profiles (
  uid text PRIMARY KEY,
  email text NOT NULL,
  display_name text NOT NULL DEFAULT 'Operator',
  role text NOT NULL DEFAULT 'user'
    CHECK (role IN ('user', 'admin', 'pimpinan', 'kasir', 'karyawan')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.monitoring_peralatan (
  month_key text PRIMARY KEY
    CHECK (month_key ~ '^\d{4}-\d{2}$'),
  daily jsonb NOT NULL DEFAULT '{}'::jsonb,
  monthly jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by_uid text NOT NULL DEFAULT '',
  updated_by_email text NOT NULL DEFAULT '',
  updated_by_role text NOT NULL DEFAULT 'karyawan'
    CHECK (updated_by_role IN ('user', 'admin', 'pimpinan', 'kasir', 'karyawan')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.monitoring_kebersihan (
  month_key text PRIMARY KEY
    CHECK (month_key ~ '^\d{4}-\d{2}$'),
  areas jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by_uid text NOT NULL DEFAULT '',
  updated_by_email text NOT NULL DEFAULT '',
  updated_by_role text NOT NULL DEFAULT 'karyawan'
    CHECK (updated_by_role IN ('user', 'admin', 'pimpinan', 'kasir', 'karyawan')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- TAHAP 2: Belanja Bersama (Kasir), Workspace Bulanan & Konfigurasi HPP/Harga
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.shared_belanja (
  month_key text PRIMARY KEY
    CHECK (month_key ~ '^\d{4}-\d{2}$'),
  source_owner_uid text,
  sheets jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by_uid text NOT NULL DEFAULT '',
  updated_by_email text NOT NULL DEFAULT '',
  updated_by_role text NOT NULL DEFAULT 'user'
    CHECK (updated_by_role IN ('user', 'admin', 'pimpinan', 'kasir', 'karyawan')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_months (
  owner_id text NOT NULL,
  month_key text NOT NULL
    CHECK (month_key ~ '^\d{4}-\d{2}$'),
  sheets jsonb NOT NULL DEFAULT '[]'::jsonb,
  monthly_stock jsonb NOT NULL DEFAULT '{}'::jsonb,
  matang_sambal jsonb,
  karyawan_rusak jsonb,
  monitoring_stok jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, month_key)
);

CREATE INDEX IF NOT EXISTS idx_workspace_months_owner
  ON public.workspace_months (owner_id, month_key DESC);

CREATE TABLE IF NOT EXISTS public.workspace_configs (
  owner_id text NOT NULL,
  config_type text NOT NULL
    CHECK (config_type IN ('daftar_harga', 'hpp_sayuran', 'hpp_sambal', 'hpp_lauk', 'hpp_naskot', 'sync_meta')),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, config_type)
);

-- =============================================================================
-- TAHAP 3: Ruang Pimpinan (Payroll, Slip, Jadwal Sif & Absensi RFID)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.pimpinan_payroll (
  month_key text PRIMARY KEY
    CHECK (month_key ~ '^\d{4}-\d{2}$'),
  employees jsonb NOT NULL DEFAULT '[]'::jsonb,
  slip_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  jurnal_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  absensi jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by_uid text NOT NULL DEFAULT '',
  updated_by_email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pimpinan_rfid_cards (
  uid text PRIMARY KEY,
  nama text NOT NULL DEFAULT '-',
  bagian text NOT NULL DEFAULT '',
  keterangan text NOT NULL DEFAULT '',
  jk text NOT NULL DEFAULT '',
  is_vip boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  shift_override text NOT NULL DEFAULT 'AUTO'
    CHECK (shift_override IN ('AUTO', 'Pagi', 'Siang', 'Malam')),
  employee_id text,
  last_tap_date_iso text,
  last_tap_time_wib text,
  last_tap_status text,
  total_taps integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pimpinan_rfid_logs (
  id text PRIMARY KEY,
  uid text NOT NULL,
  nama text NOT NULL DEFAULT '-',
  bagian text NOT NULL DEFAULT '',
  keterangan text NOT NULL DEFAULT '',
  jk text NOT NULL DEFAULT '',
  date_iso text NOT NULL,
  month_key text NOT NULL
    CHECK (month_key ~ '^\d{4}-\d{2}$'),
  time_wib text NOT NULL DEFAULT '00:00:00',
  timestamp_ms bigint NOT NULL DEFAULT 0,
  shift text NOT NULL DEFAULT 'Non'
    CHECK (shift IN ('Pagi', 'Siang', 'Malam', 'Non')),
  tap_type text NOT NULL DEFAULT 'MASUK'
    CHECK (tap_type IN ('MASUK', 'PULANG')),
  status text NOT NULL DEFAULT 'ONTIME'
    CHECK (status IN ('ONTIME', 'TERLAMBAT', 'VIP', 'PULANG')),
  late_minutes integer NOT NULL DEFAULT 0,
  is_vip boolean NOT NULL DEFAULT false,
  employee_id text,
  source text NOT NULL DEFAULT 'pimpinan_web',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pimpinan_rfid_logs_month
  ON public.pimpinan_rfid_logs (month_key, timestamp_ms DESC);

CREATE INDEX IF NOT EXISTS idx_pimpinan_rfid_logs_date
  ON public.pimpinan_rfid_logs (date_iso, uid);

CREATE TABLE IF NOT EXISTS public.pimpinan_rfid_config (
  id text PRIMARY KEY,
  shift_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  device_keys jsonb NOT NULL DEFAULT '[]'::jsonb,
  fonnte_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by_uid text NOT NULL DEFAULT '',
  updated_by_email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- Trigger updated_at
-- =============================================================================
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'allowed_accounts',
    'user_profiles',
    'monitoring_peralatan',
    'monitoring_kebersihan',
    'shared_belanja',
    'workspace_months',
    'workspace_configs',
    'pimpinan_payroll',
    'pimpinan_rfid_cards',
    'pimpinan_rfid_logs',
    'pimpinan_rfid_config'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END;
$$;

-- =============================================================================
-- Row Level Security (Default-Deny untuk akses publik/anon)
-- Server-side /api/db/supabase memakai SUPABASE_SERVICE_ROLE_KEY setelah
-- memverifikasi token Firebase Auth dan role pengguna.
-- =============================================================================
ALTER TABLE public.allowed_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitoring_peralatan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitoring_kebersihan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_belanja ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_months ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pimpinan_payroll ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pimpinan_rfid_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pimpinan_rfid_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pimpinan_rfid_config ENABLE ROW LEVEL SECURITY;

-- Cabut akses langsung dari role anon & authenticated ke tabel privat
REVOKE ALL ON TABLE
  public.allowed_accounts,
  public.user_profiles,
  public.monitoring_peralatan,
  public.monitoring_kebersihan,
  public.shared_belanja,
  public.workspace_months,
  public.workspace_configs,
  public.pimpinan_payroll,
  public.pimpinan_rfid_cards,
  public.pimpinan_rfid_logs,
  public.pimpinan_rfid_config
FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;

GRANT ALL ON TABLE
  public.allowed_accounts,
  public.user_profiles,
  public.monitoring_peralatan,
  public.monitoring_kebersihan,
  public.shared_belanja,
  public.workspace_months,
  public.workspace_configs,
  public.pimpinan_payroll,
  public.pimpinan_rfid_cards,
  public.pimpinan_rfid_logs,
  public.pimpinan_rfid_config
TO service_role;

GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Seed awal akun Admin Utama agar langsung bisa login pada Tahap 1
INSERT INTO public.allowed_accounts (id, email, label, role, active, added_by)
VALUES (
  'barokah234_hrd_gmail_com',
  'barokah234.hrd@gmail.com',
  'Admin Utama (HRD)',
  'admin',
  true,
  'barokah234.hrd@gmail.com'
)
ON CONFLICT (id) DO NOTHING;
