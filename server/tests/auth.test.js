const { api, makeUser } = require('./helpers');

describe('Auth', () => {
  test('registers a customer and returns a token', async () => {
    const res = await api().post('/api/auth/register').send({
      name: 'Nour Adel',
      email: 'nour@example.com',
      password: 'Password123',
    });
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ name: 'Nour Adel', email: 'nour@example.com', role: 'customer' });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  test('rejects a duplicate email', async () => {
    const payload = { name: 'Nour Adel', email: 'nour@example.com', password: 'Password123' };
    await api().post('/api/auth/register').send(payload);
    const res = await api().post('/api/auth/register').send(payload);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already exists/i);
  });

  test('rejects a short password and a bad email', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'X', email: 'nope', password: '123' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['email', 'name', 'password']);
  });

  test('logs in with the right password', async () => {
    await api().post('/api/auth/register').send({ name: 'Nour Adel', email: 'nour@example.com', password: 'Password123' });
    const res = await api().post('/api/auth/login').send({ email: 'nour@example.com', password: 'Password123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  test('refuses a wrong password', async () => {
    await api().post('/api/auth/register').send({ name: 'Nour Adel', email: 'nour@example.com', password: 'Password123' });
    const res = await api().post('/api/auth/login').send({ email: 'nour@example.com', password: 'wrong-password' });
    expect(res.status).toBe(401);
  });

  test('returns the signed in user for /me', async () => {
    const { token } = await makeUser({ email: 'me@example.com' });
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('me@example.com');
  });

  test('blocks /me without a token', async () => {
    const res = await api().get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  test('updates the profile of the signed in user', async () => {
    const { token } = await makeUser({ email: 'me@example.com' });
    const res = await api().patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send({ name: 'Renamed', phone: '01000000000' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: 'Renamed', phone: '01000000000' });
  });

  test('changes the password only with the current one', async () => {
    const { token } = await makeUser({ email: 'me@example.com' });
    const bad = await api().patch('/api/auth/password').set('Authorization', `Bearer ${token}`).send({ currentPassword: 'nope', newPassword: 'NewPassword1' });
    expect(bad.status).toBe(400);
    const good = await api().patch('/api/auth/password').set('Authorization', `Bearer ${token}`).send({ currentPassword: 'Password123', newPassword: 'NewPassword1' });
    expect(good.status).toBe(200);
    const login = await api().post('/api/auth/login').send({ email: 'me@example.com', password: 'NewPassword1' });
    expect(login.status).toBe(200);
  });
});
