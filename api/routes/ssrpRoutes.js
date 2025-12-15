import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

const SSRP_DAYS = ['MON', 'WED', 'FRI', 'SUN'];

// GET /api/ssrp/:farmId/schedule - get current manual schedule summary for a farm
router.get('/:farmId/schedule', async (req, res) => {
  try {
    const { farmId } = req.params;

    const employees = await query(
      'SELECT * FROM employees WHERE farm_id = ? AND status = "Active" ORDER BY join_date ASC',
      [farmId]
    );

    const rows = await query(
      `SELECT s.employee_id, e.name, s.day_of_week
       FROM ssrp_schedule s
       JOIN employees e ON s.employee_id = e.id
       WHERE e.farm_id = ?
       ORDER BY e.join_date ASC, FIELD(s.day_of_week, 'MON','WED','FRI','SUN')`,
      [farmId]
    );

    const byEmployee = {};
    rows.forEach((row) => {
      if (!byEmployee[row.employee_id]) {
        byEmployee[row.employee_id] = {
          employee_id: row.employee_id,
          name: row.name,
          days: [],
        };
      }
      byEmployee[row.employee_id].days.push(row.day_of_week);
    });

    return res.json({
      success: true,
      data: {
        employees,
        schedule: Object.values(byEmployee),
      },
    });
  } catch (error) {
    console.error('Error fetching SSRP schedule summary:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/ssrp/:farmId/overview - per-employee SSRP status for current week
router.get('/:farmId/overview', async (req, res) => {
  try {
    const { farmId } = req.params;
    const weekStart = getCurrentWeekMonday();

    const employees = await query(
      'SELECT id AS employee_id, name FROM employees WHERE farm_id = ? AND status = "Active" ORDER BY join_date ASC',
      [farmId]
    );

    const scheduleCounts = await query(
      `SELECT s.employee_id, COUNT(*) AS assigned_count
       FROM ssrp_schedule s
       JOIN employees e ON s.employee_id = e.id
       WHERE e.farm_id = ?
       GROUP BY s.employee_id`,
      [farmId]
    );

    const logCounts = await query(
      `SELECT l.employee_id, COUNT(*) AS logged_count
       FROM ssrp_logs l
       JOIN employees e ON l.employee_id = e.id
       WHERE e.farm_id = ? AND l.week_start = ?
       GROUP BY l.employee_id`,
      [farmId, weekStart]
    );

    const scheduleMap = {};
    scheduleCounts.forEach((row) => {
      scheduleMap[row.employee_id] = Number(row.assigned_count) || 0;
    });

    const logMap = {};
    logCounts.forEach((row) => {
      logMap[row.employee_id] = Number(row.logged_count) || 0;
    });

    const overview = employees.map((e) => {
      const assigned = scheduleMap[e.employee_id] || 0;
      const logged = logMap[e.employee_id] || 0;
      let status = 'Missing';
      if (assigned === 0 && logged === 0) {
        status = 'Not Assigned';
      } else if (logged === 0) {
        status = 'Missing';
      } else if (logged < assigned) {
        status = 'Progress';
      } else if (logged >= assigned) {
        status = 'Done';
      }
      return {
        employee_id: e.employee_id,
        name: e.name,
        assigned,
        logged,
        status,
      };
    });

    return res.json({
      success: true,
      data: {
        week_start: weekStart,
        overview,
      },
    });
  } catch (error) {
    console.error('Error fetching SSRP weekly overview:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/ssrp/:farmId/archive - historical SSRP overview grouped by week
router.get('/:farmId/archive', async (req, res) => {
  try {
    const { farmId } = req.params;
    const limitWeeks = Number(req.query.limit_weeks || 12);
    const currentWeekStart = getCurrentWeekMonday();

    const rows = await query(
      `SELECT l.employee_id, e.name, l.week_start, COUNT(*) AS logged_count
       FROM ssrp_logs l
       JOIN employees e ON l.employee_id = e.id
       WHERE e.farm_id = ? AND l.week_start < ?
       GROUP BY l.employee_id, e.name, l.week_start
       ORDER BY l.week_start DESC, e.name ASC
       LIMIT 500`,
      [farmId, currentWeekStart]
    );

    // Also need assigned count per employee (assumed stable over time)
    const scheduleCounts = await query(
      `SELECT s.employee_id, COUNT(*) AS assigned_count
       FROM ssrp_schedule s
       JOIN employees e ON s.employee_id = e.id
       WHERE e.farm_id = ?
       GROUP BY s.employee_id`,
      [farmId]
    );

    const scheduleMap = {};
    scheduleCounts.forEach((row) => {
      scheduleMap[row.employee_id] = Number(row.assigned_count) || 0;
    });

    // Group by week_start
    const byWeek = {};
    rows.forEach((row) => {
      const week = row.week_start.toISOString().slice(0, 10);
      if (!byWeek[week]) {
        byWeek[week] = [];
      }
      const assigned = scheduleMap[row.employee_id] || 0;
      let status = 'Missing';
      const logged = Number(row.logged_count) || 0;
      if (assigned === 0 && logged === 0) {
        status = 'Not Assigned';
      } else if (logged === 0) {
        status = 'Missing';
      } else if (logged < assigned) {
        status = 'Progress';
      } else if (logged >= assigned) {
        status = 'Done';
      }
      byWeek[week].push({
        employee_id: row.employee_id,
        name: row.name,
        assigned,
        logged,
        status,
      });
    });

    const weeks = Object.keys(byWeek)
      .sort((a, b) => (a < b ? 1 : -1))
      .slice(0, limitWeeks)
      .map((week) => ({ week_start: week, employees: byWeek[week] }));

    return res.json({ success: true, data: { weeks } });
  } catch (error) {
    console.error('Error fetching SSRP archive:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/ssrp/:farmId/logs/active - raw SSRP logs (links) for current week
router.get('/:farmId/logs/active', async (req, res) => {
  try {
    const { farmId } = req.params;
    const weekStart = getCurrentWeekMonday();

    const rows = await query(
      `SELECT l.employee_id, e.name, l.week_start, l.day_of_week, l.ssrp_link
       FROM ssrp_logs l
       JOIN employees e ON l.employee_id = e.id
       WHERE e.farm_id = ? AND l.week_start = ?
       ORDER BY e.name ASC, FIELD(l.day_of_week, 'MON','WED','FRI','SUN')`,
      [farmId, weekStart]
    );

    return res.json({ success: true, data: { week_start: weekStart, logs: rows } });
  } catch (error) {
    console.error('Error fetching active SSRP logs:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/ssrp/:farmId/logs/archive - raw SSRP logs (links) for previous weeks
router.get('/:farmId/logs/archive', async (req, res) => {
  try {
    const { farmId } = req.params;
    const currentWeekStart = getCurrentWeekMonday();

    const rows = await query(
      `SELECT l.employee_id, e.name, l.week_start, l.day_of_week, l.ssrp_link
       FROM ssrp_logs l
       JOIN employees e ON l.employee_id = e.id
       WHERE e.farm_id = ? AND l.week_start < ?
       ORDER BY l.week_start DESC, e.name ASC, FIELD(l.day_of_week, 'MON','WED','FRI','SUN')`,
      [farmId, currentWeekStart]
    );

    const byWeek = {};
    rows.forEach((row) => {
      const week = row.week_start.toISOString().slice(0, 10);
      if (!byWeek[week]) {
        byWeek[week] = [];
      }
      byWeek[week].push({
        employee_id: row.employee_id,
        name: row.name,
        day_of_week: row.day_of_week,
        ssrp_link: row.ssrp_link,
      });
    });

    const weeks = Object.keys(byWeek)
      .sort((a, b) => (a < b ? 1 : -1))
      .map((week) => ({ week_start: week, logs: byWeek[week] }));

    return res.json({ success: true, data: { weeks } });
  } catch (error) {
    console.error('Error fetching SSRP logs archive:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/ssrp/:farmId/schedule - set manual SSRP schedule for a farm
// Body: { assignments: [{ employee_id, name?, days: ['MON','WED',...] }] }
router.post('/:farmId/schedule', async (req, res) => {
  try {
    const { farmId } = req.params;
    const { assignments } = req.body || {};

    if (!Array.isArray(assignments)) {
      return res.status(400).json({ success: false, error: 'assignments must be an array' });
    }

    // Ensure the farm exists so employee.farm_id foreign key is valid.
    const existingFarms = await query('SELECT id FROM farms WHERE id = ?', [farmId]);
    if (!existingFarms || existingFarms.length === 0) {
      await query(
        'INSERT INTO farms (id, farm_name) VALUES (?, ?)',
        [farmId, farmId]
      );
    }

    // Preload existing employees for this farm so we can map
    // sheet-based workers (by name) to real DB employees.
    const existingEmployees = await query(
      'SELECT id, name FROM employees WHERE farm_id = ?',
      [farmId]
    );

    const employeeById = {};
    const employeeByName = {};
    existingEmployees.forEach((e) => {
      employeeById[e.id] = e;
      const key = (e.name || '').trim().toLowerCase();
      if (key) {
        employeeByName[key] = e;
      }
    });

    // Resolve each assignment to a valid employees.id (creating if needed)
    const flat = [];
    for (const a of assignments) {
      if (!a || !Array.isArray(a.days) || !a.days.length) continue;

      const rawName = a.name || '';
      const nameKey = rawName.trim().toLowerCase();
      let dbEmployeeId = null;

      // 1) If client sent a real employees.id that already exists for this farm, reuse it
      if (a.employee_id && employeeById[a.employee_id]) {
        dbEmployeeId = a.employee_id;
      }

      // 2) Otherwise, try to match by name within this farm
      if (!dbEmployeeId && nameKey && employeeByName[nameKey]) {
        dbEmployeeId = employeeByName[nameKey].id;
      }

      // 3) If still not found but we have a name, create a minimal Active employee row
      if (!dbEmployeeId && nameKey) {
        const newId = uuidv4();
        await query(
          'INSERT INTO employees (id, farm_id, name, status) VALUES (?, ?, ?, "Active")',
          [newId, farmId, rawName]
        );
        const newEmp = { id: newId, name: rawName };
        employeeById[newId] = newEmp;
        employeeByName[nameKey] = newEmp;
        dbEmployeeId = newId;
      }

      // If we still don't have a valid employee, skip this assignment safely
      if (!dbEmployeeId) continue;

      a.days.forEach((day) => {
        flat.push({ employee_id: dbEmployeeId, day_of_week: day });
      });
    }

    if (!flat.length) {
      return res.status(400).json({ success: false, error: 'No valid SSRP assignments to save' });
    }

    // Validate days and uniqueness per day (max 1 worker per SSRP day in the farm)
    const perDay = {};
    for (const item of flat) {
      if (!SSRP_DAYS.includes(item.day_of_week)) {
        return res.status(400).json({ success: false, error: `Invalid day_of_week: ${item.day_of_week}` });
      }
      const key = item.day_of_week;
      if (!perDay[key]) perDay[key] = [];
      perDay[key].push(item.employee_id);
    }

    for (const day of Object.keys(perDay)) {
      if (perDay[day].length > 1) {
        return res.status(400).json({ success: false, error: `Day ${day} can only be assigned to one worker` });
      }
    }

    // Clear existing schedule for this farm
    await query(
      `DELETE s FROM ssrp_schedule s
       JOIN employees e ON s.employee_id = e.id
       WHERE e.farm_id = ?`,
      [farmId]
    );

    // Insert new schedule
    for (const item of flat) {
      const id = uuidv4();
      await query(
        'INSERT INTO ssrp_schedule (id, employee_id, day_of_week) VALUES (?, ?, ?)',
        [id, item.employee_id, item.day_of_week]
      );
    }

    // Return the new schedule summary
    const employees = await query(
      'SELECT * FROM employees WHERE farm_id = ? AND status = "Active" ORDER BY join_date ASC',
      [farmId]
    );
    const rows = await query(
      `SELECT s.employee_id, e.name, s.day_of_week
       FROM ssrp_schedule s
       JOIN employees e ON s.employee_id = e.id
       WHERE e.farm_id = ?
       ORDER BY e.join_date ASC, FIELD(s.day_of_week, 'MON','WED','FRI','SUN')`,
      [farmId]
    );

    const byEmployee = {};
    rows.forEach((row) => {
      if (!byEmployee[row.employee_id]) {
        byEmployee[row.employee_id] = {
          employee_id: row.employee_id,
          name: row.name,
          days: [],
        };
      }
      byEmployee[row.employee_id].days.push(row.day_of_week);
    });

    return res.json({
      success: true,
      data: {
        employees,
        schedule: Object.values(byEmployee),
      },
    });
  } catch (error) {
    console.error('Error saving SSRP schedule:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Helper: get Monday of current week
function getCurrentWeekMonday() {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const diff = now.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is Sunday
  const monday = new Date(now.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  const year = monday.getFullYear();
  const month = String(monday.getMonth() + 1).padStart(2, '0');
  const date = String(monday.getDate()).padStart(2, '0');
  return `${year}-${month}-${date}`;
}

// Helper: get Monday of last week (used for weekly SSRP infraction evaluation)
function getLastWeekMonday() {
  const now = new Date();
  // Move one week back
  now.setDate(now.getDate() - 7);
  const day = now.getDay(); // 0=Sun..6=Sat
  const diff = now.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(now.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  const year = monday.getFullYear();
  const month = String(monday.getMonth() + 1).padStart(2, '0');
  const date = String(monday.getDate()).padStart(2, '0');
  return `${year}-${month}-${date}`;
}

// GET /api/ssrp/:employeeId/logs - get current week logs + assigned days
router.get('/employee/:employeeId/logs', async (req, res) => {
  try {
    const { employeeId } = req.params;
    const weekStart = getCurrentWeekMonday();
    const assignedRows = await query(
      'SELECT day_of_week FROM ssrp_schedule WHERE employee_id = ? ORDER BY FIELD(day_of_week, "MON","WED","FRI","SUN")',
      [employeeId]
    );
    const assignedDays = assignedRows.map((r) => r.day_of_week);

    const logs = await query(
      'SELECT day_of_week, ssrp_link FROM ssrp_logs WHERE employee_id = ? AND week_start = ?',
      [employeeId, weekStart]
    );

    const [detail] = await query(
      'SELECT ssrp_notify FROM employee_details WHERE employee_id = ? LIMIT 1',
      [employeeId]
    );
    const notify = detail && typeof detail.ssrp_notify !== 'undefined' ? detail.ssrp_notify !== 0 : true;

    return res.json({
      success: true,
      data: {
        week_start: weekStart,
        assigned_days: assignedDays,
        logs,
        notify,
      },
    });
  } catch (error) {
    console.error('Error fetching SSRP logs:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/ssrp/:employeeId/logs - submit or update SSRP link for a day
router.post('/employee/:employeeId/logs', async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { day_of_week, ssrp_link } = req.body;

    if (!SSRP_DAYS.includes(day_of_week)) {
      return res.status(400).json({ success: false, error: 'Invalid day_of_week' });
    }
    if (!ssrp_link || typeof ssrp_link !== 'string') {
      return res.status(400).json({ success: false, error: 'ssrp_link is required' });
    }
    // Pastikan hari tersebut memang jatah worker ini di tabel manual ssrp_schedule
    const [assigned] = await query(
      'SELECT 1 FROM ssrp_schedule WHERE employee_id = ? AND day_of_week = ? LIMIT 1',
      [employeeId, day_of_week]
    );

    if (!assigned) {
      return res.status(400).json({ success: false, error: 'Day is not assigned to this employee' });
    }

    const weekStart = getCurrentWeekMonday();
    const id = uuidv4();

    await query(
      `INSERT INTO ssrp_logs (id, employee_id, week_start, day_of_week, ssrp_link)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE ssrp_link = VALUES(ssrp_link)`,
      [id, employeeId, weekStart, day_of_week, ssrp_link]
    );

    // Recalculate ssrp_completed in employee_details for this employee
    const [assignedCountRow] = await query(
      'SELECT COUNT(*) AS cnt FROM ssrp_schedule WHERE employee_id = ?',
      [employeeId]
    );
    const [loggedCountRow] = await query(
      'SELECT COUNT(*) AS cnt FROM ssrp_logs WHERE employee_id = ? AND week_start = ?',
      [employeeId, weekStart]
    );
  const assignedCount = assignedCountRow?.cnt || 0;
  const loggedCount = loggedCountRow?.cnt || 0;
    const completed = assignedCount > 0 && loggedCount >= assignedCount;

    await query(
      'UPDATE employee_details SET ssrp_completed = ? WHERE employee_id = ?',
      [completed ? 1 : 0, employeeId]
    );

    return res.json({ success: true, data: { week_start: weekStart, day_of_week, ssrp_link, completed } });
  } catch (error) {
    console.error('Error submitting SSRP log:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/ssrp/employee/:employeeId/notify-toggle - enable/disable SSRP reminders for this employee
router.post('/employee/:employeeId/notify-toggle', async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { enabled } = req.body || {};
    const value = enabled ? 1 : 0;

    const existing = await query(
      'SELECT id FROM employee_details WHERE employee_id = ? LIMIT 1',
      [employeeId]
    );

    if (existing && existing.length > 0) {
      await query(
        'UPDATE employee_details SET ssrp_notify = ? WHERE employee_id = ?',
        [value, employeeId]
      );
    } else {
      await query(
        'INSERT INTO employee_details (id, employee_id, ssrp_notify) VALUES (?, ?, ?)',
        [uuidv4(), employeeId, value]
      );
    }

    return res.json({ success: true, data: { employee_id: employeeId, notify: !!value } });
  } catch (error) {
    console.error('Error toggling SSRP notify preference:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/ssrp/:farmId/weekly-reset - reset weekly SSRP status and apply infraction rules
// Rules:
// - For each worker with assigned SSRP days in the farm
//   - Look at last week's logs (based on Monday week_start)
//   - If assigned_days > 0 and logged_days === 0 => infraction_point += 1
//   - If worker submits at least once (partial or full), no additional infraction
// - After evaluation, reset ssrp_completed = FALSE for all workers in the farm
router.post('/:farmId/weekly-reset', async (req, res) => {
  try {
    const { farmId } = req.params;
    const lastWeekStart = getLastWeekMonday();
    // Ambil semua pekerja di farm ini yang punya jadwal SSRP manual
    const employeesWithSsrp = await query(
      `SELECT DISTINCT e.id AS employee_id
       FROM employees e
       JOIN ssrp_schedule s ON s.employee_id = e.id
       WHERE e.farm_id = ?`,
      [farmId]
    );

    let infractionsUpdated = 0;

    for (const emp of employeesWithSsrp) {
      const employeeId = emp.employee_id;

      const [assignedRow] = await query(
        'SELECT COUNT(*) AS cnt FROM ssrp_schedule WHERE employee_id = ?',
        [employeeId]
      );
      const assignedCount = assignedRow?.cnt || 0;
      if (!assignedCount) continue;

      const [loggedRow] = await query(
        'SELECT COUNT(*) AS cnt FROM ssrp_logs WHERE employee_id = ? AND week_start = ?',
        [employeeId, lastWeekStart]
      );
      const loggedCount = loggedRow?.cnt || 0;

      // Apply infraction rule: only if worker made 0 submissions for their assigned week
      if (assignedCount > 0 && loggedCount === 0) {
        await query(
          'UPDATE employee_details SET infraction_point = infraction_point + 1 WHERE employee_id = ?',
          [employeeId]
        );
        infractionsUpdated += 1;
      }
    }

    // Reset SSRP completion status for all employees in this farm
    await query(
      `UPDATE employee_details ed
       JOIN employees e ON ed.employee_id = e.id
       SET ed.ssrp_completed = FALSE
       WHERE e.farm_id = ?`,
      [farmId]
    );

    return res.json({
      success: true,
      data: {
        last_week_start: lastWeekStart,
        infractions_updated: infractionsUpdated,
      },
    });
  } catch (error) {
    console.error('Error running weekly SSRP reset:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/ssrp/:farmId/notify-today - send SSRP schedule notification for today to assigned employees
router.post('/:farmId/notify-today', async (req, res) => {
  try {
    const { farmId } = req.params;
    const now = new Date();
    const day = now.getDay(); // 0=Sun..6=Sat
    let todayCode = null;
    if (day === 1) todayCode = 'MON';
    else if (day === 3) todayCode = 'WED';
    else if (day === 5) todayCode = 'FRI';
    else if (day === 0) todayCode = 'SUN';

    if (!todayCode) {
      return res.json({ success: true, data: { message: 'Today is not an SSRP day' } });
    }

    const rows = await query(
      `SELECT s.employee_id, e.name, u.id AS user_id, COALESCE(ed.ssrp_notify, 1) AS ssrp_notify
       FROM ssrp_schedule s
       JOIN employees e ON s.employee_id = e.id
       JOIN users u ON u.username = e.name
       LEFT JOIN employee_details ed ON ed.employee_id = e.id
       WHERE e.farm_id = ? AND s.day_of_week = ?`,
      [farmId, todayCode]
    );

    let notified = 0;
    for (const row of rows) {
      if (row.ssrp_notify === 0) {
        continue;
      }
      const title = 'Jadwal SSRP Hari Ini';
      const message = `Hari ini adalah jadwal SSRP kamu (${row.name}) untuk hari ${todayCode}. Jangan lupa upload link SSRP-mu ya.`;
      await query(
        'INSERT INTO notifications (id, user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?)',
        [uuidv4(), row.user_id, 'ssrp', title, message, null]
      );

      if (global.broadcastNotification) {
        global.broadcastNotification(row.user_id, {
          type: 'ssrp',
          title,
          message,
        });
      }
      notified += 1;
    }

    return res.json({ success: true, data: { day: todayCode, notified } });
  } catch (error) {
    console.error('Error sending SSRP notifications for today:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
