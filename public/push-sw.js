/* Imported by Workbox. Do not include private account data in notification bodies. */
self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('SocieT Circular', {body:'Ada pembaruan layanan. Masuk untuk melihat detail.',tag:'societ-update',icon:'/pwa-192x192.png',data:{url:'/'}}));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
    for(const client of clients)if(new URL(client.url).origin===self.location.origin){await client.focus();return;}
    await self.clients.openWindow('/');
  }));
});
