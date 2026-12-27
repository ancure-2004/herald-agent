import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const engineRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(engineRoot, "..", "..");
const registryPath = path.join(engineRoot, "lib", "template-registry.tsx");

function loadRegistry() {
  const hasEngineModules = fs.existsSync(path.join(engineRoot, "node_modules", "typescript"));
  const require = createRequire(
    hasEngineModules ? import.meta.url : path.join(repoRoot, "frontend", "package.json")
  );
  const ts = require("typescript");
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");

  const source = fs.readFileSync(registryPath, "utf8");
  const transpiled = ts.transpileModule(source, {
    fileName: registryPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  });

  const mod = { exports: {} };
  const fn = new Function("exports", "require", "module", transpiled.outputText);
  fn(mod.exports, require, mod);

  return { registry: mod.exports, React, renderToStaticMarkup };
}

test("resolves 'dental' to the dental template", () => {
  const { registry } = loadRegistry();
  assert.equal(registry.resolveTemplateId("dental"), "dental");
  assert.equal(registry.resolveTemplate("dental").id, "dental");
});

test("resolves 'generic-local' and unknown IDs like 'gym' to 'generic-local'", () => {
  const { registry } = loadRegistry();
  assert.equal(registry.resolveTemplateId("generic-local"), "generic-local");
  assert.equal(registry.resolveTemplateId("gym"), "generic-local");
  assert.equal(registry.resolveTemplateId("salon"), "generic-local");
  assert.equal(registry.resolveTemplateId(undefined), "generic-local");
  assert.equal(registry.resolveTemplate("gym").id, "generic-local");
});

test("generic-local renders business info, services, contact, and accent color with zero dental copy", () => {
  const { registry, React, renderToStaticMarkup } = loadRegistry();
  const html = renderToStaticMarkup(
    React.createElement(registry.GenericLocalTemplate, {
      slug: "iron-peak-gym",
      businessName: "Iron Peak Gym",
      niche: "Fitness Studio",
      city: "Indiranagar, Bengaluru",
      accentColor: "#e11d48",
      services: ["Personal Training", "Strength Coaching", "Mobility Classes"],
      address: "12 100 Feet Road, Indiranagar",
      hours: "Mon-Sat: 6:00 AM - 10:00 PM",
      phone: "+91 98765 43210",
      email: "hello@ironpeak.example",
    })
  );

  assert.match(html, /Iron Peak Gym/);
  assert.match(html, /Fitness Studio/);
  assert.match(html, /Indiranagar, Bengaluru/);
  assert.match(html, /Personal Training/);
  assert.match(html, /Strength Coaching/);
  assert.match(html, /Mobility Classes/);
  assert.match(html, /\+91 98765 43210/);
  assert.match(html, /hello@ironpeak\.example/);
  assert.match(html, /12 100 Feet Road, Indiranagar/);
  assert.match(html, /Mon-Sat: 6:00 AM - 10:00 PM/);
  assert.match(html, /#e11d48/i);
  assert.doesNotMatch(html, /dental/i);
  assert.doesNotMatch(html, /root canal/i);
});
