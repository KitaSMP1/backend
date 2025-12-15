import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get all employees
router.get('/', async (req, res) => {
  try {
    const employees = await query('SELECT * FROM employees ORDER BY join_date DESC');
    res.json({ success: true, data: employees });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get employee by ID
router.get('/:id', async (req, res) => {
  try {
    const [employee] = await query('SELECT * FROM employees WHERE id = ?', [req.params.id]);
    if (!employee) {
      return res.status(404).json({ success: false, error: 'Employee not found' });
    }
    res.json({ success: true, data: employee });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create employee
router.post('/', async (req, res) => {
  try {
    const { farm_id, name, role, status, email, phone, join_date, salary, performance_score } = req.body;
    
    const id = uuidv4();
    
    await query(
      `INSERT INTO employees (id, farm_id, name, role, status, email, phone, join_date, salary, performance_score) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, farm_id, name, role, status || 'Active', email, phone, join_date, salary, performance_score]
    );
    
    const [newEmployee] = await query('SELECT * FROM employees WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: newEmployee });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update employee
router.put('/:id', async (req, res) => {
  try {
    console.log('Update employee request body:', JSON.stringify(req.body, null, 2));
    console.log('Employee ID:', req.params.id);
    
    // Load current employee first to provide defaults for missing fields
    const [current] = await query('SELECT * FROM employees WHERE id = ?', [req.params.id]);
    if (!current) {
      return res.status(404).json({ success: false, error: 'Employee not found' });
    }

    console.log('Current employee:', current);

    const { name, role, status, email, phone, salary, performance_score } = req.body;
    
    // Use current values as fallback for undefined fields
    const nextName = name ?? current.name;
    const nextRole = role ?? current.role;
    const nextStatus = status ?? current.status;
    const nextEmail = email ?? current.email ?? null;
    const nextPhone = phone ?? current.phone ?? null;
    const nextSalary = salary ?? current.salary ?? null;
    const nextPerformance = performance_score ?? current.performance_score ?? null;
    
    console.log('Update params:', [nextName, nextRole, nextStatus, nextEmail, nextPhone, nextSalary, nextPerformance, req.params.id]);
    
    await query(
      `UPDATE employees SET name = ?, role = ?, status = ?, email = ?, phone = ?, 
       salary = ?, performance_score = ? WHERE id = ?`,
      [nextName, nextRole, nextStatus, nextEmail, nextPhone, nextSalary, nextPerformance, req.params.id]
    );
    
    const [updatedEmployee] = await query('SELECT * FROM employees WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: updatedEmployee });
  } catch (error) {
    console.error('Employee update error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete employee
router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM employees WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Employee deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
