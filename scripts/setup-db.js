require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const config = require('../src/config');
const { SCHEMA_SQL } = require('../src/config/schema');
const { getSupabaseAdmin } = require('../src/config/supabase');

const getProjectRef = () => {
  const url = config.supabase.url || '';
  const match = url.match(/^https?:\/\/([^.]+)\.supabase\.co/i);
  return match ? match[1] : null;
};

const runViaManagementApi = async () => {
  const ref = getProjectRef();
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!ref || !token) return false;

  const requests = [
    {
      url: `https://api.supabase.com/v1/projects/${ref}/database/query`,
      body: { query: SCHEMA_SQL },
    },
    {
      url: `https://api.supabase.com/v1/projects/${ref}/database/migrations`,
      body: { query: SCHEMA_SQL, name: `nexus_schema_${Date.now()}` },
    },
  ];

  let lastError = '';
  for (const request of requests) {
    const res = await fetch(request.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request.body),
    });
    if (res.ok) return true;
    lastError = `Supabase Management API ${res.status}: ${await res.text()}`;
  }

  throw new Error(lastError);
};

const runViaExecSql = async () => {
  const admin = getSupabaseAdmin();
  if (!admin) return false;

  const { error } = await admin.rpc('exec_sql', { sql: SCHEMA_SQL });
  if (error) throw new Error(`exec_sql RPC failed: ${error.message}`);
  return true;
};

const printInstructions = () => {
  console.log('[setup] Could not apply the schema automatically.');
  console.log('[setup] Add SUPABASE_ACCESS_TOKEN (a Supabase personal access token) and rerun `npm run db:setup`,');
  console.log('[setup] or paste the SQL below into the Supabase SQL Editor and run it.\n');
  console.log(SCHEMA_SQL);
};

const applySchema = async ({ quiet = false } = {}) => {
  if (!config.supabase.url || !config.supabase.anonKey) {
    console.log('[setup] Supabase is not configured. Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.');
    if (!quiet) printInstructions();
    return false;
  }

  try {
    if (await runViaManagementApi()) {
      console.log('[setup] Schema applied via the Supabase Management API.');
      return true;
    }
  } catch (err) {
    console.warn('[setup] Management API attempt failed:', err.message);
  }

  try {
    if (await runViaExecSql()) {
      console.log('[setup] Schema applied via the exec_sql RPC.');
      return true;
    }
  } catch (err) {
    console.warn('[setup] exec_sql attempt failed:', err.message);
  }

  if (quiet) {
    console.log('[setup] Could not apply the schema automatically. Run `npm run db:setup` or use the Supabase SQL Editor.');
  } else {
    printInstructions();
  }
  return false;
};

const main = async () => {
  if (process.argv.includes('--print')) {
    console.log(SCHEMA_SQL);
    return;
  }
  const ok = await applySchema();
  process.exit(ok ? 0 : 1);
};

if (require.main === module) {
  main().catch((err) => { console.error('[setup]', err.message); process.exit(1); });
}

module.exports = { applySchema, getProjectRef };
