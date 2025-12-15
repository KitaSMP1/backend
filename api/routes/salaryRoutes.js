import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../../config/database.js';

const router = express.Router();

// Helper to build title like "Salary (December - 2025)"
function buildSalaryTitle(date = new Date()) {
  const monthNames = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December',
  ];
  const monthName = monthNames[date.getMonth()];
  const year = date.getFullYear();
  return {
    title: `Salary (${monthName} - ${year})`,
    month: date.getMonth() + 1,
    year,
  };
}

// Get all salary releases (for logs)
router.get('/releases', async (req, res) => {
  try {
    const releases = await query(
      'SELECT * FROM salary_releases ORDER BY year DESC, month DESC, created_at DESC'
    );
    res.json({ success: true, data: releases });
  } catch (error) {
    console.error('Error fetching salary releases:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get single release with proofs
router.get('/releases/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const releases = await query('SELECT * FROM salary_releases WHERE id = ?', [id]);
    if (!releases.length) {
      return res.status(404).json({ success: false, error: 'Release not found' });
    }
    const proofs = await query(
      'SELECT * FROM salary_release_proofs WHERE salary_release_id = ? ORDER BY created_at ASC',
      [id]
    );
    res.json({ success: true, data: { release: releases[0], proofs } });
  } catch (error) {
    console.error('Error fetching salary release detail:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create new salary release (thread). Photos can be added later.
router.post('/releases', async (req, res) => {
  try {
    const { created_by } = req.body || {};
    const now = new Date();
    const { title, month, year } = buildSalaryTitle(now);
    const id = uuidv4();

    await query(
      'INSERT INTO salary_releases (id, title, month, year, status, created_by) VALUES (?, ?, ?, ?, ?, ?)',
      [id, title, month, year, 'open', created_by || null]
    );

    const release = await query('SELECT * FROM salary_releases WHERE id = ?', [id]);

    // Broadcast notification to all employees (role farmer)
    try {
      const employees = await query("SELECT id, username FROM users WHERE role = 'farmer'");
      const notifType = 'salary_release';
      const notifTitle = 'Salary Release';
      const notifMessage = `${title} sudah bisa diambil.`;
      const link = '/employee';

      for (const emp of employees) {
        const notifId = uuidv4();
        await query(
          'INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)',
          [notifId, emp.id, notifType, notifTitle, notifMessage, link]
        );

        const notifPayload = {
          id: notifId,
          user_id: emp.id,
          type: notifType,
          title: notifTitle,
          message: notifMessage,
          link,
          is_read: 0,
          created_at: new Date().toISOString(),
        };

        if (global.broadcastNotification) {
          global.broadcastNotification(emp.id, notifPayload);
        }
      }
    } catch (notifyErr) {
      console.error('Failed to broadcast salary release notifications:', notifyErr);
    }

    res.json({ success: true, data: release[0] });
  } catch (error) {
    console.error('Error creating salary release:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add proof photo to a release (can be called multiple times)
router.post('/releases/:id/proofs', async (req, res) => {
  try {
    const { id } = req.params;
    const { image_url, description } = req.body || {};

    if (!image_url) {
      return res.status(400).json({ success: false, error: 'image_url is required' });
    }

    const proofId = uuidv4();
    await query(
      'INSERT INTO salary_release_proofs (id, salary_release_id, image_url, description) VALUES (?, ?, ?, ?)',
      [proofId, id, image_url, description || null]
    );

    const proof = await query('SELECT * FROM salary_release_proofs WHERE id = ?', [proofId]);
    res.json({ success: true, data: proof[0] });
  } catch (error) {
    console.error('Error adding salary release proof:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete a single proof photo from a release
router.delete('/releases/:id/proofs/:proofId', async (req, res) => {
  try {
    const { id, proofId } = req.params;
    // Ensure the proof belongs to the given release id
    const result = await query(
      'DELETE FROM salary_release_proofs WHERE id = ? AND salary_release_id = ?',
      [proofId, id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ success: false, error: 'Proof not found' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting salary release proof:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Toggle / update thread status (open/closed)
router.patch('/releases/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!status || !['open', 'closed'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid status' });
    }

    await query('UPDATE salary_releases SET status = ? WHERE id = ?', [status, id]);
    const releases = await query('SELECT * FROM salary_releases WHERE id = ?', [id]);
    if (!releases.length) {
      return res.status(404).json({ success: false, error: 'Release not found' });
    }

    res.json({ success: true, data: releases[0] });
  } catch (error) {
    console.error('Error updating salary release status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete an entire salary release thread (history) and its proofs
router.delete('/releases/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // With ON DELETE CASCADE for proofs, deleting the release is enough
    const result = await query('DELETE FROM salary_releases WHERE id = ?', [id]);

    if (!result.affectedRows) {
      return res.status(404).json({ success: false, error: 'Release not found' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting salary release:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
