const { getSupabase, getSupabaseAdmin } = require('../config/supabase');
const { isUsingSupabase, memoryStore } = require('../config/store');

const STATUS_ORDER = ['created', 'pickup', 'transit', 'delivered'];

const memory = () => memoryStore;

const deleteError = (action, error) => {
  const missingSchema = /schema cache|does not exist/i.test(error.message || '');
  const hint = missingSchema
    ? ' The Supabase schema is missing; run `npm run db:setup` or apply src/config/schema.js in the Supabase SQL Editor.'
    : '';
  return new Error(`Could not ${action}: ${error.message}${hint}`);
};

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

  async findPage({ search, status, userId, page = 1, limit = 25 } = {}) {
    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const offset = (currentPage - 1) * pageSize;
    const term = String(search || '').trim().replace(/[,()%]/g, ' ');

    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        let query = client.from('shipments').select('*', { count: 'exact' });
        if (userId) query = query.eq('user_id', userId);
        if (status) query = query.eq('status', status);
        if (term) {
          query = query.or(
            [
              `tracking_id.ilike.%${term}%`,
              `origin.ilike.%${term}%`,
              `origin_address.ilike.%${term}%`,
              `destination.ilike.%${term}%`,
              `destination_address.ilike.%${term}%`,
              `recipient_name.ilike.%${term}%`,
              `recipient_email.ilike.%${term}%`,
              `recipient_phone.ilike.%${term}%`,
            ].join(',')
          );
        }
        query = query.order('created_at', { ascending: false }).range(offset, offset + pageSize - 1);
        const { data, count, error } = await query;
        if (!error) {
          return { items: data || [], total: count ?? (data || []).length, page: currentPage, limit: pageSize };
        }
      }
    }

    let items = [...memory().shipments];
    if (userId) items = items.filter((s) => s.user_id === userId);
    if (status) items = items.filter((s) => s.status === status);
    if (term) {
      const needle = term.toLowerCase();
      items = items.filter((s) =>
        [
          s.tracking_id,
          s.origin,
          s.origin_address,
          s.destination,
          s.destination_address,
          s.recipient_name,
          s.recipient_email,
          s.recipient_phone,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(needle))
      );
    }
    items.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const total = items.length;
    return { items: items.slice(offset, offset + pageSize), total, page: currentPage, limit: pageSize };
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
      if (client) {
        const { data, error } = await client.from('shipments').delete().eq('id', id).select('id');
        if (error) throw deleteError('delete shipment', error);
        if (!data || data.length === 0) {
          throw new Error('Shipment could not be deleted. Check database permissions.');
        }
      }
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

  async findEventById(id) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('shipment_events').select('*').eq('id', id).single();
        if (data) return data;
      }
    }
    return memory().shipmentEvents.find((e) => e.id === id) || null;
  },

  async updateEvent(id, updates) {
    const clean = { ...updates };
    delete clean.id;
    delete clean.shipment_id;

    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('shipment_events').update(clean).eq('id', id).select().single();
        if (data) {
          const idx = memory().shipmentEvents.findIndex((e) => e.id === id);
          if (idx >= 0) memory().shipmentEvents[idx] = { ...memory().shipmentEvents[idx], ...clean };
          return data;
        }
      }
    }

    const idx = memory().shipmentEvents.findIndex((e) => e.id === id);
    if (idx >= 0) {
      memory().shipmentEvents[idx] = { ...memory().shipmentEvents[idx], ...clean };
      return memory().shipmentEvents[idx];
    }
    return null;
  },

  async deleteEvent(id) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data, error } = await client.from('shipment_events').delete().eq('id', id).select('id');
        if (error) throw deleteError('delete timeline event', error);
        if (!data || data.length === 0) {
          throw new Error('Timeline event could not be deleted. Check database permissions.');
        }
      }
    }
    const idx = memory().shipmentEvents.findIndex((e) => e.id === id);
    if (idx >= 0) memory().shipmentEvents.splice(idx, 1);
    return true;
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
