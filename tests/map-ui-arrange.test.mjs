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
  const mapIndex = settings.indexOf("Map");
  const editorLinkIndex = settings.indexOf("index.html?mapUiEdit=1&amp;mapUiMode=map");

  assert.match(settings, /<title>Settings<\/title>/i);
  assert.ok(settings.includes('id="buttonSettingsToggle"'), "One Buttons setting is shown first");
  assert.ok(mapIndex >= 0, "Map option exists");
  assert.ok(editorLinkIndex > mapIndex - 500 && editorLinkIndex < mapIndex + 500,
    "Map row links to the map editor");
  assert.match(settings, /href="menu.html"/, "Settings has a route back to the menu");
});

test("Settings has separate Map and Drive PRO remapping options", () => {
  const settings = read("settings.html");
  assert.ok(settings.includes('id="buttonModeOptions"'));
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
  assert.ok(editor.includes("launchFullDriveMode(pro)"));
  assert.ok(editor.includes("drive.startFromLauncher()"));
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
  assert.match(index, /map-ui-arrange\.js\?v=20261227buttonsettingsdrive2/);
});

test("leaving the map editor clears temporary edit mode before page restore", () => {
  const editor = read("map-ui-arrange.js");
  assert.match(editor, /window\.addEventListener\(['"]pagehide['"],\s*\(\)\s*=>\s*\{/);
  const pagehideStart = editor.indexOf("window.addEventListener('pagehide'");
  const pagehideEnd = editor.indexOf("window.addEventListener('resize'", pagehideStart);
  const cleanup = editor.slice(pagehideStart, pagehideEnd);
  assert.match(cleanup, /setEditMode\(false\)/);
  assert.match(cleanup, /drag\s*=\s*null/);
  assert.match(cleanup, /saveButton\.hidden\s*=\s*true/);
  assert.match(cleanup, /searchParams\.delete\(['"]mapUiEdit['"]\)/,
    "the one-time editor URL flag is removed before the page is restored");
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


test("Drive editor awaits its async plan-check callback before launching Drive", () => {
  const editor = read("map-ui-arrange.js");
  assert.match(editor, /pro\.check\(\)\.then\(async active =>/);
  assert.match(editor, /await launchFullDriveMode\(pro\)/);
});

test("Drive remapping includes every main control and each speed button separately", () => {
  const editor = read("map-ui-arrange.js");
  for (const selector of [
    "#sho1re1-map-skin-button", "#sho1re1-garage-button",
    "#sho1re1-exit-vehicle", "#sho1re1-uturn",
    "#sho1re1-speed-gears > button", "#sho1re1-joy-base",
    "#sho-mp-launch"
  ]) assert.ok(editor.includes(selector), selector + " is included in Drive remapping");
  assert.ok(editor.includes("!el.closest('#sho1re1-garage-panel,#sho1re1-speed-popup"),
    "buttons inside open garage/speed dialogs stay with their dialog");
});

test("map button arranger is valid classic JavaScript", () => {
  const editor = read("map-ui-arrange.js");
  assert.doesNotThrow(() => new Script(editor, { filename: "map-ui-arrange.js" }));
});
