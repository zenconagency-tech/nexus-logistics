const { getSupabase, getSupabaseAdmin } = require('../config/supabase');
const { isUsingSupabase, memoryStore } = require('../config/store');

const STATUS_ORDER = ['created', 'pickup', 'transit', 'delivered'];

const memory = () => memoryStore;

const Shipments = {
  async findAll() {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (!client) return memory().shipments;
      const { data } = await client.from('shipments').select('*').order('created_at', { ascending: false });
      return data || memory().shipments;
    }
    return [...memory().shipments];
  },

  async findById(id) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (!client) return memory().shipments.find(s => s.id === id) || null;
      const { data } = await client.from('shipments').select('*').eq('id', id).single();
      return data || memory().shipments.find(s => s.id === id) || null;
    }
    return memory().shipments.find(s => s.id === id) || null;
  },

  async findByTrackingId(trackingId) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (!client) return memory().shipments.find(s => s.tracking_id === trackingId) || null;
      const { data } = await client.from('shipments').select('*').eq('tracking_id', trackingId).single();
      return data || memory().shipments.find(s => s.tracking_id === trackingId) || null;
    }
    return memory().shipments.find(s => s.tracking_id === trackingId) || null;
  },

  async create(shipment) {
    const record = {
      id: 'mem_' + Math.random().toString(36).slice(2),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...shipment,
    };
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('shipments').insert(shipment).select().single();
        if (data) return data;
      }
    }
    memory().shipments.push(record);
    return record;
  },

  async update(id, updates) {
    updates.updated_at = new Date().toISOString();
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('shipments').update(updates).eq('id', id).select().single();
        if (data) {
          const idx = memory().shipments.findIndex(s => s.id === id);
          if (idx >= 0) memory().shipments[idx] = { ...memory().shipments[idx], ...updates };
          return data;
        }
      }
    }
    const idx = memory().shipments.findIndex(s => s.id === id);
    if (idx >= 0) {
      memory().shipments[idx] = { ...memory().shipments[idx], ...updates };
      return memory().shipments[idx];
    }
    return null;
  },

  async delete(id) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) await client.from('shipments').delete().eq('id', id);
    }
    const idx = memory().shipments.findIndex(s => s.id === id);
    if (idx >= 0) memory().shipments.splice(idx, 1);
    return true;
  },

  async getEvents(shipmentId) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('shipment_events')
          .select('*').eq('shipment_id', shipmentId).order('occurred_at', { ascending: true });
        if (data) return data;
      }
    }
    return memory().shipmentEvents.filter(e => e.shipment_id === shipmentId);
  },

  async upsertEvent(event) {
    const record = {
      id: 'mem_' + Math.random().toString(36).slice(2),
      occurred_at: new Date().toISOString(),
      ...event,
    };
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('shipment_events').insert(event).select().single();
        if (data) return data;
      }
    }
    memory().shipmentEvents.push(record);
    return record;
  },

  async deleteEvents(shipmentId) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) await client.from('shipment_events').delete().eq('shipment_id', shipmentId);
    }
    memory().shipmentEvents = memory().shipmentEvents.filter(e => e.shipment_id !== shipmentId);
  },

  async getStats() {
    const shipments = await this.findAll();
    const total = shipments.length;
    const statusCount = { created: 0, pickup: 0, transit: 0, delivered: 0 };
    let totalWeight = 0;
    shipments.forEach(s => {
      if (statusCount[s.status] !== undefined) statusCount[s.status]++;
      totalWeight += (parseFloat(s.weight) || 0);
    });
    return { total, statusCount, avgWeight: total ? (totalWeight / total) : 0 };
  },
};

module.exports = Shipments;
