import { describe, it, expect, beforeEach } from 'vitest';

const { memoryStore } = require('../src/config/store');
const Shipments = require('../src/models/Shipments');
const shipmentController = require('../src/controllers/shipmentController');
const adminController = require('../src/controllers/adminController');
const trackingController = require('../src/controllers/trackingController');

const makeRes = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(payload) { this.body = payload; return this; },
});

const booking = {
  origin: 'New York, NY',
  destination: 'Los Angeles, CA',
  weight: 2,
  sender_name: 'Northstar Supply Co.',
  sender_location: 'New York, NY',
  recipient_name: 'Ava Thompson',
  recipient_email: 'AVA@Example.com',
  recipient_phone: '+1 212 555 0148',
};

describe('shipment sender, recipient, and tracking codes', () => {
  beforeEach(() => {
    memoryStore.shipments = [];
    memoryStore.shipmentEvents = [];
  });

  it('auto-generates a tracking code and stores sender and receiver details on booking', async () => {
    const res = makeRes();
    await shipmentController.create({ body: booking, user: { id: 'user-1' } }, res);

    expect(res.statusCode).toBe(201);
    const { shipment, label } = res.body.data;
    expect(shipment.tracking_id).toMatch(/^NX-\d{8}$/);
    expect(shipment.sender_name).toBe('Northstar Supply Co.');
    expect(shipment.sender_location).toBe('New York, NY');
    expect(shipment.recipient_name).toBe('Ava Thompson');
    expect(shipment.recipient_email).toBe('ava@example.com');
    expect(shipment.recipient_phone).toBe('+1 212 555 0148');
    expect(label.sender_name).toBe('Northstar Supply Co.');
    expect(label.sender_location).toBe('New York, NY');
    expect(label.recipient_name).toBe('Ava Thompson');
    expect(label.recipient_email).toBe('ava@example.com');
    expect(memoryStore.shipments).toHaveLength(1);
  });

  it('auto-generates admin tracking codes unless a valid code is supplied', async () => {
    const created = makeRes();
    await adminController.createShipment({ body: booking }, created);
    const generatedId = created.body.data.tracking_id;
    expect(generatedId).toMatch(/^NX-\d{8}$/);
    expect(created.body.data.sender_name).toBe('Northstar Supply Co.');

    const manual = makeRes();
    await adminController.createShipment({ body: { tracking_id: ' nx-12345678 ' } }, manual);
    expect(manual.body.data.tracking_id).toBe('NX-12345678');

    await expect(
      adminController.createShipment({ body: { tracking_id: 'NX-12345678' } }, makeRes())
    ).rejects.toMatchObject({ status: 409 });
  });

  it('lets admins edit sender and receiver details without changing the tracking code', async () => {
    const created = makeRes();
    await adminController.createShipment({ body: { tracking_id: 'NX-87654321', origin: 'A', destination: 'B' } }, created);
    const id = created.body.data.id;

    const res = makeRes();
    await adminController.updateShipment({
      params: { id },
      body: {
        sender_name: 'Evergreen Outfitters',
        sender_location: 'Seattle, WA',
        recipient_name: 'Noah Brooks',
        recipient_email: 'noah@example.com',
        recipient_phone: '+1 206 555 0173',
        tracking_id: 'NX-00000000',
      },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      tracking_id: 'NX-87654321',
      sender_name: 'Evergreen Outfitters',
      sender_location: 'Seattle, WA',
      recipient_name: 'Noah Brooks',
      recipient_email: 'noah@example.com',
      recipient_phone: '+1 206 555 0173',
    });

    const stored = await Shipments.findByTrackingId('NX-87654321');
    expect(stored.sender_name).toBe('Evergreen Outfitters');
    expect(stored.recipient_email).toBe('noah@example.com');
  });

  it('exposes sender and receiver details on public tracking', async () => {
    const shipment = await Shipments.create({
      tracking_id: 'NX-12345678',
      status: 'transit',
      ...booking,
      recipient_email: 'ava@example.com',
    });

    const res = makeRes();
    await trackingController.track({ params: { id: shipment.tracking_id } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      sender_name: 'Northstar Supply Co.',
      sender_location: 'New York, NY',
      recipient_name: 'Ava Thompson',
      recipient_email: 'ava@example.com',
      recipient_phone: '+1 212 555 0148',
    });
  });
});

describe('admin shipment deletion', () => {
  beforeEach(() => {
    memoryStore.shipments = [];
    memoryStore.shipmentEvents = [];
  });

  it('deletes a shipment and its timeline events', async () => {
    const created = makeRes();
    await adminController.createShipment({ body: { tracking_id: 'NX-55555555', origin: 'A', destination: 'B' } }, created);
    const id = created.body.data.id;

    await adminController.createEvent({ params: { id }, body: { status: 'transit' } }, makeRes());
    const eventCount = (await Shipments.getEvents(id)).length;
    expect(eventCount).toBeGreaterThan(0);

    const res = makeRes();
    await adminController.deleteShipment({ params: { id } }, res);

    expect(res.statusCode).toBe(200);
    expect(await Shipments.findById(id)).toBeNull();
    expect(await Shipments.getEvents(id)).toHaveLength(0);
  });

  it('returns 404 when deleting an unknown shipment', async () => {
    await expect(
      adminController.deleteShipment({ params: { id: 'missing' } }, makeRes())
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('admin registration date editing', () => {
  beforeEach(() => {
    memoryStore.shipments = [];
    memoryStore.shipmentEvents = [];
  });

  const createParcel = async (trackingId) => {
    const res = makeRes();
    await adminController.createShipment({ body: { tracking_id: trackingId, origin: 'A', destination: 'B' } }, res);
    return res.body.data.id;
  };

  it('updates the registration time and the public tracking history', async () => {
    const id = await createParcel('NX-22222222');
    const res = makeRes();
    await adminController.updateShipment({
      params: { id },
      body: { created_at: '2026-01-15T09:30:00.000Z' },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.created_at).toBe('2026-01-15T09:30:00.000Z');

    const events = await Shipments.getEvents(id);
    expect(events.find(e => e.status === 'created')).toMatchObject({
      occurred_at: '2026-01-15T09:30:00.000Z',
    });

    const tracked = makeRes();
    await trackingController.track({ params: { id: 'NX-22222222' } }, tracked);
    expect(tracked.body.data.history.created.time).toBe(
      new Date('2026-01-15T09:30:00.000Z').toLocaleString('en-US')
    );
  });

  it('clears the registration time so public tracking shows no creation time', async () => {
    const id = await createParcel('NX-33333333');
    const res = makeRes();
    await adminController.updateShipment({ params: { id }, body: { created_at: null } }, res);

    expect(res.statusCode).toBe(200);
    expect((await Shipments.findById(id)).created_at).toBeNull();

    const registrationEvent = (await Shipments.getEvents(id)).find(e => e.status === 'created');
    expect(registrationEvent.occurred_at).toBeNull();
    expect(registrationEvent.time_text).toBeNull();

    const tracked = makeRes();
    await trackingController.track({ params: { id: 'NX-33333333' } }, tracked);
    expect(tracked.body.data.history.created.time).toBeNull();
  });

  it('rejects an invalid registration date', async () => {
    const id = await createParcel('NX-44444444');
    await expect(
      adminController.updateShipment({ params: { id }, body: { created_at: 'not-a-date' } }, makeRes())
    ).rejects.toMatchObject({ status: 400 });
  });
});
