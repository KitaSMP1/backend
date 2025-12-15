import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get all applications
router.get('/', async (req, res) => {
  try {
    const applications = await query(
      `SELECT a.*, v.job, v.location 
       FROM applications a 
       LEFT JOIN vacancies v ON a.vacancy_id = v.id 
       ORDER BY a.applied_date DESC`
    );
    res.json({ success: true, data: applications });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get application by ID
router.get('/:id', async (req, res) => {
  try {
    const [application] = await query(
      `SELECT a.*, v.job, v.location 
       FROM applications a 
       LEFT JOIN vacancies v ON a.vacancy_id = v.id 
       WHERE a.id = ?`,
      [req.params.id]
    );
    if (!application) {
      return res.status(404).json({ success: false, error: 'Application not found' });
    }
    res.json({ success: true, data: application });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create application
router.post('/', async (req, res) => {
  try {
    const {
      vacancy_id,
      user_id,
      applicant_name,
      applicant_email,
      applicant_phone,
      applied_date,
      notes,
      farmer_skill_level,
      preferred_shift,
      motivation,
    } = req.body;
    
    const id = uuidv4();
    
    await query(
      `INSERT INTO applications (
         id,
         vacancy_id,
         user_id,
         applicant_name,
         applicant_email,
         applicant_phone,
         applied_date,
         notes,
         farmer_skill_level,
         preferred_shift,
         motivation
       ) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        vacancy_id || null,
        user_id || null,
        applicant_name || null,
        applicant_email || null,
        applicant_phone || null,
        applied_date || new Date(),
        notes || null,
        farmer_skill_level || null,
        preferred_shift || null,
        motivation || null,
      ]
    );
    
      // Create notification for applicant
    if (user_id) {
      const notifId = uuidv4();
      const vacancy = await query('SELECT job FROM vacancies WHERE id = ?', [vacancy_id]);
      const notif = {
        id: notifId,
        user_id,
        type: 'application_submitted',
        title: 'Application Submitted',
        message: `Your application for ${vacancy[0]?.job || 'position'} has been submitted successfully`,
        link: '/vacancy',
        is_read: false,
        created_at: new Date().toISOString()
      };
      
      await query(
        'INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)',
        [notif.id, notif.user_id, notif.type, notif.title, notif.message, notif.link]
      );

      // Broadcast notification via SSE
      if (global.broadcastNotification) {
        global.broadcastNotification(user_id, notif);
      }
    }

    // Create notification for all owners when a new application is submitted
    try {
      const owners = await query("SELECT id FROM users WHERE role = 'owner'");
      const vacancy = await query('SELECT job FROM vacancies WHERE id = ?', [vacancy_id]);
      const ownerMessage = `${applicant_name || 'Someone'} applied for ${vacancy[0]?.job || 'a vacancy'}`;

      for (const owner of owners) {
        const ownerNotifId = uuidv4();
        const ownerNotif = {
          id: ownerNotifId,
          user_id: owner.id,
          type: 'system',
          title: 'New Application Received',
          message: ownerMessage,
          link: '/owner',
          is_read: false,
          created_at: new Date().toISOString(),
        };

        await query(
          'INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)',
          [ownerNotif.id, ownerNotif.user_id, ownerNotif.type, ownerNotif.title, ownerNotif.message, ownerNotif.link]
        );

        if (global.broadcastNotification) {
          global.broadcastNotification(owner.id, ownerNotif);
        }
      }
    } catch (notifyErr) {
      console.error('Failed to notify owners about new application:', notifyErr);
    }
    
    const [newApplication] = await query('SELECT * FROM applications WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: newApplication });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update application (review)
router.put('/:id', async (req, res) => {
  try {
    const { status, reviewed_by, notes } = req.body;

    // Map frontend status labels to DB ENUM values
    // DB schema currently uses: 'Pending', 'Approved', 'Rejected'
    let dbStatus = status;
    if (status === 'Accepted') {
      dbStatus = 'Approved';
    } else if (status === 'Reviewing') {
      dbStatus = 'Pending';
    }

    await query(
      `UPDATE applications SET status = ?, reviewed_by = ?, reviewed_date = ?, notes = ? WHERE id = ?`,
      [dbStatus || null, reviewed_by || null, new Date(), notes || null, req.params.id]
    );
    
    // Create notification for applicant
    const application = await query('SELECT user_id FROM applications WHERE id = ?', [req.params.id]);
    if (application[0]?.user_id) {
      const notifId = uuidv4();
      const type = status === 'Accepted' ? 'application_accepted' : status === 'Rejected' ? 'application_rejected' : 'system';
      const title = status === 'Accepted' ? 'Application Accepted! 🎉' : status === 'Rejected' ? 'Application Update' : 'Application Status Changed';
      const message = status === 'Accepted' 
        ? 'Congratulations! Your application has been accepted.' 
        : status === 'Rejected' 
        ? 'Thank you for your application. Unfortunately, we have decided to move forward with other candidates.'
        : `Your application status has been updated to: ${status || dbStatus}`;
      
      const notif = {
        id: notifId,
        user_id: application[0].user_id,
        type,
        title,
        message,
        link: '/vacancy',
        is_read: false,
        created_at: new Date().toISOString()
      };

      await query(
        'INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)',
        [notif.id, notif.user_id, notif.type, notif.title, notif.message, notif.link]
      );

      // Broadcast notification via SSE
      if (global.broadcastNotification) {
        global.broadcastNotification(application[0].user_id, notif);
      }
    }
    
    const [updatedApplication] = await query('SELECT * FROM applications WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: updatedApplication });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete application
router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM applications WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Application deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
