const config = require('../config');
const { Admin, Shipments, SiteSettings } = require('../models');
const { hashPassword, comparePassword } = require('../utils/password');
const { signToken } = require('../utils/tokens');
const { sendOk, HttpError } = require('../utils/http');

const ADMIN_COOKIE = config.jwt.adminCookieName;

const setAdminCookie = (res, token) => {
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? 'strict' : 'lax',
    maxAge: 24 * 60 * 60 * 1000,
  });
};

module.exports = {
  async login(req, res) {
    const { username, password } = req.body;
    const admin = await Admin.findByUsername(username);
    if (!admin) throw new HttpError(401, 'Invalid credentials');

    const ok = await comparePassword(password, admin.password_hash);
    if (!ok) throw new HttpError(401, 'Invalid credentials');

    const token = signToken({ sub: admin.id, username: admin.username, role: 'admin' }, config.jwt.adminExpiresIn);
    setAdminCookie(res, token);
    return sendOk(res, { token }, 'Admin logged in.');
  },

  async logout(req, res) {
    res.clearCookie(ADMIN_COOKIE);
    return sendOk(res, { loggedOut: true }, 'Logged out.');
  },

  async changePassword(req, res) {
    const { currentPassword, newPassword } = req.body;
    const admin = req.admin;

    const ok = await comparePassword(currentPassword, admin.password_hash);
    if (!ok) throw new HttpError(400, 'Current password is incorrect');
    if (newPassword.length < 6) throw new HttpError(400, 'New password must be at least 6 characters');

    const passwordHash = await hashPassword(newPassword);
    await Admin.updatePassword(admin.id, passwordHash);
    return sendOk(res, null, 'Password updated.');
  },

  async getShipments(req, res) {
    const shipments = await Shipments.findAll();
    return sendOk(res, shipments);
  },

  async getShipment(req, res) {
    const { id } = req.params;
    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');
    const events = await Shipments.getEvents(shipment.id);
    return sendOk(res, { ...shipment, events });
  },

  async createShipment(req, res) {
    const { tracking_id, status, origin, destination, weight, route, service_tier, estimated_delivery } = req.body;
    if (!tracking_id) throw new HttpError(400, 'Tracking ID is required');

    const existing = await Shipments.findByTrackingId(tracking_id);
    if (existing) throw new HttpError(409, 'A shipment with this tracking ID already exists');

    const shipment = await Shipments.create({
      tracking_id, status: status || 'created',
      origin, destination, weight, route,
      service_tier, estimated_delivery,
    });

    if (shipment) {
      const statuses = ['created', 'pickup', 'transit', 'delivered'];
      for (const s of statuses) {
        await Shipments.upsertEvent({
          shipment_id: shipment.id, status: s,
          time_text: s === status ? new Date().toLocaleString() : null,
          description: '',
          occurred_at: new Date().toISOString(),
        });
      }
    }

    return sendOk(res, shipment, 'Shipment created.');
  },

  async updateShipment(req, res) {
    const { id } = req.params;
    const updates = req.body;
    delete updates.id;
    delete updates.tracking_id;

    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');

    const updated = await Shipments.update(id, updates);

    if (updates.status && updates.status !== shipment.status) {
      await Shipments.upsertEvent({
        shipment_id: id, status: updates.status,
        time_text: new Date().toLocaleString(),
        description: updates.status_description || `Status updated to ${updates.status}`,
        occurred_at: new Date().toISOString(),
      });
    }

    return sendOk(res, updated, 'Shipment updated.');
  },

  async deleteShipment(req, res) {
    const { id } = req.params;
    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');
    await Shipments.deleteEvents(id);
    await Shipments.delete(id);
    return sendOk(res, null, 'Shipment deleted.');
  },

  async getStats(req, res) {
    const stats = await Shipments.getStats();
    return sendOk(res, stats);
  },

  async getSettings(req, res) {
    const settings = await SiteSettings.getAll();
    return sendOk(res, settings);
  },

  async updateSettings(req, res) {
    const settings = req.body;
    await SiteSettings.setMany(settings);
    return sendOk(res, await SiteSettings.getAll(), 'Settings updated.');
  },
};
