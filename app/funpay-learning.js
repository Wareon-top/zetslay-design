// Best-effort counters for a single page lifetime. Nothing survives reload or logout.
(() => {
  const steps = ['bot', 'telegram', 'key', 'proxy', 'verify'];
  const seen = new Set();
  let generation, pending, observer;

  function live() {
    if (generation !== sessionGeneration) {
      seen.clear();
      pending = null;
      generation = sessionGeneration;
    }
    return authState.user && authState.token && API_BASE_URL &&
      navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl;
  }

  function once(step, metric) {
    const key = step + ':' + metric;
    if (seen.has(key)) return;
    seen.add(key);
    // Keep this separate from apiRequest: an analytics failure must never clear a session.
    fetch(API_BASE_URL + '/api/v1/onboarding/learning', {
      method:'POST', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
      headers:{'content-type':'application/json', authorization:'Bearer ' + authState.token},
      body:JSON.stringify({step, metric}), signal:AbortSignal.timeout(3500)
    }).catch(() => {});
  }

  function advance() {
    const step = pending;
    pending = null;
    if (!step || seen.has(step + ':done')) return;
    seen.add(step + ':done');
    const source = step === 'plan' ? '' : seen.has(step + ':playing') ? '_clip' :
      seen.has('full:playing') ? '_full' : seen.has(step + ':guide') ? '_guide' : '';
    once(step, 'advanced' + source);
  }

  // Only a change in the server-derived frontier counts. Back and step tabs cannot advance it.
  function wizard(index, needsPlan) {
    if (!live() || !steps[index]) return;
    const step = needsPlan ? 'plan' : steps[index];
    if (pending && !needsPlan && index > steps.indexOf(pending)) advance();
    pending = step;
    once(step, 'shown');
  }

  function guide(index, element) {
    observer?.disconnect();
    const step = steps[index];
    if (!step || !element) return;
    // A deep link may render while the authenticated cabinet is still hidden.
    observer = new IntersectionObserver(safe(([entry], current) => {
      if (current !== observer || !entry?.isIntersecting || !element.isConnected || !live()) return;
      current.disconnect();
      once(step, 'guide');
    }));
    observer.observe(element);
  }

  function video(player, index) {
    const step = index === 'full' ? 'full' : steps[Number(index)];
    if (!step || !player || player.dataset.learningBound) return;
    player.dataset.learningBound = '1';
    const initial = sessionGeneration;
    for (const event of ['playing','ended','error']) {
      player.addEventListener(event, safe(() => {
        if (!player.isConnected || initial !== sessionGeneration || !live()) return;
        if (event === 'ended' && !seen.has(step + ':playing')) return;
        once(step, event === 'error' ? 'video_error' : event);
      }));
    }
  }

  const safe = fn => (...args) => { try { fn(...args); } catch { /* Optional, never block the wizard. */ } };
  window.ZetSlayLearning = {
    guide:safe(guide), video:safe(video), wizard:safe(wizard),
    error:safe(() => { if (live() && pending) once(pending, 'error'); }),
    connected:safe(() => { if (live() && pending === 'verify') advance(); })
  };
})();
