import express from 'express';
import { query } from '../../config/database.js';

const router = express.Router();

// Store active SSE connections per user: userId -> Set<{res, heartbeat}>
const sseConnections = new Map();

// SSE endpoint untuk subscribe notifikasi user
router.get('/subscribe/:userId', async (req, res) => {
  const { userId } = req.params;

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Create heartbeat to keep connection alive
  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n'); // comment frame keeps stream alive
  }, 25000);

  // Register connection
  if (!sseConnections.has(userId)) {
    sseConnections.set(userId, new Set());
  }
  const set = sseConnections.get(userId);
  set.add({ res, heartbeat });
  console.log(`📡 User ${userId} connected to SSE (total ${set.size})`);

  // Send initial ping
  res.write('data: {"type":"connected"}\n\n');

  // Cleanup helper
  const cleanup = () => {
    clearInterval(heartbeat);
    const current = sseConnections.get(userId);
    if (current) {
      current.forEach((entry) => {
        if (entry.res === res) current.delete(entry);
      });
      if (current.size === 0) {
        sseConnections.delete(userId);
      }
    }
    console.log(`❌ User ${userId} disconnected from SSE (remaining ${sseConnections.get(userId)?.size || 0})`);
  };

  // Cleanup on close/error
  req.on('close', cleanup);
  req.on('error', cleanup);
});

// Broadcast notification ke user tertentu
export function broadcastNotification(userId, notification) {
  const connections = sseConnections.get(userId);
  if (connections && connections.size) {
    connections.forEach(({ res }) => {
      res.write(`data: ${JSON.stringify({ type: 'notification', data: notification })}\n\n`);
    });
  }
}

// Broadcast message ke user tertentu
export function broadcastMessage(userId, message) {
  const connections = sseConnections.get(userId);
  if (connections && connections.size) {
    connections.forEach(({ res }) => {
      res.write(`data: ${JSON.stringify({ type: 'message', data: message })}\n\n`);
    });
  }
}

// Broadcast group chat message to all connected users
export function broadcastGroupMessage(message) {
  if (!sseConnections.size) return;
  sseConnections.forEach((connections) => {
    connections.forEach(({ res }) => {
      res.write(`data: ${JSON.stringify({ type: 'group_message', data: message })}\n\n`);
    });
  });
}

// Get all notifications (untuk initial load)
router.get('/notifications/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const notifications = await query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      [userId]
    );
    res.json({ success: true, data: notifications });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Trigger new notification (untuk testing)
router.post('/trigger/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { title, message } = req.body;

    const notif = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'system',
      title,
      message,
      is_read: false,
      created_at: new Date().toISOString()
    };

    broadcastNotification(userId, notif);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
