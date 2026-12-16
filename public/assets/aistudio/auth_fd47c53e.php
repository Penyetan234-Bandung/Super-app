<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/http.php';

function extractBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if ($header === '' && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $key => $val) {
            if (strtolower((string)$key) === 'authorization') {
                $header = (string)$val;
                break;
            }
        }
    }

    if (preg_match('/^Bearer\s+([A-Za-z0-9._-]+)$/i', trim($header), $matches)) {
        return $matches[1];
    }

    return null;
}

function requireAuth(PDO $pdo): array
{
    $token = extractBearerToken();
    if ($token === null) {
        sendJson(['error' => 'Autentikasi diperlukan. Silakan login kembali.'], 401);
    }

    $tokenHash = hash('sha256', $token);
    $stmt = $pdo->prepare(
        'SELECT u.id, u.email, u.display_name, u.role, u.is_active,
                aa.active AS allowed_active, s.expires_at
         FROM user_sessions s
         INNER JOIN users u ON u.id = s.user_id
         INNER JOIN allowed_accounts aa ON LOWER(aa.email) = LOWER(u.email)
         WHERE s.token = :token_hash
         LIMIT 1'
    );
    $stmt->execute([':token_hash' => $tokenHash]);
    $user = $stmt->fetch();

    if (!$user || strtotime((string)$user['expires_at']) < time()) {
        sendJson(['error' => 'Sesi login tidak valid atau telah berakhir.'], 401);
    }

    if ((int)$user['is_active'] !== 1 || (int)$user['allowed_active'] !== 1) {
        sendJson(['error' => 'Akun dinonaktifkan oleh Admin.'], 403);
    }

    return [
        'id' => (int)$user['id'],
        'email' => (string)$user['email'],
        'full_name' => (string)$user['display_name'],
        'role' => (string)$user['role'],
    ];
}

function requireRole(PDO $pdo, array $allowedRoles): array
{
    $user = requireAuth($pdo);
    if (!in_array($user['role'], $allowedRoles, true)) {
        sendJson(['error' => 'Akses ditolak. Hak akses tidak mencukupi.'], 403);
    }
    return $user;
}
