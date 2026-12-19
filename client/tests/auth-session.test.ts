import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { ApiError, request, setUnauthorizedHandler, type User } from '../src/api';
import { createSessionController } from '../src/auth-session';

const alex: User = {
  id: 'a'.repeat(24),
  name: 'Alex',
  email: 'alex@demo.sharenest.test',
  communityId: 'b'.repeat(24),
  bio: '',
  avatarUrl: null,
};

function mockResponse(status: number, message = 'Authentication required') {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(
    status === 204 ? null : JSON.stringify({ error: { message } }),
    { status, headers: status === 204 ? {} : { 'Content-Type': 'application/json' } },
  ));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  setUnauthorizedHandler(undefined);
  vi.unstubAllGlobals();
});

describe('client session invalidation', () => {
  it('clears stale identity and protected caches after a protected 401 without repeated invalidation', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['/auth/me'], alex);
    client.setQueryData(['/dashboard'], { summary: {} });
    client.setQueryData(['/notifications/unread-count'], { count: 2 });
    const session = createSessionController(client);
    const remove = vi.spyOn(client, 'removeQueries');
    setUnauthorizedHandler(session.unauthorized);
    const fetchMock = mockResponse(401);

    await expect(request('/dashboard')).rejects.toMatchObject({ status: 401 });
    await expect(request('/communities/me')).rejects.toMatchObject({ status: 401 });

    expect(client.getQueryData(['/auth/me'])).toBeNull();
    expect(client.getQueryData(['/dashboard'])).toBeUndefined();
    expect(client.getQueryData(['/notifications/unread-count'])).toBeUndefined();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: 'same-origin' });
  });

  it('treats a failed /auth/me recheck as a signed-out session', async () => {
    const client = new QueryClient();
    client.setQueryData(['/auth/me'], alex);
    const session = createSessionController(client);
    setUnauthorizedHandler(session.unauthorized);
    mockResponse(401);

    await expect(request('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(client.getQueryData(['/auth/me'])).toBeNull();
  });

  it('does not retry a protected 401 query', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['/auth/me'], alex);
    const session = createSessionController(client);
    setUnauthorizedHandler(session.unauthorized);
    const fetchMock = mockResponse(401);

    await expect(client.fetchQuery({ queryKey: ['/dashboard'], queryFn: () => request('/dashboard') }))
      .rejects.toBeInstanceOf(Error);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['/auth/me'])).toBeNull();
  });

  it('does not sign out on a role or community authorization error', async () => {
    const client = new QueryClient();
    client.setQueryData(['/auth/me'], alex);
    const session = createSessionController(client);
    setUnauthorizedHandler(session.unauthorized);
    mockResponse(403, 'Action not permitted');

    await expect(request('/items')).rejects.toMatchObject({ status: 403 });
    expect(client.getQueryData(['/auth/me'])).toEqual(alex);
  });

  it('preserves login and registration errors for their forms', async () => {
    const client = new QueryClient();
    const session = createSessionController(client);
    const clear = vi.spyOn(session, 'unauthorized');
    setUnauthorizedHandler(session.unauthorized);
    mockResponse(401, 'Invalid email or password');

    await expect(request('/auth/login', 'POST', { email: alex.email, password: 'wrong' }))
      .rejects.toMatchObject({ status: 401, message: 'Invalid email or password' });
    expect(clear).not.toHaveBeenCalled();

    mockResponse(400, 'Invalid input');
    await expect(request('/auth/register', 'POST', { name: 'A' }))
      .rejects.toMatchObject({ status: 400, message: 'Invalid input' });
    expect(clear).not.toHaveBeenCalled();
  });

  it('restores auth state after a successful login and clears it after logout', async () => {
    const client = new QueryClient();
    const session = createSessionController(client);
    session.clear();
    session.authenticated(alex);
    expect(client.getQueryData(['/auth/me'])).toEqual(alex);

    mockResponse(204);
    await expect(request('/auth/logout', 'POST')).resolves.toBeUndefined();
    session.clear();
    expect(client.getQueryData(['/auth/me'])).toBeNull();
  });

  it('clears local auth state when logout receives an invalid-session response', async () => {
    const client = new QueryClient();
    client.setQueryData(['/auth/me'], alex);
    const session = createSessionController(client);
    setUnauthorizedHandler(session.unauthorized);
    mockResponse(401);

    await expect(request('/auth/logout', 'POST')).rejects.toMatchObject({ status: 401 });
    expect(client.getQueryData(['/auth/me'])).toBeNull();
  });
});
