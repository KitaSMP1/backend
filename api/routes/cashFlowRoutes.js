import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get cash flow records
router.get('/:farmId', async (req, res) => {
  try {
    const records = await query(
      'SELECT * FROM cash_flow WHERE farm_id = ? ORDER BY transaction_date DESC',
      [req.params.farmId]
    );
    res.json({ success: true, data: records });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get cash flow summary
router.get('/:farmId/summary', async (req, res) => {
  try {
    const [summary] = await query(
      `SELECT 
        SUM(income) as total_income,
        SUM(expense) as total_expense,
        (SUM(income) - SUM(expense)) as net
       FROM cash_flow 
       WHERE farm_id = ?`,
      [req.params.farmId]
    );
    
    res.json({ success: true, data: summary || {} });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add cash flow record
router.post('/', async (req, res) => {
  try {
    const { farm_id, transaction_date, category, description, expense, income } = req.body;
    const id = uuidv4();
    
    await query(
      `INSERT INTO cash_flow (id, farm_id, transaction_date, category, description, expense, income) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, farm_id, transaction_date, category, description, expense || 0, income || 0]
    );
    
    const [newRecord] = await query('SELECT * FROM cash_flow WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: newRecord });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update cash flow record
router.put('/:id', async (req, res) => {
  try {
    const { transaction_date, category, description, expense, income } = req.body;
    
    await query(
      `UPDATE cash_flow SET transaction_date = ?, category = ?, description = ?, 
       expense = ?, income = ? WHERE id = ?`,
      [transaction_date, category, description, expense, income, req.params.id]
    );
    
    const [updated] = await query('SELECT * FROM cash_flow WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete cash flow record
router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM cash_flow WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Cash flow record deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
