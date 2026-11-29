const { Shipments } = require('../models');
const { sendOk, sendCreated, HttpError } = require('../utils/http');
const {
  generateTrackingId,
  normalizeServiceTier,
  estimateDelivery,
} = require('../utils/ids');
const { qrDataUrl } = require('../utils/barcode');
const { sendMail, templates } = require('../utils/email');

const STATUS_ORDER = ['created', 'pickup', 'transit', 'delivered'];

const clean = (value, max = 200) => {
  if (value === undefined || value === null) return null;
  const str = String(value).trim();
  if (!str) return null;
  return str.slice(0, max);
};

const cleanEmail = (value) => {
  const email = clean(value, 160);
  if (!email) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Recipient email is not valid');
  return email.toLowerCase();
};

const notify = async (shipment, status, description) => {
  if (!shipment?.recipient_email) return;
  try {
    const mail = templates.shipmentStatus({
      email: shipment.recipient_email,
      trackingId: shipment.tracking_id,
      status,
      description,
    });
    await sendMail({ to: shipment.recipient_email, ...mail });
  } catch (err) {
    console.error('[shipments] notification failed:', err.message);
  }
};

const buildLabel = async (shipment) => ({
  tracking_id: shipment.tracking_id,
  status: shipment.status,
  service_tier: shipment.service_tier,
  origin: shipment.origin,
  destination: shipment.destination,
  origin_address: shipment.origin_address,
  sender_name: shipment.sender_name,
  sender_location: shipment.sender_location,
  destination_address: shipment.destination_address,
  weight: shipment.weight,
  route: shipment.route,
  estimated_delivery: shipment.estimated_delivery,
  recipient_name: shipment.recipient_name,
  recipient_phone: shipment.recipient_phone,
  recipient_email: shipment.recipient_email,
  package_type: shipment.package_type,
  declared_value: shipment.declared_value,
  qr: await qrDataUrl(shipment.tracking_id),
});

const findOwned = async (req) => {
  const shipment = await Shipments.findById(req.params.id);
  if (!shipment) throw new HttpError(404, 'Shipment not found');
  if (!shipment.user_id || shipment.user_id !== req.user.id) {
    throw new HttpError(403, 'You do not have access to this shipment');
  }
  return shipment;
};

const uniqueTrackingId = async () => {
  for (let attempt = 0; attempt < 6; attempt++) {
    const id = generateTrackingId();
    const existing = await Shipments.findByTrackingId(id);
    if (!existing) return id;
  }
  throw new HttpError(503, 'Could not allocate a tracking ID. Please retry.');
};

module.exports = {
  async create(req, res) {
    const body = req.body || {};
    const origin = clean(body.origin, 120);
    const destination = clean(body.destination, 120);
    const weight = Number(body.weight);

    if (!origin) throw new HttpError(400, 'Origin is required');
    if (!destination) throw new HttpError(400, 'Destination is required');
    if (!Number.isFinite(weight) || weight <= 0) throw new HttpError(400, 'Weight must be greater than zero');
    if (weight > 1000) throw new HttpError(400, 'Weight cannot exceed 1000 kg');

    const serviceTier = normalizeServiceTier(body.service_tier);
    const trackingId = await uniqueTrackingId();
    const now = new Date();

    const shipment = await Shipments.create({
      tracking_id: trackingId,
      user_id: req.user.id,
      status: 'created',
      service_tier: serviceTier,
      estimated_delivery: estimateDelivery(serviceTier, now),
      route: `${origin} \u2192 ${destination}`,
      origin,
      origin_address: clean(body.origin_address, 240),
      sender_name: clean(body.sender_name, 120),
      sender_location: clean(body.sender_location, 240),
      destination,
      destination_address: clean(body.destination_address, 240),
      weight,
      recipient_name: clean(body.recipient_name, 120),
      recipient_email: cleanEmail(body.recipient_email),
      recipient_phone: clean(body.recipient_phone, 40),
      package_type: clean(body.package_type, 60),
      declared_value: Number.isFinite(Number(body.declared_value)) ? Number(body.declared_value) : null,
      notes: clean(body.notes, 500),
    });

    const description = 'Shipment registered and label generated.';
    for (const status of STATUS_ORDER) {
      await Shipments.upsertEvent({
        shipment_id: shipment.id,
        status,
        time_text: status === 'created' ? now.toLocaleString('en-US') : null,
        description: status === 'created' ? description : '',
        occurred_at: status === 'created' ? now.toISOString() : null,
      });
    }

    await notify(shipment, 'created', description);

    return sendCreated(
      res,
      { shipment, label: await buildLabel(shipment) },
      `Shipment ${shipment.tracking_id} created.`
    );
  },

  async list(req, res) {
    const { search, status, page, limit } = req.query;
    const result = await Shipments.findPage({ search, status, page, limit, userId: req.user.id });
    return sendOk(res, result);
  },

  async get(req, res) {
    const shipment = await findOwned(req);
    const events = await Shipments.getEvents(shipment.id);
    return sendOk(res, { ...shipment, events });
  },

  async cancel(req, res) {
    const shipment = await findOwned(req);
    if (shipment.status === 'delivered') throw new HttpError(400, 'Delivered shipments cannot be cancelled');
    if (shipment.status === 'cancelled') throw new HttpError(400, 'Shipment is already cancelled');

    const now = new Date();
    const updated = await Shipments.update(shipment.id, { status: 'cancelled' });
    await Shipments.upsertEvent({
      shipment_id: shipment.id,
      status: 'cancelled',
      time_text: now.toLocaleString('en-US'),
      description: 'Shipment cancelled by sender.',
      occurred_at: now.toISOString(),
    });

    await notify(updated, 'cancelled', 'Shipment cancelled by sender.');

    return sendOk(res, updated, 'Shipment cancelled.');
  },

  async label(req, res) {
    const shipment = await findOwned(req);
    return sendOk(res, await buildLabel(shipment));
  },
};
