const { Shipments } = require('../models');
const { sendOk, HttpError } = require('../utils/http');
const { normalizeTrackingId } = require('../utils/ids');

module.exports = {
  async track(req, res) {
    const id = normalizeTrackingId(req.params.id);
    if (!id) throw new HttpError(400, 'Tracking ID required');

    const shipment = await Shipments.findByTrackingId(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');

    const events = await Shipments.getEvents(shipment.id);

    const history = {};
    const statusOrder = ['created', 'pickup', 'transit', 'delivered'];
    for (const s of statusOrder) {
      const ev = events.find(e => e.status === s);
      history[s] = {
        time: ev ? (ev.time_text || ev.occurred_at) : null,
        desc: ev ? (ev.description || '') : '',
      };
    }

    return sendOk(res, {
      tracking_id: shipment.tracking_id,
      status: shipment.status,
      service_tier: shipment.service_tier,
      estimated_delivery: shipment.estimated_delivery,
      route: shipment.route,
      origin: shipment.origin,
      destination: shipment.destination,
      weight: shipment.weight,
      history,
    });
  },
};
