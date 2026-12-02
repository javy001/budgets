import express from 'express';
import { toNodeHandler } from 'better-auth/node';
import { auth, requireSession } from './auth.js';
import billRouter from './routes/bills.js';
import cardRouter from './routes/cards.js';
import categoryRouter from './routes/categories.js';
import transactionRouter from './routes/transactions.js';
import budgetRouter from './routes/budgets.js';
import reportRouter from './routes/reports.js';

// The Express app, shared by local dev (index.js) and Vercel (api/index.js)
const app = express();

// Better Auth handles sign-in, callbacks and sessions; it parses its own request
// bodies, so it's mounted before express.json()
app.all('/api/auth/*splat', toNodeHandler(auth));

app.use(express.json());

// Everything else under /api requires a signed-in, allowlisted user
app.use('/api', requireSession);
app.use('/api', categoryRouter);
app.use('/api', cardRouter);
app.use('/api', billRouter);
app.use('/api', transactionRouter);
app.use('/api', budgetRouter);
app.use('/api', reportRouter);

// Unexpected errors: log them and answer with JSON instead of Express's HTML page
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

export default app;
