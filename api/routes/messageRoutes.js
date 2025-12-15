import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get conversation between two users
router.get('/conversation/:userId1/:userId2', async (req, res) => {
  try {
    const { userId1, userId2 } = req.params;
    const messages = await query(
      `SELECT m.*, 
        s.username as sender_username, 
        r.username as receiver_username
       FROM messages m
       JOIN users s ON m.sender_id = s.id
       JOIN users r ON m.receiver_id = r.id
       WHERE (m.sender_id = ? AND m.receiver_id = ?) 
          OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.created_at ASC`,
      [userId1, userId2, userId2, userId1]
    );
    res.json({ success: true, data: messages });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get global group chat history (supports multiple rooms)
router.get('/group', async (req, res) => {
  try {
    const room = req.query.room || 'public';
    const messages = await query(
      `SELECT gm.*, u.username as sender_username
       FROM group_messages gm
       JOIN users u ON gm.sender_id = u.id
       WHERE gm.room = ?
       ORDER BY gm.created_at ASC
       LIMIT 200`,
      [room]
    );
    res.json({ success: true, data: messages });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get all conversations for a user (list of people they've chatted with)
router.get('/conversations/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const conversations = await query(
      `SELECT DISTINCT
        CASE 
          WHEN m.sender_id = ? THEN m.receiver_id
          ELSE m.sender_id
        END as contact_id,
        u.username as contact_username,
        u.online as contact_online,
        (SELECT message FROM messages 
         WHERE (sender_id = ? AND receiver_id = contact_id) 
            OR (sender_id = contact_id AND receiver_id = ?)
         ORDER BY created_at DESC LIMIT 1) as last_message,
        (SELECT created_at FROM messages 
         WHERE (sender_id = ? AND receiver_id = contact_id) 
            OR (sender_id = contact_id AND receiver_id = ?)
         ORDER BY created_at DESC LIMIT 1) as last_message_time,
        (SELECT COUNT(*) FROM messages 
         WHERE receiver_id = ? AND sender_id = contact_id AND is_read = FALSE) as unread_count
       FROM messages m
       JOIN users u ON (
         CASE 
           WHEN m.sender_id = ? THEN m.receiver_id
           ELSE m.sender_id
         END = u.id
       )
       WHERE m.sender_id = ? OR m.receiver_id = ?
       ORDER BY last_message_time DESC`,
      [userId, userId, userId, userId, userId, userId, userId, userId, userId]
    );
    res.json({ success: true, data: conversations });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get unread message count
router.get('/user/:userId/unread', async (req, res) => {
  try {
    const { userId } = req.params;
    const result = await query(
      'SELECT COUNT(*) as count FROM messages WHERE receiver_id = ? AND is_read = FALSE',
      [userId]
    );
    res.json({ success: true, data: { count: result[0].count } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Send message
router.post('/', async (req, res) => {
  try {
    const { sender_id, receiver_id, message } = req.body;
    const id = uuidv4();
    
    await query(
      'INSERT INTO messages (id, sender_id, receiver_id, message) VALUES (?, ?, ?, ?)',
      [id, sender_id, receiver_id, message]
    );
    
    const newMessage = await query(
      `SELECT m.*, 
        s.username as sender_username, 
        r.username as receiver_username
       FROM messages m
       JOIN users s ON m.sender_id = s.id
       JOIN users r ON m.receiver_id = r.id
       WHERE m.id = ?`,
      [id]
    );
    
    // Create notification for receiver
    const notifId = uuidv4();
    const sender = await query('SELECT username FROM users WHERE id = ?', [sender_id]);
    const notif = {
      id: notifId,
      user_id: receiver_id,
      type: 'new_message',
      title: 'New Message',
      message: `${sender[0].username} sent you a message`,
      link: '/folks',
      is_read: false,
      created_at: new Date().toISOString()
    };

    await query(
      'INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)',
      [notif.id, notif.user_id, notif.type, notif.title, notif.message, notif.link]
    );

    // Broadcast message via SSE
    if (global.broadcastMessage) {
      global.broadcastMessage(receiver_id, newMessage[0]);
    }

    // Broadcast notification via SSE
    if (global.broadcastNotification) {
      global.broadcastNotification(receiver_id, notif);
    }
    
    res.json({ success: true, data: newMessage[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Send message to global group chat (room-based)
router.post('/group', async (req, res) => {
  try {
    const { sender_id, message, room } = req.body;
    if (!sender_id || !message || !message.trim()) {
      return res.status(400).json({ success: false, error: 'sender_id and message are required' });
    }

    const id = uuidv4();
    const resolvedRoom = room && String(room).trim() ? String(room).trim() : 'public';

    await query(
      'INSERT INTO group_messages (id, sender_id, message, room) VALUES (?, ?, ?, ?)',
      [id, sender_id, message.trim(), resolvedRoom]
    );

    const newMessage = await query(
      `SELECT gm.*, u.username as sender_username
       FROM group_messages gm
       JOIN users u ON gm.sender_id = u.id
       WHERE gm.id = ?`,
      [id]
    );

    // Broadcast group message via SSE to all connected users
    if (global.broadcastGroupMessage) {
      global.broadcastGroupMessage(newMessage[0]);
    }

    res.json({ success: true, data: newMessage[0] });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete group message (optional - used for sender-side delete)
router.delete('/group/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await query('DELETE FROM group_messages WHERE id = ?', [id]);
    res.json({ success: true, message: 'Group message deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Clear all messages in a specific group room (e.g., public / worker)
router.delete('/group/room/:room', async (req, res) => {
  try {
    const { room } = req.params;
    const resolvedRoom = room && String(room).trim() ? String(room).trim() : 'public';
    await query('DELETE FROM group_messages WHERE room = ?', [resolvedRoom]);
    res.json({ success: true, message: 'Group room cleared' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mark messages as read
router.patch('/conversation/:senderId/:receiverId/read', async (req, res) => {
  try {
    const { senderId, receiverId } = req.params;
    await query(
      'UPDATE messages SET is_read = TRUE WHERE sender_id = ? AND receiver_id = ?',
      [senderId, receiverId]
    );
    res.json({ success: true, message: 'Messages marked as read' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete message
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await query('DELETE FROM messages WHERE id = ?', [id]);
    res.json({ success: true, message: 'Message deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
