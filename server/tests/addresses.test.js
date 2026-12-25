const { api, makeUser } = require('./helpers');

const HOME = {
  label: 'Home',
  fullName: 'Sara Hassan',
  phone: '01012345678',
  street: '12 El Gomhoria Street',
  governorateCode: 'EG12',
  cityCode: 'EG1202',
  notes: 'Third floor, next to the pharmacy',
};

const WORK = {
  label: 'Work',
  fullName: 'Sara Hassan',
  phone: '01098765432',
  street: '5 El Geish Road',
  governorateCode: 'EG02',
  cityCode: 'EG0201',
};

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('Addresses', () => {
  test('needs a signed in account', async () => {
    expect((await api().get('/api/addresses')).status).toBe(401);
    expect((await api().post('/api/addresses').send(HOME)).status).toBe(401);
  });

  test('saves an address and makes the first one the default', async () => {
    const { token } = await makeUser();
    const res = await api().post('/api/addresses').set(auth(token)).send(HOME);
    expect(res.status).toBe(201);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ label: 'Home', city: 'Mansoura', isDefault: true });
    expect(res.body.items[0]._id).toEqual(expect.any(String));
  });

  test('a second address does not take the default from the first', async () => {
    const { token } = await makeUser();
    await api().post('/api/addresses').set(auth(token)).send(HOME);
    const res = await api().post('/api/addresses').set(auth(token)).send(WORK);
    expect(res.status).toBe(201);
    expect(res.body.items.filter((address) => address.isDefault)).toHaveLength(1);
    expect(res.body.items.find((address) => address.isDefault).label).toBe('Home');
  });

  test('a new address can be saved as the default', async () => {
    const { token } = await makeUser();
    await api().post('/api/addresses').set(auth(token)).send(HOME);
    const res = await api().post('/api/addresses').set(auth(token)).send({ ...WORK, isDefault: true });
    expect(res.body.items.filter((address) => address.isDefault)).toHaveLength(1);
    expect(res.body.items.find((address) => address.isDefault).label).toBe('Work');
  });

  test('the default can be moved to another saved address', async () => {
    const { token } = await makeUser();
    await api().post('/api/addresses').set(auth(token)).send(HOME);
    const second = await api().post('/api/addresses').set(auth(token)).send(WORK);
    const workId = second.body.items.find((address) => address.label === 'Work')._id;

    const res = await api().post(`/api/addresses/${workId}/default`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.items.filter((address) => address.isDefault)).toHaveLength(1);
    expect(res.body.items.find((address) => address.isDefault)._id).toBe(workId);
  });

  test('deleting the default hands the flag to the address that is left', async () => {
    const { token } = await makeUser();
    const first = await api().post('/api/addresses').set(auth(token)).send(HOME);
    const homeId = first.body.items[0]._id;
    await api().post('/api/addresses').set(auth(token)).send(WORK);

    const res = await api().delete(`/api/addresses/${homeId}`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ label: 'Work', isDefault: true });
  });

  test('edits an address without touching the default flag', async () => {
    const { token } = await makeUser();
    const first = await api().post('/api/addresses').set(auth(token)).send(HOME);
    const id = first.body.items[0]._id;

    const res = await api()
      .patch(`/api/addresses/${id}`)
      .set(auth(token))
      .send({ ...HOME, street: '20 El Gomhoria Street', notes: '' });
    expect(res.status).toBe(200);
    expect(res.body.items[0]).toMatchObject({ street: '20 El Gomhoria Street', notes: '', isDefault: true });
  });

  test('refuses an incomplete address and says which fields are wrong', async () => {
    const { token } = await makeUser();
    const res = await api().post('/api/addresses').set(auth(token)).send({ fullName: 'S', phone: 'abc', street: '1', city: '' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((detail) => detail.field).sort()).toEqual(['cityCode', 'fullName', 'governorateCode', 'phone', 'street']);
  });

  test('answers an unknown or foreign address id with not found', async () => {
    const { token } = await makeUser({ email: 'one@example.com' });
    const other = await makeUser({ email: 'two@example.com' });
    const saved = await api().post('/api/addresses').set(auth(other.token)).send(HOME);
    const foreignId = saved.body.items[0]._id;

    // Someone else's address id must behave exactly like an id that does not exist.
    expect((await api().patch(`/api/addresses/${foreignId}`).set(auth(token)).send(HOME)).status).toBe(404);
    expect((await api().delete(`/api/addresses/${foreignId}`).set(auth(token))).status).toBe(404);
    expect((await api().post(`/api/addresses/${foreignId}/default`).set(auth(token))).status).toBe(404);
    expect((await api().patch('/api/addresses/not-an-id').set(auth(token)).send(HOME)).status).toBe(422);
  });

  test('caps the book at ten addresses', async () => {
    const { token } = await makeUser();
    for (let index = 0; index < 10; index += 1) {
      const res = await api().post('/api/addresses').set(auth(token)).send({ ...HOME, label: `Address ${index}` });
      expect(res.status).toBe(201);
    }
    const res = await api().post('/api/addresses').set(auth(token)).send({ ...HOME, label: 'Eleven' });
    expect(res.status).toBe(400);
  });

  test('an address saved before defaults existed gets one on first read', async () => {
    const { user, token } = await makeUser();
    // Written straight to the collection, the way the older records look: no isDefault.
    await user.constructor.collection.updateOne(
      { _id: user._id },
      { $set: { addresses: [{ _id: user._id, label: 'Old', fullName: 'Sara', phone: '01000000000', street: '1 Old St', city: 'Mansoura', governorate: 'Dakahlia' }] } }
    );

    const res = await api().get('/api/addresses').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.items[0].isDefault).toBe(true);
  });
});
