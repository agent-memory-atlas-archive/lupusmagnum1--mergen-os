const os = require('os');

let instance = null;
let mockSnapshot = null;

class HardwareMonitor {
  constructor(eventBus) {
    this.eventBus = eventBus;
    this.interval = null;
    this.previousCpuTimes = this.getCpuTimes();
    this.last = null;
    instance = this;
  }

  getCpuTimes() {
    const cpus = os.cpus();
    let idle = 0;
    let total = 0;
    for (const cpu of cpus) {
      for (const type in cpu.times) {
        total += cpu.times[type];
      }
      idle += cpu.times.idle;
    }
    return { idle, total };
  }

  startMonitoring() {
    this.interval = setInterval(() => {
      try {
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        const usedMem = totalMem - freeMem;
        const ramPercent = Math.round((usedMem / totalMem) * 100);

        const currentCpuTimes = this.getCpuTimes();
        const idleDifference = currentCpuTimes.idle - this.previousCpuTimes.idle;
        const totalDifference = currentCpuTimes.total - this.previousCpuTimes.total;
        let cpuPercent = 0;
        if (totalDifference > 0) {
          cpuPercent = Math.round(100 - (idleDifference / totalDifference) * 100);
        }
        this.previousCpuTimes = currentCpuTimes;
        this.last = { cpu: cpuPercent, ram: ramPercent, gpu: null, ts: Date.now() };

        this.eventBus?.emit('system:hardware', { cpu: cpuPercent, ram: ramPercent });
      } catch (e) {}
    }, 2000);
  }

  stopMonitoring() {
    if (this.interval) clearInterval(this.interval);
  }

  snapshot() {
    return HardwareMonitor.snapshot();
  }

  static snapshot() {
    if (mockSnapshot) return mockSnapshot();
    if (instance && instance.last) return { ...instance.last };
    try {
      const totalMem = os.totalmem();
      const freeMem = os.freemem();
      const ramPercent = totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : 0;
      return { cpu: (instance && instance.last && instance.last.cpu) || 0, ram: ramPercent, gpu: null, ts: Date.now() };
    } catch (e) {
      return { cpu: 0, ram: 0, gpu: null, ts: Date.now() };
    }
  }

  static useSnapshot(fn) {
    mockSnapshot = fn;
  }
}

module.exports = HardwareMonitor;