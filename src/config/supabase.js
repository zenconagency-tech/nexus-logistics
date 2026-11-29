const { createClient } = require('@supabase/supabase-js');
const config = require('./index');
const { isUsingSupabase } = require('./store');

let supabase = null;
let supabaseAdmin = null;
let dbStatus = {
  configured: false,
  ok: false,
  message: 'Database status has not been checked yet.',
};
let setupStatus = {
  attempted: false,
  ok: false,
  message: 'Schema setup has not been attempted yet.',
  tokenPresent: false,
  projectRef: null,
  details: [],
};

const initSupabase = () => {
  if (!config.supabase.url || !config.supabase.anonKey) {
    console.warn('[supabase] SUPABASE_URL or SUPABASE_ANON_KEY missing. DB calls will fail.');
    return;
  }

  supabase = createClient(config.supabase.url, config.supabase.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (config.supabase.serviceKey) {
    supabaseAdmin = createClient(config.supabase.url, config.supabase.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } else {
    console.warn('[supabase] SUPABASE_SERVICE_ROLE_KEY missing. Admin ops unavailable.');
  }

  console.log('[supabase] client initialized');
};

initSupabase();

const getSupabase = () => supabase;
const getSupabaseAdmin = () => supabaseAdmin;

const checkDatabase = async () => {
  if (!isUsingSupabase()) {
    dbStatus = {
      configured: false,
      ok: false,
      message: 'Supabase is not configured; data is stored in memory and will be lost on restart.',
    };
    return dbStatus;
  }

  const client = getSupabaseAdmin() || getSupabase();
  if (!client) {
    dbStatus = { configured: true, ok: false, message: 'Supabase client could not be initialized.' };
    return dbStatus;
  }

  try {
    const { error } = await client.from('shipments').select('id').limit(1);
    dbStatus = error
      ? { configured: true, ok: false, message: error.message }
      : { configured: true, ok: true, message: 'Supabase tables are reachable.' };
  } catch (err) {
    dbStatus = { configured: true, ok: false, message: err.message };
  }
  return dbStatus;
};

const getDbStatus = () => dbStatus;

const setSetupStatus = (patch) => {
  setupStatus = { ...setupStatus, ...patch };
  return setupStatus;
};

const getSetupStatus = () => setupStatus;

module.exports = {
  getSupabase,
  getSupabaseAdmin,
  initSupabase,
  checkDatabase,
  getDbStatus,
  setSetupStatus,
  getSetupStatus,
};
