(() => {
  const clockUrl = new URL(document.currentScript.src);
  const pending = document.querySelectorAll('[data-available-at]');
  if (!pending.length) return;

  async function checkTime() {
    try {
      clockUrl.searchParams.set('clock', Math.random().toString(36).slice(2));
      const response = await fetch(clockUrl, {
        method: 'HEAD',
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      const serverTime = Date.parse(response.headers.get('Date'));
      if (response.ok && Number.isFinite(serverTime)) {
        let nextCheck = Infinity;
        for (const element of pending) {
          const untilStart = Date.parse(element.dataset.availableAt) - serverTime;
          const untilEnd = element.dataset.availableUntil ? Date.parse(element.dataset.availableUntil) - serverTime : Infinity;
          if (untilStart > 0) {
            nextCheck = Math.min(nextCheck, untilStart);
          } else if (untilEnd <= 0) {
            if (element.dataset.redirect) {
              element.textContent = 'Временната връзка вече е затворена.';
            } else {
              element.hidden = true;
            }
          } else if (element.dataset.redirect) {
            location.replace(element.dataset.redirect);
          } else {
            element.hidden = false;
            nextCheck = Math.min(nextCheck, untilEnd);
          }
        }
        if (Number.isFinite(nextCheck)) setTimeout(checkTime, Math.min(nextCheck, 60000));
        return;
      }
    } catch {
      // Try the server again if the clock is temporarily unavailable.
    }
    for (const element of pending) {
      if (element.dataset.availableUntil && !element.dataset.redirect) element.hidden = true;
    }
    setTimeout(checkTime, 5000);
  }

  checkTime();
})();
