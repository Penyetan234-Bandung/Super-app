<?php
declare(strict_types=1);

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/auth.php';

applyCorsHeaders();

$pdo = getDbConnection();
$user = requireAuth($pdo);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['action'] ?? 'bootstrap');

const CAT_TO_DB = [
    'Sayuran' => 'sayuran',
    'Daging' => 'daging',
    'Supplies' => 'supplies',
    'Minuman' => 'minuman',
    'Gudang' => 'gudang',
    'Es & Softdrink' => 'es_softdrink',
    'Bumbu' => 'bumbu',
    'Biang' => 'biang',
    'Gas & Arang' => 'gas_arang',
    'Sayuran Karyawan' => 'sayuran_karyawan',
    'Lain-lain' => 'lain_lain',
];

const DB_TO_CAT = [
    'sayuran' => 'Sayuran',
    'daging' => 'Daging',
    'supplies' => 'Supplies',
    'minuman' => 'Minuman',
    'gudang' => 'Gudang',
    'es_softdrink' => 'Es & Softdrink',
    'bumbu' => 'Bumbu',
    'biang' => 'Biang',
    'gas_arang' => 'Gas & Arang',
    'sayuran_karyawan' => 'Sayuran Karyawan',
    'lain_lain' => 'Lain-lain',
];

function slugKey(string $val): string
{
    $s = strtolower(trim($val));
    $s = preg_replace('/[^a-z0-9]+/', '_', $s) ?? 'item';
    return trim($s, '_') ?: 'item';
}

function loadHppConfigSlot(PDO $pdo, string $configType): array
{
    $stmt = $pdo->prepare('SELECT payload_json FROM hpp_configs WHERE config_type = :ct LIMIT 1');
    $stmt->execute([':ct' => $configType]);
    $raw = $stmt->fetchColumn();
    if (!$raw) {
        return [];
    }
    $decoded = json_decode((string)$raw, true);
    return is_array($decoded) ? $decoded : [];
}

function saveHppConfigSlot(PDO $pdo, string $configType, array $payload, int $userId): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO hpp_configs (config_type, payload_json, updated_by)
         VALUES (:ct, :pjson, :uid)
         ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json), updated_by = VALUES(updated_by)'
    );
    $stmt->execute([
        ':ct' => $configType,
        ':pjson' => json_encode($payload, JSON_UNESCAPED_UNICODE),
        ':uid' => $userId,
    ]);
}

if ($method === 'GET' && $action === 'bootstrap') {
    $naskotSlot = loadHppConfigSlot($pdo, 'hpp_naskot');
    $shoppingAux = is_array($naskotSlot['shoppingAux'] ?? null) ? $naskotSlot['shoppingAux'] : [];
    $monitoringAux = is_array($naskotSlot['monitoringAux'] ?? null) ? $naskotSlot['monitoringAux'] : [];
    $wasteAux = is_array($naskotSlot['wasteAux'] ?? null) ? $naskotSlot['wasteAux'] : [];

    // 1. daftar_harga_items -> masterPrices
    $priceRows = $pdo->query(
        'SELECT id, name, unit, harga, harga_override, porsi, note, linked_item_id
         FROM daftar_harga_items
         ORDER BY sort_order ASC, name ASC'
    )->fetchAll();

    $masterPrices = [];
    foreach ($priceRows as $row) {
        $linked = (string)($row['linked_item_id'] ?? '');
        $isCustom = false;
        $catId = 'lain_lain';
        if (str_starts_with($linked, 'custom:')) {
            $isCustom = true;
            $catId = substr($linked, 7) ?: 'lain_lain';
        } elseif ($linked !== '') {
            $catId = $linked;
        }
        $masterPrices[] = [
            'itemKey' => (string)$row['id'],
            'name' => (string)$row['name'],
            'category' => DB_TO_CAT[$catId] ?? 'Lain-lain',
            'unit' => (string)$row['unit'],
            'basePrice' => (float)$row['harga'],
            'overridePrice' => $row['harga_override'] !== null ? (float)$row['harga_override'] : null,
            'portionYield' => $row['porsi'] !== null ? (float)$row['porsi'] : 1,
            'notes' => (string)$row['note'],
            'isCustom' => $isCustom,
        ];
    }

    // 2. daily_shopping_sheets & daily_shopping_items -> shoppingSheets
    $sheetsRaw = $pdo->query('SELECT * FROM daily_shopping_sheets ORDER BY date_iso DESC')->fetchAll();
    $stmtItems = $pdo->prepare(
        'SELECT item_key, category_id, name, unit, sisa, beli, jml, is_custom
         FROM daily_shopping_items
         WHERE sheet_id = :sid
         ORDER BY sort_order ASC, id ASC'
    );
    $sheets = [];
    foreach ($sheetsRaw as $s) {
        $dateIso = (string)$s['date_iso'];
        $stmtItems->execute([':sid' => $s['id']]);
        $rawItems = $stmtItems->fetchAll();
        $items = [];
        foreach ($rawItems as $it) {
            $items[] = [
                'category' => DB_TO_CAT[$it['category_id']] ?? 'Lain-lain',
                'itemName' => (string)$it['name'],
                'unit' => (string)$it['unit'],
                'remainingQty' => (float)$it['sisa'],
                'buyQty' => (float)$it['beli'],
                'amountRp' => (float)$it['jml'],
                'isCustom' => (int)$it['is_custom'] === 1,
            ];
        }
        $aux = is_array($shoppingAux[$dateIso] ?? null) ? $shoppingAux[$dateIso] : [];
        $sheets[$dateIso] = [
            'date' => $dateIso,
            'cashCapital' => (float)$s['modal_belanja'],
            'extraBelanjaSore' => (float)$s['belanja_sore'],
            'extraBensin' => (float)$s['bensin'],
            'extraParkir' => (float)$s['parkir'],
            'extraUangMakan' => (float)$s['uang_makan'],
            'disusunOleh' => (string)$s['disusun_oleh'],
            'diperiksaOleh' => (string)$s['diperiksa_oleh'],
            'disetujuiOleh' => (string)$s['disetujui_oleh'],
            'notes' => (string)($aux['notes'] ?? ''),
            'items' => $items,
            'extraCustom' => is_array($aux['extraCustom'] ?? null) ? $aux['extraCustom'] : [],
        ];
    }

    // 3. monthly_stock_meta -> monthlyStockEnd
    $monthlyStockEnd = [];
    $msmRows = $pdo->query(
        'SELECT * FROM monthly_stock_meta WHERE is_deleted = 0 ORDER BY month_key DESC, id ASC'
    )->fetchAll();
    foreach ($msmRows as $row) {
        $mk = (string)$row['month_key'];
        if (!isset($monthlyStockEnd[$mk])) {
            $monthlyStockEnd[$mk] = ['items' => []];
        }
        $catId = (string)($row['custom_category_id'] ?? 'lain_lain');
        $monthlyStockEnd[$mk]['items'][] = [
            'id' => (string)$row['item_key'],
            'name' => (string)($row['custom_name'] ?? $row['item_key']),
            'category' => DB_TO_CAT[$catId] ?? ($catId !== '' ? $catId : 'Lain-lain'),
            'unit' => (string)($row['custom_unit'] ?? 'pcs'),
            'initialStockOverride' => $row['stok_awal_override'] !== null ? (float)$row['stok_awal_override'] : null,
            'targetUsage' => (float)$row['pakai_target'],
            'endingStockOverride' => $row['stok_akhir_override'] !== null ? (float)$row['stok_akhir_override'] : null,
            'priceOverride' => $row['harga_override'] !== null ? (float)$row['harga_override'] : null,
            'isCustom' => (int)$row['is_custom'] === 1,
        ];
    }

    // 4. matang_sambal_rows -> cookedStock
    $cookedStock = [];
    $secMap = ['matang' => 'Stok Matang', 'sambal' => 'Sambal', 'celupan' => 'Celupan'];
    $msRows = $pdo->query('SELECT * FROM matang_sambal_rows ORDER BY month_key DESC, sort_order ASC, id ASC')->fetchAll();
    foreach ($msRows as $row) {
        $mk = (string)$row['month_key'];
        if (!isset($cookedStock[$mk])) {
            $cookedStock[$mk] = ['rows' => []];
        }
        $cookedStock[$mk]['rows'][] = [
            'id' => (string)$row['row_key'],
            'section' => $secMap[$row['section']] ?? 'Stok Matang',
            'name' => (string)$row['name'],
            'unit' => (string)$row['unit'],
            'initialStockOverride' => $row['stok_awal_override'] !== null ? (float)$row['stok_awal_override'] : null,
            'usedQty' => (float)($row['pakai'] ?? 0),
            'endingStock' => (float)($row['stok_akhir'] ?? 0),
            'unitPrice' => (float)$row['price'],
            'notes' => (string)$row['note'],
        ];
    }

    // 5. monitoring_stok_daily -> stockMonitoring
    $stockMonitoring = [];
    $monRows = $pdo->query(
        'SELECT * FROM monitoring_stok_daily ORDER BY month_key DESC, day_num DESC, id ASC'
    )->fetchAll();
    foreach ($monRows as $row) {
        $dateIso = sprintf('%s-%02d', $row['month_key'], (int)$row['day_num']);
        if (!isset($stockMonitoring[$dateIso])) {
            $stockMonitoring[$dateIso] = ['date' => $dateIso, 'rows' => []];
        }
        $rowMeta = is_array($monitoringAux[$dateIso][$row['item_key']] ?? null)
            ? $monitoringAux[$dateIso][$row['item_key']]
            : [];
        $stockMonitoring[$dateIso]['rows'][] = [
            'id' => (string)$row['item_key'],
            'itemName' => (string)$row['name'],
            'unit' => (string)($rowMeta['unit'] ?? 'porsi'),
            'stokAwal' => (float)($row['stok_awal'] ?? 0),
            'buatQty' => (float)($row['buat'] ?? 0),
            'stokAkhir' => (float)($row['stok_akhir'] ?? 0),
            'pluSold' => (float)($row['plu'] ?? 0),
            'notes' => (string)($rowMeta['notes'] ?? ''),
        ];
    }

    // 6. karyawan_rusak_months & karyawan_rusak_rows -> wasteStaff
    $wasteStaff = [];
    $krMonths = $pdo->query('SELECT * FROM karyawan_rusak_months ORDER BY month_key DESC')->fetchAll();
    $stmtKrRows = $pdo->prepare(
        'SELECT * FROM karyawan_rusak_rows WHERE month_key = :mk ORDER BY sort_order ASC, id ASC'
    );
    $krSecMap = [
        'test_food' => 'Test Food',
        'praktek' => 'Praktek',
        'rusak' => 'Bahan Baku Rusak',
    ];
    foreach ($krMonths as $km) {
        $mk = (string)$km['month_key'];
        $stmtKrRows->execute([':mk' => $mk]);
        $rows = $stmtKrRows->fetchAll();

        $bumbu = [];
        $dynamic = [];
        foreach ($rows as $r) {
            if ($r['row_type'] === 'bumbu') {
                $bumbu[] = [
                    'id' => (string)$r['row_key'],
                    'name' => (string)$r['name'],
                    'unit' => (string)$r['unit'],
                    'qty' => (float)$r['qty'],
                    'unitPrice' => (float)($r['price_override'] !== null ? $r['price_override'] : $r['default_price']),
                ];
            } else {
                $dynamic[] = [
                    'id' => (string)$r['row_key'],
                    'section' => $krSecMap[$r['row_type']] ?? 'Bahan Baku Rusak',
                    'itemName' => (string)$r['name'],
                    'unit' => (string)$r['unit'],
                    'qty' => (float)$r['qty'],
                    'unitPrice' => (float)($r['price_override'] !== null ? $r['price_override'] : $r['default_price']),
                    'notes' => (string)$r['note'],
                ];
            }
        }

        $wAux = is_array($wasteAux[$mk] ?? null) ? $wasteAux[$mk] : [];
        $wasteStaff[$mk] = [
            'messCount' => (int)$km['karyawan_mess'],
            'nonMessCount' => (int)$km['karyawan_luar_mess'],
            'daysCount' => (int)$km['hari_mess'],
            'berasPriceOverride' => $km['beras_price_override'] !== null ? (float)$km['beras_price_override'] : null,
            'berasQtyPerDay' => isset($wAux['berasQtyPerDay']) ? (float)$wAux['berasQtyPerDay'] : 2.8,
            'gulaPriceOverride' => $km['gula_price_override'] !== null ? (float)$km['gula_price_override'] : null,
            'gulaQtyMonth' => isset($wAux['gulaQtyMonth']) ? (float)$wAux['gulaQtyMonth'] : 6,
            'tehPociPriceOverride' => $km['teh_poci_price_override'] !== null ? (float)$km['teh_poci_price_override'] : null,
            'tehPociQtyMonth' => isset($wAux['tehPociQtyMonth']) ? (float)$wAux['tehPociQtyMonth'] : 8,
            'tehGopekPriceOverride' => $km['teh_gopek_price_override'] !== null ? (float)$km['teh_gopek_price_override'] : null,
            'tehGopekQtyMonth' => isset($wAux['tehGopekQtyMonth']) ? (float)$wAux['tehGopekQtyMonth'] : 8,
            'bumbuKaryawan' => $bumbu,
            'dynamicRows' => $dynamic,
        ];
    }

    // 7. hpp_configs -> hppRecipes, naskotPackages, hppConfig
    $sayurSlot = loadHppConfigSlot($pdo, 'hpp_sayuran');
    $sambalSlot = loadHppConfigSlot($pdo, 'hpp_sambal');
    $laukSlot = loadHppConfigSlot($pdo, 'hpp_lauk');

    $hppRecipes = array_merge(
        is_array($sayurSlot['recipes'] ?? null) ? $sayurSlot['recipes'] : [],
        is_array($sambalSlot['recipes'] ?? null) ? $sambalSlot['recipes'] : [],
        is_array($laukSlot['recipes'] ?? null) ? $laukSlot['recipes'] : []
    );

    $naskotPackages = is_array($naskotSlot['packages'] ?? null) ? $naskotSlot['packages'] : [];
    $hppConfig = is_array($sambalSlot['hppConfig'] ?? null)
        ? $sambalSlot['hppConfig']
        : [
            'lalapan' => [
                ['id' => 'lal_kol', 'name' => 'Kol / Kubis', 'itemName' => 'Kol / Kubis', 'portionsPerUnit' => 12],
                ['id' => 'lal_timun', 'name' => 'Timun Segar', 'itemName' => 'Timun Segar', 'portionsPerUnit' => 14],
                ['id' => 'lal_kemangi', 'name' => 'Daun Kemangi', 'itemName' => 'Daun Kemangi', 'portionsPerUnit' => 6],
            ],
            'avgSambalOverride' => null,
            'olesBakarCostPerPortion' => 650,
            'olesGorengCostPerPortion' => 420,
        ];

    sendJson([
        'masterPrices' => $masterPrices,
        'shoppingSheets' => (object)$sheets,
        'monthlyStockEnd' => (object)$monthlyStockEnd,
        'cookedStock' => (object)$cookedStock,
        'stockMonitoring' => (object)$stockMonitoring,
        'wasteStaff' => (object)$wasteStaff,
        'hppRecipes' => $hppRecipes,
        'naskotPackages' => $naskotPackages,
        'hppConfig' => $hppConfig,
    ]);
}

if ($method === 'POST') {
    $body = readJsonBody();

    if ($action === 'save_shopping') {
        $sheet = $body['sheet'] ?? null;
        if (!is_array($sheet) || empty($sheet['date']) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$sheet['date'])) {
            sendJson(['error' => 'Tanggal belanja tidak valid.'], 400);
        }

        $dateIso = (string)$sheet['date'];
        $monthKey = substr($dateIso, 0, 7);
        $sheetId = 'sheet_' . $dateIso;

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO daily_shopping_sheets
                 (id, date_iso, month_key, date_label, belanja_sore, bensin, parkir, uang_makan,
                  modal_belanja, disusun_oleh, diperiksa_oleh, disetujui_oleh, updated_by)
                 VALUES (:id, :dt, :mk, :dl, :sore, :bensin, :parkir, :makan, :cap, :disusun, :diperiksa, :disetujui, :uid)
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
                  disetujui_oleh = VALUES(disetujui_oleh),
                  updated_by = VALUES(updated_by)'
            );
            $stmt->execute([
                ':id' => $sheetId,
                ':dt' => $dateIso,
                ':mk' => $monthKey,
                ':dl' => $dateIso,
                ':sore' => (float)($sheet['extraBelanjaSore'] ?? 0),
                ':bensin' => (float)($sheet['extraBensin'] ?? 0),
                ':parkir' => (float)($sheet['extraParkir'] ?? 0),
                ':makan' => (float)($sheet['extraUangMakan'] ?? 0),
                ':cap' => (float)($sheet['cashCapital'] ?? 0),
                ':disusun' => substr((string)($sheet['disusunOleh'] ?? ''), 0, 100),
                ':diperiksa' => substr((string)($sheet['diperiksaOleh'] ?? ''), 0, 100),
                ':disetujui' => substr((string)($sheet['disetujuiOleh'] ?? ''), 0, 100),
                ':uid' => $user['id'],
            ]);

            $pdo->prepare('DELETE FROM daily_shopping_items WHERE sheet_id = :sid')->execute([':sid' => $sheetId]);

            $insertItem = $pdo->prepare(
                'INSERT INTO daily_shopping_items
                 (sheet_id, item_key, category_id, name, unit, sisa, beli, jml, is_custom, sort_order)
                 VALUES (:sid, :ikey, :cid, :name, :unit, :sisa, :beli, :jml, :cust, :ord)'
            );

            $items = is_array($sheet['items'] ?? null) ? $sheet['items'] : [];
            $usedKeys = [];
            foreach ($items as $idx => $item) {
                $cat = (string)($item['category'] ?? 'Lain-lain');
                $catId = CAT_TO_DB[$cat] ?? 'lain_lain';
                $name = (string)($item['itemName'] ?? '');
                $baseKey = $catId . '_' . slugKey($name);
                if (isset($usedKeys[$baseKey])) {
                    $baseKey .= '_' . $idx;
                }
                $usedKeys[$baseKey] = true;

                $insertItem->execute([
                    ':sid' => $sheetId,
                    ':ikey' => substr($baseKey, 0, 100),
                    ':cid' => $catId,
                    ':name' => substr($name, 0, 150),
                    ':unit' => substr((string)($item['unit'] ?? 'pcs'), 0, 40),
                    ':sisa' => substr((string)($item['remainingQty'] ?? '0'), 0, 40),
                    ':beli' => substr((string)($item['buyQty'] ?? '0'), 0, 40),
                    ':jml' => (float)($item['amountRp'] ?? 0),
                    ':cust' => !empty($item['isCustom']) ? 1 : 0,
                    ':ord' => (int)$idx,
                ]);
            }

            // Simpan notes & extraCustom di slot auxiliary hpp_naskot
            $naskotSlot = loadHppConfigSlot($pdo, 'hpp_naskot');
            if (!isset($naskotSlot['shoppingAux']) || !is_array($naskotSlot['shoppingAux'])) {
                $naskotSlot['shoppingAux'] = [];
            }
            $naskotSlot['shoppingAux'][$dateIso] = [
                'notes' => (string)($sheet['notes'] ?? ''),
                'extraCustom' => is_array($sheet['extraCustom'] ?? null) ? $sheet['extraCustom'] : [],
            ];
            saveHppConfigSlot($pdo, 'hpp_naskot', $naskotSlot, $user['id']);

            $pdo->commit();
            sendJson(['ok' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            sendJson(['error' => 'Gagal menyimpan data belanja harian.'], 500);
        }
    }

    if ($action === 'save_master_prices') {
        $prices = $body['masterPrices'] ?? null;
        if (!is_array($prices)) {
            sendJson(['error' => 'Format daftar harga tidak valid.'], 400);
        }

        $pdo->beginTransaction();
        try {
            $pdo->exec('DELETE FROM daftar_harga_items');
            $stmt = $pdo->prepare(
                'INSERT INTO daftar_harga_items
                 (id, name, unit, harga, harga_override, porsi, note, linked_item_id, sort_order)
                 VALUES (:id, :name, :unit, :harga, :hovr, :porsi, :note, :linked, :ord)'
            );
            foreach ($prices as $idx => $mp) {
                $cat = (string)($mp['category'] ?? 'Lain-lain');
                $catId = CAT_TO_DB[$cat] ?? 'lain_lain';
                $linked = (!empty($mp['isCustom']) ? 'custom:' : '') . $catId;
                $stmt->execute([
                    ':id' => substr((string)$mp['itemKey'], 0, 100),
                    ':name' => substr((string)$mp['name'], 0, 150),
                    ':unit' => substr((string)($mp['unit'] ?? 'pcs'), 0, 40),
                    ':harga' => (float)($mp['basePrice'] ?? 0),
                    ':hovr' => $mp['overridePrice'] !== null && $mp['overridePrice'] !== '' ? (float)$mp['overridePrice'] : null,
                    ':porsi' => isset($mp['portionYield']) ? (float)$mp['portionYield'] : 1,
                    ':note' => substr((string)($mp['notes'] ?? ''), 0, 255),
                    ':linked' => substr($linked, 0, 100),
                    ':ord' => (int)$idx,
                ]);
            }
            $pdo->commit();
            sendJson(['ok' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            sendJson(['error' => 'Gagal menyimpan daftar harga.'], 500);
        }
    }

    if ($action === 'save_monthly_stock') {
        $monthKey = (string)($body['monthKey'] ?? '');
        $payload = $body['payload'] ?? [];
        if (!preg_match('/^\d{4}-\d{2}$/', $monthKey)) {
            sendJson(['error' => 'Format bulan harus YYYY-MM.'], 400);
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM monthly_stock_meta WHERE month_key = :mk')->execute([':mk' => $monthKey]);
            $stmt = $pdo->prepare(
                'INSERT INTO monthly_stock_meta
                 (month_key, item_key, stok_awal, stok_awal_override, pakai_target, stok_akhir_override,
                  harga_override, custom_category_id, custom_name, custom_unit, is_custom, is_deleted)
                 VALUES (:mk, :ikey, :saw, :sawo, :pakai, :sakho, :hgovr, :ccat, :cname, :cunit, :icust, 0)'
            );
            $items = is_array($payload['items'] ?? null) ? $payload['items'] : [];
            foreach ($items as $it) {
                $cat = (string)($it['category'] ?? 'Lain-lain');
                $catId = CAT_TO_DB[$cat] ?? $cat;
                $stmt->execute([
                    ':mk' => $monthKey,
                    ':ikey' => substr((string)$it['id'], 0, 100),
                    ':saw' => $it['initialStockOverride'] !== null && $it['initialStockOverride'] !== '' ? (float)$it['initialStockOverride'] : 0,
                    ':sawo' => $it['initialStockOverride'] !== null && $it['initialStockOverride'] !== '' ? (float)$it['initialStockOverride'] : null,
                    ':pakai' => (float)($it['targetUsage'] ?? 0),
                    ':sakho' => $it['endingStockOverride'] !== null && $it['endingStockOverride'] !== '' ? (float)$it['endingStockOverride'] : null,
                    ':hgovr' => $it['priceOverride'] !== null && $it['priceOverride'] !== '' ? (float)$it['priceOverride'] : null,
                    ':ccat' => substr($catId, 0, 40),
                    ':cname' => substr((string)($it['name'] ?? ''), 0, 150),
                    ':cunit' => substr((string)($it['unit'] ?? 'pcs'), 0, 40),
                    ':icust' => !empty($it['isCustom']) ? 1 : 0,
                ]);
            }
            $pdo->commit();
            sendJson(['ok' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            sendJson(['error' => 'Gagal menyimpan stok akhir bulanan.'], 500);
        }
    }

    if ($action === 'save_cooked_stock') {
        $monthKey = (string)($body['monthKey'] ?? '');
        $payload = $body['payload'] ?? [];
        if (!preg_match('/^\d{4}-\d{2}$/', $monthKey)) {
            sendJson(['error' => 'Format bulan harus YYYY-MM.'], 400);
        }

        $secToDb = ['Stok Matang' => 'matang', 'Sambal' => 'sambal', 'Celupan' => 'celupan'];
        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM matang_sambal_rows WHERE month_key = :mk')->execute([':mk' => $monthKey]);
            $stmt = $pdo->prepare(
                'INSERT INTO matang_sambal_rows
                 (month_key, row_key, section, name, unit, stok_awal_override, pakai, stok_akhir, price, note, sort_order)
                 VALUES (:mk, :rkey, :sec, :name, :unit, :sawo, :pakai, :sakh, :price, :note, :ord)'
            );
            $rows = is_array($payload['rows'] ?? null) ? $payload['rows'] : [];
            foreach ($rows as $idx => $r) {
                $sec = $secToDb[(string)($r['section'] ?? 'Stok Matang')] ?? 'matang';
                $stmt->execute([
                    ':mk' => $monthKey,
                    ':rkey' => substr((string)$r['id'], 0, 100),
                    ':sec' => $sec,
                    ':name' => substr((string)$r['name'], 0, 150),
                    ':unit' => substr((string)($r['unit'] ?? 'porsi'), 0, 40),
                    ':sawo' => $r['initialStockOverride'] !== null && $r['initialStockOverride'] !== '' ? (float)$r['initialStockOverride'] : null,
                    ':pakai' => (float)($r['usedQty'] ?? 0),
                    ':sakh' => (float)($r['endingStock'] ?? 0),
                    ':price' => (float)($r['unitPrice'] ?? 0),
                    ':note' => substr((string)($r['notes'] ?? ''), 0, 255),
                    ':ord' => (int)$idx,
                ]);
            }
            $pdo->commit();
            sendJson(['ok' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            sendJson(['error' => 'Gagal menyimpan stok matang & sambal.'], 500);
        }
    }

    if ($action === 'save_stock_monitoring') {
        $dateIso = (string)($body['date'] ?? '');
        $payload = $body['payload'] ?? [];
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateIso)) {
            sendJson(['error' => 'Format tanggal tidak valid.'], 400);
        }

        $monthKey = substr($dateIso, 0, 7);
        $dayNum = (int)substr($dateIso, 8, 2);

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM monitoring_stok_daily WHERE month_key = :mk AND day_num = :dn')
                ->execute([':mk' => $monthKey, ':dn' => $dayNum]);

            $stmtTpl = $pdo->prepare(
                'INSERT INTO monitoring_stok_templates (month_key, item_key, name, sort_order)
                 VALUES (:mk, :ikey, :name, :ord)
                 ON DUPLICATE KEY UPDATE name = VALUES(name), sort_order = VALUES(sort_order)'
            );
            $stmtDaily = $pdo->prepare(
                'INSERT INTO monitoring_stok_daily
                 (month_key, day_num, item_key, name, stok_awal, buat, stok_akhir, plu)
                 VALUES (:mk, :dn, :ikey, :name, :saw, :buat, :sakh, :plu)'
            );

            $rows = is_array($payload['rows'] ?? null) ? $payload['rows'] : [];
            $auxDay = [];
            foreach ($rows as $idx => $r) {
                $ikey = substr((string)$r['id'], 0, 100);
                $name = substr((string)$r['itemName'], 0, 150);
                $stmtTpl->execute([
                    ':mk' => $monthKey,
                    ':ikey' => $ikey,
                    ':name' => $name,
                    ':ord' => (int)$idx,
                ]);
                $stmtDaily->execute([
                    ':mk' => $monthKey,
                    ':dn' => $dayNum,
                    ':ikey' => $ikey,
                    ':name' => $name,
                    ':saw' => (float)($r['stokAwal'] ?? 0),
                    ':buat' => (float)($r['buatQty'] ?? 0),
                    ':sakh' => (float)($r['stokAkhir'] ?? 0),
                    ':plu' => (float)($r['pluSold'] ?? 0),
                ]);
                $auxDay[$ikey] = [
                    'unit' => (string)($r['unit'] ?? 'porsi'),
                    'notes' => (string)($r['notes'] ?? ''),
                ];
            }

            $naskotSlot = loadHppConfigSlot($pdo, 'hpp_naskot');
            if (!isset($naskotSlot['monitoringAux']) || !is_array($naskotSlot['monitoringAux'])) {
                $naskotSlot['monitoringAux'] = [];
            }
            $naskotSlot['monitoringAux'][$dateIso] = $auxDay;
            saveHppConfigSlot($pdo, 'hpp_naskot', $naskotSlot, $user['id']);

            $pdo->commit();
            sendJson(['ok' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            sendJson(['error' => 'Gagal menyimpan monitoring stok harian.'], 500);
        }
    }

    if ($action === 'save_waste_staff') {
        $monthKey = (string)($body['monthKey'] ?? '');
        $payload = $body['payload'] ?? [];
        if (!preg_match('/^\d{4}-\d{2}$/', $monthKey)) {
            sendJson(['error' => 'Format bulan harus YYYY-MM.'], 400);
        }

        $secToType = [
            'Test Food' => 'test_food',
            'Praktek' => 'praktek',
            'Bahan Baku Rusak' => 'rusak',
        ];

        $pdo->beginTransaction();
        try {
            $stmtM = $pdo->prepare(
                'INSERT INTO karyawan_rusak_months
                 (month_key, karyawan_mess, karyawan_luar_mess, hari_mess, hari_luar_mess,
                  beras_price_override, gula_price_override, teh_poci_price_override, teh_gopek_price_override)
                 VALUES (:mk, :km, :klm, :hm, :hlm, :bpo, :gpo, :tppo, :tgpo)
                 ON DUPLICATE KEY UPDATE
                  karyawan_mess = VALUES(karyawan_mess),
                  karyawan_luar_mess = VALUES(karyawan_luar_mess),
                  hari_mess = VALUES(hari_mess),
                  hari_luar_mess = VALUES(hari_luar_mess),
                  beras_price_override = VALUES(beras_price_override),
                  gula_price_override = VALUES(gula_price_override),
                  teh_poci_price_override = VALUES(teh_poci_price_override),
                  teh_gopek_price_override = VALUES(teh_gopek_price_override)'
            );
            $days = max(0, (int)($payload['daysCount'] ?? 30));
            $stmtM->execute([
                ':mk' => $monthKey,
                ':km' => max(0, (int)($payload['messCount'] ?? 0)),
                ':klm' => max(0, (int)($payload['nonMessCount'] ?? 0)),
                ':hm' => $days,
                ':hlm' => $days,
                ':bpo' => $payload['berasPriceOverride'] !== null && $payload['berasPriceOverride'] !== '' ? (float)$payload['berasPriceOverride'] : null,
                ':gpo' => $payload['gulaPriceOverride'] !== null && $payload['gulaPriceOverride'] !== '' ? (float)$payload['gulaPriceOverride'] : null,
                ':tppo' => $payload['tehPociPriceOverride'] !== null && $payload['tehPociPriceOverride'] !== '' ? (float)$payload['tehPociPriceOverride'] : null,
                ':tgpo' => $payload['tehGopekPriceOverride'] !== null && $payload['tehGopekPriceOverride'] !== '' ? (float)$payload['tehGopekPriceOverride'] : null,
            ]);

            $pdo->prepare('DELETE FROM karyawan_rusak_rows WHERE month_key = :mk')->execute([':mk' => $monthKey]);

            $stmtR = $pdo->prepare(
                'INSERT INTO karyawan_rusak_rows
                 (month_key, row_type, row_key, linked_item_id, cost_group, name, unit, qty, default_price, price_override, note, sort_order)
                 VALUES (:mk, :rtype, :rkey, NULL, :cg, :name, :unit, :qty, :dp, NULL, :note, :ord)'
            );

            $ord = 0;
            $bumbu = is_array($payload['bumbuKaryawan'] ?? null) ? $payload['bumbuKaryawan'] : [];
            foreach ($bumbu as $b) {
                $stmtR->execute([
                    ':mk' => $monthKey,
                    ':rtype' => 'bumbu',
                    ':rkey' => substr((string)$b['id'], 0, 100),
                    ':cg' => 'bahan_baku_1',
                    ':name' => substr((string)$b['name'], 0, 150),
                    ':unit' => substr((string)($b['unit'] ?? 'paket'), 0, 40),
                    ':qty' => (float)($b['qty'] ?? 0),
                    ':dp' => (float)($b['unitPrice'] ?? 0),
                    ':note' => '',
                    ':ord' => $ord++,
                ]);
            }

            $dynamic = is_array($payload['dynamicRows'] ?? null) ? $payload['dynamicRows'] : [];
            foreach ($dynamic as $d) {
                $rtype = $secToType[(string)($d['section'] ?? 'Bahan Baku Rusak')] ?? 'rusak';
                $stmtR->execute([
                    ':mk' => $monthKey,
                    ':rtype' => $rtype,
                    ':rkey' => substr((string)$d['id'], 0, 100),
                    ':cg' => 'bahan_baku_1',
                    ':name' => substr((string)$d['itemName'], 0, 150),
                    ':unit' => substr((string)($d['unit'] ?? 'pcs'), 0, 40),
                    ':qty' => (float)($d['qty'] ?? 0),
                    ':dp' => (float)($d['unitPrice'] ?? 0),
                    ':note' => substr((string)($d['notes'] ?? ''), 0, 255),
                    ':ord' => $ord++,
                ]);
            }

            $naskotSlot = loadHppConfigSlot($pdo, 'hpp_naskot');
            if (!isset($naskotSlot['wasteAux']) || !is_array($naskotSlot['wasteAux'])) {
                $naskotSlot['wasteAux'] = [];
            }
            $naskotSlot['wasteAux'][$monthKey] = [
                'berasQtyPerDay' => (float)($payload['berasQtyPerDay'] ?? 2.8),
                'gulaQtyMonth' => (float)($payload['gulaQtyMonth'] ?? 6),
                'tehPociQtyMonth' => (float)($payload['tehPociQtyMonth'] ?? 8),
                'tehGopekQtyMonth' => (float)($payload['tehGopekQtyMonth'] ?? 8),
            ];
            saveHppConfigSlot($pdo, 'hpp_naskot', $naskotSlot, $user['id']);

            $pdo->commit();
            sendJson(['ok' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            sendJson(['error' => 'Gagal menyimpan data rusak & karyawan.'], 500);
        }
    }

    if ($action === 'save_hpp') {
        $pdo->beginTransaction();
        try {
            if (is_array($body['hppRecipes'] ?? null)) {
                $sayuran = [];
                $sambal = [];
                $lauk = [];
                foreach ($body['hppRecipes'] as $r) {
                    $mtype = (string)($r['moduleType'] ?? 'sayuran');
                    if ($mtype === 'sambal_nasi') {
                        $sambal[] = $r;
                    } elseif ($mtype === 'lauk') {
                        $lauk[] = $r;
                    } else {
                        $sayuran[] = $r;
                    }
                }
                saveHppConfigSlot($pdo, 'hpp_sayuran', ['recipes' => $sayuran], $user['id']);
                saveHppConfigSlot($pdo, 'hpp_lauk', ['recipes' => $lauk], $user['id']);

                $existingSambal = loadHppConfigSlot($pdo, 'hpp_sambal');
                $existingSambal['recipes'] = $sambal;
                if (is_array($body['hppConfig'] ?? null)) {
                    $existingSambal['hppConfig'] = $body['hppConfig'];
                }
                saveHppConfigSlot($pdo, 'hpp_sambal', $existingSambal, $user['id']);
            } elseif (is_array($body['hppConfig'] ?? null)) {
                $existingSambal = loadHppConfigSlot($pdo, 'hpp_sambal');
                $existingSambal['hppConfig'] = $body['hppConfig'];
                saveHppConfigSlot($pdo, 'hpp_sambal', $existingSambal, $user['id']);
            }

            if (is_array($body['naskotPackages'] ?? null)) {
                $naskotSlot = loadHppConfigSlot($pdo, 'hpp_naskot');
                $naskotSlot['packages'] = $body['naskotPackages'];
                saveHppConfigSlot($pdo, 'hpp_naskot', $naskotSlot, $user['id']);
            }

            $pdo->commit();
            sendJson(['ok' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            sendJson(['error' => 'Gagal menyimpan data HPP.'], 500);
        }
    }
}

if ($method === 'DELETE' && $action === 'delete_shopping') {
    $dateIso = (string)($_GET['date'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateIso)) {
        sendJson(['error' => 'Tanggal tidak valid.'], 400);
    }
    $pdo->prepare('DELETE FROM daily_shopping_sheets WHERE date_iso = :dt')->execute([':dt' => $dateIso]);
    sendJson(['ok' => true]);
}

sendJson(['error' => 'Aksi workspace tidak dikenali.'], 400);
