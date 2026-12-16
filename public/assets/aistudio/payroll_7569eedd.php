<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/http.php';
require_once __DIR__ . '/../lib/auth.php';

applyCorsHeaders();

$pdo = getDbConnection();
// WAJIB menolak request selain role pimpinan dengan HTTP 403
$pimpinanUser = requireRole($pdo, ['pimpinan']);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = (string)($_GET['action'] ?? 'bootstrap');

const VALID_ATTENDANCE_DB = ['', 'OFF', 'IZIN', 'SD', 'SND', 'ALFA', 'CUTI', 'SO'];

function encodeMonthMeta(array $m): string
{
    $js = is_array($m['journalSettings'] ?? null) ? $m['journalSettings'] : [];
    $nc = is_array($m['naskotCalc'] ?? null) ? $m['naskotCalc'] : [];
    $json = json_encode([
        'b' => (float)($js['bebanPersenOmset'] ?? 18.5),
        'k' => (float)($nc['komisiPerBox'] ?? 1500),
        'c' => substr((string)($js['catatan'] ?? ''), 0, 40),
    ], JSON_UNESCAPED_UNICODE);
    return substr($json !== false ? $json : '{}', 0, 100);
}

function decodeMonthMeta(string $raw): array
{
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        return ['b' => 18.5, 'k' => 1500, 'c' => ''];
    }
    return [
        'b' => (float)($decoded['b'] ?? 18.5),
        'k' => (float)($decoded['k'] ?? 1500),
        'c' => (string)($decoded['c'] ?? ''),
    ];
}

if ($method === 'GET' && $action === 'bootstrap') {
    $monthRows = $pdo->query('SELECT * FROM pimpinan_payroll_months ORDER BY month_key DESC')->fetchAll();
    $payrollMonths = [];
    foreach ($monthRows as $m) {
        $meta = decodeMonthMeta((string)$m['absen_period_label']);
        $payrollMonths[] = [
            'monthKey' => (string)$m['month_key'],
            'branchName' => (string)$m['slip_cabang'],
            'printDate' => (string)$m['slip_tanggal_cetak'],
            'signerTitle' => (string)$m['slip_jabatan_penandatangan'],
            'signerName' => (string)$m['slip_nama_penandatangan'],
            'journalSettings' => [
                'journalName' => (string)$m['omset_label'],
                'bebanPersenOmset' => $meta['b'],
                'catatan' => $meta['c'],
            ],
            'omsetAssumption' => (float)$m['asumsi_omset'],
            'naskotCalc' => [
                'qtyNaskot' => (int)$m['rata_rata_hari'],
                'komisiPerBox' => $meta['k'],
                'bonusTim' => (float)$m['holding_jamkes'],
            ],
        ];
    }

    $empRows = $pdo->query(
        'SELECT * FROM pimpinan_payroll_employees ORDER BY month_key DESC, sort_order ASC, id ASC'
    )->fetchAll();

    $employeesMap = [];
    $payrollEntries = [];

    foreach ($empRows as $row) {
        $mk = (string)$row['month_key'];
        $ek = (string)$row['emp_key'];
        $allowances = [
            'penyetaraan' => (float)$row['tunj_penyetaraan'],
            'lain' => (float)$row['tunj_lain'],
            'ops' => (float)$row['tunj_ops'],
            'istri' => (float)$row['tunj_istri'],
            'anak' => (float)$row['tunj_anak'],
            'masaKerja' => (float)$row['tunj_masa_kerja'],
            'keselamatan' => (float)$row['tunj_kslmtn'],
            'kasir' => (float)$row['tunj_kasir'],
            'pulsa' => (float)$row['tunj_pulsa'],
            'kompMess' => (float)$row['tunj_komp_mess'],
            'tempatTinggal' => (float)$row['tunj_t4_tinggal'],
            'jamkes' => (float)$row['tunj_jamkes'],
        ];
        $deductions = [
            'jamkes' => (float)$row['pot_jamkes'],
            'hari' => (float)$row['pot_hari'],
            'jam' => (float)$row['pot_jam'],
            'telat' => (float)$row['pot_telat'],
            'sakit' => (float)$row['pot_sakit'],
            'izin' => (float)$row['pot_ijin'],
            'alfa' => (float)$row['pot_alfa'],
            'bon' => (float)$row['pot_bon'],
            'hutang' => (float)$row['pot_hutang'],
            'bmt' => (float)$row['pot_bmt'],
            'bpjs' => (float)$row['pot_bpjs'],
        ];

        if (!isset($employeesMap[$ek])) {
            $employeesMap[$ek] = [
                'id' => $ek,
                'name' => (string)$row['nama'],
                'department' => (string)$row['bagian'],
                'joinDate' => (string)$row['tgl_masuk'],
                'trainingEndDate' => (string)$row['lepas_training'],
                'contractNo' => (int)$row['kontrak_ke'],
                'contractNotes' => (string)$row['keterangan_kontrak'],
                'debtBalance' => (float)$row['saldo_hut_kry'],
                'bmtInstallmentNo' => (int)$row['angs_bmt_ke'],
                'baseSalary' => (float)$row['gaji_pokok'],
                'allowances' => $allowances,
                'deductions' => $deductions,
                'isActive' => true,
            ];
        }

        $payrollEntries[$mk][$ek] = [
            'lemburCount' => (float)$row['cnt_lembur'],
            'sndCount' => (float)$row['cnt_snd'],
            'sdCount' => (float)$row['cnt_sd'],
            'izinCount' => (float)$row['cnt_izin'],
            'alfaCount' => (float)$row['cnt_alfa'],
            'tltCount' => (float)$row['cnt_tlt'],
            'jamCount' => (float)$row['cnt_jam'],
            'hariCount' => (float)$row['cnt_hari'],
            'baseSalary' => (float)$row['gaji_pokok'],
            'allowances' => $allowances,
            'lemburRp' => (float)$row['lembur_rp'],
            'tglMerahRp' => (float)$row['tgl_merah_rp'],
            'zakatManualOverride' => ((int)$row['is_auto_zakat'] === 0 && $row['pot_is_override'] !== null)
                ? (float)$row['pot_is_override']
                : null,
            'deductions' => $deductions,
            'debtBalance' => (float)$row['saldo_hut_kry'],
            'bmtInstallmentNo' => (int)$row['angs_bmt_ke'],
            'contractNotes' => (string)$row['keterangan_kontrak'],
        ];
    }

    $attendanceLogs = [];
    $attRows = $pdo->query('SELECT month_key, emp_key, day_num, status_code FROM pimpinan_absensi_grid')->fetchAll();
    foreach ($attRows as $ar) {
        $code = (string)$ar['status_code'];
        $attendanceLogs[$ar['month_key']][$ar['emp_key']][(int)$ar['day_num']] = $code === '' ? 'Hadir' : $code;
    }

    $overtimeLogs = [];
    $otRows = $pdo->query('SELECT * FROM pimpinan_lembur_rows ORDER BY sort_order ASC, id ASC')->fetchAll();
    foreach ($otRows as $ol) {
        $rk = (string)$ol['row_key'];
        $parts = explode('::', $rk, 2);
        $overtimeLogs[] = [
            'id' => $parts[0],
            'monthKey' => (string)$ol['month_key'],
            'date' => (string)$ol['tanggal'],
            'employeeId' => $parts[1] ?? '',
            'startTime' => (string)$ol['mulai'],
            'endTime' => (string)$ol['selesai'],
            'durationHours' => (float)$ol['durasi_jam'],
            'reason' => (string)$ol['alasan'],
        ];
    }

    $leaveLogs = [];
    $lvRows = $pdo->query('SELECT * FROM pimpinan_izin_sakit_rows ORDER BY sort_order ASC, id ASC')->fetchAll();
    foreach ($lvRows as $ll) {
        $rk = (string)$ll['row_key'];
        $parts = explode('::', $rk, 2);
        $leaveType = 'IZIN';
        if ((string)$ll['sakit'] !== '') {
            $leaveType = (string)$ll['sakit'] === 'SND' ? 'SND' : 'SD';
        } elseif ((string)$ll['alfa'] !== '') {
            $leaveType = 'ALFA';
        } elseif ((string)$ll['izin'] === 'CUTI') {
            $leaveType = 'CUTI';
        }
        $leaveLogs[] = [
            'id' => $parts[0],
            'monthKey' => (string)$ll['month_key'],
            'date' => (string)$ll['tanggal'],
            'employeeId' => $parts[1] ?? '',
            'leaveType' => $leaveType,
            'notes' => (string)$ll['alasan'],
        ];
    }

    sendJson([
        'payrollMonths' => $payrollMonths,
        'employees' => array_values($employeesMap),
        'payrollEntries' => (object)$payrollEntries,
        'attendanceLogs' => (object)$attendanceLogs,
        'overtimeLogs' => $overtimeLogs,
        'leaveLogs' => $leaveLogs,
    ]);
}

if ($method === 'POST' && $action === 'save_all') {
    $body = readJsonBody();
    $pdo->beginTransaction();
    try {
        $payrollMonths = is_array($body['payrollMonths'] ?? null) ? $body['payrollMonths'] : [];
        $employees = is_array($body['employees'] ?? null) ? $body['employees'] : [];
        $payrollEntries = is_array($body['payrollEntries'] ?? null) ? $body['payrollEntries'] : [];
        $attendanceLogs = is_array($body['attendanceLogs'] ?? null) ? $body['attendanceLogs'] : [];
        $overtimeLogs = is_array($body['overtimeLogs'] ?? null) ? $body['overtimeLogs'] : [];
        $leaveLogs = is_array($body['leaveLogs'] ?? null) ? $body['leaveLogs'] : [];

        $empById = [];
        foreach ($employees as $e) {
            $empById[(string)$e['id']] = $e;
        }

        // Pastikan bulan yang direferensikan lembur/izin/absen selalu ada di parent table
        $monthIndex = [];
        foreach ($payrollMonths as $m) {
            $monthIndex[(string)$m['monthKey']] = $m;
        }
        foreach (array_keys($payrollEntries) as $mk) {
            if (!isset($monthIndex[(string)$mk])) {
                $monthIndex[(string)$mk] = ['monthKey' => (string)$mk];
            }
        }

        $stmtM = $pdo->prepare(
            'INSERT INTO pimpinan_payroll_months
             (month_key, slip_cabang, slip_bulan_label, slip_tanggal_cetak, slip_jabatan_penandatangan,
              slip_nama_penandatangan, holding_jamkes, omset_label, asumsi_omset, rata_rata_hari,
              absen_period_label, absen_days_in_month, absen_start_weekday_idx, updated_by)
             VALUES (:mk, :cab, :bln, :tgl, :jab, :signer, :hj, :olbl, :omset, :rrh, :aplbl, 30, 0, :uid)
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
              updated_by = VALUES(updated_by)'
        );

        foreach ($monthIndex as $mk => $m) {
            if (!preg_match('/^\d{4}-\d{2}$/', $mk)) continue;
            $js = is_array($m['journalSettings'] ?? null) ? $m['journalSettings'] : [];
            $nc = is_array($m['naskotCalc'] ?? null) ? $m['naskotCalc'] : [];
            $stmtM->execute([
                ':mk' => $mk,
                ':cab' => substr((string)($m['branchName'] ?? 'PENYETAN 234 BANDUNG'), 0, 120),
                ':bln' => substr($mk, 0, 80),
                ':tgl' => substr((string)($m['printDate'] ?? date('Y-m-d')), 0, 60),
                ':jab' => substr((string)($m['signerTitle'] ?? 'Pimpinan'), 0, 100),
                ':signer' => substr((string)($m['signerName'] ?? ''), 0, 100),
                ':hj' => (float)($nc['bonusTim'] ?? 0),
                ':olbl' => substr((string)($js['journalName'] ?? 'Asumsi Omset'), 0, 100),
                ':omset' => (float)($m['omsetAssumption'] ?? 0),
                ':rrh' => max(0, (int)($nc['qtyNaskot'] ?? 0)),
                ':aplbl' => encodeMonthMeta($m),
                ':uid' => $pimpinanUser['id'],
            ]);
        }

        // Sinkronisasi karyawan + draft gaji per bulan
        $pdo->exec('DELETE FROM pimpinan_payroll_employees');
        $stmtE = $pdo->prepare(
            'INSERT INTO pimpinan_payroll_employees
             (month_key, emp_key, nama, bagian, tgl_masuk, lepas_training, masa_kerja, kontrak_ke,
              cnt_lembur, cnt_snd, cnt_sd, cnt_izin, cnt_alfa, cnt_tlt, cnt_jam, cnt_hari,
              gaji_pokok, tunj_penyetaraan, tunj_lain, tunj_ops, tunj_istri, tunj_anak,
              tunj_masa_kerja, tunj_kslmtn, tunj_kasir, tunj_pulsa, tunj_komp_mess,
              tunj_t4_tinggal, tunj_jamkes, lembur_rp, tgl_merah_rp, is_auto_zakat, pot_is_override,
              pot_jamkes, pot_hari, pot_jam, pot_telat, pot_sakit, pot_ijin, pot_alfa,
              pot_bon, pot_hutang, pot_bmt, pot_bpjs, saldo_hut_kry, angs_bmt_ke,
              keterangan_kontrak, naskot_count, sort_order)
             VALUES
             (:mk, :ek, :nama, :bagian, :tm, :lt, :mker, :kke,
              :cl, :csnd, :csd, :cizin, :calfa, :ctlt, :cjam, :chari,
              :gp, :tp, :tl, :tops, :ti, :ta,
              :tmk, :tksl, :tkas, :tpul, :tkm,
              :ttt, :tjk, :lrp, :tmrp, :iaz, :pio,
              :pjk, :phr, :pjm, :ptl, :psk, :piz, :pal,
              :pbn, :pht, :pbmt, :pbpjs, :shk, :abmt,
              :kket, :nkc, :ord)'
        );

        foreach ($monthIndex as $mk => $mMeta) {
            if (!preg_match('/^\d{4}-\d{2}$/', $mk)) continue;
            $naskotCount = max(0, (int)($mMeta['naskotCalc']['qtyNaskot'] ?? 0));
            $monthEntries = is_array($payrollEntries[$mk] ?? null) ? $payrollEntries[$mk] : [];

            $ord = 0;
            foreach ($employees as $emp) {
                $ek = (string)$emp['id'];
                $pe = is_array($monthEntries[$ek] ?? null) ? $monthEntries[$ek] : [];
                $al = is_array($pe['allowances'] ?? null) ? $pe['allowances'] : ($emp['allowances'] ?? []);
                $dd = is_array($pe['deductions'] ?? null) ? $pe['deductions'] : ($emp['deductions'] ?? []);
                $zakatOvr = $pe['zakatManualOverride'] ?? null;
                $isAutoZakat = ($zakatOvr === null || $zakatOvr === '') ? 1 : 0;

                $stmtE->execute([
                    ':mk' => $mk,
                    ':ek' => substr($ek, 0, 80),
                    ':nama' => substr((string)($emp['name'] ?? ''), 0, 150),
                    ':bagian' => substr((string)($emp['department'] ?? ''), 0, 100),
                    ':tm' => substr((string)($emp['joinDate'] ?? ''), 0, 40),
                    ':lt' => substr((string)($emp['trainingEndDate'] ?? ''), 0, 40),
                    ':mker' => '',
                    ':kke' => max(0, (int)($emp['contractNo'] ?? 1)),
                    ':cl' => (float)($pe['lemburCount'] ?? 0),
                    ':csnd' => (float)($pe['sndCount'] ?? 0),
                    ':csd' => (float)($pe['sdCount'] ?? 0),
                    ':cizin' => (float)($pe['izinCount'] ?? 0),
                    ':calfa' => (float)($pe['alfaCount'] ?? 0),
                    ':ctlt' => (float)($pe['tltCount'] ?? 0),
                    ':cjam' => (float)($pe['jamCount'] ?? 0),
                    ':chari' => (float)($pe['hariCount'] ?? 0),
                    ':gp' => (float)($pe['baseSalary'] ?? $emp['baseSalary'] ?? 0),
                    ':tp' => (float)($al['penyetaraan'] ?? 0),
                    ':tl' => (float)($al['lain'] ?? 0),
                    ':tops' => (float)($al['ops'] ?? 0),
                    ':ti' => (float)($al['istri'] ?? 0),
                    ':ta' => (float)($al['anak'] ?? 0),
                    ':tmk' => (float)($al['masaKerja'] ?? 0),
                    ':tksl' => (float)($al['keselamatan'] ?? 0),
                    ':tkas' => (float)($al['kasir'] ?? 0),
                    ':tpul' => (float)($al['pulsa'] ?? 0),
                    ':tkm' => (float)($al['kompMess'] ?? 0),
                    ':ttt' => (float)($al['tempatTinggal'] ?? 0),
                    ':tjk' => (float)($al['jamkes'] ?? 0),
                    ':lrp' => (float)($pe['lemburRp'] ?? 0),
                    ':tmrp' => (float)($pe['tglMerahRp'] ?? 0),
                    ':iaz' => $isAutoZakat,
                    ':pio' => $isAutoZakat === 0 ? (float)$zakatOvr : null,
                    ':pjk' => (float)($dd['jamkes'] ?? 0),
                    ':phr' => (float)($dd['hari'] ?? 0),
                    ':pjm' => (float)($dd['jam'] ?? 0),
                    ':ptl' => (float)($dd['telat'] ?? 0),
                    ':psk' => (float)($dd['sakit'] ?? 0),
                    ':piz' => (float)($dd['izin'] ?? 0),
                    ':pal' => (float)($dd['alfa'] ?? 0),
                    ':pbn' => (float)($dd['bon'] ?? 0),
                    ':pht' => (float)($dd['hutang'] ?? 0),
                    ':pbmt' => (float)($dd['bmt'] ?? 0),
                    ':pbpjs' => (float)($dd['bpjs'] ?? 0),
                    ':shk' => (float)($pe['debtBalance'] ?? $emp['debtBalance'] ?? 0),
                    ':abmt' => substr((string)($pe['bmtInstallmentNo'] ?? $emp['bmtInstallmentNo'] ?? '0'), 0, 60),
                    ':kket' => substr((string)($pe['contractNotes'] ?? $emp['contractNotes'] ?? ''), 0, 150),
                    ':nkc' => $naskotCount,
                    ':ord' => $ord++,
                ]);
            }
        }

        // Absensi Grid
        $pdo->exec('DELETE FROM pimpinan_absensi_grid');
        $stmtAtt = $pdo->prepare(
            'INSERT INTO pimpinan_absensi_grid (month_key, emp_key, day_num, status_code)
             VALUES (:mk, :ek, :dn, :sc)'
        );
        foreach ($attendanceLogs as $mk => $empMap) {
            if (!isset($monthIndex[(string)$mk]) || !is_array($empMap)) continue;
            foreach ($empMap as $ek => $dayMap) {
                if (!is_array($dayMap)) continue;
                foreach ($dayMap as $day => $status) {
                    $dayInt = (int)$day;
                    if ($dayInt < 1 || $dayInt > 31) continue;
                    $stStr = (string)$status;
                    $dbCode = $stStr === 'Hadir' ? '' : $stStr;
                    if (!in_array($dbCode, VALID_ATTENDANCE_DB, true)) {
                        $dbCode = '';
                    }
                    $stmtAtt->execute([
                        ':mk' => (string)$mk,
                        ':ek' => substr((string)$ek, 0, 80),
                        ':dn' => $dayInt,
                        ':sc' => $dbCode,
                    ]);
                }
            }
        }

        // Lembur Rows
        $pdo->exec('DELETE FROM pimpinan_lembur_rows');
        $stmtOT = $pdo->prepare(
            'INSERT INTO pimpinan_lembur_rows
             (month_key, row_key, tanggal, nama_karyawan, mulai, selesai, durasi_jam, alasan, sort_order)
             VALUES (:mk, :rk, :tgl, :nk, :ml, :sl, :dj, :al, :ord)'
        );
        foreach ($overtimeLogs as $idx => $ol) {
            $mk = (string)($ol['monthKey'] ?? '');
            if (!isset($monthIndex[$mk])) continue;
            $empId = (string)($ol['employeeId'] ?? '');
            $empName = (string)($empById[$empId]['name'] ?? $empId);
            $stmtOT->execute([
                ':mk' => $mk,
                ':rk' => substr((string)$ol['id'] . '::' . $empId, 0, 80),
                ':tgl' => substr((string)($ol['date'] ?? ''), 0, 40),
                ':nk' => substr($empName, 0, 150),
                ':ml' => substr((string)($ol['startTime'] ?? ''), 0, 20),
                ':sl' => substr((string)($ol['endTime'] ?? ''), 0, 20),
                ':dj' => (float)($ol['durationHours'] ?? 0),
                ':al' => substr((string)($ol['reason'] ?? ''), 0, 255),
                ':ord' => (int)$idx,
            ]);
        }

        // Izin / Sakit Rows
        $pdo->exec('DELETE FROM pimpinan_izin_sakit_rows');
        $stmtLV = $pdo->prepare(
            'INSERT INTO pimpinan_izin_sakit_rows
             (month_key, row_key, tanggal, nama_karyawan, sakit, izin, alfa, alasan, sort_order)
             VALUES (:mk, :rk, :tgl, :nk, :sk, :iz, :af, :al, :ord)'
        );
        foreach ($leaveLogs as $idx => $ll) {
            $mk = (string)($ll['monthKey'] ?? '');
            if (!isset($monthIndex[$mk])) continue;
            $empId = (string)($ll['employeeId'] ?? '');
            $empName = (string)($empById[$empId]['name'] ?? $empId);
            $lt = (string)($ll['leaveType'] ?? 'IZIN');
            $stmtLV->execute([
                ':mk' => $mk,
                ':rk' => substr((string)$ll['id'] . '::' . $empId, 0, 80),
                ':tgl' => substr((string)($ll['date'] ?? ''), 0, 40),
                ':nk' => substr($empName, 0, 150),
                ':sk' => ($lt === 'SD' || $lt === 'SND') ? $lt : '',
                ':iz' => ($lt === 'IZIN' || $lt === 'CUTI') ? $lt : '',
                ':af' => $lt === 'ALFA' ? 'ALFA' : '',
                ':al' => substr((string)($ll['notes'] ?? ''), 0, 255),
                ':ord' => (int)$idx,
            ]);
        }

        $pdo->commit();
        sendJson(['ok' => true]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        sendJson(['error' => 'Gagal menyimpan data Ruang Pimpinan.'], 500);
    }
}

if ($method === 'DELETE' && $action === 'delete_employee') {
    $empId = (string)($_GET['id'] ?? '');
    if ($empId === '') {
        sendJson(['error' => 'ID karyawan wajib diisi.'], 400);
    }
    $pdo->prepare('DELETE FROM pimpinan_payroll_employees WHERE emp_key = :ek')->execute([':ek' => $empId]);
    $pdo->prepare('DELETE FROM pimpinan_absensi_grid WHERE emp_key = :ek')->execute([':ek' => $empId]);
    sendJson(['ok' => true]);
}

sendJson(['error' => 'Aksi pimpinan tidak dikenali.'], 400);
