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
