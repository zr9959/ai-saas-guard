#!/usr/bin/env node
import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import process from "node:process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const USER_AGENT = "ai-saas-guard-cross-project-discovery";
const DEFAULT_OUTPUT = ".local/cross-project-discovery/latest.json";
const DEFAULT_SUMMARY = ".local/cross-project-discovery/summary.md";

const REQUIRED_CHECKS = [
  {
    id: "tiybai-blog-pagestow",
    label: "TIYBAI PageStow resource post",
    url: "https://www.tiybai.com/blog/save-browser-context-without-cloud-sync",
    patterns: ["PageStow homepage", "https://plugin.tiybai.com/", "TIYBAI Toolbox"]
  },
  {
    id: "tiybai-blog-ai-saas-guard",
    label: "TIYBAI ai-saas-guard resource post",
    url: "https://www.tiybai.com/blog/launch-checks-for-ai-built-saas-apps",
    patterns: ["ai-saas-guard npm package", "https://github.com/zr9959/ai-saas-guard", "TIYBAI JSON Formatter"]
  },
  {
    id: "tiybai-blog-sitemap",
    label: "TIYBAI blog sitemap",
    url: "https://www.tiybai.com/sitemap-blog.xml",
    patterns: ["save-browser-context-without-cloud-sync", "launch-checks-for-ai-built-saas-apps"]
  },
  {
    id: "tiybai-content-sitemap",
    label: "TIYBAI content sitemap",
    url: "https://www.tiybai.com/sitemap-content.xml",
    patterns: ["save-browser-context-without-cloud-sync", "launch-checks-for-ai-built-saas-apps"]
  },
  {
    id: "tiybai-feed",
    label: "TIYBAI RSS feed",
    url: "https://www.tiybai.com/feed.xml",
    patterns: ["save-browser-context-without-cloud-sync", "launch-checks-for-ai-built-saas-apps"]
  },
  {
    id: "tiybai-llms",
    label: "TIYBAI llms.txt",
    url: "https://www.tiybai.com/llms.txt",
    patterns: ["PageStow: https://plugin.tiybai.com/", "ai-saas-guard: https://git.tiybai.com/"],
    forbiddenPatterns: ["https://shop.tiybai.com/", "PawMiles"]
  },
  {
    id: "tiybai-llms-full",
    label: "TIYBAI llms-full.txt",
    url: "https://www.tiybai.com/llms-full.txt",
    patterns: ["PageStow: https://plugin.tiybai.com/", "ai-saas-guard: https://git.tiybai.com/"],
    forbiddenPatterns: ["https://shop.tiybai.com/", "PawMiles"]
  },
  {
    id: "tiybai-ai",
    label: "TIYBAI ai.txt",
    url: "https://www.tiybai.com/ai.txt",
    patterns: ["PageStow: https://plugin.tiybai.com/", "ai-saas-guard: https://git.tiybai.com/"],
    forbiddenPatterns: ["https://shop.tiybai.com/", "PawMiles"]
  },
  {
    id: "pagestow-home",
    label: "PageStow homepage",
    url: "https://plugin.tiybai.com/",
    patterns: ["More from TIYBAI", "ai-saas-guard"],
    forbiddenPatterns: ["https://shop.tiybai.com/", "PawMiles"]
  },
  {
    id: "pagestow-privacy",
    label: "PageStow privacy footer",
    url: "https://plugin.tiybai.com/privacy",
    patterns: ["More from TIYBAI", "ai-saas-guard"],
    forbiddenPatterns: ["https://shop.tiybai.com/", "PawMiles"]
  },
  {
    id: "pagestow-support",
    label: "PageStow support footer",
    url: "https://plugin.tiybai.com/support",
    patterns: ["More from TIYBAI", "ai-saas-guard"],
    forbiddenPatterns: ["https://shop.tiybai.com/", "PawMiles"]
  },
  {
    id: "pagestow-sitemap",
    label: "PageStow sitemap",
    url: "https://plugin.tiybai.com/sitemap.xml",
    patterns: ["https://plugin.tiybai.com/", "https://plugin.tiybai.com/privacy", "https://plugin.tiybai.com/support"]
  },
  {
    id: "pagestow-llms",
    label: "PageStow llms.txt",
    url: "https://plugin.tiybai.com/llms.txt",
    patterns: ["Related TIYBAI Projects", "TIYBAI: https://www.tiybai.com/"],
    forbiddenPatterns: ["https://shop.tiybai.com/", "PawMiles"]
  },
  {
    id: "pagestow-ai",
    label: "PageStow ai.txt",
    url: "https://plugin.tiybai.com/ai.txt",
    patterns: ["Related TIYBAI projects", "ai-saas-guard: https://www.npmjs.com/package/ai-saas-guard"],
    forbiddenPatterns: ["https://shop.tiybai.com/", "PawMiles"]
  },
  {
    id: "ai-saas-guard-readme",
    label: "ai-saas-guard GitHub README",
    url: "https://raw.githubusercontent.com/zr9959/ai-saas-guard/main/README.md",
    patterns: ["Related TIYBAI Tools", "https://plugin.tiybai.com/", "AI Metadata Generator"]
  }
];

const OPTIONAL_CHECKS = [];

function parseArgs(argv) {
  const options = {
    output: DEFAULT_OUTPUT,
    summaryMarkdown: DEFAULT_SUMMARY
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (!arg.startsWith("--")) {
      throw new Error(`Unexpected argument: ${arg}`);
    }
    const key = arg.slice(2);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`Missing value for ${arg}`);
    }
    index += 1;
    if (key === "output") {
      options.output = value;
    } else if (key === "summary-markdown") {
      options.summaryMarkdown = value;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function usage() {
  return [
    "Usage: node scripts/cross-project-discovery-check.mjs [options]",
    "",
    "Options:",
    `  --output <path>             JSON output path. Default: ${DEFAULT_OUTPUT}`,
    `  --summary-markdown <path>   Markdown summary path. Default: ${DEFAULT_SUMMARY}`
  ].join("\n");
}

// Cloudflare-hosted TIYBAI domains reject Node's built-in fetch (undici)
// while curl succeeds from the same machine — same failure class as the
// urllib truncation on CF domains documented in the workspace AGENTS.md.
// Fetch through a curl subprocess instead; curl is preinstalled on the
// ubuntu-latest GitHub Actions runner and on macOS.
const CURL_STATUS_MARKER = "__CPD_STATUS__:";
const CURL_URL_MARKER = "__CPD_URL__:";

async function fetchText(url) {
  const { stdout } = await execFileAsync(
    "curl",
    [
      "-sSL",
      "--max-time", "30",
      "-A", USER_AGENT,
      "-H", "Accept: text/plain,text/html,application/xml,application/json;q=0.9,*/*;q=0.1",
      "-w", `\n${CURL_STATUS_MARKER}%{http_code}\n${CURL_URL_MARKER}%{url_effective}`,
      url
    ],
    { maxBuffer: 16 * 1024 * 1024 }
  );
  const markerIndex = stdout.lastIndexOf(`\n${CURL_STATUS_MARKER}`);
  if (markerIndex === -1) {
    throw new Error("curl output missing status trailer");
  }
  const text = stdout.slice(0, markerIndex);
  const trailer = stdout.slice(markerIndex + 1).split("\n");
  const status = Number.parseInt(trailer[0].slice(CURL_STATUS_MARKER.length), 10);
  const finalUrl = trailer[1].slice(CURL_URL_MARKER.length);
  return {
    ok: status >= 200 && status < 300,
    status,
    finalUrl,
    text
  };
}

async function checkPage(check, required) {
  try {
    const response = await fetchText(check.url);
    const missingPatterns = check.patterns.filter((pattern) => !response.text.includes(pattern));
    const foundForbiddenPatterns = (check.forbiddenPatterns ?? []).filter((pattern) => response.text.includes(pattern));
    return {
      id: check.id,
      label: check.label,
      url: check.url,
      finalUrl: response.finalUrl,
      status: response.status,
      required,
      ok: response.ok && missingPatterns.length === 0 && foundForbiddenPatterns.length === 0,
      missingPatterns,
      foundForbiddenPatterns
    };
  } catch (error) {
    return {
      id: check.id,
      label: check.label,
      url: check.url,
      finalUrl: null,
      status: null,
      required,
      ok: false,
      error: error.message,
      missingPatterns: check.patterns,
      foundForbiddenPatterns: []
    };
  }
}

async function checkRedirect() {
  try {
    const { stdout } = await execFileAsync("curl", [
      "-s", "-o", "/dev/null", "-L",
      "--max-time", "30",
      "-A", USER_AGENT,
      "-w", "%{http_code} %{url_effective}",
      "https://git.tiybai.com/"
    ]);
    const [statusText, finalUrl] = stdout.trim().split(" ");
    const status = Number.parseInt(statusText, 10);
    return {
      id: "git-tiybai-redirect",
      label: "git.tiybai.com redirect",
      url: "https://git.tiybai.com/",
      finalUrl,
      status,
      required: true,
      ok: status >= 200 && status < 300 && finalUrl.startsWith("https://github.com/zr9959/ai-saas-guard")
    };
  } catch (error) {
    return {
      id: "git-tiybai-redirect",
      label: "git.tiybai.com redirect",
      url: "https://git.tiybai.com/",
      finalUrl: null,
      status: null,
      required: true,
      ok: false,
      error: error.message
    };
  }
}

async function checkNpm() {
  try {
    const response = await fetchText("https://registry.npmjs.org/ai-saas-guard/latest");
    const body = JSON.parse(response.text);
    const keywords = Array.isArray(body.keywords) ? body.keywords : [];
    return {
      id: "npm-latest-metadata",
      label: "npm latest metadata",
      url: "https://registry.npmjs.org/ai-saas-guard/latest",
      finalUrl: response.finalUrl,
      status: response.status,
      required: false,
      ok: response.ok,
      version: body.version ?? null,
      keywords,
      expectedFutureKeywordsPresent: keywords.includes("tiybai") && keywords.includes("launch-risk")
    };
  } catch (error) {
    return {
      id: "npm-latest-metadata",
      label: "npm latest metadata",
      url: "https://registry.npmjs.org/ai-saas-guard/latest",
      finalUrl: null,
      status: null,
      required: false,
      ok: false,
      error: error.message
    };
  }
}

function renderSummary(snapshot) {
  const requiredFailures = snapshot.checks.filter((check) => check.required && !check.ok);
  const optionalWarnings = snapshot.checks.filter((check) => !check.required && !check.ok);
  const npm = snapshot.checks.find((check) => check.id === "npm-latest-metadata");

  const lines = [
    "# Cross-Project Discovery Check",
    "",
    `Generated: ${snapshot.generatedAt}`,
    "",
    `Required checks: ${snapshot.requiredPassed}/${snapshot.requiredTotal} passing`,
    `Optional warnings: ${optionalWarnings.length}`,
    ""
  ];

  if (requiredFailures.length > 0) {
    lines.push("## Required Failures", "");
    for (const check of requiredFailures) {
      lines.push(`- ${check.label}: status=${check.status ?? "n/a"} url=${check.url}`);
      if (check.missingPatterns?.length > 0) {
        lines.push(`  Missing: ${check.missingPatterns.join(", ")}`);
      }
      if (check.foundForbiddenPatterns?.length > 0) {
        lines.push(`  Retired references still present: ${check.foundForbiddenPatterns.join(", ")}`);
      }
      if (check.error) {
        lines.push(`  Error: ${check.error}`);
      }
    }
    lines.push("");
  }

  if (optionalWarnings.length > 0 || npm) {
    lines.push("## Notes", "");
    for (const check of optionalWarnings) {
      lines.push(`- ${check.label}: optional signal not present yet.`);
    }
    if (npm) {
      lines.push(`- npm latest version: ${npm.version ?? "unknown"}. Future discovery keywords present: ${npm.expectedFutureKeywordsPresent ? "yes" : "no"}.`);
    }
    lines.push("");
  }

  lines.push("## Checks", "");
  lines.push("| Check | Required | Status | Final URL |");
  lines.push("| --- | --- | --- | --- |");
  for (const check of snapshot.checks) {
    lines.push(`| ${check.label} | ${check.required ? "yes" : "no"} | ${check.ok ? "pass" : "review"} | ${check.finalUrl ?? check.url} |`);
  }

  return `${lines.join("\n")}\n`;
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

async function writeText(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, value);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(`${usage()}\n`);
    return;
  }

  const pageChecks = await Promise.all([
    ...REQUIRED_CHECKS.map((check) => checkPage(check, true)),
    ...OPTIONAL_CHECKS.map((check) => checkPage(check, false)),
    checkRedirect(),
    checkNpm()
  ]);

  const required = pageChecks.filter((check) => check.required);
  const snapshot = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    privacy: {
      readsPublicEndpointsOnly: true,
      readsSecrets: false,
      modifiesFiles: false,
      publishesPackages: false,
      usesReddit: false
    },
    requiredTotal: required.length,
    requiredPassed: required.filter((check) => check.ok).length,
    checks: pageChecks
  };

  const summary = renderSummary(snapshot);
  await writeJson(options.output, snapshot);
  await writeText(options.summaryMarkdown, summary);
  process.stdout.write(summary);

  if (snapshot.requiredPassed !== snapshot.requiredTotal) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  process.stderr.write(`cross-project-discovery-check: ${error.message}\n`);
  process.exitCode = 1;
});
