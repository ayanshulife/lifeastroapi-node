import { describe, expect, it } from "vitest";
import { chartSymbols, northIndianChartSvg } from "../src/pdf/templates/northIndianChart.js";
import { chartLegend } from "../src/pdf/templates/kundliBrihadSections.js";

describe("chart symbols", () => {
  it("marks retrograde, combust, vargottama, exalted and debilitated", () => {
    expect(chartSymbols({ label: "Sa", house: 1 })).toBe("");
    expect(chartSymbols({ label: "Sa", house: 1, retro: true, vargottama: true, dignity: "debilitated" })).toBe("*□↓");
    expect(chartSymbols({ label: "Me", house: 1, combust: true, dignity: "exalted" })).toBe("^↑");
    expect(chartSymbols({ label: "Ju", house: 1, dignity: "own_sign" })).toBe("");
    const svg = northIndianChartSvg({
      lagnaSignIndex: 4,
      planets: [{ label: "श", house: 9, retro: true, vargottama: true, dignity: "debilitated" }],
    });
    expect(svg).toContain('>श<tspan font-size="125%">*□↓</tspan></tspan>');
  });
  it("legend line is escaped and empty without text", () => {
    expect(chartLegend(undefined)).toBe("");
    expect(chartLegend("* वक्री   ^ अस्त")).toContain("* वक्री   ^ अस्त");
  });
});
