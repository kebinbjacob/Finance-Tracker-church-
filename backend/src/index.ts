import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { initDatabase } from './db/index.js';
import { seedDevelopmentData } from './db/seed.js';
import authRoutes from './routes/auth.routes.js';
import churchRoutes from './routes/church.routes.js';
import familiesRoutes from './routes/families.routes.js';
import titheRoutes from './routes/tithe.routes.js';
import offeringsRoutes from './routes/offerings.routes.js';
import donationsRoutes from './routes/donations.routes.js';
import expensesRoutes from './routes/expenses.routes.js';
import ledgerRoutes from './routes/ledger.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import usersRoutes from './routes/users.routes.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '5mb' }));

let initialized = false;
async function ensureInitialized() {
  if (!initialized) {
    await initDatabase();
    await seedDevelopmentData();
    initialized = true;
  }
}

app.use(async (_req: Request, _res: Response, next: NextFunction) => {
  await ensureInitialized();
  next();
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'church-finance-api', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/church', churchRoutes);
app.use('/api/families', familiesRoutes);
app.use('/api/tithe', titheRoutes);
app.use('/api/offerings', offeringsRoutes);
app.use('/api/donations', donationsRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/ledger', ledgerRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/users', usersRoutes);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

async function start() {
  await ensureInitialized();
  app.listen(PORT, () => {
    console.log(`Church Finance API running on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
