import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const modalPath = path.join(__dirname, "ProblemReportModal.tsx");
const require = createRequire(import.meta.url);
const ts = require("typescript");

function loadSupportModule() {
  const source = fs.readFileSync(modalPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: modalPath,
  });

  const mod = { exports: {} };
  const stubRequire = (specifier) => {
    if (
      specifier === "react" ||
      specifier === "react/jsx-runtime" ||
      specifier === "lucide-react" ||
      specifier.startsWith("@/")
    ) {
      return new Proxy({}, { get: () => () => null });
    }
    return require(specifier);
  };

  const fn = new Function("require", "module", "exports", outputText);
  fn(stubRequire, mod, mod.exports);
  return mod.exports;
}

test("formats clean Markdown and builds a pre-filled GitHub Issue URL", () => {
  const { buildProblemReportMarkdown, buildGitHubIssueUrl } = loadSupportModule();

  const input = {
    whatHappened: "Discovery run crashed after clicking start",
    stepsToReproduce: "1. Open Cockpit\n2. Click Start Discovery",
    diagnostics: {
      version: "2.0.0",
      route: "/cockpit/discovery",
      userAgent: "Mozilla/5.0 (X11; Linux x86_64)",
      lastFailedApiEndpoint: "/api/discovery/run",
      lastFailedApiStatus: 500,
      lastUiError: "Failed to fetch discovery status",
    },
  };

  const markdown = buildProblemReportMarkdown(input);
  assert.match(markdown, /## What happened/);
  assert.match(markdown, /Discovery run crashed after clicking start/);
  assert.match(markdown, /## Steps to reproduce/);
  assert.match(markdown, /1\. Open Cockpit/);
  assert.match(markdown, /## Diagnostics/);
  assert.match(markdown, /\/cockpit\/discovery/);
  assert.match(markdown, /\/api\/discovery\/run \(HTTP 500\)/);
  assert.match(markdown, /Failed to fetch discovery status/);

  const issueUrl = new URL(buildGitHubIssueUrl(input));
  assert.equal(issueUrl.origin, "https://github.com");
  assert.equal(issueUrl.pathname, "/ancure-2004/herald-agent/issues/new");
  assert.ok(issueUrl.searchParams.get("title")?.includes("Discovery run crashed"));
  assert.equal(issueUrl.searchParams.get("body"), markdown);
});

test("redacts API keys, bearer tokens, env secrets, and query-string secrets", () => {
  const { buildProblemReportMarkdown, buildGitHubIssueUrl } = loadSupportModule();

  // Build synthetic fixtures at runtime so static secret scanners do not flag test literals.
  const fakeOpenAiKey = ["sk", "proj", "1234567890abcdef"].join("-");
  const fakeJwt = ["eyJhbGciOiJIUzI1NiJ9", "secret", "sig"].join(".");
  const fakeSlackToken = ["xoxb", "12345", "abcde"].join("-");
  const fakeTestKey = ["sk", "test999"].join("-");

  const input = {
    whatHappened: `Auth failed with ${fakeOpenAiKey} and Bearer ${fakeJwt}`,
    stepsToReproduce: `Set SLACK_BOT_TOKEN=${fakeSlackToken} and OPENAI_API_KEY=${fakeTestKey}`,
    diagnostics: {
      version: "2.0.0",
      route: "/settings?api_key=my_secret_key&tab=profile",
      userAgent: "Mozilla/5.0",
      lastFailedApiEndpoint: "/api/notify?token=abc123def&retry=1",
      lastFailedApiStatus: 401,
      lastUiError: "Rejected Bearer supersecret.token.value",
    },
  };

  const markdown = buildProblemReportMarkdown(input);
  const url = buildGitHubIssueUrl(input);

  for (const output of [markdown, decodeURIComponent(url)]) {
    assert.ok(!output.includes(fakeOpenAiKey));
    assert.ok(!output.includes(fakeJwt));
    assert.ok(!output.includes(fakeSlackToken));
    assert.ok(!output.includes(fakeTestKey));
    assert.doesNotMatch(output, /my_secret_key/);
    assert.doesNotMatch(output, /abc123def/);
    assert.doesNotMatch(output, /supersecret\.token\.value/);
    assert.match(output, /\[REDACTED\]/);
  }
});
