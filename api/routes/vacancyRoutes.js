import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get all vacancies
router.get('/', async (req, res) => {
  try {
    const vacancies = await query('SELECT * FROM vacancies ORDER BY created_at DESC');
    res.json({ success: true, data: vacancies });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get vacancy by ID
router.get('/:id', async (req, res) => {
  try {
    const [vacancy] = await query('SELECT * FROM vacancies WHERE id = ?', [req.params.id]);
    if (!vacancy) {
      return res.status(404).json({ success: false, error: 'Vacancy not found' });
    }
    res.json({ success: true, data: vacancy });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create vacancy
router.post('/', async (req, res) => {
  try {
    const { farm_id, business_id, job, location, quota, filled, status, description, requirements, salary_range, shifts_needed } = req.body;
    
    const id = uuidv4();
    
    await query(
      `INSERT INTO vacancies (id, farm_id, business_id, job, location, quota, filled, status, description, requirements, salary_range, shifts_needed) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, 
        farm_id || null,  // Default to null if undefined
        business_id || null,
        job,
        location,
        quota,
        filled || 0,
        status || 'Hiring',
        description || null,  // Default to null if undefined
        requirements || null,  // Default to null if undefined
        salary_range || null,   // Default to null if undefined
        Array.isArray(shifts_needed) ? shifts_needed.join(',') : (shifts_needed || null),
      ]
    );
    
    const [newVacancy] = await query('SELECT * FROM vacancies WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: newVacancy });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update vacancy
router.put('/:id', async (req, res) => {
  try {
    const { business_id, job, location, quota, filled, status, description, requirements, salary_range, shifts_needed } = req.body;

    await query(
      `UPDATE vacancies SET business_id = ?, job = ?, location = ?, quota = ?, filled = ?, status = ?, 
       description = ?, requirements = ?, salary_range = ?, shifts_needed = ? WHERE id = ?`,
      [
        business_id || null,
        job,
        location,
        quota,
        filled,
        status,
        description,
        requirements,
        salary_range,
        Array.isArray(shifts_needed) ? shifts_needed.join(',') : (shifts_needed || null),
        req.params.id,
      ]
    );
    
    const [updatedVacancy] = await query('SELECT * FROM vacancies WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: updatedVacancy });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete vacancy
router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM vacancies WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Vacancy deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
