/* Sho1re1 map test button — isolated UI module; does not touch Leaflet. */
(() => {
  'use strict';

  if (window.__sho1re1MapTestButtonLoaded) return;
  window.__sho1re1MapTestButtonLoaded = true;

  function mount() {
    const host = document.getElementById('appWrapper');
    if (!host || document.getElementById('sho-map-test-button')) return;

    const style = document.createElement('style');
    style.id = 'sho-map-test-button-style';
    style.textContent = `
      #sho-map-test-button {
        position: fixed;
        left: 16px;
        top: 50%;
        z-index: 100000;
        min-width: 44px;
        min-height: 44px;
        padding: 0 16px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        border: 1px solid rgba(255,255,255,.72);
        border-radius: 15px;
        background: rgba(255,255,255,.94);
        color: #111;
        box-shadow: 0 5px 18px rgba(0,0,0,.18), 0 1px 3px rgba(0,0,0,.08);
        font: 600 13px/1 Inter, sans-serif;
        letter-spacing: -.01em;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
        touch-action: manipulation;
        transform: translateY(-50%);
        transition: background-color .16s ease, box-shadow .16s ease, transform .16s ease;
      }
      #sho-map-test-button:hover {
        background: #fff;
        box-shadow: 0 7px 22px rgba(0,0,0,.2), 0 2px 5px rgba(0,0,0,.08);
      }
      #sho-map-test-button:active {
        transform: translateY(-50%) scale(.96);
      }
      #sho-map-test-button:focus-visible {
        outline: 3px solid #2675e8;
        outline-offset: 3px;
      }
      #sho-map-test-button svg {
        width: 15px;
        height: 15px;
        flex: 0 0 auto;
      }
      #sho-map-test-toast {
        position: fixed;
        left: 16px;
        top: calc(50% + 34px);
        z-index: 100001;
        padding: 9px 12px;
        border-radius: 12px;
        background: rgba(20,20,20,.92);
        color: #fff;
        font: 500 12px/1.35 Inter, sans-serif;
        opacity: 0;
        transform: translateY(-4px);
        pointer-events: none;
        transition: opacity .16s ease, transform .16s ease;
      }
      #sho-map-test-toast.is-visible {
        opacity: 1;
        transform: translateY(0);
      }
      body.sho-max-3d-experience #sho-map-test-button,
      body.sho-max-3d-experience #sho-map-test-toast {
        display: none !important;
      }
      @media (prefers-reduced-motion: reduce) {
        #sho-map-test-button, #sho-map-test-toast { transition: none; }
      }
    `;
    document.head.appendChild(style);

    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'sho-map-test-button';
    button.setAttribute('aria-label', 'Test map button');
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.64 5.64l2.12 2.12m8.48 8.48 2.12 2.12m0-12.72-2.12 2.12m-8.48 8.48-2.12 2.12"/><circle cx="12" cy="12" r="4"/></svg><span>Test</span>';

    const toast = document.createElement('div');
    toast.id = 'sho-map-test-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.textContent = 'Map button is working';

    let hideTimer = 0;
    button.addEventListener('click', () => {
      toast.classList.add('is-visible');
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 1800);
    });

    host.append(button, toast);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
