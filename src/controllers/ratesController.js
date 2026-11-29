const { SiteSettings } = require('../models');
const { sendOk } = require('../utils/http');

const DEFAULT_PRICING = { baseEconomy: 10, baseStandard: 25, baseExpress: 60, weightMultiplier: 5.50 };

function normalizePricing(value) {
  let raw = value;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { return { ...DEFAULT_PRICING }; }
  }
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PRICING };

  const pricing = {};
  for (const key of Object.keys(DEFAULT_PRICING)) {
    const amount = Number(raw[key]);
    if (!Number.isFinite(amount) || amount < 0) return { ...DEFAULT_PRICING };
    pricing[key] = amount;
  }
  return pricing;
}

module.exports = {
  async getRates(req, res) {
    const parsedWeight = parseFloat(req.query.weight);
    const w = Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : 1;

    const settings = await SiteSettings.getAll();
    const pricing = normalizePricing(settings.pricing_config);

    const { baseEconomy, baseStandard, baseExpress, weightMultiplier } = pricing;

    const rates = [
      { name: 'Economy Route', time: '3-5 Business Days', price: baseEconomy + (w * weightMultiplier), popular: false },
      { name: 'Standard Flow', time: '2 Business Days', price: baseStandard + (w * weightMultiplier), popular: true },
      { name: 'Express Priority', time: 'Next Day by 12 PM', price: baseExpress + (w * weightMultiplier), popular: false },
    ];

    return sendOk(res, rates);
  },
};
