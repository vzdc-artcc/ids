import type {ChartData, ChartsData, ChartsFetchResponse} from "@/types";

const toLinks = (charts?: ChartData[]) => (charts || []).map((chart) => ({
    name: chart.chart_name,
    url: chart.pdf_url,
}));

export const groupCharts = (charts: ChartsFetchResponse['charts']): ChartsData => charts ? {
    'APD': toLinks(charts.airport_diagram),
    'DP': toLinks(charts.departure),
    'STAR': toLinks(charts.arrival),
    'GEN': toLinks(charts.general),
    'IAP': toLinks(charts.approach),
} : {};

/** Approach charts by the runway in their name, e.g. "ILS OR LOC RWY 01R (CAT II - III)" belongs to "01R". */
export const groupApproachesByRunway = (approaches: ChartsData[string]): ChartsData => {
    const result: ChartsData = {};

    for (const chart of approaches) {
        const runway = chart.name.replace(/\s*\([^)]*\)$/, '').split(' ').pop();
        if (runway) {
            (result[runway] ||= []).push(chart);
        }
    }

    return result;
}
