import { describe, it, expect, beforeEach } from 'vitest';

const { memoryStore } = require('../src/config/store');
const Shipments = require('../src/models/Shipments');
const trackingController = require('../src/controllers/trackingController');

const makeRes = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(payload) { this.body = payload; return this; },
});

const seedShipment = async (overrides = {}) => Shipments.create({
  tracking_id: 'NX-12345678',
  status: 'transit',
  origin: 'New York, NY',
  destination: 'Los Angeles, CA',
  ...overrides,
});

const seedEvent = (shipmentId, status, occurredAt, timeText, description = '') =>
  Shipments.upsertEvent({
    shipment_id: shipmentId,
    status,
    time_text: timeText,
    description,
    occurred_at: occurredAt,
  });

describe('tracking controller', () => {
  beforeEach(() => {
    memoryStore.shipments = [];
    memoryStore.shipmentEvents = [];
  });

  it('returns events chronologically with a history limited to reached statuses', async () => {
    const shipment = await seedShipment();
    await seedEvent(shipment.id, 'transit', '2026-11-25T10:00:00.000Z', 'Nov 25, 10:00 AM', 'In transit');
    await seedEvent(shipment.id, 'created', '2026-11-23T10:00:00.000Z', 'Nov 23, 10:00 AM', 'Label created');
    await seedEvent(shipment.id, 'pickup', '2026-11-24T10:00:00.000Z', 'Nov 24, 10:00 AM', 'Picked up');

    const res = makeRes();
    await trackingController.track({ params: { id: shipment.tracking_id } }, res);

    expect(res.statusCode).toBe(200);
    const data = res.body.data;
    expect(data.events.map((e) => e.status)).toEqual(['created', 'pickup', 'transit']);
    expect(data.history.created).toEqual({ time: 'Nov 23, 10:00 AM', desc: 'Label created' });
    expect(data.history.delivered.time).toBeNull();
    expect(data.last_updated).toBe('2026-11-25T10:00:00.000Z');
  });

  it('ignores placeholder events that have no human-readable time', async () => {
    const shipment = await seedShipment({ status: 'created' });
    await seedEvent(shipment.id, 'created', '2026-11-23T10:00:00.000Z', 'Nov 23, 10:00 AM');
    await seedEvent(shipment.id, 'delivered', '2026-11-27T10:00:00.000Z', null);

    const res = makeRes();
    await trackingController.track({ params: { id: shipment.tracking_id } }, res);

    const data = res.body.data;
    expect(data.events.map((e) => e.status)).toEqual(['created']);
    expect(data.history.delivered.time).toBeNull();
    expect(data.last_updated).toBe('2026-11-23T10:00:00.000Z');
  });

  it('rejects malformed tracking ids', async () => {
    await expect(
      trackingController.track({ params: { id: 'NX-123' } }, makeRes())
    ).rejects.toMatchObject({ status: 400 });
  });
});
