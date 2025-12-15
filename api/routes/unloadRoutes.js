import express from 'express';
import { query } from '../../config/database.js';

const router = express.Router();

// Get unload records (inventory outbound)
router.get('/', async (req, res) => {
  try {
    const farmId = req.query.farm_id || 'default-farm';
    
    const unloads = await query(
      `SELECT * FROM warehouse_unload 
       WHERE farm_id = ? 
       ORDER BY created_at DESC 
       LIMIT 100`,
      [farmId]
    );

    res.json({ success: true, data: unloads || [] });
  } catch (error) {
    console.error('Error in /unload:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      data: []
    });
  }
});

// Get unload summary by plant type
router.get('/summary', async (req, res) => {
  try {
    const farmId = req.query.farm_id || 'default-farm';
    
    const summary = await query(
      `SELECT 
        plant_type,
        SUM(quantity) as total
       FROM warehouse_unload 
       WHERE farm_id = ?
       GROUP BY plant_type`,
      [farmId]
    );

    res.json({ success: true, data: summary || [] });
  } catch (error) {
    console.error('Error in /unload/summary:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      data: []
    });
  }
});

export default router;
