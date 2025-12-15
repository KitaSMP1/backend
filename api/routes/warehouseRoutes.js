import express from 'express';
import { query } from '../../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get warehouse data
router.get('/:farmId', async (req, res) => {
  try {
    const [warehouse] = await query('SELECT * FROM warehouse WHERE farm_id = ?', [req.params.farmId]);
    
    if (!warehouse) {
      const id = uuidv4();
      await query('INSERT INTO warehouse (id, farm_id) VALUES (?, ?)', [id, req.params.farmId]);
      const [newData] = await query('SELECT * FROM warehouse WHERE id = ?', [id]);
      return res.json({ success: true, data: newData });
    }
    
    res.json({ success: true, data: warehouse });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update warehouse data
router.put('/:farmId', async (req, res) => {
  try {
    const { 
      onion_in, corn_in, potato_in, carrot_in,
      onion_out, corn_out, potato_out, carrot_out,
      total_in, total_out, sisa 
    } = req.body;
    
    await query(
      `UPDATE warehouse SET onion_in = ?, corn_in = ?, potato_in = ?, carrot_in = ?,
       onion_out = ?, corn_out = ?, potato_out = ?, carrot_out = ?,
       total_in = ?, total_out = ?, sisa = ? WHERE farm_id = ?`,
      [onion_in, corn_in, potato_in, carrot_in, onion_out, corn_out, potato_out, carrot_out,
       total_in, total_out, sisa, req.params.farmId]
    );
    
    const [updated] = await query('SELECT * FROM warehouse WHERE farm_id = ?', [req.params.farmId]);
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get warehouse load history
router.get('/:farmId/load', async (req, res) => {
  try {
    const loads = await query(
      'SELECT * FROM warehouse_load WHERE farm_id = ? ORDER BY load_date DESC',
      [req.params.farmId]
    );
    res.json({ success: true, data: loads });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add warehouse load
router.post('/:farmId/load', async (req, res) => {
  try {
    const { load_date, plant_type, quantity } = req.body;
    const id = uuidv4();
    
    await query(
      'INSERT INTO warehouse_load (id, farm_id, load_date, plant_type, quantity) VALUES (?, ?, ?, ?, ?)',
      [id, req.params.farmId, load_date, plant_type, quantity]
    );
    
    const [newLoad] = await query('SELECT * FROM warehouse_load WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: newLoad });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get warehouse unload history
router.get('/:farmId/unload', async (req, res) => {
  try {
    const unloads = await query(
      'SELECT * FROM warehouse_unload WHERE farm_id = ? ORDER BY unload_date DESC',
      [req.params.farmId]
    );
    res.json({ success: true, data: unloads });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add warehouse unload
router.post('/:farmId/unload', async (req, res) => {
  try {
    const { unload_date, plant_type, quantity } = req.body;
    const id = uuidv4();
    
    await query(
      'INSERT INTO warehouse_unload (id, farm_id, unload_date, plant_type, quantity) VALUES (?, ?, ?, ?, ?)',
      [id, req.params.farmId, unload_date, plant_type, quantity]
    );
    
    const [newUnload] = await query('SELECT * FROM warehouse_unload WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: newUnload });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
