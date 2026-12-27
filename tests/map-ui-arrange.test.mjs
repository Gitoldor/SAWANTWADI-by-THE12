import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("menu places Settings after Login / Account", () => {
  const menu = read("menu.html");
  const accountIndex = menu.indexOf('href="account.html"');
  const settingsIndex = menu.indexOf('href="settings.html"');

  assert.ok(accountIndex >= 0, "Login / Account remains in the menu");
  assert.ok(settingsIndex > accountIndex, "Settings is listed after Login / Account");
  assert.match(menu.slice(settingsIndex - 500, settingsIndex + 800), /class="list-item[\s\S]*?Settings/);
});

test("Settings opens the map button editor as its first setting", () => {
  const settings = read("settings.html");
  const buttonsIndex = settings.indexOf("Buttons");
  const editorLinkIndex = settings.indexOf("index.html?mapUiEdit=1");

  assert.match(settings, /<title>Settings<\/title>/i);
  assert.ok(buttonsIndex >= 0, "Buttons setting exists");
  assert.ok(editorLinkIndex > buttonsIndex - 500 && editorLinkIndex < buttonsIndex + 500,
    "Buttons row links to the map with edit mode enabled");
  assert.match(settings, /href="menu.html"/, "Settings has a route back to the menu");
});

test("Settings has separate Map and Drive PRO remapping options", () => {
  const settings = read("settings.html");
  assert.ok(settings.includes('id="mapButtonSettings"'));
  assert.ok(settings.includes('mapUiMode=map'));
  assert.ok(settings.includes('id="driveButtonSettings"'));
  assert.ok(settings.includes('mapUiMode=drive'));
  assert.ok(settings.includes("Button remapping is a PRO feature"));
  assert.ok(settings.includes('pro.check()'));
});

test("map arranger filters controls by mode and verifies PRO before editing", () => {
  const editor = read("map-ui-arrange.js");
  assert.ok(editor.includes("mapUiMode"));
  assert.ok(editor.includes("settingsMode === 'drive'"));
  assert.ok(editor.includes("sho1re1-garage-button"));
  assert.ok(editor.includes("sho1re1-explore-left-button"));
  assert.ok(editor.includes("pro.check()"));
  assert.ok(editor.includes("settings.html?locked=1"));
  assert.ok(editor.includes("saveButton.hidden = false"));
});

test("map button editing starts from the settings URL flag, not triple-clicks", () => {
  const editor = read("map-ui-arrange.js");
  const index = read("index.html");

  assert.match(editor, /new URLSearchParams\(window\.location\.search\)/);
  assert.match(editor, /searchParams\.get\(['"]mapUiEdit['"]\)\s*===\s*['"]1['"]/);
  assert.match(editor, /setEditMode\(true\)/);
  assert.doesNotMatch(editor, /lastButtonClick|count\s*>=\s*3|setEditMode\(!editMode\)/);
  assert.match(editor, /new MutationObserver\(registerTargets\)/,
    "late-created map controls remain available to the editor");
  assert.match(editor, /sho-map-recenter-control/,
    "the recenter control remains excluded");
  assert.match(index, /map-ui-arrange\.js\?v=20261221settingsbuttons1/);
});

test("dragging stages positions and only Save commits them", () => {
  const editor = read("map-ui-arrange.js");
  const finishStart = editor.indexOf("function finishPointer(event)");
  const finishEnd = editor.indexOf("document.addEventListener('pointerup'", finishStart);
  assert.ok(finishStart >= 0 && finishEnd > finishStart, "pointer completion handler exists");
  const finishPointer = editor.slice(finishStart, finishEnd);

  assert.doesNotMatch(finishPointer, /localStorage\.setItem/,
    "dragging must not persist before the user presses Save");
  assert.match(editor, /id\s*=\s*['"]the12-map-ui-save['"]/);
  assert.match(editor, /#the12-map-ui-save\s*\{[^}]*position:\s*fixed[^}]*left:\s*max\(12px,\s*env\(safe-area-inset-left\)\)/s,
    "Save is fixed at the top-left safe area");
  assert.match(editor, /function saveAndReturnToSettings\(/);
  assert.match(editor, /localStorage\.setItem\(KEY,\s*JSON\.stringify\(positions\)\)/);
  assert.match(editor, /window\.location\.replace\(['"]\.\/settings\.html['"]\)/);
  assert.match(editor, /catch\s*\([^)]*\)[\s\S]*?Retry save/,
    "storage errors keep the editor open and let the user retry");
});


test("map button arranger is valid classic JavaScript", () => {
  const editor = read("map-ui-arrange.js");
  assert.doesNotThrow(() => new Script(editor, { filename: "map-ui-arrange.js" }));
});
