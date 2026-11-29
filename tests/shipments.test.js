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
