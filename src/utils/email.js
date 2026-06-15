const nodemailer = require('nodemailer');
const config = require('../config');

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;
  if (!config.smtp.host || !config.smtp.user || !config.smtp.pass) return null;
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: { user: config.smtp.user, pass: config.smtp.pass },
  });
  return transporter;
};

const canSend = () => Boolean(getTransporter());

const sendMail = async ({ to, subject, html }) => {
  const t = getTransporter();
  if (!t) {
    console.warn('[email] SMTP not configured. Skipping:', subject);
    return { skipped: true };
  }
  const info = await t.sendMail({
    from: config.smtp.from,
    to, subject, html,
    text: html.replace(/<[^>]+>/g, ''),
  });
  return { messageId: info.messageId, accepted: info.accepted };
};

const templates = {
  shipmentStatus({ email, trackingId, status, description }) {
    return {
      subject: `[Nexus] Shipment ${trackingId} is now ${status}`,
      html: `<div style="font-family:Inter,Arial,sans-serif;background:#0f172a;color:#e2e8f0;padding:32px;">
        <h1 style="color:#2563eb;margin:0 0 16px;">Shipment Update</h1>
        <p>Your shipment <strong>${trackingId}</strong> has been updated to:</p>
        <p style="font-size:18px;font-weight:700;color:#2563eb;text-transform:capitalize;">${status}</p>
        <p>${description || ''}</p>
        <p style="margin:24px 0;">
          <a href="${config.appUrl}/#track" style="background:#2563eb;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Track your shipment →</a>
        </p>
      </div>`,
    };
  },
};

module.exports = { sendMail, templates, canSend };
