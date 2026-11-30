/* Keep the built-in catalogue usable while Drive sync runs. */
async function syncDriveMedia(kind, applyItems) {
  const notice = document.querySelector('.drive-sync');
  const status = notice.querySelector('[role="status"]');
  const retry = notice.querySelector('button');

  async function refresh() {
    if (retry.disabled) return;
    retry.disabled = true;
    status.textContent = notice.hidden ? '' : 'Checking for new work…';
    const reveal = setTimeout(() => {
      status.textContent = 'Checking for new work…';
      notice.hidden = false;
    }, 500);

    try {
      const response = await fetch('/api/drive-media', { signal: AbortSignal.timeout(8500) });
      if (!response.ok) throw new Error('Drive feed unavailable');
      const data = await response.json();
      if (!Array.isArray(data?.[kind])) throw new Error('Invalid Drive feed');
      applyItems(data[kind].filter(item =>
        typeof item?.id === 'string' && /^[\w-]+$/.test(item.id) &&
        typeof item.name === 'string' && typeof item.category === 'string'));
      if (notice.contains(document.activeElement)) {
        retry.hidden = true;
        status.textContent = 'Catalogue refreshed.';
        status.focus({ preventScroll: true });
        status.addEventListener('blur', () => { notice.hidden = true; }, { once: true });
      } else {
        notice.hidden = true;
      }
    } catch {
      status.textContent = 'Showing the saved catalogue. Recent changes are temporarily unavailable.';
      retry.hidden = false;
      notice.hidden = false;
    } finally {
      clearTimeout(reveal);
      retry.disabled = false;
    }
  }

  retry.addEventListener('click', refresh);
  await refresh();
}

function driveThumbnail(id, width) {
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + width;
}
