<?php
declare(strict_types=1);

require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/auth.php';

applyCorsHeaders();

$pdo = getDbConnection();
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'login' && $method === 'POST') {
    $body = readJsonBody();
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');

    if ($email === '' || $password === '') {
        sendJson(['error' => 'Email dan password wajib diisi.'], 400);
    }

    $stmt = $pdo->prepare(
        'SELECT u.id, u.email, u.display_name, u.password_hash, u.role, u.is_active,
                aa.active AS allowed_active
         FROM users u
         INNER JOIN allowed_accounts aa ON LOWER(aa.email) = LOWER(u.email)
         WHERE LOWER(u.email) = :email
         LIMIT 1'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, (string)$user['password_hash'])) {
        sendJson(['error' => 'Email atau password salah.'], 401);
    }

    if ((int)$user['is_active'] !== 1 || (int)$user['allowed_active'] !== 1) {
        sendJson(['error' => 'Akun Anda sedang dinonaktifkan oleh Admin.'], 403);
    }

    // Bersihkan sesi kedaluwarsa milik user ini
    $pdo->prepare('DELETE FROM user_sessions WHERE user_id = :uid AND expires_at < NOW()')
        ->execute([':uid' => $user['id']]);

    $rawToken = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $rawToken);
    $expiresAt = date('Y-m-d H:i:s', time() + 60 * 60 * 12);

    $pdo->prepare(
        'INSERT INTO user_sessions (user_id, token, expires_at) VALUES (:uid, :thash, :exp)'
    )->execute([
        ':uid' => $user['id'],
        ':thash' => $tokenHash,
        ':exp' => $expiresAt,
    ]);

    $pdo->prepare('UPDATE users SET last_login_at = NOW() WHERE id = :uid')
        ->execute([':uid' => $user['id']]);

    sendJson([
        'token' => $rawToken,
        'expiresAt' => $expiresAt,
        'user' => [
            'id' => (int)$user['id'],
            'email' => (string)$user['email'],
            'fullName' => (string)$user['display_name'],
            'role' => (string)$user['role'],
        ],
    ]);
}

if ($action === 'logout' && $method === 'POST') {
    $token = extractBearerToken();
    if ($token !== null) {
        $pdo->prepare('DELETE FROM user_sessions WHERE token = :thash')
            ->execute([':thash' => hash('sha256', $token)]);
    }
    sendJson(['ok' => true]);
}

if ($action === 'me' && $method === 'GET') {
    $user = requireAuth($pdo);
    sendJson([
        'user' => [
            'id' => $user['id'],
            'email' => $user['email'],
            'fullName' => $user['full_name'],
            'role' => $user['role'],
        ],
    ]);
}

sendJson(['error' => 'Endpoint autentikasi tidak ditemukan.'], 404);
