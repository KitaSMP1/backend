import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get all farms
router.get('/', async (req, res) => {
  try {
    const farms = await query('SELECT * FROM farms ORDER BY created_at DESC');
    res.json({ success: true, data: farms });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get farm by ID with statistics
router.get('/:id', async (req, res) => {
  try {
    const [farm] = await query('SELECT * FROM farms WHERE id = ?', [req.params.id]);
    if (!farm) {
      return res.status(404).json({ success: false, error: 'Farm not found' });
    }

    // Get employees count
    const [employeeStats] = await query(
      'SELECT COUNT(*) as total, status FROM employees WHERE farm_id = ? GROUP BY status',
      [req.params.id]
    );

    // Get vacancies
    const vacancies = await query('SELECT * FROM vacancies WHERE farm_id = ?', [req.params.id]);

    res.json({ 
      success: true, 
      data: {
        ...farm,
        employeeStats,
        vacancies
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create farm
router.post('/', async (req, res) => {
  try {
    const { owner_id, farm_name, location, total_area } = req.body;
    
    const id = uuidv4();
    
    await query(
      `INSERT INTO farms (id, owner_id, farm_name, location, total_area) 
       VALUES (?, ?, ?, ?, ?)`,
      [id, owner_id, farm_name, location, total_area]
    );
    
    const [newFarm] = await query('SELECT * FROM farms WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: newFarm });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update farm
router.put('/:id', async (req, res) => {
  try {
    const { farm_name, location, total_area, active_employees } = req.body;
    
    await query(
      `UPDATE farms SET farm_name = ?, location = ?, total_area = ?, active_employees = ? WHERE id = ?`,
      [farm_name, location, total_area, active_employees, req.params.id]
    );
    
    const [updatedFarm] = await query('SELECT * FROM farms WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: updatedFarm });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
