<?php

// _____________________________________________________________________________________________
// Liest eine JSON-Datei ein und gibt ihre rohdaten als PHP Array zurück = Funktion ist wiederverwendbar
// _____________________________________________________________________________________________

//baut Pfad um mehrere dateien einlesen zu können, damit man nicht jedes mal Pfad neu einlesen muss
function readJsonFile(string $file_name): array
{
    $file_path = __DIR__ . '/' . $file_name;

    if (!is_readable($file_path)) {
        throw new RuntimeException("JSON-Datei konnte nicht gelesen werden: {$file_path}");
    }

    // Liest die Datei als String ein
    $json = file_get_contents($file_path);

    if ($json === false) {
        throw new RuntimeException("JSON-Datei konnte nicht gelesen werden: {$file_path}");
    }

    //wandelt JSON in PHP Array um, falls das nicht funktioniert = fehlermeldung
    try {
        $json_data = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $json_error) {
        throw new RuntimeException(
            "JSON-Datei ist ungültig: {$file_path}",
            0,
            $json_error
        );
    }

    // Prüft ob die umwanldung in Array erfolgreich war, falls nicht = fehlermeldung
    if (!is_array($json_data)) {
        throw new RuntimeException("JSON-Datei enthält kein Array: {$file_path}");
    }

    return $json_data;
}

// Liest die Lohndaten und Vermögensaten mit der wiederverwendbaren Funktion aus den dateien heraus und speichert sie in den Variablen
$income = readJsonFile('DATA/Lohndaten.json');
$wealth = readJsonFile('DATA/Vermoegensdaten.json');

// _____________________________________________________________________________________________
// Liest ein CSV-Datei ein und gibt kopfzeile und rohzeilen zurück
// _____________________________________________________________________________________________

function readCsvFile(string $file_name, int $metadata_lines = 0): array
{
    // gleicher Schritt wie oben mit dem Pfad
    $file_path = __DIR__ . '/' . $file_name;

    // Öffnet die Datei zum zeilenweisen Lesen
    $file_handle = fopen($file_path, 'r');

    if ($file_handle === false) {
        throw new RuntimeException("CSV-Datei konnte nicht gelesen werden: {$file_path}");
    }

    // Überspringt Metadatenzeilen vor der eigentlichen Kopfzeile ("metadatalines")
    for ($i = 0; $i < $metadata_lines; $i++) {
        if (fgetcsv($file_handle, null, ';', '"', '') === false) {
            fclose($file_handle);
            throw new RuntimeException("CSV-Datei enthält zu wenige Kopfzeilen: {$file_path}");
        }
    }

    // Liest die kopfzeile ein und normalisiert sie, falls nicht funktioniert = fehlermeldung
    $column_headers = fgetcsv($file_handle, null, ';', '"', '');

    if ($column_headers === false || count($column_headers) === 0) {
        fclose($file_handle);
        throw new RuntimeException("CSV-Kopfzeile konnte nicht gelesen werden: {$file_path}");
    }

    // wendet es auf jede Zeile an
    $column_headers = array_map('trim', $column_headers);

    $data_row = [];

    // Liest alle Zeilen ein und überspringt leere
    while (($current_row = fgetcsv($file_handle, null, ';', '"', '')) !== false) {
        if (count(array_filter($current_row, static fn ($value) => trim((string) $value) !== '')) === 0) {
            continue;
        }

        // Stellt sicher, dass jede Datenzeile zur Kopfzeile passt
        if (count($current_row) !== count($column_headers)) {
            fclose($file_handle);
            throw new RuntimeException(
                "CSV-Zeile enthält eine falsche Anzahl Spalten in {$file_path}"
            );
        }

        $data_row[] = $current_row;
    }

    fclose($file_handle);

    return [
        'header' => $column_headers,
        'rows' => $data_row,
    ];
}

// Liest die CSV inklusive ihrer Metadaten und Rohzeilen ein = Funktion ist wiederverwendbar
$cpi = readCsvFile('DATA/Landesindex der Konsumentenpreise.csv', 3);

// _____________________________________________________________________________________________
// Daten werden weitergegeben an transform.php
// _____________________________________________________________________________________________

$extrahierteDaten = [
    'income' => $income,
    'wealth' => $wealth,
    'cpi' => $cpi,
];

return $extrahierteDaten;

// kurz auskommentieren zum überprüfen im Browser, return$extrahierteDaten muss dafür auskommentiert werden:
// echo '<pre>';
// print_r($extrahierteDaten);
// echo '</pre>';