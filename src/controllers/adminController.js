const config = require('../config');
const { Admin, Shipments, SiteSettings, Users } = require('../models');
const { hashPassword, comparePassword, passwordPolicy } = require('../utils/password');
const { signToken } = require('../utils/tokens');
const { sendOk, HttpError } = require('../utils/http');
const { generateTrackingId, normalizeTrackingId, isValidTrackingId } = require('../utils/ids');
const { sendMail, templates } = require('../utils/email');

const ADMIN_COOKIE = config.jwt.adminCookieName;
const STATUS_ORDER = ['created', 'pickup', 'transit', 'delivered'];
const VALID_STATUSES = [...STATUS_ORDER, 'cancelled'];
const EDITABLE_SHIPMENT_FIELDS = [
  'status',
  'created_at',
  'origin',
  'origin_address',
  'destination',
  'destination_address',
  'sender_name',
  'sender_location',
  'weight',
  'route',
  'service_tier',
  'estimated_delivery',
  'recipient_name',
  'recipient_email',
  'recipient_phone',
  'package_type',
  'declared_value',
  'notes',
  'user_id',
];

const setAdminCookie = (res, token) => {
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? 'strict' : 'lax',
    maxAge: 24 * 60 * 60 * 1000,
  });
};

const notifyStatus = async (shipment, status, description) => {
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
    console.error('[admin] notification failed:', err.message);
  }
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
    const { search, status, page, limit } = req.query;
    const result = await Shipments.findPage({ search, status, page, limit });
    return sendOk(res, result);
  },

  async getShipment(req, res) {
    const { id } = req.params;
    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');
    const events = await Shipments.getEvents(shipment.id);
    return sendOk(res, { ...shipment, events });
  },

  async createShipment(req, res) {
    const body = req.body || {};
    const requestedId = body.tracking_id ? normalizeTrackingId(body.tracking_id) : '';
    if (requestedId && !isValidTrackingId(requestedId)) {
      throw new HttpError(400, 'Invalid tracking ID format. Use NX-12345678.');
    }
    const trackingId = requestedId || await uniqueTrackingId();
    const status = VALID_STATUSES.includes(body.status) ? body.status : 'created';

    const existing = await Shipments.findByTrackingId(trackingId);
    if (existing) throw new HttpError(409, 'A shipment with this tracking ID already exists');

    const shipment = await Shipments.create({
      tracking_id: trackingId,
      user_id: body.user_id || null,
      status,
      origin: body.origin || null,
      origin_address: body.origin_address || null,
      destination: body.destination || null,
      destination_address: body.destination_address || null,
      sender_name: body.sender_name || null,
      sender_location: body.sender_location || null,
      weight: Number(body.weight) || 0,
      route: body.route || null,
      service_tier: body.service_tier || null,
      estimated_delivery: body.estimated_delivery || null,
      recipient_name: body.recipient_name || null,
      recipient_email: body.recipient_email || null,
      recipient_phone: body.recipient_phone || null,
      package_type: body.package_type || null,
      declared_value: body.declared_value ?? null,
      notes: body.notes || null,
    });

    if (shipment) {
      const now = new Date();
      for (const s of STATUS_ORDER) {
        await Shipments.upsertEvent({
          shipment_id: shipment.id,
          status: s,
          time_text: s === status ? now.toLocaleString('en-US') : null,
          description: s === status ? 'Shipment registered by operations team.' : '',
          occurred_at: s === status ? now.toISOString() : null,
        });
      }
    }

    return sendOk(res, shipment, 'Shipment created.');
  },

  async updateShipment(req, res) {
    const { id } = req.params;
    const body = req.body || {};
    const updates = {};
    for (const field of EDITABLE_SHIPMENT_FIELDS) {
      if (body[field] !== undefined) updates[field] = body[field];
    }

    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');

    let registrationChanged = false;
    if (updates.created_at !== undefined) {
      if (updates.created_at === '' || updates.created_at === null) {
        updates.created_at = null;
      } else {
        const parsed = new Date(updates.created_at);
        if (Number.isNaN(parsed.getTime())) throw new HttpError(400, 'Registration date must be a valid date');
        updates.created_at = parsed.toISOString();
      }
      registrationChanged = true;
    }

    if (updates.status && !VALID_STATUSES.includes(updates.status)) {
      throw new HttpError(400, 'Invalid shipment status');
    }
    if (updates.weight !== undefined) {
      const weight = Number(updates.weight);
      if (!Number.isFinite(weight) || weight < 0) throw new HttpError(400, 'Weight must be a valid number');
      updates.weight = weight;
    }
    if (updates.declared_value !== undefined) {
      if (updates.declared_value === '' || updates.declared_value === null) {
        updates.declared_value = null;
      } else {
        const declared = Number(updates.declared_value);
        if (!Number.isFinite(declared) || declared < 0) throw new HttpError(400, 'Declared value must be a valid number');
        updates.declared_value = declared;
      }
    }

    const updated = await Shipments.update(id, updates);

    if (updates.status && updates.status !== shipment.status) {
      const description = body.status_description || `Status updated to ${updates.status}`;
      await Shipments.upsertEvent({
        shipment_id: id,
        status: updates.status,
        time_text: new Date().toLocaleString('en-US'),
        description,
        occurred_at: new Date().toISOString(),
      });
      await notifyStatus(updated, updates.status, description);
    }

    if (registrationChanged) {
      const timeText = updates.created_at
        ? new Date(updates.created_at).toLocaleString('en-US')
        : null;
      const registrationEvents = (await Shipments.getEvents(id)).filter(e => e.status === 'created');
      for (const event of registrationEvents) {
        await Shipments.updateEvent(event.id, { occurred_at: updates.created_at, time_text: timeText });
      }
      if (!registrationEvents.length && updates.created_at) {
        await Shipments.upsertEvent({
          shipment_id: id,
          status: 'created',
          time_text: timeText,
          description: 'Registration date set by operations team.',
          occurred_at: updates.created_at,
        });
      }
    }

    return sendOk(res, updated, 'Shipment updated.');
  },

  async bulkUpdateStatus(req, res) {
    const { ids, status, description } = req.body || {};
    if (!Array.isArray(ids) || !ids.length) throw new HttpError(400, 'An array of shipment ids is required');
    if (!VALID_STATUSES.includes(status)) throw new HttpError(400, 'Invalid shipment status');

    let updated = 0;
    let skipped = 0;
    for (const id of ids.slice(0, 200)) {
      const shipment = await Shipments.findById(id);
      if (!shipment) { skipped++; continue; }
      if (shipment.status === status) { skipped++; continue; }

      const note = description || `Bulk status update to ${status}`;
      const next = await Shipments.update(id, { status });
      await Shipments.upsertEvent({
        shipment_id: id,
        status,
        time_text: new Date().toLocaleString('en-US'),
        description: note,
        occurred_at: new Date().toISOString(),
      });
      await notifyStatus(next, status, note);
      updated++;
    }

    return sendOk(res, { updated, skipped }, `${updated} shipment(s) updated.`);
  },

  async deleteShipment(req, res) {
    const { id } = req.params;
    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');
    await Shipments.deleteEvents(id);
    await Shipments.delete(id);
    return sendOk(res, null, 'Shipment deleted.');
  },

  async createEvent(req, res) {
    const { id } = req.params;
    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');

    const { status, time_text, description, occurred_at } = req.body || {};
    if (!status || typeof status !== 'string') throw new HttpError(400, 'Event status is required');
    if (status.trim().length > 40) throw new HttpError(400, 'Event status is too long');
    if (occurred_at && Number.isNaN(Date.parse(occurred_at))) {
      throw new HttpError(400, 'Event occurred_at must be a valid date');
    }

    const event = await Shipments.upsertEvent({
      shipment_id: id,
      status: status.trim(),
      time_text: time_text || new Date().toLocaleString('en-US'),
      description: description || '',
      occurred_at: occurred_at || new Date().toISOString(),
    });

    return sendOk(res, event, 'Timeline event added.');
  },

  async updateEvent(req, res) {
    const { id, eventId } = req.params;
    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');

    const event = await Shipments.findEventById(eventId);
    if (!event || event.shipment_id !== id) { throw new HttpError(404, 'Timeline event not found'); }

    const updates = {};
    if (req.body.status !== undefined) {
      if (typeof req.body.status !== 'string' || !req.body.status.trim()) {
        throw new HttpError(400, 'Event status is required');
      }
      if (req.body.status.trim().length > 40) throw new HttpError(400, 'Event status is too long');
      updates.status = req.body.status.trim();
    }
    if (req.body.time_text !== undefined) updates.time_text = req.body.time_text;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.occurred_at !== undefined) {
      if (req.body.occurred_at && Number.isNaN(Date.parse(req.body.occurred_at))) {
        throw new HttpError(400, 'Event occurred_at must be a valid date');
      }
      updates.occurred_at = req.body.occurred_at || null;
    }

    const updated = await Shipments.updateEvent(eventId, updates);
    return sendOk(res, updated, 'Timeline event updated.');
  },

  async deleteEvent(req, res) {
    const { id, eventId } = req.params;
    const shipment = await Shipments.findById(id);
    if (!shipment) throw new HttpError(404, 'Shipment not found');

    const event = await Shipments.findEventById(eventId);
    if (!event || event.shipment_id !== id) { throw new HttpError(404, 'Timeline event not found'); }

    await Shipments.deleteEvent(eventId);
    return sendOk(res, null, 'Timeline event deleted.');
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

  async getUsers(req, res) {
    const { search, page, limit } = req.query;
    const result = await Users.findPage({ search, page, limit });
    const items = result.items.map(({ password_hash, ...rest }) => rest);
    return sendOk(res, { ...result, items });
  },

  async updateUser(req, res) {
    const { id } = req.params;
    const { fullName, email, password, is_restricted: isRestricted } = req.body || {};

    const user = await Users.findById(id);
    if (!user) throw new HttpError(404, 'User not found');

    const updates = {};
    if (fullName !== undefined) {
      const name = String(fullName).trim();
      if (name.length > 100) throw new HttpError(400, 'Name must be 100 characters or fewer');
      updates.full_name = name || null;
    }
    if (email !== undefined) {
      const lower = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower)) throw new HttpError(400, 'A valid email is required');
      const existing = await Users.findByEmail(lower);
      if (existing && existing.id !== id) throw new HttpError(409, 'An account with that email already exists');
      updates.email = lower;
    }
    if (password) {
      const policyErrors = passwordPolicy(password);
      if (policyErrors.length) throw new HttpError(400, policyErrors.join('. '));
      updates.password_hash = await hashPassword(password);
    }
    if (isRestricted !== undefined) {
      updates.is_restricted = Boolean(isRestricted);
    }
    if (!Object.keys(updates).length) throw new HttpError(400, 'No changes supplied');

    const updated = await Users.update(id, updates);
    const { password_hash, ...safe } = updated;
    return sendOk(res, safe, 'Account updated.');
  },

  async deleteUser(req, res) {
    const { id } = req.params;
    const user = await Users.findById(id);
    if (!user) throw new HttpError(404, 'User not found');
    await Users.delete(id);
    return sendOk(res, null, 'Account deleted.');
  },
};
