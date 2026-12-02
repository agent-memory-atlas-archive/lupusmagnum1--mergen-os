// Mem0 adapter — YALNIZCA ARAYUZ. Kurulum/ag cagrisi yoktur; her islem fail-closed hata verir.
const NOT = 'Mem0 kurulu/yapilandirilmis degil (fail-closed). Varsayilan SQLite deposu kullaniliyor.';
module.exports = {
  name: 'mem0',
  status: () => ({ installed: false, configured: false, state: 'unconfigured', note: NOT }),
  add: async () => { throw new Error(NOT); },
  search: async () => { throw new Error(NOT); },
};
