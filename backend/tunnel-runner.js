const localtunnel = require('localtunnel');

let activeTunnel = null;

async function startTunnel() {
  try {
    if (activeTunnel) {
      try { activeTunnel.close(); } catch (e) {}
      activeTunnel = null;
    }

    console.log('[Tunnel] Opening tunnel for port 4000...');
    const tunnel = await localtunnel({
      port: 4000,
      subdomain: 'techno-sales-api',
    });

    activeTunnel = tunnel;
    console.log(`[Tunnel] ✅ Online at: ${tunnel.url}`);

    tunnel.on('close', () => {
      console.warn('[Tunnel] Closed. Reconnecting in 3s...');
      setTimeout(startTunnel, 3000);
    });

    tunnel.on('error', (err) => {
      console.warn(`[Tunnel] Error: ${err.message}. Reconnecting in 3s...`);
      setTimeout(startTunnel, 3000);
    });
  } catch (err) {
    console.warn(`[Tunnel] Connection failed: ${err.message}. Retrying in 5s...`);
    setTimeout(startTunnel, 5000);
  }
}

process.on('uncaughtException', (err) => {
  console.warn(`[Tunnel] Caught error: ${err.message}. Resuming...`);
  setTimeout(startTunnel, 3000);
});

startTunnel();
