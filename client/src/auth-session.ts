import type { QueryClient } from '@tanstack/react-query';
import type { User } from './api';

const authKey = ['/auth/me'] as const;

export function createSessionController(client: QueryClient) {
  let invalidated = false;

  function clear() {
    invalidated = true;
    client.removeQueries({ predicate: query => query.queryKey[0] !== authKey[0] });
    client.setQueryData(authKey, null);
  }

  return {
    clear,
    unauthorized() {
      if (!invalidated) clear();
    },
    authenticated(user: User) {
      invalidated = false;
      client.removeQueries({ predicate: query => query.queryKey[0] !== authKey[0] });
      client.setQueryData(authKey, user);
    },
  };
}
