import express from 'express';
import cors from 'cors';
import path from 'path';
import { config } from './config/env';
import { initRedis } from './database/redis';
import { connectMongoDB } from './database/mongodb';

// Routes
import authRoutes from './routes/auth.routes';
import attendanceRoutes from './routes/attendance.routes';
import telemetryRoutes from './routes/telemetry.routes';
import expenseRoutes from './routes/expense.routes';
import radarRoutes from './routes/radar.routes';
import mongoRoutes from './routes/mongo-test.routes';

const app = express();

// Middlewares
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static file hosting for uploaded photos directly from local disk (Saves S3 cost)
app.use('/uploads', express.static(config.storage.uploadDir));

// API Health Check
app.get('/health', (req, res) => {
  res.json({
    status: 'HEALTHY',
    service: 'Techno Sales Core API Engine',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    zeroCostStack: {
      storage: 'Local Disk (/data/uploads/)',
      mapping: 'OpenStreetMap + Leaflet',
      database: 'PostgreSQL + PostGIS',
    },
  });
});

// Register API Routes
app.use('/v1/auth', authRoutes);
app.use('/v1/attendance', attendanceRoutes);
app.use('/v1/telemetry', telemetryRoutes);
app.use('/v1/expenses', expenseRoutes);
app.use('/v1/radar', radarRoutes);
app.use('/v1/mongo', mongoRoutes);

// Server Entry Point
async function bootstrap() {
  await initRedis();
  await connectMongoDB();

  const server = app.listen(config.port, () => {
    console.log(`================================================================`);
    console.log(`🚀 TECHNO SALES V1.0 API ENGINE IS RUNNING`);
    console.log(`📡 URL: http://${config.host}:${config.port}`);
    console.log(`📁 Local Storage: ${config.storage.uploadDir}`);
    console.log(`💰 Architecture: 100% Free / Self-Hosted ($0/mo recurring)`);
    console.log(`================================================================`);
  });
}

bootstrap().catch((err) => {
  console.error('[Fatal Bootstrap Error]:', err);
});

export default app;
