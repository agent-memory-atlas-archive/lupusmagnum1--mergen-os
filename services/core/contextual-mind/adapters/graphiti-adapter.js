// Graphiti adapter — YALNIZCA ARAYUZ. Kurulum/ag cagrisi yoktur; her islem fail-closed hata verir.
// Varsayilan backend SQLite'dir. Gercek entegrasyon ayri onayli paket olarak yapilir.
const NOT = 'Graphiti kurulu/yapilandirilmis degil (fail-closed). Varsayilan SQLite deposu kullaniliyor.';
module.exports = {
  name: 'graphiti',
  status: () => ({ installed: false, configured: false, state: 'unconfigured', note: NOT }),
  addEpisode: async () => { throw new Error(NOT); },
  search: async () => { throw new Error(NOT); },
};
