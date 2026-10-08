<?php

echo "Test!";

require_once __DIR__ . "/config.php";

try {
    $pdo = new PDO($dsn, $username, $password, $options);
    echo "Verbindung zur Datenbank erfolgreich hergestellt. </br>";
} catch (PDOException $e) {
    throw new PDOException($e->getMessage());
}

