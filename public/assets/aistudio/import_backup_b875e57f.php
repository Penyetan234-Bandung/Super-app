<?php
declare(strict_types=1);

@ini_set('memory_limit', '256M');
@set_time_limit(300);

// === KONFIGURASI DATABASE LARAGON ===
$dbHost = '127.0.0.1';
$dbPort = '3306';
$dbName = 'penyetan234_db';
$dbUser = 'root';
$dbPass = '';

function h(string $s): string {
    return htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
}

function numOrNull($v): ?float {
    return ($v === null || $v === '') ? null : (float)$v;
}

function safeStr($v, string $default = ''): string {
    return is_string($v) ? $v : (is_numeric($v) ? (string)$v : $default);
}

$messages = [];
$errors = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_FILES['backup_json'])) {
    if ($_FILES['backup_json']['error'] !== UPLOAD_ERR_OK) {
        $errors[] = 'Gagal mengunggah file JSON.';
    } else {
        $raw = file_get_contents($_FILES['backup_json']['tmp_name']);
        $decoded = json_decode($raw ?: '', true);
        if (!is_array($decoded) || !isset($decoded['data']) || !is_array($decoded['data'])) {
            $errors[] = 'Format file JSON tidak valid. Pastikan berasal dari skrip backup Penyetan 234.';
        } else {
            $data = $decoded['data'];

            try {
                $pdo = new PDO(
                    "mysql:host={$dbHost};port={$dbPort};dbname={$dbName};charset=utf8mb4",
                    $dbUser,
                    $dbPass,
                    [
                        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    ]
                );

                $pdo->beginTransaction();
                $stats = [
                    'sheets' => 0,
                    'sheet_items' => 0,
                    'monthly_stock' => 0,
                    'matang_sambal' => 0,
                    'monitoring_stok_days' => 0,
                    'karyawan_rusak_months' => 0,
                    'daftar_harga' => 0,
                    'hpp_configs' => 0,
                    'pimpinan_months' => 0,
                    'pimpinan_employees' => 0,
                ];

                // 1. BELANJA HARIAN (sheets + items)
                $sheets = $data['penyetan234_shopping_sheets_v1'] ?? [];
                if (is_array($sheets)) {
                    $stmtSheet = $pdo->prepare("
                        INSERT INTO daily_shopping_sheets
                        (id, date_iso, month_key, date_label, belanja_sore, bensin, parkir, uang_makan, modal_belanja, disusun_oleh, diperiksa_oleh, disetujui_oleh)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          month_key = VALUES(month_key),
                          date_label = VALUES(date_label),
                          belanja_sore = VALUES(belanja_sore),
                          bensin = VALUES(bensin),
                          parkir = VALUES(parkir),
                          uang_makan = VALUES(uang_makan),
                          modal_belanja = VALUES(modal_belanja),
                          disusun_oleh = VALUES(disusun_oleh),
                          diperiksa_oleh = VALUES(diperiksa_oleh),
                          disetujui_oleh = VALUES(disetujui_oleh)
                    ");
                    $stmtDelItems = $pdo->prepare("DELETE FROM daily_shopping_items WHERE sheet_id = ?");
                    $stmtItem = $pdo->prepare("
                        INSERT INTO daily_shopping_items
                        (sheet_id, item_key, category_id, name, unit, sisa, beli, jml, is_custom, sort_order)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          category_id = VALUES(category_id),
                          name = VALUES(name),
                          unit = VALUES(unit),
                          sisa = VALUES(sisa),
                          beli = VALUES(beli),
                          jml = VALUES(jml),
                          is_custom = VALUES(is_custom),
                          sort_order = VALUES(sort_order)
                    ");

                    foreach ($sheets as $s) {
                        $dateISO = safeStr($s['dateISO'] ?? '');
                        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateISO)) continue;
                        $sheetId = safeStr($s['id'] ?? ('sheet_' . $dateISO));
                        $monthKey = substr($dateISO, 0, 7);
                        $extra = is_array($s['extraExpenses'] ?? null) ? $s['extraExpenses'] : [];
                        $sign = is_array($s['signOff'] ?? null) ? $s['signOff'] : [];

                        $stmtSheet->execute([
                            $sheetId,
                            $dateISO,
                            $monthKey,
                            safeStr($s['dateLabel'] ?? $dateISO),
                            (float)($extra['belanjaSore'] ?? 0),
                            (float)($extra['bensin'] ?? 0),
                            (float)($extra['parkir'] ?? 0),
                            (float)($extra['uangMakan'] ?? 0),
                            (float)($s['modalBelanja'] ?? 0),
                            safeStr($sign['disusunOleh'] ?? ''),
                            safeStr($sign['diperiksaOleh'] ?? ''),
                            safeStr($sign['disetujuiOleh'] ?? ''),
                        ]);
                        $stats['sheets']++;

                        $actualIdStmt = $pdo->prepare("SELECT id FROM daily_shopping_sheets WHERE date_iso = ?");
                        $actualIdStmt->execute([$dateISO]);
                        $actualSheetId = (string)$actualIdStmt->fetchColumn();

                        $stmtDelItems->execute([$actualSheetId]);
                        $items = is_array($s['items'] ?? null) ? $s['items'] : [];
                        foreach ($items as $idx => $it) {
                            $stmtItem->execute([
                                $actualSheetId,
                                safeStr($it['id'] ?? ('item_' . $idx)),
                                safeStr($it['categoryId'] ?? 'lain_lain'),
                                safeStr($it['name'] ?? ''),
                                safeStr($it['unit'] ?? 'pcs'),
                                safeStr($it['sisa'] ?? ''),
                                safeStr($it['beli'] ?? ''),
                                (float)($it['jml'] ?? 0),
                                !empty($it['isCustom']) ? 1 : 0,
                                $idx + 1,
                            ]);
                            $stats['sheet_items']++;
                        }
                    }
                }

                // 2. STOK AKHIR BULANAN
                $monthlyStock = $data['penyetan234_monthly_stock_v1'] ?? [];
                if (is_array($monthlyStock)) {
                    $stmtMsm = $pdo->prepare("
                        INSERT INTO monthly_stock_meta
                        (month_key, item_key, stok_awal, stok_awal_override, pakai_target, stok_akhir_override, harga_override, custom_category_id, custom_name, custom_unit, is_custom, is_deleted)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          stok_awal = VALUES(stok_awal),
                          stok_awal_override = VALUES(stok_awal_override),
                          pakai_target = VALUES(pakai_target),
                          stok_akhir_override = VALUES(stok_akhir_override),
                          harga_override = VALUES(harga_override),
                          custom_category_id = VALUES(custom_category_id),
                          custom_name = VALUES(custom_name),
                          custom_unit = VALUES(custom_unit),
                          is_custom = VALUES(is_custom),
                          is_deleted = VALUES(is_deleted)
                    ");
                    foreach ($monthlyStock as $mk => $itemsMap) {
                        if (!preg_match('/^\d{4}-\d{2}$/', (string)$mk) || !is_array($itemsMap)) continue;
                        foreach ($itemsMap as $itemKey => $meta) {
                            if (!is_array($meta)) continue;
                            $stmtMsm->execute([
                                $mk,
                                (string)$itemKey,
                                (float)($meta['stokAwal'] ?? 0),
                                numOrNull($meta['stokAwalOverride'] ?? null),
                                (float)($meta['pakaiTarget'] ?? 0),
                                numOrNull($meta['stokAkhirOverride'] ?? null),
                                numOrNull($meta['hargaOverride'] ?? null),
                                isset($meta['customCategoryId']) ? safeStr($meta['customCategoryId']) : null,
                                isset($meta['customName']) ? safeStr($meta['customName']) : null,
                                isset($meta['customUnit']) ? safeStr($meta['customUnit']) : null,
                                !empty($meta['isCustom']) ? 1 : 0,
                                !empty($meta['isDeleted']) ? 1 : 0,
                            ]);
                            $stats['monthly_stock']++;
                        }
                    }
                }

                // 3. STOK MATANG & SAMBAL
                $matangSambal = $data['penyetan234_matang_sambal_v1'] ?? [];
                if (is_array($matangSambal)) {
                    $stmtMs = $pdo->prepare("
                        INSERT INTO matang_sambal_rows
                        (month_key, row_key, section, name, unit, stok_awal_override, pakai, stok_akhir, price, note, sort_order)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          section = VALUES(section),
                          name = VALUES(name),
                          unit = VALUES(unit),
                          stok_awal_override = VALUES(stok_awal_override),
                          pakai = VALUES(pakai),
                          stok_akhir = VALUES(stok_akhir),
                          price = VALUES(price),
                          note = VALUES(note),
                          sort_order = VALUES(sort_order)
                    ");
                    foreach ($matangSambal as $mk => $mData) {
                        if (!preg_match('/^\d{4}-\d{2}$/', (string)$mk) || !is_array($mData)) continue;
                        $rows = is_array($mData['rows'] ?? null) ? $mData['rows'] : [];
                        foreach ($rows as $idx => $r) {
                            $stmtMs->execute([
                                $mk,
                                safeStr($r['id'] ?? ('ms_' . $idx)),
                                safeStr($r['section'] ?? 'matang'),
                                safeStr($r['name'] ?? ''),
                                safeStr($r['unit'] ?? 'porsi'),
                                numOrNull($r['stokAwalOverride'] ?? null),
                                numOrNull($r['pakai'] ?? null),
                                numOrNull($r['stokAkhir'] ?? null),
                                (float)($r['price'] ?? 0),
                                safeStr($r['note'] ?? ''),
                                $idx + 1,
                            ]);
                            $stats['matang_sambal']++;
                        }
                    }
                }

                // 4. MONITORING STOK HARIAN
                $monitoringStok = $data['penyetan234_monitoring_stok_v1'] ?? [];
                if (is_array($monitoringStok)) {
                    $stmtTpl = $pdo->prepare("
                        INSERT INTO monitoring_stok_templates (month_key, item_key, name, sort_order)
                        VALUES (?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE name = VALUES(name), sort_order = VALUES(sort_order)
                    ");
                    $stmtMonDay = $pdo->prepare("
                        INSERT INTO monitoring_stok_daily (month_key, day_num, item_key, name, stok_awal, buat, stok_akhir, plu)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          name = VALUES(name),
                          stok_awal = VALUES(stok_awal),
                          buat = VALUES(buat),
                          stok_akhir = VALUES(stok_akhir),
                          plu = VALUES(plu)
                    ");
                    foreach ($monitoringStok as $mk => $monData) {
                        if (!preg_match('/^\d{4}-\d{2}$/', (string)$mk) || !is_array($monData)) continue;
                        $tpls = is_array($monData['itemTemplates'] ?? null) ? $monData['itemTemplates'] : [];
                        foreach ($tpls as $idx => $tpl) {
                            $stmtTpl->execute([$mk, safeStr($tpl['id'] ?? ('tpl_' . $idx)), safeStr($tpl['name'] ?? ''), $idx + 1]);
                        }
                        $days = is_array($monData['days'] ?? null) ? $monData['days'] : [];
                        foreach ($days as $dayNum => $dayObj) {
                            $dInt = (int)$dayNum;
                            if ($dInt < 1 || $dInt > 31 || !is_array($dayObj)) continue;
                            $dItems = is_array($dayObj['items'] ?? null) ? $dayObj['items'] : [];
                            foreach ($dItems as $idx => $it) {
                                $stmtMonDay->execute([
                                    $mk,
                                    $dInt,
                                    safeStr($it['id'] ?? ('mon_' . $idx)),
                                    safeStr($it['name'] ?? ''),
                                    numOrNull($it['stokAwal'] ?? null),
                                    numOrNull($it['buat'] ?? null),
                                    numOrNull($it['stokAkhir'] ?? null),
                                    numOrNull($it['plu'] ?? null),
                                ]);
                            }
                            $stats['monitoring_stok_days']++;
                        }
                    }
                }

                // 5. BAHAN BAKU RUSAK & KONSUMSI KARYAWAN
                $karyawanRusak = $data['penyetan234_karyawan_rusak_v1'] ?? [];
                if (is_array($karyawanRusak)) {
                    $stmtKrMonth = $pdo->prepare("
                        INSERT INTO karyawan_rusak_months
                        (month_key, karyawan_mess, karyawan_luar_mess, hari_mess, hari_luar_mess, beras_price_override, gula_price_override, teh_poci_price_override, teh_gopek_price_override)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          karyawan_mess = VALUES(karyawan_mess),
                          karyawan_luar_mess = VALUES(karyawan_luar_mess),
                          hari_mess = VALUES(hari_mess),
                          hari_luar_mess = VALUES(hari_luar_mess),
                          beras_price_override = VALUES(beras_price_override),
                          gula_price_override = VALUES(gula_price_override),
                          teh_poci_price_override = VALUES(teh_poci_price_override),
                          teh_gopek_price_override = VALUES(teh_gopek_price_override)
                    ");
                    $stmtKrRow = $pdo->prepare("
                        INSERT INTO karyawan_rusak_rows
                        (month_key, row_type, row_key, linked_item_id, cost_group, name, unit, qty, default_price, price_override, note, sort_order)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          linked_item_id = VALUES(linked_item_id),
                          cost_group = VALUES(cost_group),
                          name = VALUES(name),
                          unit = VALUES(unit),
                          qty = VALUES(qty),
                          default_price = VALUES(default_price),
                          price_override = VALUES(price_override),
                          note = VALUES(note),
                          sort_order = VALUES(sort_order)
                    ");
                    foreach ($karyawanRusak as $mk => $kr) {
                        if (!preg_match('/^\d{4}-\d{2}$/', (string)$mk) || !is_array($kr)) continue;
                        $stmtKrMonth->execute([
                            $mk,
                            (int)($kr['karyawanMess'] ?? 0),
                            (int)($kr['karyawanLuarMess'] ?? 0),
                            (int)($kr['hariMess'] ?? 0),
                            (int)($kr['hariLuarMess'] ?? 0),
                            numOrNull($kr['berasPriceOverride'] ?? null),
                            numOrNull($kr['gulaPriceOverride'] ?? null),
                            numOrNull($kr['tehPociPriceOverride'] ?? null),
                            numOrNull($kr['tehGopekPriceOverride'] ?? null),
                        ]);
                        $stats['karyawan_rusak_months']++;

                        $rowGroups = [
                            'bumbu' => $kr['bumbuRows'] ?? [],
                            'test_food' => $kr['testFoodRows'] ?? [],
                            'praktek' => $kr['praktekRows'] ?? [],
                            'rusak' => $kr['rusakRows'] ?? [],
                        ];
                        foreach ($rowGroups as $type => $rows) {
                            if (!is_array($rows)) continue;
                            foreach ($rows as $idx => $r) {
                                $stmtKrRow->execute([
                                    $mk,
                                    $type,
                                    safeStr($r['id'] ?? ($type . '_' . $idx)),
                                    isset($r['linkedItemId']) ? safeStr($r['linkedItemId']) : null,
                                    isset($r['costGroup']) ? safeStr($r['costGroup']) : null,
                                    safeStr($r['name'] ?? ''),
                                    safeStr($r['unit'] ?? 'pcs'),
                                    (float)($r['qty'] ?? 0),
                                    (float)($r['defaultPrice'] ?? ($r['price'] ?? 0)),
                                    numOrNull($r['priceOverride'] ?? null),
                                    safeStr($r['note'] ?? ''),
                                    $idx + 1,
                                ]);
                            }
                        }
                    }
                }

                // 6. DAFTAR HARGA MASTER
                $daftarHarga = $data['penyetan234_daftar_harga_v1'] ?? [];
                if (is_array($daftarHarga)) {
                    $stmtDh = $pdo->prepare("
                        INSERT INTO daftar_harga_items
                        (id, name, unit, harga, harga_override, porsi, note, linked_item_id, sort_order)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          name = VALUES(name),
                          unit = VALUES(unit),
                          harga = VALUES(harga),
                          harga_override = VALUES(harga_override),
                          porsi = VALUES(porsi),
                          note = VALUES(note),
                          linked_item_id = VALUES(linked_item_id),
                          sort_order = VALUES(sort_order)
                    ");
                    foreach ($daftarHarga as $idx => $dh) {
                        $stmtDh->execute([
                            safeStr($dh['id'] ?? ('dh_' . $idx)),
                            safeStr($dh['name'] ?? ''),
                            safeStr($dh['unit'] ?? 'pcs'),
                            (float)($dh['harga'] ?? 0),
                            numOrNull($dh['hargaOverride'] ?? null),
                            numOrNull($dh['porsi'] ?? null),
                            safeStr($dh['note'] ?? ''),
                            isset($dh['linkedItemId']) ? safeStr($dh['linkedItemId']) : null,
                            $idx + 1,
                        ]);
                        $stats['daftar_harga']++;
                    }
                }

                // 7. KONFIGURASI HPP MENU (4 modul)
                $hppMap = [
                    'hpp_sayuran' => $data['penyetan234_hpp_sayuran_v1'] ?? null,
                    'hpp_sambal' => $data['penyetan234_hpp_sambal_v1'] ?? null,
                    'hpp_lauk' => $data['penyetan234_hpp_lauk_v1'] ?? null,
                    'hpp_naskot' => $data['penyetan234_hpp_naskot_v1'] ?? null,
                ];
                $stmtHpp = $pdo->prepare("
                    INSERT INTO hpp_configs (config_type, payload_json)
                    VALUES (?, ?)
                    ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json)
                ");
                foreach ($hppMap as $cfgType => $payload) {
                    if ($payload !== null) {
                        $stmtHpp->execute([$cfgType, json_encode($payload, JSON_UNESCAPED_UNICODE)]);
                        $stats['hpp_configs']++;
                    }
                }

                // 8. RUANG PIMPINAN (GAJI, SLIP, ABSENSI, LEMBUR, IZIN/SAKIT)
                $pimpinan = $data['penyetan234_pimpinan_payroll_v1'] ?? [];
                if (is_array($pimpinan)) {
                    $stmtPmMonth = $pdo->prepare("
                        INSERT INTO pimpinan_payroll_months
                        (month_key, slip_cabang, slip_bulan_label, slip_tanggal_cetak, slip_jabatan_penandatangan, slip_nama_penandatangan, holding_jamkes, omset_label, asumsi_omset, rata_rata_hari, absen_period_label, absen_days_in_month, absen_start_weekday_idx)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          slip_cabang = VALUES(slip_cabang),
                          slip_bulan_label = VALUES(slip_bulan_label),
                          slip_tanggal_cetak = VALUES(slip_tanggal_cetak),
                          slip_jabatan_penandatangan = VALUES(slip_jabatan_penandatangan),
                          slip_nama_penandatangan = VALUES(slip_nama_penandatangan),
                          holding_jamkes = VALUES(holding_jamkes),
                          omset_label = VALUES(omset_label),
                          asumsi_omset = VALUES(asumsi_omset),
                          rata_rata_hari = VALUES(rata_rata_hari),
                          absen_period_label = VALUES(absen_period_label),
                          absen_days_in_month = VALUES(absen_days_in_month),
                          absen_start_weekday_idx = VALUES(absen_start_weekday_idx)
                    ");
                    $stmtEmp = $pdo->prepare("
                        INSERT INTO pimpinan_payroll_employees
                        (month_key, emp_key, nama, bagian, tgl_masuk, lepas_training, masa_kerja, kontrak_ke,
                         cnt_lembur, cnt_snd, cnt_sd, cnt_izin, cnt_alfa, cnt_tlt, cnt_jam, cnt_hari,
                         gaji_pokok, tunj_penyetaraan, tunj_lain, tunj_ops, tunj_istri, tunj_anak, tunj_masa_kerja,
                         tunj_kslmtn, tunj_kasir, tunj_pulsa, tunj_komp_mess, tunj_t4_tinggal, tunj_jamkes, lembur_rp, tgl_merah_rp,
                         is_auto_zakat, pot_is_override, pot_jamkes, pot_hari, pot_jam, pot_telat, pot_sakit, pot_ijin, pot_alfa, pot_bon, pot_hutang, pot_bmt, pot_bpjs,
                         saldo_hut_kry, angs_bmt_ke, keterangan_kontrak, naskot_count, sort_order)
                        VALUES (?,?,?,?,?,?,?,?, ?,?,?,?,?,?,?,?, ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, ?,?,?,?,?,?,?,?,?,?,?,?,?, ?,?,?,?,?)
                        ON DUPLICATE KEY UPDATE
                          nama=VALUES(nama), bagian=VALUES(bagian), tgl_masuk=VALUES(tgl_masuk), lepas_training=VALUES(lepas_training),
                          masa_kerja=VALUES(masa_kerja), kontrak_ke=VALUES(kontrak_ke),
                          cnt_lembur=VALUES(cnt_lembur), cnt_snd=VALUES(cnt_snd), cnt_sd=VALUES(cnt_sd), cnt_izin=VALUES(cnt_izin),
                          cnt_alfa=VALUES(cnt_alfa), cnt_tlt=VALUES(cnt_tlt), cnt_jam=VALUES(cnt_jam), cnt_hari=VALUES(cnt_hari),
                          gaji_pokok=VALUES(gaji_pokok), tunj_penyetaraan=VALUES(tunj_penyetaraan), tunj_lain=VALUES(tunj_lain),
                          tunj_ops=VALUES(tunj_ops), tunj_istri=VALUES(tunj_istri), tunj_anak=VALUES(tunj_anak), tunj_masa_kerja=VALUES(tunj_masa_kerja),
                          tunj_kslmtn=VALUES(tunj_kslmtn), tunj_kasir=VALUES(tunj_kasir), tunj_pulsa=VALUES(tunj_pulsa),
                          tunj_komp_mess=VALUES(tunj_komp_mess), tunj_t4_tinggal=VALUES(tunj_t4_tinggal), tunj_jamkes=VALUES(tunj_jamkes),
                          lembur_rp=VALUES(lembur_rp), tgl_merah_rp=VALUES(tgl_merah_rp),
                          is_auto_zakat=VALUES(is_auto_zakat), pot_is_override=VALUES(pot_is_override), pot_jamkes=VALUES(pot_jamkes),
                          pot_hari=VALUES(pot_hari), pot_jam=VALUES(pot_jam), pot_telat=VALUES(pot_telat), pot_sakit=VALUES(pot_sakit),
                          pot_ijin=VALUES(pot_ijin), pot_alfa=VALUES(pot_alfa), pot_bon=VALUES(pot_bon), pot_hutang=VALUES(pot_hutang),
                          pot_bmt=VALUES(pot_bmt), pot_bpjs=VALUES(pot_bpjs), saldo_hut_kry=VALUES(saldo_hut_kry),
                          angs_bmt_ke=VALUES(angs_bmt_ke), keterangan_kontrak=VALUES(keterangan_kontrak),
                          naskot_count=VALUES(naskot_count), sort_order=VALUES(sort_order)
                    ");
                    $stmtAbsen = $pdo->prepare("
                        INSERT INTO pimpinan_absensi_grid (month_key, emp_key, day_num, status_code)
                        VALUES (?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE status_code = VALUES(status_code)
                    ");
                    $stmtLembur = $pdo->prepare("
                        INSERT INTO pimpinan_lembur_rows (month_key, row_key, tanggal, nama_karyawan, mulai, selesai, durasi_jam, alasan, sort_order)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          tanggal=VALUES(tanggal), nama_karyawan=VALUES(nama_karyawan), mulai=VALUES(mulai),
                          selesai=VALUES(selesai), durasi_jam=VALUES(durasi_jam), alasan=VALUES(alasan), sort_order=VALUES(sort_order)
                    ");
                    $stmtIzin = $pdo->prepare("
                        INSERT INTO pimpinan_izin_sakit_rows (month_key, row_key, tanggal, nama_karyawan, sakit, izin, alfa, alasan, sort_order)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                          tanggal=VALUES(tanggal), nama_karyawan=VALUES(nama_karyawan), sakit=VALUES(sakit),
                          izin=VALUES(izin), alfa=VALUES(alfa), alasan=VALUES(alasan), sort_order=VALUES(sort_order)
                    ");

                    foreach ($pimpinan as $mk => $pm) {
                        if (!preg_match('/^\d{4}-\d{2}$/', (string)$mk) || !is_array($pm)) continue;
                        $slip = is_array($pm['slipMeta'] ?? null) ? $pm['slipMeta'] : [];
                        $jurnal = is_array($pm['jurnalSettings'] ?? null) ? $pm['jurnalSettings'] : [];
                        $abs = is_array($pm['absensi'] ?? null) ? $pm['absensi'] : [];

                        $stmtPmMonth->execute([
                            $mk,
                            safeStr($slip['cabang'] ?? 'PENYETAN 234 BANDUNG'),
                            safeStr($slip['gajiBulanLabel'] ?? $mk),
                            safeStr($slip['tanggalCetak'] ?? ''),
                            safeStr($slip['jabatanPenandatangan'] ?? ''),
                            safeStr($slip['namaPenandatangan'] ?? ''),
                            (float)($jurnal['holdingJamkes'] ?? 0),
                            safeStr($jurnal['omsetLabel'] ?? 'Asumsi Omset'),
                            (float)($jurnal['asumsiOmset'] ?? 0),
                            (int)($jurnal['rataRataHari'] ?? 30),
                            safeStr($abs['periodLabel'] ?? $mk),
                            (int)($abs['daysInMonth'] ?? 30),
                            (int)($abs['startWeekdayIdx'] ?? 0),
                        ]);
                        $stats['pimpinan_months']++;

                        $emps = is_array($pm['employees'] ?? null) ? $pm['employees'] : [];
                        foreach ($emps as $idx => $e) {
                            $stmtEmp->execute([
                                $mk, safeStr($e['id'] ?? ('emp_' . $idx)), safeStr($e['nama'] ?? ''), safeStr($e['bagian'] ?? ''),
                                safeStr($e['tglMasuk'] ?? ''), safeStr($e['lepasTraining'] ?? ''), safeStr($e['masaKerja'] ?? ''), (int)($e['kontrakKe'] ?? 0),
                                (float)($e['cntLembur'] ?? 0), (float)($e['cntSnd'] ?? 0), (float)($e['cntSd'] ?? 0), (float)($e['cntIzin'] ?? 0),
                                (float)($e['cntAlfa'] ?? 0), (float)($e['cntTlt'] ?? 0), (float)($e['cntJam'] ?? 0), (float)($e['cntHari'] ?? 0),
                                (float)($e['gajiPokok'] ?? 0), (float)($e['tunjPenyetaraan'] ?? 0), (float)($e['tunjLain'] ?? 0), (float)($e['tunjOps'] ?? 0),
                                (float)($e['tunjIstri'] ?? 0), (float)($e['tunjAnak'] ?? 0), (float)($e['tunjMasaKerja'] ?? 0), (float)($e['tunjKslmtn'] ?? 0),
                                (float)($e['tunjKasir'] ?? 0), (float)($e['tunjPulsa'] ?? 0), (float)($e['tunjKompMess'] ?? 0), (float)($e['tunjT4Tinggal'] ?? 0),
                                (float)($e['tunjJamkes'] ?? 0), (float)($e['lemburRp'] ?? 0), (float)($e['tglMerahRp'] ?? 0),
                                !empty($e['isAutoZakat']) ? 1 : 0, numOrNull($e['potIsOverride'] ?? null), (float)($e['potJamkes'] ?? 0),
                                (float)($e['potHari'] ?? 0), (float)($e['potJam'] ?? 0), (float)($e['potTelat'] ?? 0), (float)($e['potSakit'] ?? 0),
                                (float)($e['potIjin'] ?? 0), (float)($e['potAlfa'] ?? 0), (float)($e['potBon'] ?? 0), (float)($e['potHutang'] ?? 0),
                                (float)($e['potBmt'] ?? 0), (float)($e['potBpjs'] ?? 0), (float)($e['saldoHutKry'] ?? 0),
                                safeStr($e['angsBmtKe'] ?? ''), safeStr($e['keteranganKontrak'] ?? ''), (int)($e['naskotCount'] ?? 0), $idx + 1,
                            ]);
                            $stats['pimpinan_employees']++;
                        }

                        $grid = is_array($abs['grid'] ?? null) ? $abs['grid'] : [];
                        foreach ($grid as $empKey => $dayMap) {
                            if (!is_array($dayMap)) continue;
                            foreach ($dayMap as $dayNum => $code) {
                                $dInt = (int)$dayNum;
                                if ($dInt < 1 || $dInt > 31) continue;
                                $stmtAbsen->execute([$mk, (string)$empKey, $dInt, safeStr($code)]);
                            }
                        }

                        $lemburRows = is_array($abs['lemburRows'] ?? null) ? $abs['lemburRows'] : [];
                        foreach ($lemburRows as $idx => $lr) {
                            $stmtLembur->execute([
                                $mk, safeStr($lr['id'] ?? ('lmb_' . $idx)), safeStr($lr['tanggal'] ?? ''),
                                safeStr($lr['namaKaryawan'] ?? ''), safeStr($lr['mulai'] ?? ''), safeStr($lr['selesai'] ?? ''),
                                (float)($lr['durasiJam'] ?? 0), safeStr($lr['alasan'] ?? ''), $idx + 1,
                            ]);
                        }

                        $izinRows = is_array($abs['izinSakitRows'] ?? null) ? $abs['izinSakitRows'] : [];
                        foreach ($izinRows as $idx => $ir) {
                            $stmtIzin->execute([
                                $mk, safeStr($ir['id'] ?? ('izn_' . $idx)), safeStr($ir['tanggal'] ?? ''),
                                safeStr($ir['namaKaryawan'] ?? ''), safeStr($ir['sakit'] ?? ''),
                                safeStr($ir['izin'] ?? ''), safeStr($ir['alfa'] ?? ''), safeStr($ir['alasan'] ?? ''), $idx + 1,
                            ]);
                        }
                    }
                }

                $pdo->commit();
                $messages[] = "Impor berhasil! Ringkasan: {$stats['sheets']} sheet belanja ({$stats['sheet_items']} item), {$stats['monthly_stock']} stok bulanan, {$stats['matang_sambal']} baris matang/sambal, {$stats['monitoring_stok_days']} hari monitoring stok, {$stats['karyawan_rusak_months']} bulan rusak/karyawan, {$stats['daftar_harga']} item harga, {$stats['hpp_configs']} modul HPP, {$stats['pimpinan_months']} bulan payroll ({$stats['pimpinan_employees']} karyawan).";
            } catch (Throwable $e) {
                if (isset($pdo) && $pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                $errors[] = 'Gagal impor ke database: ' . $e->getMessage();
            }
        }
    }
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Import Backup JSON — Penyetan 234</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #e8eef5; color: #0f172a; padding: 32px 16px; }
    .card { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(15,23,42,.08); }
    .head { background: #1e293b; color: #fff; padding: 16px 24px; font-weight: 700; }
    .body { padding: 24px; }
    .alert { padding: 12px 14px; border-radius: 8px; margin-bottom: 16px; font-size: 14px; line-height: 1.5; }
    .ok { background: #ecfdf5; border: 1px solid #6ee7b7; color: #065f46; }
    .err { background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; }
    .warn { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; font-size: 13px; }
    button { background: #0d9488; color: #fff; border: 0; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer; }
    button:hover { background: #0f766e; }
    input[type=file] { display: block; width: 100%; padding: 10px; border: 1px dashed #94a3b8; border-radius: 8px; margin: 12px 0 18px; background: #f8fafc; }
  </style>
</head>
<body>
  <div class="card">
    <div class="head">Import Backup Penyetan 234 → MySQL (Laragon)</div>
    <div class="body">
      <?php foreach ($messages as $m): ?>
        <div class="alert ok"><?= h($m) ?></div>
      <?php endforeach; ?>
      <?php foreach ($errors as $e): ?>
        <div class="alert err"><?= h($e) ?></div>
      <?php endforeach; ?>

      <form method="post" enctype="multipart/form-data">
        <label><strong>Pilih file <code>penyetan234_backup_*.json</code>:</strong></label>
        <input type="file" name="backup_json" accept=".json,application/json" required>
        <button type="submit">Impor Sekarang ke phpMyAdmin</button>
      </form>

      <div class="alert warn" style="margin-top:20px;margin-bottom:0;">
        <strong>Penting:</strong> Setelah proses impor berhasil dan data tampil di phpMyAdmin, segera <strong>hapus file <code>import_backup.php</code></strong> ini demi keamanan server Anda.
      </div>
    </div>
  </div>
</body>
</html>