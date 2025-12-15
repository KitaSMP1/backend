import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get plant sales
router.get('/:farmId', async (req, res) => {
  try {
    const sales = await query(
      'SELECT * FROM plant_sales WHERE farm_id = ? ORDER BY sale_date DESC',
      [req.params.farmId]
    );
    res.json({ success: true, data: sales });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get latest plant sales
router.get('/:farmId/latest', async (req, res) => {
  try {
    const [latest] = await query(
      'SELECT * FROM plant_sales WHERE farm_id = ? ORDER BY sale_date DESC LIMIT 1',
      [req.params.farmId]
    );
    res.json({ success: true, data: latest || null });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create plant sale record
router.post('/', async (req, res) => {
  try {
    const { farm_id, onion_sold, corn_sold, potato_sold, carrot_sold, total_revenue, sale_date } = req.body;
    
    const id = uuidv4();
    await query(
      `INSERT INTO plant_sales (id, farm_id, onion_sold, corn_sold, potato_sold, carrot_sold, total_revenue, sale_date) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, farm_id, onion_sold, corn_sold, potato_sold, carrot_sold, total_revenue, sale_date]
    );
    
    const [newSale] = await query('SELECT * FROM plant_sales WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: newSale });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update plant sale
router.put('/:id', async (req, res) => {
  try {
    const { onion_sold, corn_sold, potato_sold, carrot_sold, total_revenue } = req.body;
    
    await query(
      `UPDATE plant_sales SET onion_sold = ?, corn_sold = ?, potato_sold = ?, 
       carrot_sold = ?, total_revenue = ? WHERE id = ?`,
      [onion_sold, corn_sold, potato_sold, carrot_sold, total_revenue, req.params.id]
    );
    
    const [updated] = await query('SELECT * FROM plant_sales WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
