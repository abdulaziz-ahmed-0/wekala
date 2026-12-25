/**
 * The governorate and city lists: the data itself, the storefront's copy of it, and the
 * API's refusal of a city that is not in the governorate it was sent with.
 */
const fs = require('node:fs');
const path = require('node:path');
const { api, makeUser, makeProduct } = require('./helpers');
const egypt = require('../src/data/egypt');

const WEB_COPY = path.join(__dirname, '..', '..', 'web', 'src', 'data', 'egypt-locations.js');

const HOME = {
  label: 'Home',
  fullName: 'Sara Hassan',
  phone: '01012345678',
  street: '12 El Gomhoria Street',
  governorateCode: 'EG12',
  cityCode: 'EG1202',
};

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('The lists', () => {
  test("Egypt's 27 governorates, each with its cities and unique codes", () => {
    expect(egypt.GOVERNORATES).toHaveLength(27);
    const codes = new Set();
    for (const governorate of egypt.GOVERNORATES) {
      expect(governorate.ar.length).toBeGreaterThan(1);
      expect(governorate.en.length).toBeGreaterThan(1);
      expect(governorate.cities.length).toBeGreaterThan(0);
      for (const city of governorate.cities) {
        expect(codes.has(city.code)).toBe(false);
        codes.add(city.code);
        expect(city.ar.length).toBeGreaterThan(1);
        expect(city.en.length).toBeGreaterThan(1);
      }
    }
  });

  test('the storefront copy is the same list the API validates against', () => {
    const source = fs.readFileSync(WEB_COPY, 'utf8');
    const json = source.slice(source.indexOf('export const GOVERNORATES = ') + 'export const GOVERNORATES = '.length).trim();
    const fromWeb = JSON.parse(json.replace(/;$/, ''));
    expect(fromWeb).toEqual(egypt.GOVERNORATES);
  });

  test('a governorate and a city resolve, and a city from another governorate does not', () => {
    expect(egypt.resolve('EG12', 'EG1202').city.en).toBe('Mansoura');
    expect(egypt.resolve('EG12', 'EG0201')).toBeNull(); // Alexandria's El Montazah
    expect(egypt.resolve('EG99', 'EG1202')).toBeNull();
    expect(egypt.governorate('')).toBeNull();
  });
});

describe('The API and the pair', () => {
  test('an address saves the names the codes stand for, whatever text was sent', async () => {
    const { token } = await makeUser();
    const res = await api()
      .post('/api/addresses')
      .set(auth(token))
      .send({ ...HOME, city: 'Nowhere', governorate: 'Atlantis' });

    expect(res.status).toBe(201);
    expect(res.body.items[0]).toMatchObject({
      governorateCode: 'EG12',
      cityCode: 'EG1202',
      governorate: 'Dakahlia',
      city: 'Mansoura',
    });
  });

  test('a city from another governorate is refused, and nothing is saved', async () => {
    const { token } = await makeUser();
    const res = await api()
      .post('/api/addresses')
      .set(auth(token))
      .send({ ...HOME, cityCode: 'EG0201' });

    expect(res.status).toBe(422);
    expect(res.body.error.details.map((detail) => detail.field)).toContain('cityCode');
    const after = await api().get('/api/addresses').set(auth(token));
    expect(after.body.items).toHaveLength(0);
  });

  test('an edit cannot move the city out of its governorate either', async () => {
    const { token } = await makeUser();
    const created = await api().post('/api/addresses').set(auth(token)).send(HOME);
    const id = created.body.items[0]._id;

    const bad = await api().patch(`/api/addresses/${id}`).set(auth(token)).send({ ...HOME, cityCode: 'EG0213' });
    expect(bad.status).toBe(422);

    const good = await api().patch(`/api/addresses/${id}`).set(auth(token)).send({ ...HOME, cityCode: 'EG1207' });
    expect(good.status).toBe(200);
    expect(good.body.items[0]).toMatchObject({ governorateCode: 'EG12', cityCode: 'EG1207', city: 'El Manzala' });
  });

  test('an order records the governorate and city of the codes it was given', async () => {
    const { token } = await makeUser({ email: 'order-codes@test.dev' });
    const tee = await makeProduct({ slug: 'tee-codes', stock: 3 });

    const res = await api()
      .post('/api/orders')
      .set(auth(token))
      .send({
        items: [{ productId: String(tee._id), quantity: 1 }],
        shippingAddress: {
          fullName: 'Sara Hassan',
          phone: '01000000000',
          street: '12 El Mansour Street',
          governorateCode: 'EG21',
          cityCode: 'EG2108',
          city: 'ignored',
          governorate: 'ignored',
        },
        payment: { method: 'cod' },
      });

    expect(res.status).toBe(201);
    expect(res.body.order.shippingAddress).toMatchObject({
      governorateCode: 'EG21',
      cityCode: 'EG2108',
      governorate: 'Giza',
      city: 'Hawamdiya',
    });
  });

  test('an order with a mismatched pair is refused', async () => {
    const { token } = await makeUser({ email: 'order-mismatch@test.dev' });
    const tee = await makeProduct({ slug: 'tee-mismatch', stock: 3 });

    const res = await api()
      .post('/api/orders')
      .set(auth(token))
      .send({
        items: [{ productId: String(tee._id), quantity: 1 }],
        shippingAddress: {
          fullName: 'Sara Hassan',
          phone: '01000000000',
          street: '12 El Mansour Street',
          governorateCode: 'EG21',
          cityCode: 'EG1202', // Mansoura is in Dakahlia, not Giza
        },
        payment: { method: 'cod' },
      });

    expect(res.status).toBe(422);
    expect(res.body.error.details.map((detail) => detail.field)).toContain('shippingAddress');
  });

  test('an order from an address saved before the lists existed still goes through', async () => {
    const { token } = await makeUser({ email: 'order-legacy@test.dev' });
    const tee = await makeProduct({ slug: 'tee-legacy', stock: 3 });

    const res = await api()
      .post('/api/orders')
      .set(auth(token))
      .send({
        items: [{ productId: String(tee._id), quantity: 1 }],
        shippingAddress: {
          fullName: 'Sara Hassan',
          phone: '01000000000',
          street: '12 El Mansour Street',
          city: 'Mansoura',
          governorate: 'Dakahlia',
        },
        payment: { method: 'cod' },
      });

    expect(res.status).toBe(201);
    expect(res.body.order.shippingAddress).toMatchObject({ city: 'Mansoura', governorate: 'Dakahlia' });
  });
});
