// ==UserScript==
// @name         No Reddit Translations
// @namespace    https://github.com/NickMarcha
// @version      1.0.0
// @description  Strip Reddit tl param; optionally harden Google searches against translated Reddit URLs
// @author       NickMarcha
// @license      MIT
// @match        https://www.reddit.com/*
// @match        https://reddit.com/*
// @match        https://old.reddit.com/*
// @match        https://www.google.com/search*
// @match        https://google.com/search*
// @grant        none
// @run-at       document-start
// @downloadURL  https://raw.githubusercontent.com/NickMarcha/NoRedditTranslations/main/no-reddit-translations.user.js
// @updateURL    https://raw.githubusercontent.com/NickMarcha/NoRedditTranslations/main/no-reddit-translations.user.js
// ==/UserScript==

(function () {
  'use strict';

  /** Deduped exclusion operator (see README for trade-offs). */
  var EXCLUSION = '-inurl:?tl=';
  var LS_ALWAYS = 'nrt_google_always_filter';
  var LS_SERP = 'nrt_google_serp_auto';
  var SS_PREFIX = 'nrt_refined:';

  function redditHosts(hostname) {
    return (
      hostname === 'www.reddit.com' ||
      hostname === 'reddit.com' ||
      hostname === 'old.reddit.com' ||
      hostname.endsWith('.reddit.com')
    );
  }

  function stripRedditTl() {
    if (!redditHosts(location.hostname)) return;
    var u = new URL(location.href);
    if (!u.searchParams.has('tl')) return;
    u.searchParams.delete('tl');
    var next = u.toString();
    if (next !== location.href) location.replace(next);
  }

  function isGoogleSearchPage() {
    var h = location.hostname;
    if (h !== 'www.google.com' && h !== 'google.com') return false;
    return location.pathname.indexOf('/search') === 0;
  }

  function normalizeQ(q) {
    return String(q || '')
      .trim()
      .replace(/\s+/g, ' ');
  }

  function hasExclusionToken(q) {
    var n = normalizeQ(q);
    return n.indexOf(EXCLUSION) !== -1;
  }

  function getSearchUrlQ(url) {
    return url.searchParams.get('q') || '';
  }

  function qMentionsReddit(q) {
    var n = normalizeQ(q).toLowerCase();
    if (n.indexOf('reddit') !== -1) return true;
    return /site:\s*reddit\.com/i.test(q);
  }

  function readBool(key, defaultVal) {
    try {
      var v = localStorage.getItem(key);
      if (v === null) return defaultVal;
      return v === '1' || v === 'true';
    } catch (e) {
      return defaultVal;
    }
  }

  function writeBool(key, val) {
    try {
      localStorage.setItem(key, val ? '1' : '0');
    } catch (e) {}
  }

  function sessionRefinedKey(q) {
    return SS_PREFIX + normalizeQ(q);
  }

  function alreadyRefinedThisSession(q) {
    try {
      return sessionStorage.getItem(sessionRefinedKey(q)) === '1';
    } catch (e) {
      return false;
    }
  }

  function markRefinedThisSession(q) {
    try {
      sessionStorage.setItem(sessionRefinedKey(q), '1');
    } catch (e) {}
  }

  function appendExclusionAndReplace() {
    var u = new URL(location.href);
    var q = getSearchUrlQ(u);
    if (hasExclusionToken(q)) return false;
    var nq = normalizeQ(q);
    var newQ = nq ? nq + ' ' + EXCLUSION : EXCLUSION;
    u.searchParams.set('q', newQ);
    var next = u.toString();
    if (next !== location.href) location.replace(next);
    return true;
  }

  function hrefIndicatesTranslatedReddit(href) {
    if (!href || href.indexOf('http') !== 0) return false;
    var u;
    try {
      u = new URL(href);
    } catch (e) {
      return false;
    }
    var host = u.hostname.toLowerCase();
    if (host.indexOf('reddit.com') === -1) return false;
    return u.searchParams.has('tl');
  }

  function scanForTranslatedRedditLinks() {
    var root = document;
    if (!root.querySelectorAll) return false;
    var scope = root.querySelector('#rso') || root.querySelector('#search') || root;
    var links = scope.querySelectorAll('a[href]');
    var max = Math.min(links.length, 400);
    for (var i = 0; i < max; i++) {
      if (hrefIndicatesTranslatedReddit(links[i].getAttribute('href'))) return true;
    }
    return false;
  }

  function runGoogleDocumentStart() {
    if (!isGoogleSearchPage()) return;

    var q = getSearchUrlQ(new URL(location.href));
    var always = readBool(LS_ALWAYS, false);

    if (always && !hasExclusionToken(q)) {
      appendExclusionAndReplace();
      return;
    }

    if (!hasExclusionToken(q) && qMentionsReddit(q)) {
      appendExclusionAndReplace();
      return;
    }

    if (hasExclusionToken(q)) {
      scheduleGoogleTogglesOnly();
      return;
    }

    if (!readBool(LS_SERP, true)) {
      scheduleGoogleTogglesOnly();
      return;
    }

    scheduleSerpObserver();
  }

  function scheduleGoogleTogglesOnly() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectGoogleToggles, { once: true });
    } else {
      injectGoogleToggles();
    }
  }

  var serpScheduled = false;

  function scheduleSerpObserver() {
    if (serpScheduled) return;
    serpScheduled = true;

    var start = Date.now();
    var capMs = 2800;
    var finished = false;
    var mo;

    /** @returns {boolean} true if a navigation was scheduled (skip further UI setup) */
    function tryRefine() {
      if (finished) return false;
      var u = new URL(location.href);
      var q = getSearchUrlQ(u);
      if (hasExclusionToken(q)) {
        stop();
        injectGoogleToggles();
        return false;
      }
      if (alreadyRefinedThisSession(q)) {
        stop();
        injectGoogleToggles();
        return false;
      }
      var hasRso = document.getElementById('rso') || document.getElementById('search');
      if (hasRso && scanForTranslatedRedditLinks()) {
        markRefinedThisSession(q);
        appendExclusionAndReplace();
        stop();
        return true;
      }
      if (Date.now() - start > capMs) {
        stop();
        injectGoogleToggles();
      }
      return false;
    }

    function stop() {
      finished = true;
      if (mo) {
        try {
          mo.disconnect();
        } catch (e) {}
      }
    }

    function onReady() {
      if (tryRefine()) return;
      if (finished && !document.getElementById('nrt-panel')) {
        injectGoogleToggles();
        return;
      }
      var target = document.getElementById('rso') || document.getElementById('search') || document.body;
      if (!target) {
        injectGoogleToggles();
        return;
      }
      mo = new MutationObserver(function () {
        tryRefine();
      });
      try {
        mo.observe(target, { childList: true, subtree: true });
      } catch (e) {
        injectGoogleToggles();
        return;
      }
      var tick = function () {
        if (finished) return;
        if (tryRefine()) return;
        if (!finished) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      setTimeout(function () {
        if (tryRefine()) return;
        if (!finished) {
          stop();
          injectGoogleToggles();
        } else if (!document.getElementById('nrt-panel')) {
          injectGoogleToggles();
        }
      }, capMs + 50);
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
    } else {
      onReady();
    }
  }

  function injectGoogleToggles() {
    if (!isGoogleSearchPage()) return;
    if (document.getElementById('nrt-panel')) return;

    var panel = document.createElement('div');
    panel.id = 'nrt-panel';
    panel.setAttribute('aria-label', 'No Reddit Translations');
    panel.style.cssText =
      'position:fixed;bottom:12px;right:12px;z-index:2147483646;font:12px/1.4 system-ui,sans-serif;' +
      'background:#fff;color:#111;border:1px solid #ccc;border-radius:8px;padding:10px 12px;' +
      'box-shadow:0 2px 12px rgba(0,0,0,.12);max-width:min(320px,calc(100vw - 24px));';

    function row(id, label, checked, onChange) {
      var w = document.createElement('label');
      w.style.cssText = 'display:flex;gap:8px;align-items:flex-start;cursor:pointer;margin:6px 0;';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.id = id;
      cb.checked = checked;
      cb.addEventListener('change', onChange);
      var span = document.createElement('span');
      span.textContent = label;
      w.appendChild(cb);
      w.appendChild(span);
      return w;
    }

    var title = document.createElement('div');
    title.textContent = 'No Reddit Translations';
    title.style.cssText = 'font-weight:600;margin-bottom:4px;';
    panel.appendChild(title);

    panel.appendChild(
      row(
        'nrt-cb-always',
        'Always add ' + EXCLUSION + ' to this tab’s Google searches',
        readBool(LS_ALWAYS, false),
        function () {
          writeBool(LS_ALWAYS, document.getElementById('nrt-cb-always').checked);
        }
      )
    );

    panel.appendChild(
      row(
        'nrt-cb-serp',
        'Auto-refine when results show translated Reddit links (may flash once)',
        readBool(LS_SERP, true),
        function () {
          writeBool(LS_SERP, document.getElementById('nrt-cb-serp').checked);
        }
      )
    );

    var hint = document.createElement('div');
    hint.style.cssText = 'margin-top:8px;opacity:.75;font-size:11px;';
    hint.textContent = 'Toggles apply on the next search or reload.';
    panel.appendChild(hint);

    function mount() {
      if (document.body) document.body.appendChild(panel);
      else setTimeout(mount, 0);
    }
    mount();
  }

  stripRedditTl();
  runGoogleDocumentStart();
})();
