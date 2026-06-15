require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const config = require('../src/config');
const { getSupabaseAdmin } = require('../src/config/supabase');
const { SCHEMA_SQL } = require('../src/config/schema');

const runSetup = async () => {
  if (!config.supabase.url || !config.supabase.serviceKey) {
    console.log('[setup] Supabase not configured. Run SQL manually:\n');
    console.log(SCHEMA_SQL);
    return;
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    console.error('[setup] Failed to get Supabase admin client.');
    process.exit(1);
  }

  const statements = SCHEMA_SQL
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  for (const sql of statements) {
    const { error } = await admin.rpc('exec_sql', { sql: sql + ';' });
    if (error) {
      console.error('[setup] Error:', error.message);
    }
  }

  console.log('[setup] Database setup complete.');
};

runSetup().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
