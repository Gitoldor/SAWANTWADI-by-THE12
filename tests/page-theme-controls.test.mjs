import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("interactive controls use only neutral black, white and grey accents", async () => {
  const css = await readFile(new URL("../interactive-controls.css", import.meta.url), "utf8");
  assert.ok(css.includes("html body :is("));
  assert.ok(css.includes("background-color: #ffffff !important"));
  assert.ok(css.includes("color: #171719 !important"));
  assert.ok(css.includes("border-color: #e5e5e7 !important"));
  assert.ok(css.includes("background-color: #171719 !important"));
  assert.ok(css.includes("outline-color: #8e8e93 !important"));
  assert.ok(css.includes('a[class*="back"]'));
});

test("Inbox uses shared controls without recoloring notification content", async () => {
  const inbox = await readFile(new URL("../inbox.html", import.meta.url), "utf8");
  assert.ok(inbox.includes("interactive-controls.css"));
  assert.ok(!inbox.includes("sho-interactive-monochrome"));
  assert.ok(inbox.includes(".post:nth-child(2){background:#eaf7ed}"));
});

test("non-interactive page identity colors remain unchanged", async () => {
  const source = await readFile(new URL("../page-theme.js", import.meta.url), "utf8");
  assert.match(source, /:is\(\.section-label, \.eyebrow, \.muted-accent, \.section-title, \.page-kicker\) \{\s*color: \$\{accent\}/);
  assert.match(source, /:is\(\.card, \.menu-card, \.feature-card, \.plan-card, \.tool-card, \.option-card\) :is\(\.icon, \.icon-wrap, \.icon-wrapper\) \{\s*color: \$\{accent\}/);
  assert.match(source, /\.community-header \{ background: linear-gradient/);
});


test("all app pages load the shared monochrome control stylesheet", async () => {
  const pages = ["3d-world.html","account.html","bento-layout.html","bento-long-form.html","bento-shorts.html","explore.html","flight-lab.html","flight-simulator.html","inbox.html","index.html","max-3d-mode.html","media-history.html","media-playlists.html","media-short-player.html","media-shorts.html","media.html","menu.html","mock.html","multiplayer-game.html","news.html","nofeature.html","pro-share.html","pro.html","redeem.html","saved.html","settings.html","share-activity.html","studio.html","wallet.html","welcome.html","y.html"];
  for (const page of pages) {
    const html = await readFile(new URL("../" + page, import.meta.url), "utf8");
    assert.match(html, /interactive-controls\.css/, page + " must load shared control styles");
  }
});

test("shared control styles do not paint icon backgrounds or non-interactive content", async () => {
  const css = await readFile(new URL("../interactive-controls.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /svg\s*\{[^}]*background/i);
  assert.doesNotMatch(css, /\.category|\.card|\.section-label/);
  assert.match(css, /aria-pressed="true"/);
});
