const { getSupabase, getSupabaseAdmin } = require('../config/supabase');
const { isUsingSupabase, memoryStore } = require('../config/store');

const memory = () => memoryStore;

const Users = {
  async findByEmail(email) {
    const lower = email.toLowerCase();
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('users').select('*').eq('email', lower).single();
        if (data) return data;
      }
    }
    return memory().users.find(u => u.email === lower) || null;
  },

  async findById(id) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('users').select('*').eq('id', id).single();
        if (data) return data;
      }
    }
    return memory().users.find(u => u.id === id) || null;
  },

  async create(user) {
    const record = {
      id: 'mem_' + Math.random().toString(36).slice(2),
      email: user.email.toLowerCase(),
      password_hash: user.passwordHash,
      full_name: user.fullName || null,
      email_verified: false,
      is_restricted: false,
      created_at: new Date().toISOString(),
      last_login: null,
    };
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('users').insert({
          email: user.email.toLowerCase(),
          password_hash: user.passwordHash,
          full_name: user.fullName || null,
        }).select().single();
        if (data) return data;
      }
    }
    memory().users.push(record);
    return record;
  },

  async findPage({ search, page = 1, limit = 25 } = {}) {
    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const offset = (currentPage - 1) * pageSize;
    const term = String(search || '').trim().replace(/[,()%]/g, ' ');

    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        let query = client.from('users').select('*', { count: 'exact' });
        if (term) {
          query = query.or(`email.ilike.%${term}%,full_name.ilike.%${term}%`);
        }
        query = query.order('created_at', { ascending: false }).range(offset, offset + pageSize - 1);
        const { data, count, error } = await query;
        if (!error) {
          return { items: data || [], total: count ?? (data || []).length, page: currentPage, limit: pageSize };
        }
      }
    }

    let items = [...memory().users];
    if (term) {
      const needle = term.toLowerCase();
      items = items.filter(u =>
        String(u.email || '').toLowerCase().includes(needle) ||
        String(u.full_name || '').toLowerCase().includes(needle)
      );
    }
    items.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    const total = items.length;
    return { items: items.slice(offset, offset + pageSize), total, page: currentPage, limit: pageSize };
  },

  async update(id, fields) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('users').update(fields).eq('id', id).select().single();
        if (data) {
          const idx = memory().users.findIndex(u => u.id === id);
          if (idx >= 0) memory().users[idx] = { ...memory().users[idx], ...fields };
          return data;
        }
      }
    }
    const idx = memory().users.findIndex(u => u.id === id);
    if (idx >= 0) {
      memory().users[idx] = { ...memory().users[idx], ...fields };
      return memory().users[idx];
    }
    return null;
  },

  async delete(id) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) await client.from('users').delete().eq('id', id);
    }
    const idx = memory().users.findIndex(u => u.id === id);
    if (idx >= 0) memory().users.splice(idx, 1);
    memory().shipments.forEach(s => { if (s.user_id === id) s.user_id = null; });
    return true;
  },

  async setEmailVerified(id) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) await client.from('users').update({ email_verified: true }).eq('id', id);
    }
    const u = memory().users.find(u => u.id === id);
    if (u) u.email_verified = true;
  },

  async updateLastLogin(id) {
    const now = new Date().toISOString();
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) await client.from('users').update({ last_login: now }).eq('id', id);
    }
    const u = memory().users.find(u => u.id === id);
    if (u) u.last_login = now;
  },
};

module.exports = Users;
