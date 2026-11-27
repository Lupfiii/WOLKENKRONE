// Nur für Umgebungen mit HTTPS-Proxy (z. B. Sandbox/CI hinter Firmenproxy):
// firebase-tools erzeugt für jede Anfrage einen undici.ProxyAgent aus HTTPS_PROXY und ignoriert NO_PROXY.
// Dadurch landen auch Aufrufe an die lokalen Emulatoren (127.0.0.1) beim Proxy. Dieser Preload ersetzt
// ProxyAgent durch EnvHttpProxyAgent, der NO_PROXY beachtet. Ohne Proxy-Variablen wird er nicht geladen.
'use strict';
const Module = require('node:module');
const load = Module._load;
Module._load = function patchedLoad(request) {
  const exported = load.apply(this, arguments);
  if (request === 'undici' && exported && exported.EnvHttpProxyAgent && !exported.__nexusLoopback) {
    const { EnvHttpProxyAgent } = exported;
    exported.ProxyAgent = class LoopbackAwareProxyAgent extends EnvHttpProxyAgent {
      constructor() { super(); }
    };
    exported.__nexusLoopback = true;
  }
  return exported;
};
