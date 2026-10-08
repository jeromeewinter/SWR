console.log("js verbunden");

const responseInc = await fetch("https://swr.inexomit.myhostpoint.ch/unload.php?category=inc_value");
console.log("Response:", responseInc);

if (!responseInc.ok) {
    throw new Error(`Daten konnten nicht geladen werden: ${responseInc.status}`);
}

const incData = await responseInc.json();
console.log("API-Daten:", incData);

const incyAchse_one   = [];
const incyAchse_ten   = [];
const incyAchse_fifty = [];
const incxAchse_array = [...new Set(incData.map(item => item.year))].sort((a, b) => a - b);

incData.forEach(item => {
    if (item.category === "inc_value_one")   incyAchse_one.push(item.value);
    if (item.category === "inc_value_ten")   incyAchse_ten.push(item.value);
    if (item.category === "inc_value_fifty") incyAchse_fifty.push(item.value);
});
let incChart = document.querySelector("#incChart").getContext("2d");

new Chart(incChart, {
    type: "line",
    data: {
        labels: incxAchse_array,
        datasets: [
            { label: "Top 1%",   data: incyAchse_one },
            { label: "Top 10%",   data: incyAchse_ten },
            { label: "Untere Hälfte", data: incyAchse_fifty },
        ],
    },
});

const responseWlth = await fetch("https://swr.inexomit.myhostpoint.ch/unload.php?category=wlth_value");

console.log("Response:", responseWlth);

if (!responseWlth.ok) {
    throw new Error(`Daten konnten nicht geladen werden: ${responseWlth.status}`);
}
const wlthData = await responseWlth.json();
console.log("API-Daten:", wlthData);

const wlthAchse_one   = [];
const wlthAchse_ten   = [];
const wlthAchse_fifty = [];
const wlthxAchse_array = [...new Set(wlthData.map(item => item.year))].sort((a, b) => a - b);

wlthData.forEach(item => {
    if (item.category === "wlth_value_one")   wlthAchse_one.push(item.value);
    if (item.category === "wlth_value_ten")   wlthAchse_ten.push(item.value);
    if (item.category === "wlth_value_fifty") wlthAchse_fifty.push(item.value);
});
let wlthChart = document.querySelector("#wlthChart").getContext("2d");

new Chart(wlthChart, {
    type: "line",
    data: {
        labels: wlthxAchse_array,
        datasets: [
            { label: "Top 1%",   data: wlthAchse_one },
            { label: "Top 10%",   data: wlthAchse_ten },
            { label: "Untere Hälfte", data: wlthAchse_fifty },
        ],
    },
});
