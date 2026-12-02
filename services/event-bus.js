class EventBus {
  constructor() {
    this.listeners = {};
  }

  on(event, callback) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
  }

  emit(event, data) {
    if (!this.listeners[event]) return;
    this.listeners[event].forEach(callback => {
      setTimeout(() => {
        try {
          callback(data);
        } catch (error) {
          console.error(`EventBus Error [${event}]:`, error);
        }
      }, 0);
    });
  }

  once(event, callback) {
    let fired = false;   // emit asenkron: ayni tur icinde iki emit ikinci kez tetiklemesin
    const unsubscribe = this.on(event, (payload) => {
      if (fired) return; fired = true;
      unsubscribe();
      callback(payload);
    });
  }
}

module.exports = EventBus;