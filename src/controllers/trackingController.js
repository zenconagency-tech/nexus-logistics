const { Shipments } = require('../models');
const { sendOk, HttpError } = require('../utils/http');
const { normalizeTrackingId, isValidTrackingId } = require('../utils/ids');

const STATUS_ORDER = ['created', 'pickup', 'transit', 'delivered'];

const eventTime = (event) => event?.occurred_at || event?.created_at || null;

module.exports = {
  async track(req, res) {
    const id = normalizeTrackingId(req.params.id);
    if (!id) throw new HttpError(400, 'Tracking ID required');
    if (!isValidTrackingId(id)) {
      throw new HttpError(400, 'Invalid tracking ID format. Use NX-12345678.');
    }

    const shipment = await Shipments.findByTrackingId(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');

    const events = await Shipments.getEvents(shipment.id);
    const ordered = events.filter((event) => event && event.time_text).sort((a, b) => {
      const aTime = eventTime(a) || '';
      const bTime = eventTime(b) || '';
      return String(aTime).localeCompare(String(bTime));
    });

    const history = {};
    for (const s of [...STATUS_ORDER, 'cancelled']) {
      const ev = ordered.find(e => e.status === s);
      history[s] = {
        time: ev ? (ev.time_text || ev.occurred_at) : null,
        desc: ev ? (ev.description || '') : '',
      };
    }

    const lastEvent = ordered[ordered.length - 1];
    const lastUpdated = eventTime(lastEvent) || shipment.updated_at || shipment.created_at || null;

    return sendOk(res, {
      tracking_id: shipment.tracking_id,
      status: shipment.status,
      service_tier: shipment.service_tier,
      estimated_delivery: shipment.estimated_delivery,
      route: shipment.route,
      origin: shipment.origin,
      destination: shipment.destination,
      sender_name: shipment.sender_name,
      sender_location: shipment.sender_location,
      recipient_name: shipment.recipient_name,
      recipient_email: shipment.recipient_email,
      recipient_phone: shipment.recipient_phone,
      weight: shipment.weight,
      last_updated: lastUpdated,
      events: ordered.map(e => ({
        id: e.id,
        status: e.status,
        description: e.description || '',
        time_text: e.time_text || null,
        occurred_at: e.occurred_at || null,
      })),
      history,
    });
  },
};
