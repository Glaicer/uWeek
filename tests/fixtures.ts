import { test as base } from "@playwright/test";
import { MCR } from "monocart-coverage-reports";
import { coverageEnabled, coverageOptions } from "./coverage";

export * from "@playwright/test";

export const test = base.extend({
  page: async ({ page }, use) => {
    if (!coverageEnabled) return use(page);
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await use(page);
    const entries = await page.coverage.stopJSCoverage();
    if (entries.length) await MCR(coverageOptions).add(entries);
  },
});
