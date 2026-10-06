<?php

$extrahierte_daten = include __DIR__ . '/extract.php';

// _____________________________________________________________________________________________
// Transformiert mehrere JSON-Kategorien mit derselben Logik, da beide die selbe Rohdatenstruktur haben
// _____________________________________________________________________________________________

function get_raw_category_values(array $raw_json_data): array
{
    $raw_category_values = $raw_json_data[0]['CH']['values'] ?? null;
    if (!is_array($raw_category_values)) {
        throw new RuntimeException('Die JSON-Serie enthält keine Werte unter CH.values.');
    }

    return $raw_category_values;
}

function transform_categories(
    array $raw_data,
    array $category_names
): array
{
    $transformed_data = [];

    // Orginaldaten werden in verständliche Kategorienamen umgewandelt
    foreach ($category_names as $original_category => $category_name) {
        if (!isset($raw_data[$original_category])) {
            throw new RuntimeException("Kategorie fehlt: {$original_category}");
        }

        $raw_category_values = get_raw_category_values($raw_data[$original_category]);

        // Jede Zeile wird geprüft und in ein einheitliches Format transformiert
        foreach ($raw_category_values as $row) {
            if (
                !is_array($row)
                || !isset($row['y'], $row['v'])
                || !is_numeric($row['y'])
                || !is_numeric($row['v'])
            ) {
                continue;
            }

            // Einheitliches Zielformat für alle JSON-Kategorien erzeugen
            $transformed_data[] = [
                'category' => $category_name,
                'year' => (int)$row['y'],
                'value' => (int)round((float)$row['v']),
            ];
        }
    }

    return $transformed_data;
}

// Jahr normalisieren, dass alle Kategorien dieselbe Jahresachse haben. Fehlende Jahre werden mit value = null ergänzt
function normalize_series_years(
    array   $series,
    int     $start_year,
    int     $end_year,
    ?string $category = null
): array
{
    $values_by_year = [];

    foreach ($series as $row) {
        $values_by_year[(int)$row['year']] = $row;
    }

    $normalized_series = [];

    for ($year = $start_year; $year <= $end_year; $year++) {
        // Wenn ein Wert vorhanden ist, wird die ursprüngliche Datenzeile übernommen
        if (isset($values_by_year[$year])) {
            $normalized_series[] = $values_by_year[$year];
            continue;
        }

        // Fehlt ein Wert, wird die Jahreszeile trotzdem angelegt
        $missing_value = [
            'year' => $year,
            'value' => null,
        ];

        // Lohndaten und Vermögensdaten besitzen zusätzlich eine Kategorie
        if ($category !== null) {
            $missing_value['category'] = $category;
        }

        $normalized_series[] = $missing_value;
    }

    return $normalized_series;
}

// Die Kategorien werden getrennt, damit jede Kategorie ihre eigene vollständige Reihe von Startjahr bis Endjahr erhält
function normalize_categorized_series(
    array $series,
    int   $start_year,
    int   $end_year
): array
{
    $series_by_category = [];

    foreach ($series as $row) {
        $series_by_category[$row['category']][] = $row;
    }

    // Die normalisierten Kategorien werden wieder zu einer einzigen Liste im bisherigen Zielformat zusammengefügt
    $normalized_series = [];

    foreach ($series_by_category as $category => $category_series) {
        $normalized_series = array_merge(
            $normalized_series,
            normalize_series_years($category_series, $start_year, $end_year, $category)
        );
    }

    return $normalized_series;
}

// Originale JSON-Kategorien in verständlichen Kategorienamen umbenennen
$income_categories = [
    'aptinc_p99p100_992_j' => 'inc_value_one',
    'aptinc_p90p100_992_j' => 'inc_value_ten',
    'aptinc_p0p50_992_j' => 'inc_value_fifty',
];

$wealth_categories = [
    'ahweal_p99p100_992_j' => 'wlth_value_one',
    'ahweal_p90p100_992_j' => 'wlth_value_ten',
    'ahweal_p0p50_992_j' => 'wlth_value_fifty',
];

// Beide Datensätze laufen durch dieselbe wiederverwendbare Funktion
$inc_value = transform_categories($extrahierte_daten['income'], $income_categories);
$wealth_value = transform_categories($extrahierte_daten['wealth'], $wealth_categories);


// _____________________________________________________________________________________________
// Konsumentenpreisindex transformieren
// _____________________________________________________________________________________________


$cpi_value = [];

// uns interessiert nur die spalte 1939=100 und die erste spalte mit den jahren
$cpi_header = 'Aug 1939=100';
$cpi_value_column = array_search($cpi_header, $extrahierte_daten['cpi']['header'], true);

if ($cpi_value_column === false) {
    throw new RuntimeException("CSV-Spalte nicht gefunden: {$cpi_header}");
}

foreach ($extrahierte_daten['cpi']['rows'] as $row) {
    $columns = array_values($row);
    $raw_year = trim((string)($columns[0] ?? ''));
    $raw_value = trim((string)($columns[$cpi_value_column] ?? ''));

    // Rohwerte aus CSV in Zahlen umwandeln.
    $year = filter_var($raw_year, FILTER_VALIDATE_INT);
    $normalized_cpi_value = str_replace(
        ',',
        '.',
        preg_replace('/[^\d,.\-+]/', '', $raw_value)
    );
    $value = filter_var(
        $normalized_cpi_value,
        FILTER_VALIDATE_FLOAT
    );

    // Leere oder nicht numerische Zeilen werden übersprungen
    if (
        $raw_year === ''
        || $raw_value === ''
        || $year === false
        || $value === false
    ) {
        continue;
    }

    // Gültige CPI-Werte in dasselbe einfache Zielformat überführen
    $cpi_value[] = [
        'category' => 'cpi_value',
        'year' => $year,
        'value' => $value,
    ];
}

// Alle drei Datenreihen beginnen bei 1933, auch wenn eine Quelle erst später startet
$start_year = 1933;

// Die Jahresachse endet beim spätesten Jahr, das in irgendeiner Datenquelle vorkommt
$end_year = max(
    ...array_map(
    // Aus jeder Datenzeile wird nur das Jahr herausgelesen.
        static fn(array $row): int => (int)$row['year'],
        // Alle drei transformierten Datenreihen werden für die Suche kombiniert.
        array_merge($inc_value, $wealth_value, $cpi_value)
    )
);

// Jede Lohnkategorie erhält fehlende Jahre mit value = null
$inc_value = normalize_categorized_series($inc_value, $start_year, $end_year);

// Jede Vermögenskategorie erhält ebenfalls dieselbe Jahresachse
$wealth_value = normalize_categorized_series($wealth_value, $start_year, $end_year);

// Auch die eingefügten CPI-Jahre erhalten die Kategorie cpi_value
$cpi_value = normalize_series_years($cpi_value, $start_year, $end_year, 'cpi_value');


// _____________________________________________________________________________________________
// Transformierte daten werden zusammengefasst damit sie zum nächsten Schritt weitergegeben werden können und sie werden im Browser ausgegeben zur kontrolle
// _____________________________________________________________________________________________


$transformed_data = [
    'cpi_value' => $cpi_value,
    'inc_value' => $inc_value,
    'wealth_value' => $wealth_value,
];

return $transformed_data;


// kurz auskommentieren zum überprüfen im Browser:

// echo '<pre>';
// echo "Transformierte Lohndaten:\n";
// print_r($transformed_data['inc_value']);
// echo "\nTransformierte Vermögensdaten:\n";
// print_r($transformed_data['wealth_value']);
// echo "\nTransformierte CPI-Daten:\n";
// print_r($transformed_data['cpi_value']);
// echo '</pre>';
