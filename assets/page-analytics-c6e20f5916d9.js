/* global window, location, document, URL, URLSearchParams */
// Page routes only: user-entered text, account identifiers and URL queries stay local, except the
// utm_* campaign params. The first page_view of a load sends an external referrer as its origin only.
(() => {
  if (location.hostname !== 'lang.integ.life' || window.top !== window.self || window.integAnalyticsStarted) return;
  // Internal visits (the owner's own devices): ?internal=1 sets the family-wide cookie, ?internal=0 clears it.
  // While it is set nothing is queued or loaded. Same function as internalVisit in public/integ-gtm.js (that file
  // loads later, so this copy runs first).
  const internalVisit = () => {
    try {
      const flag = new URLSearchParams(location.search).get('internal');
      const cookie = (value, age) =>
        (document.cookie = `integ_internal=${value}; Domain=.integ.life; Path=/; Max-Age=${age}; SameSite=Lax; Secure`);
      if (flag === '0') cookie('', 0);
      else if (flag !== null) cookie('1', 63072000);
      return /(?:^|;\s*)integ_internal=1(?:;|$)/.test(document.cookie);
    } catch {
      return false;
    }
  };
  if (internalVisit()) return;
  window.integAnalyticsStarted = true;
  const exactPaths = new Set(['/', '/login', '/privacy', '/auth/consume', '/auth/extension', '/auth/mcp', '/onboarding', '/course-preview', '/course-overview', '/english-mastery', '/today', '/learn/course', '/learn/course/placement', '/learn/course/unit', '/learn/course/recall', '/learn/course/reinforcement', '/learn/course/mixed-production', '/generate', '/review', '/word-imports', '/dictionary', '/profiles', '/settings/languages', '/settings/notifications', '/admin']);
  const templates = [
    [/^\/articles\/[^/]+$/, '/articles/:id'],
    [/^\/onboarding\/growth\/[^/]+$/, '/onboarding/growth/:profileId'],
    [/^\/onboarding\/assessment\/[^/]+$/, '/onboarding/assessment/:sessionId'],
    [/^\/foundation\/[^/]+$/, '/foundation/:unitId'],
    [/^\/profiles\/[^/]+\/capability-test\/english$/, '/profiles/:profileId/capability-test/english'],
  ];
  const safePath = () => {
    const path = location.pathname.replace(/\/$/, '') || '/';
    if (exactPaths.has(path)) return path;
    for (const [pattern, template] of templates) if (pattern.test(path)) return template;
    if (/^\/share\/(en|zh-CN|es|fr|de|id|vi|th|ja|ko)\/(en|de|es|fr|id|it|pt-BR|ru|vi|zh-CN)(\/(10|[1-9]))?\/(lesson|capability)(\/index\.html)?$/.test(path)) return path.replace(/\/index\.html$/, '');
    if (/^\/learn\/(en|zh-CN|es|fr|de|id|vi|th|ja|ko)\/(en|de|es|fr|id|it|pt-BR|ru|vi|zh-CN)(\/index\.html)?$/.test(path)) return path.replace(/\/index\.html$/, '');
    return '/not-found';
  };
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  const utmQuery = () => {
    const params = new URLSearchParams(location.search), kept = new URLSearchParams();
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) if (params.has(key)) kept.set(key, params.get(key));
    const query = kept.toString();
    return query ? `?${query}` : '';
  };
  let referrer = '';
  try {
    const url = document.referrer ? new URL(document.referrer) : null;
    if (url && url.hostname !== location.hostname && url.origin !== 'null') referrer = `${url.origin}/`;
  } catch { referrer = ''; }
  const page = () => ({page_location: `https://lang.integ.life${safePath()}${utmQuery()}`, page_title: 'Lingulet', page_referrer: referrer});
  gtag('js', new Date());
  const GA_ROLLUP_ID = 'G-S3SWEL5RC8'; // shared integ.life all-sites rollup property
  const config = {...page(), send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false};
  gtag('config', 'G-9YQMKJLGYB', config);
  gtag('config', GA_ROLLUP_ID, config);
  let previous, firstView;
  const track = () => {
    if (previous === location.pathname) return;
    const later = previous !== undefined;
    previous = location.pathname;
    // Only the first page_view of a page load carries the external referrer.
    const view = page();
    referrer = '';
    gtag('set', view);
    gtag('event', 'page_view', {...view, send_to: ['G-9YQMKJLGYB', GA_ROLLUP_ID]});
    if (later) window.integGtm?.page(view);
    else firstView = view;
  };
  for (const method of ['pushState', 'replaceState']) {
    const original = window.history[method];
    window.history[method] = function(...args) { original.apply(this, args); track(); };
  }
  window.addEventListener('popstate', track);
  track();
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=G-9YQMKJLGYB';
  document.head.append(script);
  // The family GTM container and the universal events (public/integ-gtm.js). It never sends page_view; it gets the
  // same sanitized page fields as the first page_view. The SPA shell is private (signed-in areas live behind the
  // same document: no link targets, no file names, error type only); the static /learn and /share pages are public.
  // Not on /reader/ pages: they are embedded and their CSP allows no third-party script.
  if (location.pathname.startsWith('/reader/')) return;
  const isPublic = /^\/(learn|share)\//.test(safePath());
  // App features (src/shared/featureUse.ts) queue fixed ids on window.integFeatureUse until the loader started.
  const features = new Set(['lesson_start', 'audio_play', 'quiz_answer', 'lesson_complete']);
  const family = document.createElement('script');
  family.async = true;
  family.src = '/integ-gtm.js?v=1';
  family.onload = () => {
    const gtm = window.integGtm;
    if (!gtm) return;
    gtm.start({ga_id: 'G-9YQMKJLGYB', kind: 'app', private: !isPublic, ...firstView});
    const sent = new Set();
    const send = (item) => {
      if (!features.has(item) || sent.has(item)) return;
      sent.add(item);
      gtm.event('feature_use', {item});
    };
    const queued = Array.isArray(window.integFeatureUse) ? window.integFeatureUse : [];
    window.integFeatureUse = {push: send};
    queued.forEach(send);
  };
  document.head.append(family);
})();
