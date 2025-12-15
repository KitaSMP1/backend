import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get employee details
router.get('/:employeeId', async (req, res) => {
  try {
    const [details] = await query(
      'SELECT * FROM employee_details WHERE employee_id = ?',
      [req.params.employeeId]
    );
    
    if (!details) {
      const id = uuidv4();
      await query(
        'INSERT INTO employee_details (id, employee_id) VALUES (?, ?)',
        [id, req.params.employeeId]
      );
      const [newDetails] = await query('SELECT * FROM employee_details WHERE id = ?', [id]);
      return res.json({ success: true, data: newDetails });
    }
    
    res.json({ success: true, data: details });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update employee details
router.put('/:employeeId', async (req, res) => {
  try {
    const { shift, seeds, infraction_point, ssrp_completed, total_plants, salary } = req.body;
    
    await query(
      `UPDATE employee_details SET shift = ?, seeds = ?, infraction_point = ?, 
       ssrp_completed = ?, total_plants = ?, salary = ? WHERE employee_id = ?`,
      [shift, seeds, infraction_point, ssrp_completed, total_plants, salary, req.params.employeeId]
    );
    
    const [updated] = await query('SELECT * FROM employee_details WHERE employee_id = ?', [req.params.employeeId]);
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Reset SSRP for all employees
router.post('/reset-ssrp/:farmId', async (req, res) => {
  try {
    await query(
      `UPDATE employee_details ed
       JOIN employees e ON ed.employee_id = e.id
       SET ed.ssrp_completed = FALSE
       WHERE e.farm_id = ?`,
      [req.params.farmId]
    );
    
    res.json({ success: true, message: 'SSRP reset for all employees' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get plant records for employee
router.get('/:employeeId/plant-records', async (req, res) => {
  try {
    const records = await query(
      'SELECT * FROM plant_records WHERE employee_id = ? ORDER BY record_date DESC',
      [req.params.employeeId]
    );
    res.json({ success: true, data: records });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add or update plant record
router.post('/:employeeId/plant-records', async (req, res) => {
  try {
    const { record_date, seeds_planted, notes } = req.body;
    const id = uuidv4();
    
    // Try insert, if exists update
    await query(
      `INSERT INTO plant_records (id, employee_id, record_date, seeds_planted, notes) 
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE seeds_planted = ?, notes = ?`,
      [id, req.params.employeeId, record_date, seeds_planted, notes, seeds_planted, notes]
    );
    
    const [record] = await query(
      'SELECT * FROM plant_records WHERE employee_id = ? AND record_date = ?',
      [req.params.employeeId, record_date]
    );
    
    res.json({ success: true, data: record });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get plant records summary
router.get('/:employeeId/plant-records/summary', async (req, res) => {
  try {
    const [summary] = await query(
      `SELECT 
        employee_id,
        COUNT(*) as total_days,
        SUM(seeds_planted) as total_seeds,
        AVG(seeds_planted) as avg_seeds_per_day
       FROM plant_records 
       WHERE employee_id = ? 
       GROUP BY employee_id`,
      [req.params.employeeId]
    );
    
    res.json({ success: true, data: summary || {} });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
