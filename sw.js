// Service worker mínimo: só existe para o navegador oferecer "Instalar".
// Não guarda cópia de nada (sempre busca a versão nova na internet), para nunca mostrar app ou dado velho.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
