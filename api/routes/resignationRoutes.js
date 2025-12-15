import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get all resignation requests
router.get('/', async (req, res) => {
  try {
    const requests = await query(
      `SELECT r.*, e.name as employee_name, u.username as reviewer_name
       FROM resignation_requests r
       LEFT JOIN employees e ON r.employee_id = e.id
       LEFT JOIN users u ON r.reviewed_by = u.id
       ORDER BY r.request_date DESC`
    );
    res.json({ success: true, data: requests });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get resignation by employee
router.get('/employee/:employeeId', async (req, res) => {
  try {
    const requests = await query(
      `SELECT r.*, e.name as employee_name, u.username as reviewer_name
       FROM resignation_requests r
       LEFT JOIN employees e ON r.employee_id = e.id
       LEFT JOIN users u ON r.reviewed_by = u.id
       WHERE r.employee_id = ?
       ORDER BY r.request_date DESC`,
      [req.params.employeeId]
    );
    res.json({ success: true, data: requests });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Submit resignation request
router.post('/', async (req, res) => {
  try {
    const { employee_id, reason, request_date } = req.body;
    const id = uuidv4();
    
    await query(
      'INSERT INTO resignation_requests (id, employee_id, reason, request_date) VALUES (?, ?, ?, ?)',
      [id, employee_id, reason, request_date || new Date()]
    );
    
    const [newRequest] = await query('SELECT * FROM resignation_requests WHERE id = ?', [id]);

    // Notify all owners that a new resignation request has been submitted
    try {
      const owners = await query("SELECT id FROM users WHERE role = 'owner'");
      const employee = await query('SELECT name FROM employees WHERE id = ?', [employee_id]);
      const employeeName = employee[0]?.name || 'A worker';
      const message = `${employeeName} submitted a resignation request`;

      for (const owner of owners) {
        const notifId = uuidv4();
        const notif = {
          id: notifId,
          user_id: owner.id,
          type: 'system',
          title: 'New Resignation Request',
          message,
          link: '/owner',
          is_read: false,
          created_at: new Date().toISOString(),
        };

        await query(
          'INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)',
          [notif.id, notif.user_id, notif.type, notif.title, notif.message, notif.link]
        );

        if (global.broadcastNotification) {
          global.broadcastNotification(owner.id, notif);
        }
      }
    } catch (notifyErr) {
      console.error('Failed to notify owners about resignation request:', notifyErr);
    }

    res.status(201).json({ success: true, data: newRequest });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Review resignation request
router.put('/:id/review', async (req, res) => {
  try {
    const { status, reviewed_by, notes } = req.body;
    
    await query(
      `UPDATE resignation_requests SET status = ?, reviewed_by = ?, reviewed_date = ?, notes = ? 
       WHERE id = ?`,
      [status, reviewed_by, new Date(), notes, req.params.id]
    );

    const [updated] = await query('SELECT * FROM resignation_requests WHERE id = ?', [req.params.id]);

    // When a resignation is approved, mark the employee as Retired
    // and, if possible, update the linked user role to 'retired'.
    if (status === 'Approved' && updated?.employee_id) {
      try {
        // Update employee status
        await query(
          `UPDATE employees SET status = 'Retired' WHERE id = ?`,
          [updated.employee_id]
        );

        // Update corresponding user's role based on matching username to employee name
        await query(
          `UPDATE users 
             SET role = 'retired' 
           WHERE username = (SELECT name FROM employees WHERE id = ? LIMIT 1)`,
          [updated.employee_id]
        );
      } catch (innerError) {
        console.error('Failed to update employee/user to retired:', innerError);
      }
    }

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
