const config = require('./index');

const memoryStore = {
  users: [],
  admins: [],
  shipments: [],
  shipmentEvents: [],
  settings: {},
};

const isUsingSupabase = () => Boolean(config.supabase.url && config.supabase.anonKey);

const getStore = () => memoryStore;

module.exports = { memoryStore, isUsingSupabase, getStore };
