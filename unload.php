<?php

require_once __DIR__ . "/config.php";

// Liest die optionale Kategorie aus der GET-Anfrage, falls vorhanden
$category = trim($_GET['category'] ?? '');

try {
    $pdo = new PDO($dsn, $username, $password, $options);

    $sql = 'SELECT category, `year`, `value`
            FROM swiss_wealth_report';

    $params = [];
    // Wenn eine Kategorie angegeben ist, wird die Abfrage entsprechend angepasst
    if ($category !== '') {
        $escaped = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $category);

        $sql .= " WHERE category LIKE :prefix ESCAPE '!'";
        $params['prefix'] = $escaped . '%';
    }

    $sql .= ' ORDER BY category, `year`';

    $statement = $pdo->prepare($sql);
    $statement->execute($params);

    $data = array_map(function (array $row): array {
        return [
            'category' => $row['category'],
            'year'     => (int) $row['year'],
            'value'    => (float) $row['value'],
        ];
    }, $statement->fetchAll());

    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
} catch (Throwable $error) {
    http_response_code(500);
    error_log('unload.php: ' . $error->getMessage());

    echo json_encode(['error' => 'Daten konnten nicht geladen werden.']);
}

