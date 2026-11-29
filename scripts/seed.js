require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { hashPassword } = require('../src/utils/password');
const { Admin, Shipments, SiteSettings } = require('../src/models');

const DEFAULT_ADMIN_USER = process.env.ADMIN_USERNAME || 'admin';
const DEFAULT_ADMIN_PASS = process.env.ADMIN_PASSWORD || 'admin123';

const DEFAULT_SETTINGS = {
  company_name: 'NEXUS',
  footer_text: '\u00a9 2026 Nexus Logistics Inc. Built with modern tech.',
  pricing_config: JSON.stringify({ baseEconomy: 10, baseStandard: 25, baseExpress: 60, weightMultiplier: 5.50 }),
  enterprise_pricing: JSON.stringify({ airBase: 80, airPerKg: 12.0, oceanBase: 150, oceanPerKg: 3.5, groundBase: 20, groundPerKg: 4.0 }),
};

const SEED_SHIPMENTS = [
  { tracking_id: 'NX-84729104', status: 'transit', service_tier: 'Express Priority', estimated_delivery: 'June 02, 2026 by 6:00 PM', route: 'JFK → LAX', origin: 'New York, NY', destination: 'Los Angeles, CA', sender_name: 'Northstar Supply Co.', sender_location: 'New York, NY', recipient_name: 'Ava Thompson', recipient_email: 'ava.thompson@example.com', recipient_phone: '+1 212 555 0148', weight: 3.2 },
  { tracking_id: 'NX-10293847', status: 'pickup', service_tier: 'Standard Flow', estimated_delivery: 'June 05, 2026', route: 'ORD → SFO', origin: 'Chicago, IL', destination: 'San Francisco, CA', sender_name: 'Lakeview Goods', sender_location: 'Chicago, IL', recipient_name: 'Marcus Reed', recipient_email: 'marcus.reed@example.com', recipient_phone: '+1 312 555 0192', weight: 1.8 },
  { tracking_id: 'NX-55918372', status: 'delivered', service_tier: 'Express Priority', estimated_delivery: 'May 30, 2026 by 10:00 AM', route: 'MIA → ATL', origin: 'Miami, FL', destination: 'Atlanta, GA', sender_name: 'Coastal Trading', sender_location: 'Miami, FL', recipient_name: 'Sofia Martinez', recipient_email: 'sofia.martinez@example.com', recipient_phone: '+1 305 555 0116', weight: 0.9 },
  { tracking_id: 'NX-77442091', status: 'created', service_tier: 'Standard Flow', estimated_delivery: 'June 10, 2026', route: 'SEA → DEN', origin: 'Seattle, WA', destination: 'Denver, CO', sender_name: 'Evergreen Outfitters', sender_location: 'Seattle, WA', recipient_name: 'Noah Brooks', recipient_email: 'noah.brooks@example.com', recipient_phone: '+1 206 555 0173', weight: 5.0 },
  { tracking_id: 'NX-33668815', status: 'transit', service_tier: 'Express Priority', estimated_delivery: 'June 06, 2026 by 12:00 PM', route: 'DFW → JFK', origin: 'Dallas, TX', destination: 'New York, NY', sender_name: 'Lone Star Distribution', sender_location: 'Dallas, TX', recipient_name: 'Isabella Chen', recipient_email: 'isabella.chen@example.com', recipient_phone: '+1 214 555 0155', weight: 2.1 },
];

const seedAdmin = async () => {
  try {
    const existing = await Admin.findByUsername(DEFAULT_ADMIN_USER);
    if (existing) {
      console.log(`[seed] admin "${DEFAULT_ADMIN_USER}" already exists — skipping`);
    } else {
      const passwordHash = await hashPassword(DEFAULT_ADMIN_PASS);
      await Admin.createIfMissing({ username: DEFAULT_ADMIN_USER, passwordHash });
      console.log(`[seed] created admin  →  user: ${DEFAULT_ADMIN_USER}  pass: ${DEFAULT_ADMIN_PASS}`);
    }
  } catch (e) {
    console.warn('[seed] admin seed skipped:', e.message);
  }
};

const seedSettings = async () => {
  try {
    const current = await SiteSettings.getAll();
    const missing = Object.entries(DEFAULT_SETTINGS).filter(([k]) => !(k in current));
    if (!missing.length) {
      console.log('[seed] settings already exist — skipping');
      return;
    }
    for (const [key, value] of missing) {
      let parsed;
      try { parsed = JSON.parse(value); } catch { parsed = value; }
      await SiteSettings.set(key, parsed);
    }
    console.log(`[seed] seeded ${missing.length} setting(s)`);
  } catch (e) {
    console.warn('[seed] settings seed skipped:', e.message);
  }
};

const SEED_MARKER = 'demo_shipments_seeded';

const seedShipments = async ({ force = false } = {}) => {
  try {
    if (!force && await SiteSettings.get(SEED_MARKER)) {
      console.log('[seed] demo shipments already seeded — skipping');
      return;
    }

    if (!force) {
      const existingShipments = await Shipments.findAll();
      if (existingShipments.length) {
        await SiteSettings.set(SEED_MARKER, true);
        console.log('[seed] shipments already exist — marking demo seed complete');
        return;
      }
    }

    for (const s of SEED_SHIPMENTS) {
      const existing = await Shipments.findByTrackingId(s.tracking_id);
      if (existing) continue;
      const shipment = await Shipments.create(s);
      if (shipment) {
        const statusOrder = ['created', 'pickup', 'transit', 'delivered'];
        const descriptions = {
          created: 'Shipment label created. Awaiting pickup.',
          pickup: 'Handed over to NEXUS courier at origin facility.',
          transit: 'Moving through regional sorting infrastructure.',
          delivered: 'Package signed for at delivery address.',
        };
        const currentIndex = statusOrder.indexOf(s.status);
        const now = new Date();
        for (let i = 0; i <= currentIndex; i++) {
          const occurred = new Date(now.getTime() - (currentIndex - i + 1) * 86400000);
          await Shipments.upsertEvent({
            shipment_id: shipment.id, status: statusOrder[i],
            time_text: occurred.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
            description: descriptions[statusOrder[i]],
            occurred_at: occurred.toISOString(),
          });
        }
      }
    }
    await SiteSettings.set(SEED_MARKER, true);
    console.log(`[seed] seeded ${SEED_SHIPMENTS.length} shipment(s)`);
  } catch (e) {
    console.warn('[seed] shipments seed skipped:', e.message);
  }
};

const seedAll = async ({ forceShipments = false } = {}) => {
  await seedAdmin();
  await seedSettings();
  await seedShipments({ force: forceShipments });
};

module.exports = { seedAll, seedAdmin, seedSettings, seedShipments };

if (require.main === module) {
  seedAll({ forceShipments: true }).then(() => process.exit(0)).catch(() => process.exit(1));
}
