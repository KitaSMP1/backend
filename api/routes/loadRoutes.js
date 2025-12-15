import express from 'express';
import { query } from '../../config/database.js';

const router = express.Router();

// Get load records (inventory inbound)
router.get('/', async (req, res) => {
  try {
    const farmId = req.query.farm_id || 'default-farm';
    
    const loads = await query(
      `SELECT * FROM warehouse_load 
       WHERE farm_id = ? 
       ORDER BY created_at DESC 
       LIMIT 100`,
      [farmId]
    );

    res.json({ success: true, data: loads || [] });
  } catch (error) {
    console.error('Error in /load:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      data: []
    });
  }
});

// Get load summary by plant type
router.get('/summary', async (req, res) => {
  try {
    const farmId = req.query.farm_id || 'default-farm';
    
    const summary = await query(
      `SELECT 
        plant_type,
        SUM(quantity) as total
       FROM warehouse_load 
       WHERE farm_id = ?
       GROUP BY plant_type`,
      [farmId]
    );

    res.json({ success: true, data: summary || [] });
  } catch (error) {
    console.error('Error in /load/summary:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      data: []
    });
  }
});

export default router;
