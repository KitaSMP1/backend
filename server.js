import path from 'path';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import { testConnection, query } from './config/database.js';
import { parseEmployeeSheet } from './services/sheetsDataParser.js';

// Import routes
import userRoutes from './api/routes/userRoutes.js';
import farmRoutes from './api/routes/farmRoutes.js';
import employeeRoutes from './api/routes/employeeRoutes.js';
import vacancyRoutes from './api/routes/vacancyRoutes.js';
import businessRoutes from './api/routes/businessRoutes.js';
import applicationRoutes from './api/routes/applicationRoutes.js';
import syncRoutes from './api/routes/syncRoutes.js';
import bankRoutes from './api/routes/bankRoutes.js';
import plantSalesRoutes from './api/routes/plantSalesRoutes.js';
import warehouseRoutes from './api/routes/warehouseRoutes.js';
import employeeDetailsRoutes from './api/routes/employeeDetailsRoutes.js';
import cashFlowRoutes from './api/routes/cashFlowRoutes.js';
import resignationRoutes from './api/routes/resignationRoutes.js';
import statsRoutes from './api/routes/statsRoutes.js';
import notificationRoutes from './api/routes/notificationRoutes.js';
import messageRoutes from './api/routes/messageRoutes.js';
import sseRoutes, { broadcastNotification, broadcastMessage, broadcastGroupMessage } from './api/routes/sseRoutes.js';
import panelRoutes from './api/routes/panelRoutes.js';
import loadRoutes from './api/routes/loadRoutes.js';
import unloadRoutes from './api/routes/unloadRoutes.js';
import healthSheetsRoutes from './api/routes/healthSheetsRoutes.js';
import sheetsDataRoutes from './api/routes/sheetsDataRoutes.js';
import workerRoutes from './api/routes/workerRoutes.js';
import ssrpRoutes from './api/routes/ssrpRoutes.js';
import salaryRoutes from './api/routes/salaryRoutes.js';

// Export broadcast functions globally untuk digunakan di route lain
global.broadcastNotification = broadcastNotification;
global.broadcastMessage = broadcastMessage;
global.broadcastGroupMessage = broadcastGroupMessage;

dotenv.config({ path: '.env.local' });

const app = express();
const PORT = process.env.PORT || 3001;

// Determine the API base URL based on environment
const isProduction = process.env.NODE_ENV === 'production';
const hostname = process.env.HOSTNAME || 'localhost';
const protocol = isProduction ? 'https' : 'http';
const API_BASE_URL = process.env.API_BASE_URL || `${protocol}://${hostname}:${PORT}/api`;

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
// Health check (root and /api alias)
const healthHandler = async (req, res) => {
  try {
    const ok = await testConnection();
    res.json({ status: 'OK', message: 'Server is running', db: ok ? 'connected' : 'disconnected' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: 'Health check failed', db: 'disconnected', error: err?.message });
  }
};

app.get('/health', healthHandler);
app.get('/api/health', healthHandler);
app.use('/api/health/sheets', healthSheetsRoutes);

// API Routes
app.use('/api/users', userRoutes);
app.use('/api/farms', farmRoutes);
app.use('/api/businesses', businessRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/vacancies', vacancyRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/sync', syncRoutes);
app.use('/api/bank', bankRoutes);
app.use('/api/plant-sales', plantSalesRoutes);
app.use('/api/warehouse', warehouseRoutes);
app.use('/api/employee-details', employeeDetailsRoutes);
app.use('/api/cash-flow', cashFlowRoutes);
app.use('/api/resignations', resignationRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/sse', sseRoutes);
app.use('/api/panel', panelRoutes);
app.use('/api/load', loadRoutes);
app.use('/api/unload', unloadRoutes);
app.use('/api/sheets', sheetsDataRoutes);
app.use('/api/workers', workerRoutes);
app.use('/api/ssrp', ssrpRoutes);
app.use('/api/salary', salaryRoutes);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    error: 'Something went wrong!',
    message: err.message,
  });
});

// Serve static files in production
if (process.env.NODE_ENV === 'production') {
  // Serve static files from the dist folder
  app.use(express.static(path.join(process.cwd(), 'dist')));

  // Handle SPA routing by serving index.html for all non-API routes
  app.get('*', (req, res, next) => {
    // Only serve index.html if it's not an API route
    if (req.path.startsWith('/api/')) {
      next(); // Let the API routes handle this
    } else {
      res.sendFile(path.join(process.cwd(), 'dist', 'index.html'));
    }
  });
}

// Start server
async function startServer() {
  try {
    // Test database connection (non-blocking)
    const dbOk = await testConnection();
    if (!dbOk) {
      console.warn('⚠️  Database not connected. Server will start but DB operations may fail.');
    }
  } catch (error) {
    console.error('⚠️  Database connection error:', error.message);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    const baseUrl = process.env.NODE_ENV === 'production' ?
      `https://${process.env.HOSTNAME || 'localhost'}` :
      `http://localhost`;

    console.log(`🚀 Server running on ${baseUrl}:${PORT}`);
    console.log(`📊 API available at ${baseUrl}:${PORT}/api`);
    console.log(`💡 Health check: ${baseUrl}:${PORT}/health`);
    if (process.env.NODE_ENV === 'production') {
      console.log(`📁 Serving static files from dist directory`);
    }

    // Start background jobs for SSRP schedule + notifications
    startBackgroundJobs();
  });

  // Handle graceful shutdown
  process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    server.close(() => {
      console.log('Process terminated');
    });
  });

  process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down gracefully');
    server.close(() => {
      console.log('Process terminated');
    });
  });
}

const SSRP_DAY_KEYS = ['MON', 'WED', 'FRI', 'SUN'];

async function buildSsrpAssignmentsFromSheets() {
  try {
    const employeeData = await parseEmployeeSheet();
    const sheetEmployees = (employeeData?.employees || []);

    const active = sheetEmployees.filter((e) => e.name && !e.isVacant && e.name !== 'Vacant');
    const n = active.length;
    if (!n) return [];

    if (n === 1) {
      return [
        { employee_id: null, name: active[0].name, days: [...SSRP_DAY_KEYS] },
      ];
    }

    if (n === 2) {
      return [
        { employee_id: null, name: active[0].name, days: ['MON', 'WED'] },
        { employee_id: null, name: active[1].name, days: ['FRI', 'SUN'] },
      ];
    }

    const assignmentsMap = {};
    SSRP_DAY_KEYS.forEach((day, idx) => {
      const worker = active[idx % n];
      const key = worker.name;
      if (!assignmentsMap[key]) assignmentsMap[key] = { name: worker.name, days: [] };
      assignmentsMap[key].days.push(day);
    });

    return Object.values(assignmentsMap).map((row) => ({
      employee_id: null,
      name: row.name,
      days: row.days,
    }));
  } catch (error) {
    console.error('[SSRP Scheduler] Failed to build assignments from sheets:', error.message);
    return [];
  }
}

async function autoSyncSsrpScheduleForDefaultFarm() {
  try {
    const assignments = await buildSsrpAssignmentsFromSheets();
    if (!assignments.length) {
      return;
    }

    // Check current schedule from DB to avoid unnecessary writes
    const scheduleRes = await axios.get(`${API_BASE_URL}/ssrp/default-farm/schedule`, {
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
    const current = scheduleRes.data?.data?.schedule || [];

    const normalizeName = (name) => (name || '').trim().toLowerCase().replace(/\s+/g, '_').replace(/_+/g, '_');

    const sheetNames = new Set(assignments.map((a) => normalizeName(a.name)));
    const currentNames = new Set(current.map((r) => normalizeName(r.name)));

    const hasNew = Array.from(sheetNames).some((n) => !currentNames.has(n));
    const hasRemoved = Array.from(currentNames).some((n) => !sheetNames.has(n));

    if (!current.length || hasNew || hasRemoved) {
      await axios.post(`${API_BASE_URL}/ssrp/default-farm/schedule`, { assignments }, {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      console.log('[SSRP Scheduler] Auto-synced SSRP schedule from EMPLOYEE sheet.');
    }
  } catch (error) {
    console.error('[SSRP Scheduler] Failed to auto-sync SSRP schedule:', error.message);
  }
}

async function autoSendDailySsrpNotifications() {
  try {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();

    // Trigger at 00:01 server time every day
    if (hour === 0 && minute === 1) {
      await axios.post(`${API_BASE_URL}/ssrp/default-farm/notify-today`, {}, {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      console.log('[SSRP Scheduler] Auto-sent SSRP notifications for today.');
    }
  } catch (error) {
    console.error('[SSRP Scheduler] Failed to auto-send SSRP notifications:', error.message);
  }
}

function startBackgroundJobs() {
  // Every 10 minutes: ensure SSRP schedule matches EMPLOYEE sheet
  setInterval(() => {
    autoSyncSsrpScheduleForDefaultFarm();
  }, 10 * 60 * 1000);

  // Every minute: check if it's time to send daily SSRP notifications
  setInterval(() => {
    autoSendDailySsrpNotifications();
  }, 60 * 1000);
}

startServer();
