import { describe, it, expect, beforeEach } from 'vitest';

const { memoryStore } = require('../src/config/store');
const ratesController = require('../src/controllers/ratesController');
const adminController = require('../src/controllers/adminController');

const makeRes = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(payload) { this.body = payload; return this; },
});

const getRates = async (weight = 2) => {
  const res = makeRes();
  await ratesController.getRates({ query: { weight } }, res);
  return res.body.data;
};

describe('public rate calculator settings', () => {
  beforeEach(() => {
    memoryStore.settings = {};
  });

  it('uses pricing saved by the admin as a JSON string', async () => {
    memoryStore.settings.pricing_config = JSON.stringify({
      baseEconomy: 11, baseStandard: 26, baseExpress: 61, weightMultiplier: 7,
    });

    expect(await getRates(2)).toEqual([
      { name: 'Economy Route', time: '3-5 Business Days', price: 25, popular: false },
      { name: 'Standard Flow', time: '2 Business Days', price: 40, popular: true },
      { name: 'Express Priority', time: 'Next Day by 12 PM', price: 75, popular: false },
    ]);
  });

  it('uses pricing stored as an object by the database seed', async () => {
    memoryStore.settings.pricing_config = {
      baseEconomy: 10, baseStandard: 25, baseExpress: 60, weightMultiplier: 5.5,
    };

    expect((await getRates(2))[0].price).toBe(21);
  });

  it('falls back to defaults when pricing is malformed', async () => {
    memoryStore.settings.pricing_config = '{not json';
    expect((await getRates(2))[0].price).toBe(21);

    memoryStore.settings.pricing_config = { baseEconomy: -1, baseStandard: 25, baseExpress: 60, weightMultiplier: 5.5 };
    expect((await getRates(2))[0].price).toBe(21);
  });

  it('reflects an admin settings update immediately', async () => {
    const res = makeRes();
    await adminController.updateSettings({
      body: { pricing_config: JSON.stringify({ baseEconomy: 0, baseStandard: 5, baseExpress: 10, weightMultiplier: 2 }) },
    }, res);

    expect(res.statusCode).toBe(200);
    expect((await getRates(3))[1].price).toBe(11);
  });
});
