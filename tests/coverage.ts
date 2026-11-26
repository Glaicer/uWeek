import { rm } from "node:fs/promises";
import { MCR, type CoverageReportOptions } from "monocart-coverage-reports";

export const coverageEnabled = process.env.E2E_COVERAGE === "1";
export const serverCoverageDir = "coverage/e2e-server";

export const coverageOptions: CoverageReportOptions = {
  name: "e2e",
  outputDir: "coverage/e2e",
  reports: ["lcovonly"],
  // why: every Playwright worker adds browser data to this cache; only the run's start clears it
  cleanCache: false,
  entryFilter: (entry) =>
    entry.url.includes("/.next-e2e/") || entry.url.includes("/_next/"),
  sourceFilter: (path) => !path.includes("node_modules"),
  sourcePath: (path) => path.replace(/^.*?\[project\]\//, ""),
  outputFilter: (file) => /^(app|src)\/[^ ]+\.tsx?$/.test(file.sourcePath),
};

export async function clearCoverage(): Promise<void> {
  await Promise.all(
    [coverageOptions.outputDir!, serverCoverageDir].map((dir) =>
      rm(dir, { recursive: true, force: true }),
    ),
  );
}

async function generateCoverage(): Promise<void> {
  const report = MCR(coverageOptions);
  await report.addFromDir(serverCoverageDir);
  const results = await report.generate();
  if (!results?.files.length)
    throw new Error("No e2e coverage: run the suite with E2E_COVERAGE=1 first");
}

if (import.meta.filename === process.argv[1]) await generateCoverage();
