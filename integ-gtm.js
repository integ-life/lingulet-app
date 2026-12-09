// integ.life family tracking: loads the shared GTM container and pushes the universal dataLayer events.
// Plain-JS port of the shared src/gtm.ts (canonical copy: flyfy1/toy-knock-wood src/gtm.ts); keep the two in step.
// Plan: second-brain docs/261209-gtm-tracking-plan.md.
// Division of work: page_view stays in analytics.js (gtag). This file never sends page_view and never talks to GA
// itself: it only pushes plain objects; the container's GA4 event tags forward them.
// Privacy: no query strings, no fragments, no user text. Link targets are host + path; errors are the error type
// and script file:line:col, never the message; private sites (`private: true`) send no link targets, no file
// names and only the error type.
(() => {
  const GTM_ID = 'GTM-WCW8475B'; // "integ.life — all sites"; empty string turns the container off
  const ROLLUP_ID = 'G-S3SWEL5RC8';
  const FILES = /\.(pdf|zip|csv|xlsx?|docx?|pptx?|txt|json|png|jpe?g|svg|gif|webp|mp3|mp4|wav|stl|3mf|apk|dmg|exe)$/i;

  /** A clicked link as an event: another host → outbound_click {link_domain, link_path}; a file → file_download. */
  function linkEvent(href, host, priv, download = false) {
    let u;
    try {
      u = new URL(href);
    } catch {
      return null;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const ext = FILES.exec(u.pathname)?.[1].toLowerCase();
    if (ext || (download && u.hostname === host)) {
      const name = u.pathname.split('/').pop() || '';
      return ['file_download', { file_extension: ext || 'other', file_name: priv ? undefined : name.slice(0, 80) }];
    }
    if (u.hostname === host || priv) return null;
    return ['outbound_click', { link_domain: u.hostname, link_path: u.pathname.slice(0, 100) }];
  }

  /**
   * `TypeError @index-abc.js:12:345`: the error type and where it was thrown, never the message (engine messages
   * quote the offending value, e.g. JSON.parse and RegExp errors carry the user's input). Private sites: type only.
   */
  function errorText(name, file, line, col, priv) {
    const type = /^[A-Za-z]{1,30}$/.test(name) ? name : 'Error';
    if (priv || !file) return type;
    try {
      const script = (new URL(file).pathname.split('/').pop() || '').replace(/[^\w.-]/g, '').slice(0, 60);
      return `${type} @${script}:${line || 0}:${col || 0}`;
    } catch {
      return type;
    }
  }

  /**
   * Internal visits (the owner's own devices). `?internal=1` on any family page writes the cookie `integ_internal=1`
   * for the whole of .integ.life (two years); `?internal=0` removes it. Returns true while the cookie is set: the
   * page then loads neither GA nor the container and sends nothing. Every site's GA code runs the same check
   * first, before it queues anything (this file loads after the page's GA code, so that code keeps its own copy).
   */
  function internalVisit(win = window) {
    try {
      const flag = new URLSearchParams(win.location.search).get('internal');
      const cookie = (value, age) =>
        (win.document.cookie = `integ_internal=${value}; Domain=.integ.life; Path=/; Max-Age=${age}; SameSite=Lax; Secure`);
      if (flag === '0') cookie('', 0);
      else if (flag !== null) cookie('1', 63072000);
      return /(?:^|;\s*)integ_internal=1(?:;|$)/.test(win.document.cookie);
    } catch {
      return false;
    }
  }

  let w = null;
  let site = null;
  let scrolled = [];

  function push(event, ev) {
    w?.dataLayer?.push(ev ? { event: `integ_${event}`, integ_ev: ev } : { event: `integ_${event}` });
  }

  function pagePush(event, s) {
    w?.dataLayer?.push({
      event,
      integ: {
        v: 1,
        ga_id: s.ga_id && s.ga_id !== ROLLUP_ID ? s.ga_id : '',
        kind: s.kind,
        private: s.private ? 1 : 0,
        page_location: s.page_location,
        page_title: s.page_title,
        page_referrer: s.page_referrer,
      },
    });
  }

  /** A site conversion in the shared dictionary (game_complete, tool_use, login, sign_up…): fixed words and numbers only. */
  function gtmEvent(name, p = {}) {
    push('event', { name, item: p.item, method: p.method, result: p.result, value: p.value });
  }

  /** SPA route change: later universal events carry this page (call after the page's own page_view). */
  function gtmPage(page) {
    if (!site) return;
    site = { ...site, ...page };
    scrolled = [];
    pagePush('integ_page', site);
  }

  /** Call once, on the production host only, after the page's own gtag config + page_view are queued. */
  function startGtm(s, win = window) {
    const ww = win;
    if (!GTM_ID || ww.integGtmStarted || ww.top !== ww.self || internalVisit(ww)) return;
    ww.integGtmStarted = true;
    w = ww;
    site = s;
    const doc = ww.document;
    const priv = !!s.private;
    ww.dataLayer = ww.dataLayer || [];
    pagePush('integ_init', s);

    // first interaction + "engaged" (10 s visible and at least one interaction)
    let actions = 0;
    let visible = 0;
    let engaged = false;
    const onAct = (e) => {
      if (!e.isTrusted) return;
      if (!actions++) push('first_interaction', { fi_ms: Math.round(e.timeStamp), method: e.type === 'keydown' ? 'key' : 'pointer' });
    };
    ww.addEventListener('pointerdown', onAct, { capture: true, passive: true });
    ww.addEventListener('keydown', onAct, { capture: true, passive: true });
    const tick = ww.setInterval(() => {
      if (doc.visibilityState === 'visible') visible++;
      if (!engaged && visible >= 10 && actions > 0) {
        engaged = true;
        push('engaged', { active_s: visible, actions });
      }
      if (engaged || visible > 600) ww.clearInterval(tick);
    }, 1000);

    // scroll depth, only on pages that scroll (taller than 1.5 screens)
    ww.addEventListener(
      'scroll',
      () => {
        const el = doc.documentElement;
        if (el.scrollHeight < ww.innerHeight * 1.5) return;
        const pct = ((ww.scrollY + ww.innerHeight) / el.scrollHeight) * 100;
        for (const t of [25, 50, 75, 90]) {
          if (pct >= t && !scrolled.includes(t)) {
            scrolled.push(t);
            push('scroll', { percent_scrolled: t });
          }
        }
      },
      { passive: true },
    );

    // links to other hosts and file downloads
    doc.addEventListener(
      'click',
      (e) => {
        const t = e.target;
        const a = t && typeof t.closest === 'function' ? t.closest('a[href]') : null;
        if (!a || !e.isTrusted) return;
        const hit = linkEvent(a.href, ww.location.hostname, priv, a.hasAttribute('download'));
        if (hit) push(hit[0], hit[1]);
      },
      { capture: true, passive: true },
    );

    // JS errors, at most 3 different ones per page load
    const seen = [];
    const onError = (name, file, line, col) => {
      const description = errorText(name, file, line, col, priv);
      if (seen.length >= 3 || seen.includes(description)) return;
      seen.push(description);
      push('exception', { description, fatal: 0 });
    };
    ww.addEventListener('error', (e) => {
      // resource load errors (img, script) have no message and are not counted
      if (e.message) onError(e.error?.name || 'Error', e.filename || '', e.lineno || 0, e.colno || 0);
    });
    ww.addEventListener('unhandledrejection', (e) => {
      const r = e.reason;
      onError(typeof r?.name === 'string' ? r.name : 'UnhandledRejection', '', 0, 0);
    });

    // Web Vitals, one event when the page is first hidden
    const v = { cls: 0 };
    let win5 = 0;
    let winStart = 0;
    let winLast = 0;
    const PO = ww.PerformanceObserver;
    const watch = (type, fn, extra = {}) => {
      try {
        new PO((l) => l.getEntries().forEach((e) => fn(e))).observe({ type, buffered: true, ...extra });
      } catch {
        // metric not supported in this browser
      }
    };
    watch('largest-contentful-paint', (e) => (v.lcp = e.startTime));
    watch('paint', (e) => {
      if (e.name === 'first-contentful-paint') v.fcp = e.startTime;
    });
    watch('layout-shift', (e) => {
      if (e.hadRecentInput) return;
      // session windows: shifts less than 1 s apart, at most 5 s long; CLS is the largest window
      win5 = e.startTime - winLast < 1000 && e.startTime - winStart < 5000 ? win5 + e.value : e.value;
      if (win5 === e.value) winStart = e.startTime;
      winLast = e.startTime;
      v.cls = Math.max(v.cls, win5);
    });
    watch('event', (e) => {
      if (e.interactionId) v.inp = Math.max(v.inp || 0, e.duration);
    }, { durationThreshold: 40 });
    let sent = false;
    const vitals = () => {
      if (sent || doc.visibilityState !== 'hidden') return;
      sent = true;
      const nav = ww.performance.getEntriesByType('navigation')[0];
      const ms = (n) => (n === undefined ? undefined : Math.round(n));
      push('web_vitals', {
        lcp_ms: ms(v.lcp),
        fcp_ms: ms(v.fcp),
        inp_ms: ms(v.inp),
        cls_x1000: Math.round(v.cls * 1000),
        ttfb_ms: ms(nav?.responseStart),
      });
    };
    doc.addEventListener('visibilitychange', vitals);
    ww.addEventListener('pagehide', vitals);

    // the container itself: after the load event, when the browser is idle, so it cannot delay first paint or LCP
    const load = () => {
      ww.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      const el = doc.createElement('script');
      el.async = true;
      el.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
      doc.head.append(el);
    };
    const idle = () => ('requestIdleCallback' in ww ? ww.requestIdleCallback(load, { timeout: 2000 }) : ww.setTimeout(load, 1));
    if (doc.readyState === 'complete') idle();
    else ww.addEventListener('load', idle, { once: true });
  }

  window.integGtm = { start: startGtm, page: gtmPage, event: gtmEvent, internal: internalVisit, linkEvent, errorText, GTM_ID };
})();
