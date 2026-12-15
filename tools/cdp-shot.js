// Screenshot (and optional JS eval) of a page exposed on a remote-debugging port.
// node tools/cdp-shot.js <port> <out.png> [js]
const [port, outFile, js] = process.argv.slice(2);
(async () => {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(list.find(p => p.type === 'page').webSocketDebuggerUrl);
  let id = 0; const pending = {};
  const send = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending[m.id]) pending[m.id](m.result || m.error); };
  await new Promise(r => (ws.onopen = r));
  if (js) console.log(JSON.stringify(await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true })));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  require('fs').writeFileSync(outFile, Buffer.from(shot.data, 'base64'));
  console.log('saved', outFile);
  ws.close();
})();
