const { getSupabaseAdmin, getSupabase } = require('../config/supabase');
const { isUsingSupabase, memoryStore } = require('../config/store');

const memory = () => memoryStore;

const Admin = {
  async findByUsername(username) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('admins').select('*').eq('username', username).single();
        if (data) return data;
      }
    }
    return memory().admins.find(a => a.username === username) || null;
  },

  async findById(id) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('admins').select('*').eq('id', id).single();
        if (data) return data;
      }
    }
    return memory().admins.find(a => a.id === id) || null;
  },

  async createIfMissing(fields) {
    const existing = await this.findByUsername(fields.username);
    if (existing) return existing;

    const record = {
      id: 'mem_' + Math.random().toString(36).slice(2),
      username: fields.username,
      password_hash: fields.passwordHash,
      created_at: new Date().toISOString(),
    };

    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        try {
          const { data } = await client.from('admins').insert({
            username: fields.username,
            password_hash: fields.passwordHash,
          }).select().single();
          if (data) {
            memory().admins.push(record);
            return data;
          }
        } catch (e) {
          // fall through to memory
        }
      }
    }
    memory().admins.push(record);
    return record;
  },

  async updatePassword(id, passwordHash) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) await client.from('admins').update({ password_hash: passwordHash }).eq('id', id);
    }
    const a = memory().admins.find(a => a.id === id);
    if (a) a.password_hash = passwordHash;
  },
};

module.exports = Admin;
