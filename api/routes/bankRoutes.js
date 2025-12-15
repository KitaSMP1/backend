import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get bank panel data
router.get('/:farmId', async (req, res) => {
  try {
    const [bankData] = await query('SELECT * FROM bank_panel WHERE farm_id = ?', [req.params.farmId]);
    
    if (!bankData) {
      // Create default if not exists
      const id = uuidv4();
      await query(
        'INSERT INTO bank_panel (id, farm_id) VALUES (?, ?)',
        [id, req.params.farmId]
      );
      const [newData] = await query('SELECT * FROM bank_panel WHERE id = ?', [id]);
      return res.json({ success: true, data: newData });
    }
    
    res.json({ success: true, data: bankData });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update bank panel
router.put('/:farmId', async (req, res) => {
  try {
    const { pemasukan, pengeluaran, bersih, pendapatan_owner, pendapatan_manager } = req.body;
    
    await query(
      `UPDATE bank_panel SET pemasukan = ?, pengeluaran = ?, bersih = ?, 
       pendapatan_owner = ?, pendapatan_manager = ? WHERE farm_id = ?`,
      [pemasukan, pengeluaran, bersih, pendapatan_owner, pendapatan_manager, req.params.farmId]
    );
    
    const [updated] = await query('SELECT * FROM bank_panel WHERE farm_id = ?', [req.params.farmId]);
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
