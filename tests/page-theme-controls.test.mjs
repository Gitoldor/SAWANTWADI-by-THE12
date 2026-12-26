import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("interactive controls use only neutral black, white and grey accents", async () => {
  const source = await readFile(new URL("../page-theme.js", import.meta.url), "utf8");
  const controls = source.slice(source.indexOf("/* Interactive controls use a neutral palette"));
  assert.ok(controls.length > 0, "neutral control rules are present");
  assert.match(controls, /:is\(button, input\[type="button"\], input\[type="submit"\]/);
  assert.match(controls, /background: #ffffff !important/);
  assert.match(controls, /color: #171719 !important/);
  assert.match(controls, /border-color: #e5e5e7 !important/);
  assert.match(controls, /background: #171719 !important/);
  assert.match(controls, /outline-color: #8e8e93 !important/);
});

test("inbox controls use neutral colors without recoloring notification content", async () => {
  const inbox = await readFile(new URL("../inbox.html", import.meta.url), "utf8");
  assert.match(inbox, /sho-interactive-monochrome/);
  assert.match(inbox, /\.inbox-group-toggle--notifications \.inbox-group-icon[^{]*\{[^}]*color: #171719 !important/);
  assert.match(inbox, /\.post:nth-child\(2\)\{background:#eaf7ed\}/);
});

test("non-interactive page identity colors remain unchanged", async () => {
  const source = await readFile(new URL("../page-theme.js", import.meta.url), "utf8");
  assert.match(source, /:is\(\.section-label, \.eyebrow, \.muted-accent, \.section-title, \.page-kicker\) \{\s*color: \$\{accent\}/);
  assert.match(source, /:is\(\.card, \.menu-card, \.feature-card, \.plan-card, \.tool-card, \.option-card\) :is\(\.icon, \.icon-wrap, \.icon-wrapper\) \{\s*color: \$\{accent\}/);
  assert.match(source, /\.community-header \{ background: linear-gradient/);
});
