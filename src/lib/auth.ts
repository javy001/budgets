import { createAuthClient } from 'better-auth/react';

// Talks to the Better Auth routes at /api/auth on this same origin
export const authClient = createAuthClient();
