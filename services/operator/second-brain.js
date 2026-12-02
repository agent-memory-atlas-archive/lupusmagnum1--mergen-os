// Mergen OS - Ikinci Beyin & Semantik Bilgi Grafigi (second-brain/1).
// Notlar, kavramlar, projeler ve aralarindaki iliskileri (graf) yonetir; semantik hatirlama saglar.
const fs = require('fs');
const path = require('path');
const { DATA_DIR, audit } = require('../core/db');

const STORE_PATH = path.join(DATA_DIR, 'second-brain.json');

class SecondBrain {
  constructor(storePath = STORE_PATH) {
    this.storePath = storePath;
    this.data = { nodes: [], edges: [], updatedAt: Date.now() };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          this.data = parsed;
        }
      }
    } catch (e) {
      this.data = { nodes: [], edges: [], updatedAt: Date.now() };
    }
  }

  save() {
    try {
      const dir = path.dirname(this.storePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      this.data.updatedAt = Date.now();
      fs.writeFileSync(this.storePath, JSON.stringify(this.data, null, 2), 'utf8');
      return true;
    } catch (e) {
      return false;
    }
  }

  addNode({ id, label, type = 'concept', content = '', tags = [] }) {
    if (!label) throw new Error('LABEL_REQUIRED');
    const nodeId = String(id || `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    const cleanTags = Array.isArray(tags) ? tags.map(t => String(t).trim().toLowerCase()).filter(Boolean) : (typeof tags === 'string' ? tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean) : []);
    
    // Check if exists
    const existingIdx = this.data.nodes.findIndex(n => n.id === nodeId);
    const nodeObj = {
      id: nodeId,
      label: String(label).trim().slice(0, 150),
      type: String(type).trim().slice(0, 50),
      content: String(content || '').trim().slice(0, 4000),
      tags: cleanTags,
      createdAt: existingIdx >= 0 ? this.data.nodes[existingIdx].createdAt : Date.now(),
      updatedAt: Date.now()
    };

    if (existingIdx >= 0) {
      this.data.nodes[existingIdx] = nodeObj;
    } else {
      this.data.nodes.push(nodeObj);
    }

    this.save();
    try { audit('system', 'second_brain:node_saved', `#${nodeId} (${nodeObj.label})`); } catch (e) {}
    return nodeObj;
  }

  addEdge({ from, to, relation = 'relates_to', weight = 1 }) {
    if (!from || !to) throw new Error('EDGE_ENDPOINTS_REQUIRED');
    const fromStr = String(from);
    const toStr = String(to);
    if (fromStr === toStr) return null; // self-loop not allowed

    const existing = this.data.edges.find(e => e.from === fromStr && e.to === toStr && e.relation === relation);
    if (existing) {
      existing.weight = Math.min(5, (existing.weight || 1) + 1);
      existing.updatedAt = Date.now();
      this.save();
      return existing;
    }

    const edgeObj = {
      from: fromStr,
      to: toStr,
      relation: String(relation).trim().slice(0, 50),
      weight: Math.max(1, Math.min(5, Number(weight) || 1)),
      createdAt: Date.now()
    };

    this.data.edges.push(edgeObj);
    this.save();
    return edgeObj;
  }

  recall(query = '', { limit = 10, depth = 1 } = {}) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) {
      return this.data.nodes.slice(-limit).reverse().map(n => ({
        ...n,
        relations: this.getRelationsFor(n.id)
      }));
    }

    const words = q.split(/\s+/).filter(w => w.length > 1);
    
    // Skorlama
    const scored = this.data.nodes.map(n => {
      let score = 0;
      const lbl = n.label.toLowerCase();
      const cnt = n.content.toLowerCase();
      const tgs = (n.tags || []).join(' ').toLowerCase();

      if (lbl.includes(q)) score += 10;
      if (cnt.includes(q)) score += 5;
      if (tgs.includes(q)) score += 7;

      for (const w of words) {
        if (lbl.includes(w)) score += 3;
        if (tgs.includes(w)) score += 2;
        if (cnt.includes(w)) score += 1;
      }

      return { node: n, score };
    }).filter(s => s.score > 0).sort((a, b) => b.score - a.score);

    const results = scored.slice(0, limit).map(s => {
      const node = s.node;
      const rels = this.getRelationsFor(node.id, depth);
      return {
        ...node,
        matchScore: s.score,
        relations: rels
      };
    });

    return results;
  }

  getRelationsFor(nodeId, depth = 1) {
    const directEdges = this.data.edges.filter(e => e.from === nodeId || e.to === nodeId);
    const related = [];

    for (const e of directEdges) {
      const otherId = e.from === nodeId ? e.to : e.from;
      const otherNode = this.data.nodes.find(n => n.id === otherId);
      if (otherNode) {
        related.push({
          relation: e.relation,
          direction: e.from === nodeId ? 'outgoing' : 'incoming',
          weight: e.weight,
          node: { id: otherNode.id, label: otherNode.label, type: otherNode.type }
        });
      }
    }

    return related;
  }

  getGraph() {
    return {
      nodes: this.data.nodes.map(n => ({ id: n.id, label: n.label, type: n.type, tags: n.tags })),
      edges: this.data.edges,
      totalNodes: this.data.nodes.length,
      totalEdges: this.data.edges.length,
      updatedAt: this.data.updatedAt
    };
  }

  deleteNode(id) {
    const sId = String(id);
    const prevLen = this.data.nodes.length;
    this.data.nodes = this.data.nodes.filter(n => n.id !== sId);
    this.data.edges = this.data.edges.filter(e => e.from !== sId && e.to !== sId);
    if (this.data.nodes.length !== prevLen) {
      this.save();
      return true;
    }
    return false;
  }
}

const defaultInstance = new SecondBrain();

module.exports = {
  SecondBrain,
  secondBrain: defaultInstance,
  addNode: (...args) => defaultInstance.addNode(...args),
  addEdge: (...args) => defaultInstance.addEdge(...args),
  recall: (...args) => defaultInstance.recall(...args),
  getGraph: () => defaultInstance.getGraph(),
  deleteNode: (...args) => defaultInstance.deleteNode(...args)
};
