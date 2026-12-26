import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../pro.html', import.meta.url), 'utf8');

test('PRO page uses the account-style layout without removing wallet or membership controls', () => {
  assert.match(html, /<h1>Account<\/h1>/);
  assert.match(html, /\.page\s*\{[^}]*display:\s*flex/s);
  assert.match(html, /\.current-plan-name\s*\{[^}]*font-size:\s*clamp\(/s);
  assert.match(html, /\.current-plan-card\.tier-max\s*\{[^}]*background:/s);
  for (const id of ['pro-account-strip','pro-account-exit','pro-account-avatar','pro-account-email','membership-status','membership-current-plans','membership-retry','membership-google-recovery','pro-coin-balance','membership-plans','pro-message']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /href="\.\/wallet\.html"/);
  assert.match(html, /src="\.\/pro-page\.js\?v=/);
  assert.match(html, /src="\.\/google-login\.js\?v=/);
  assert.match(html, /data-plan="PRO_7D"/);
  assert.match(html, /data-plan="MAX_30D"/);
  assert.match(html, /data-plan="BUSINESS_30D"/);
});
