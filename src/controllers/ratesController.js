const { SiteSettings } = require('../models');
const { sendOk } = require('../utils/http');

const DEFAULT_PRICING = { baseEconomy: 10, baseStandard: 25, baseExpress: 60, weightMultiplier: 5.50 };

module.exports = {
  async getRates(req, res) {
    const { weight } = req.query;
    const w = parseFloat(weight) || 1;

    const settings = await SiteSettings.getAll();
    let pricing;
    try {
      pricing = settings.pricing_config ? JSON.parse(settings.pricing_config) : DEFAULT_PRICING;
    } catch {
      pricing = DEFAULT_PRICING;
    }

    const { baseEconomy, baseStandard, baseExpress, weightMultiplier } = pricing;

    const rates = [
      { name: 'Economy Route', time: '3-5 Business Days', price: baseEconomy + (w * weightMultiplier), popular: false },
      { name: 'Standard Flow', time: '2 Business Days', price: baseStandard + (w * weightMultiplier), popular: true },
      { name: 'Express Priority', time: 'Next Day by 12 PM', price: baseExpress + (w * weightMultiplier), popular: false },
    ];

    return sendOk(res, rates);
  },
};
