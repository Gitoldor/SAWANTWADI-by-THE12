import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../pro-access.js', import.meta.url), 'utf8');
const CACHE_KEY = 'sho1re1_verified_membership_v1';

function boot(saved, fetchImpl = async () => { throw new Error('offline'); }) {
  const values = new Map();
  if (saved) values.set(CACHE_KEY, JSON.stringify(saved));
  const localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  const listeners = new Map();
  const user = { email: 'member@example.com', sub: 'google-user-123' };
  const window = {
    localStorage,
    Sho1re1Auth: {
      getUser: () => user,
      getSessionToken: () => 'valid-session-token'
    },
    addEventListener(name, fn) {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(fn);
    },
    dispatchEvent() {},
    setTimeout() { return 1; },
    clearTimeout() {}
  };
  class MockCustomEvent {
    constructor(type, options) { this.type = type; this.detail = options && options.detail; }
  }
  vm.runInNewContext(source, {
    window,
    fetch: fetchImpl,
    CustomEvent: MockCustomEvent,
    Date,
    Promise,
    Set,
    String,
    Array,
    Number,
    JSON
  }, { filename: 'pro-access.js' });
  return { window, values };
}

function validMembership(overrides = {}) {
  return {
    email: 'member@example.com',
    identity: 'google-user-123',
    planId: 'MAX_30D',
    active: true,
    features: ['max_drive', 'map_customization'],
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    checkedAt: Date.now() - 60 * 1000,
    ...overrides
  };
}

test('restores verified membership and feature flags before subscribers run', () => {
  const { window } = boot(validMembership());
  const pro = window.Sho1re1Pro;
  assert.equal(pro.getCached(), true);
  assert.equal(pro.getPlanId(), 'MAX_30D');
  assert.equal(pro.hasFeature('max_drive'), true);
  let notified = null;
  pro.onChange(value => { notified = value; });
  assert.equal(notified, true);
});

test('check returns a matching cached result while the network refresh runs in the background', async () => {
  let networkStarted = false;
  const { window } = boot(validMembership(), () => {
    networkStarted = true;
    return new Promise(() => {});
  });
  const active = await window.Sho1re1Pro.check();
  assert.equal(active, true);
  assert.equal(networkStarted, true);
});

test('does not restore a membership after its expiry', () => {
  const { window } = boot(validMembership({
    expiresAt: new Date(Date.now() - 1000).toISOString()
  }));
  assert.equal(window.Sho1re1Pro.getCached(), false);
  assert.equal(window.Sho1re1Pro.getPlanId(), null);
  assert.equal(window.Sho1re1Pro.hasFeature('max_drive'), false);
});

test('keeps an unexpired verified cache when the refresh request fails', async () => {
  const { window } = boot(validMembership());
  const active = await window.Sho1re1Pro.refresh();
  assert.equal(active, true);
  assert.equal(window.Sho1re1Pro.getCached(), true);
  assert.equal(window.Sho1re1Pro.getPlanId(), 'MAX_30D');
});

test('does not apply a cached membership to a different Google identity', () => {
  const { window } = boot(validMembership({ identity: 'some-other-google-user' }));
  assert.equal(window.Sho1re1Pro.getCached(), false);
  assert.equal(window.Sho1re1Pro.getPlanId(), null);
});
