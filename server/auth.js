import { betterAuth } from 'better-auth';
import { fromNodeHeaders } from 'better-auth/node';
import pool from './db.js';

// Only these Google accounts can sign in (comma-separated in ALLOWED_EMAILS)
const allowedEmails = (process.env.ALLOWED_EMAILS ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const isAllowed = (email) => !!email && allowedEmails.includes(email.toLowerCase());

export const auth = betterAuth({
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // stay signed in for 30 days
  },
  databaseHooks: {
    user: {
      create: {
        // Refuse to create an account for anyone not on the allowlist
        before: async (user) => isAllowed(user.email),
      },
    },
  },
});

// Express middleware: 401 unless the request has a session for an allowlisted user
export const requireSession = async (req, res, next) => {
  try {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session || !isAllowed(session.user.email)) {
      return res.status(401).json({ error: 'Not signed in' });
    }
    req.user = session.user;
    next();
  } catch (err) {
    next(err);
  }
};
