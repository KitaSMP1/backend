import express from 'express';
import { query } from '../../config/database.js';

const router = express.Router();

router.get('/dashboard', async (_req, res) => {
  try {
    const [usersCount] = await query('SELECT COUNT(*) as total FROM users');
    // Business registrations come from business_cards table
    const [businessCount] = await query('SELECT COUNT(*) as total FROM business_cards');
    const [vacanciesHiring] = await query("SELECT COUNT(*) as total FROM vacancies WHERE status = 'Hiring'");
    const [applicationsCount] = await query('SELECT COUNT(*) as total FROM applications');
    const [applicationsPending] = await query("SELECT COUNT(*) as total FROM applications WHERE status = 'Pending'");
    const [applicationsRejected] = await query("SELECT COUNT(*) as total FROM applications WHERE status = 'Rejected'");
    // Active members = users currently marked online
    const [activeUsersOnline] = await query('SELECT COUNT(*) as total FROM users WHERE online = 1');
    const [retiredEmployees] = await query("SELECT COUNT(*) as total FROM employees WHERE status = 'Retired'");

    const applicantsHistory = await query(
      `SELECT 
         a.id,
         a.vacancy_id,
         a.applicant_name,
         a.applicant_email,
         a.applicant_phone,
         a.status,
         a.applied_date,
         a.farmer_skill_level,
         a.preferred_shift,
         a.motivation,
         a.notes,
         v.job,
         v.location,
         u.username as reviewer_name
       FROM applications a
       LEFT JOIN vacancies v ON a.vacancy_id = v.id
       LEFT JOIN users u ON a.reviewed_by = u.id
       ORDER BY a.applied_date DESC
       LIMIT 50`
    );

    res.json({
      success: true,
      data: {
        stats: {
          totalUsers: usersCount?.total || 0,
          businessRegistered: businessCount?.total || 0,
          activeVacancies: vacanciesHiring?.total || 0,
          applicants: applicationsCount?.total || 0,
          incoming: applicationsPending?.total || 0,
          rejected: applicationsRejected?.total || 0,
          activeMembers: activeUsersOnline?.total || 0,
          retired: retiredEmployees?.total || 0,
        },
        applicantsHistory,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
