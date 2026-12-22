async function downloadEncrypted(asset, status, message) {
  const chunkSize = 512 * 1024;
  const fetchChunk = (start, end) => fetch(asset, {
    credentials: 'omit',
    headers: { Range: `bytes=${start}-${end}` },
  });
  const first = await fetchChunk(0, chunkSize - 1);
  if (first.status === 200) return new Uint8Array(await first.arrayBuffer());
  const range = /^bytes 0-(\d+)\/(\d+)$/.exec(first.headers.get('content-range') || '');
  if (first.status !== 206 || !range) throw new Error('Dashboard download failed');

  const total = Number(range[2]);
  const result = new Uint8Array(total);
  let received = 0;
  const write = async (response, start, end) => {
    if (response.status !== 206 || response.headers.get('content-range') !== `bytes ${start}-${end}/${total}`)
      throw new Error('Unexpected dashboard response');
    const chunk = new Uint8Array(await response.arrayBuffer());
    if (chunk.length !== end - start + 1) throw new Error('Incomplete dashboard response');
    result.set(chunk, start);
    received += chunk.length;
    status.textContent = message + ' ' + Math.floor(100 * received / total) + '%';
  };
  const pending = [write(first, 0, Number(range[1]))];
  for (let start = Number(range[1]) + 1; start < total; start += chunkSize) {
    const end = Math.min(start + chunkSize, total) - 1;
    pending.push(fetchChunk(start, end).then(response => write(response, start, end)));
  }
  await Promise.all(pending);
  return result;
}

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
    const decrypt = async (asset, indicator, message) => {
      const encrypted = await downloadEncrypted(asset, indicator, message);
      const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: encrypted.subarray(0, 12) }, key, encrypted.subarray(12));
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    };
    const html = await decrypt('./core-1222.1.bin', status, '正在下载加密看板…');
    window.loadHostedPraise = indicator => decrypt('./praise-1222.1.bin', indicator, '正在载入点赞墙…').then(JSON.parse);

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
