import { describe, it, expect, beforeEach } from 'vitest';

const { memoryStore } = require('../src/config/store');
const Shipments = require('../src/models/Shipments');
const { seedShipments } = require('../scripts/seed');

describe('demo shipment seeding', () => {
  beforeEach(() => {
    memoryStore.shipments = [];
    memoryStore.shipmentEvents = [];
    memoryStore.settings = {};
  });

  it('seeds demo shipments on a fresh database', async () => {
    await seedShipments();
    expect(memoryStore.shipments.length).toBeGreaterThan(0);
    expect(memoryStore.settings.demo_shipments_seeded).toBe(true);
  });

  it('does not resurrect demo shipments after they were deleted', async () => {
    await seedShipments();
    memoryStore.shipments = [];
    memoryStore.shipmentEvents = [];

    await seedShipments();

    expect(memoryStore.shipments).toHaveLength(0);
  });

  it('marks an existing populated database as seeded without adding demo data', async () => {
    await Shipments.create({ tracking_id: 'NX-99999999', status: 'created' });

    await seedShipments();

    expect(memoryStore.shipments).toHaveLength(1);
    expect(memoryStore.shipments[0].tracking_id).toBe('NX-99999999');
    expect(memoryStore.settings.demo_shipments_seeded).toBe(true);
  });
});
