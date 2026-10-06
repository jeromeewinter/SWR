<?php


$data = include __DIR__ . '/transform.php';
require_once __DIR__ . '/config.php';

// Führt die drei transformierten Datenreihen zu einer gemeinsamen Liste zusammen.
$result = array_merge(
    $data['inc_value'],
    $data['wealth_value'],
    $data['cpi_value']
);

// Beginnt den Versuch, eine Verbindung zur Datenbank aufzubauen.
try {
    $pdo = new PDO($dsn, $username, $password, $options);

    echo "Verbindung zur Datenbank erfolgreich hergestellt. </br>";

} catch (PDOException $e) {
    throw new RuntimeException(
        'Die Verbindung zur Datenbank konnte nicht hergestellt werden.',
        0,
        $e
    );
}

// Führt den SQL-Befehl aus, der die Zieltabelle nur dann anlegt, wenn sie noch nicht existiert.
$pdo->exec(
    "CREATE TABLE IF NOT EXISTS swiss_wealth_report (
        category VARCHAR(100) NOT NULL,
        year SMALLINT NOT NULL,
        value DECIMAL(15, 2) NULL,
        PRIMARY KEY (category, year)
    )"
);

// Definiert den parametrisierten SQL-Befehl zum Einfügen oder Aktualisieren eines Datensatzes.
$sql = "INSERT INTO swiss_wealth_report (category, year, value) VALUES (:category, :year, :value) ON DUPLICATE KEY UPDATE value = VALUES(value)";

// Beginnt einen geschützten Abschnitt für die atomare Datenübertragung.
try {
    $pdo->beginTransaction();
    $stmt = $pdo->prepare($sql);

    // Durchläuft alle transformierten Datensätze einzeln.
    foreach ($result as $row) {
        $stmt->execute($row);
    }

    $pdo->commit();
    echo "Daten erfolgreich in die Datenbank geschrieben. </br>";

} catch (PDOException $e) {
    // Prüft, ob zum Zeitpunkt des Fehlers noch eine Transaktion offen ist.
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    // Gibt einen technischen Fehler weiter, ohne die Zugangsdaten direkt auszugeben.
    throw new RuntimeException(
        'Der Load konnte nicht vollständig durchgeführt werden. Die Datenbank wurde nicht verändert.',
        0,
        $e
    );
}

echo count($result) . " Datensätze erfolgreich in die Datenbank geschrieben. </br>";
<?php
