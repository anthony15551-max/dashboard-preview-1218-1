async function openDashboard() {
  const status = document.querySelector('#status');
  const shareKey = new URLSearchParams(location.hash.slice(1)).get('key');
  if (!shareKey || !/^[A-Za-z0-9_-]{43}$/.test(shareKey)) {
    status.textContent = '请打开分享给你的完整访问链接。';
    return;
  }

  status.textContent = '正在打开看板…';
  try {
    const rawKey = Uint8Array.from(atob(shareKey.replace(/-/g, '+').replace(/_/g, '/') + '='), char => char.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['decrypt']);
    const result = await fetch('./dashboard-1218.1.bin', { cache: 'no-cache', credentials: 'omit' });
    if (!result.ok) throw new Error('Dashboard download failed');
    const encrypted = new Uint8Array(await result.arrayBuffer());
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: encrypted.subarray(0, 12) }, key, encrypted.subarray(12));
    const html = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).text();

    const frame = document.querySelector('#dashboard');
    // The loaded HTML retains its original script, styles and related offline modules.
    const resource = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    frame.addEventListener('load', () => {
      URL.revokeObjectURL(resource);
      frame.hidden = false;
      document.querySelector('#entry').hidden = true;
    }, { once: true });
    frame.src = resource;
  } catch {
    status.textContent = '看板暂时无法打开。请确认链接完整，或向分享人索取最新链接。';
  }
}

openDashboard();
