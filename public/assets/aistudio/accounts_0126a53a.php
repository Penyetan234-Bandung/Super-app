<?php
declare(strict_types=1);

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/auth.php';

applyCorsHeaders();

$pdo = getDbConnection();
$adminUser = requireRole($pdo, ['admin']);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$allowedRoles = ['user', 'admin', 'pimpinan'];

if ($method === 'GET') {
    $stmt = $pdo->query(
        "SELECT aa.id, aa.email,
                COALESCE(NULLIF(u.display_name, ''), NULLIF(aa.label, ''), aa.email) AS fullName,
                aa.role,
                CASE WHEN aa.active = 1 AND COALESCE(u.is_active, 1) = 1 THEN 1 ELSE 0 END AS isActive,
                aa.label AS notes,
                u.last_login_at AS lastLoginAt,
                aa.created_at AS createdAt,
                aa.updated_at AS updatedAt
         FROM allowed_accounts aa
         LEFT JOIN users u ON LOWER(u.email) = LOWER(aa.email)
         ORDER BY aa.id ASC"
    );
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['id'] = (int)$row['id'];
        $row['isActive'] = (int)$row['isActive'] === 1;
    }
    sendJson(['accounts' => $rows]);
}

if ($method === 'POST') {
    $body = readJsonBody();
    $action = (string)($body['action'] ?? 'create');

    if ($action === 'create') {
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $fullName = trim((string)($body['fullName'] ?? ''));
        $role = (string)($body['role'] ?? 'user');
        $password = (string)($body['password'] ?? '');
        $notes = trim((string)($body['notes'] ?? ''));

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            sendJson(['error' => 'Format email tidak valid.'], 400);
        }
        if ($fullName === '' || strlen($password) < 6) {
            sendJson(['error' => 'Nama lengkap wajib diisi dan password minimal 6 karakter.'], 400);
        }
        if (!in_array($role, $allowedRoles, true)) {
            sendJson(['error' => 'Role tidak valid.'], 400);
        }

        $pdo->beginTransaction();
        try {
            $stmtAllow = $pdo->prepare(
                'INSERT INTO allowed_accounts (email, label, role, active, added_by)
                 VALUES (:email, :label, :role, 1, :added_by)'
            );
            $stmtAllow->execute([
                ':email' => $email,
                ':label' => substr($notes !== '' ? $notes : $fullName, 0, 120),
                ':role' => $role,
                ':added_by' => $adminUser['email'],
            ]);
            $allowId = (int)$pdo->lastInsertId();

            $stmtUser = $pdo->prepare(
                'INSERT INTO users (email, password_hash, display_name, role, is_active)
                 VALUES (:email, :phash, :dname, :role, 1)'
            );
            $stmtUser->execute([
                ':email' => $email,
                ':phash' => password_hash($password, PASSWORD_BCRYPT),
                ':dname' => substr($fullName, 0, 120),
                ':role' => $role,
            ]);
            $pdo->commit();
            sendJson(['ok' => true, 'id' => $allowId], 201);
        } catch (PDOException $e) {
            $pdo->rollBack();
            if ($e->getCode() === '23000') {
                sendJson(['error' => 'Email sudah terdaftar.'], 409);
            }
            sendJson(['error' => 'Gagal menambah akun.'], 500);
        }
    }

    if ($action === 'update') {
        $id = (int)($body['id'] ?? 0);
        $fullName = trim((string)($body['fullName'] ?? ''));
        $role = (string)($body['role'] ?? '');
        $isActive = !empty($body['isActive']) ? 1 : 0;
        $notes = trim((string)($body['notes'] ?? ''));

        if ($id <= 0 || $fullName === '' || !in_array($role, $allowedRoles, true)) {
            sendJson(['error' => 'Data pembaruan akun tidak lengkap.'], 400);
        }

        $stmtTarget = $pdo->prepare('SELECT email FROM allowed_accounts WHERE id = :id LIMIT 1');
        $stmtTarget->execute([':id' => $id]);
        $targetEmail = $stmtTarget->fetchColumn();
        if (!$targetEmail) {
            sendJson(['error' => 'Akun tidak ditemukan.'], 404);
        }

        if (strtolower((string)$targetEmail) === strtolower($adminUser['email']) && ($isActive === 0 || $role !== 'admin')) {
            sendJson(['error' => 'Anda tidak dapat menonaktifkan atau menurunkan role akun admin sendiri.'], 400);
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'UPDATE allowed_accounts SET label = :lbl, role = :role, active = :act WHERE id = :id'
            )->execute([
                ':lbl' => substr($notes !== '' ? $notes : $fullName, 0, 120),
                ':role' => $role,
                ':act' => $isActive,
                ':id' => $id,
            ]);

            $pdo->prepare(
                'UPDATE users SET display_name = :dn, role = :role, is_active = :act WHERE LOWER(email) = LOWER(:email)'
            )->execute([
                ':dn' => substr($fullName, 0, 120),
                ':role' => $role,
                ':act' => $isActive,
                ':email' => $targetEmail,
            ]);

            if ($isActive === 0) {
                $pdo->prepare('DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM users WHERE LOWER(email) = LOWER(:email))')
                    ->execute([':email' => $targetEmail]);
            }

            $pdo->commit();
            sendJson(['ok' => true]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            sendJson(['error' => 'Gagal memperbarui akun.'], 500);
        }
    }

    if ($action === 'reset_password') {
        $id = (int)($body['id'] ?? 0);
        $newPassword = (string)($body['newPassword'] ?? '');
        if ($id <= 0 || strlen($newPassword) < 6) {
            sendJson(['error' => 'Password baru minimal 6 karakter.'], 400);
        }

        $stmtTarget = $pdo->prepare('SELECT email FROM allowed_accounts WHERE id = :id LIMIT 1');
        $stmtTarget->execute([':id' => $id]);
        $targetEmail = $stmtTarget->fetchColumn();
        if (!$targetEmail) {
            sendJson(['error' => 'Akun tidak ditemukan.'], 404);
        }

        $pdo->prepare('UPDATE users SET password_hash = :phash WHERE LOWER(email) = LOWER(:email)')
            ->execute([
                ':phash' => password_hash($newPassword, PASSWORD_BCRYPT),
                ':email' => $targetEmail,
            ]);
        sendJson(['ok' => true]);
    }
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if ($id <= 0) {
        sendJson(['error' => 'ID akun tidak valid.'], 400);
    }

    $stmtTarget = $pdo->prepare('SELECT email FROM allowed_accounts WHERE id = :id LIMIT 1');
    $stmtTarget->execute([':id' => $id]);
    $targetEmail = $stmtTarget->fetchColumn();
    if (!$targetEmail) {
        sendJson(['error' => 'Akun tidak ditemukan.'], 404);
    }

    if (strtolower((string)$targetEmail) === strtolower($adminUser['email'])) {
        sendJson(['error' => 'Tidak dapat menghapus akun yang sedang aktif digunakan.'], 400);
    }

    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM users WHERE LOWER(email) = LOWER(:email)')->execute([':email' => $targetEmail]);
        $pdo->prepare('DELETE FROM allowed_accounts WHERE id = :id')->execute([':id' => $id]);
        $pdo->commit();
        sendJson(['ok' => true]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        sendJson(['error' => 'Gagal menghapus akun.'], 500);
    }
}

sendJson(['error' => 'Metode tidak didukung.'], 405);
