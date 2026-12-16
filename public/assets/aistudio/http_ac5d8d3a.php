<?php
declare(strict_types=1);

function applyCorsHeaders(): void
{
    $allowedOrigins = [
        'http://localhost:3000',
        'http://localhost:5173',
        'http://localhost',
        'http://127.0.0.1',
        'http://penyetan234.test',
    ];

    $envOrigins = getenv('ALLOWED_ORIGINS');
    if ($envOrigins !== false && trim($envOrigins) !== '') {
        foreach (explode(',', $envOrigins) as $item) {
            $trimmed = trim($item);
            if ($trimmed !== '') {
                $allowedOrigins[] = $trimmed;
            }
        }
    }

    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
        header('Access-Control-Allow-Credentials: true');
    }

    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
    header('Content-Type: application/json; charset=utf-8');

    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function sendJson(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        sendJson(['error' => 'Format JSON tidak valid.'], 400);
    }
    return $decoded;
}
