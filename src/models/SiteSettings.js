const { getSupabaseAdmin, getSupabase } = require('../config/supabase');
const { isUsingSupabase, memoryStore } = require('../config/store');

const memory = () => memoryStore;

const SiteSettings = {
  async getAll() {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('site_settings').select('*');
        if (data && data.length) {
          const result = {};
          data.forEach(row => { result[row.key] = row.value; });
          return result;
        }
      }
    }
    return { ...memory().settings };
  },

  async get(key) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        const { data } = await client.from('site_settings').select('value').eq('key', key).single();
        if (data) return data.value;
      }
    }
    return memory().settings[key] || null;
  },

  async set(key, value) {
    if (isUsingSupabase()) {
      const client = getSupabaseAdmin() || getSupabase();
      if (client) {
        await client.from('site_settings').upsert({ key, value }, { onConflict: 'key' });
      }
    }
    memory().settings[key] = value;
  },

  async setMany(entries) {
    for (const [key, value] of Object.entries(entries)) {
      await this.set(key, value);
    }
  },
};

module.exports = SiteSettings;
