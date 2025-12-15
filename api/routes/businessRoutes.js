import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../../config/database.js';

const router = express.Router();

// Get all business cards
router.get('/', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM business_cards ORDER BY created_at DESC');
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get business card by ID
router.get('/:id', async (req, res) => {
  try {
    const [row] = await query('SELECT * FROM business_cards WHERE id = ?', [req.params.id]);
    if (!row) {
      return res.status(404).json({ success: false, error: 'Business not found' });
    }
    res.json({ success: true, data: row });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create business card
router.post('/', async (req, res) => {
  try {
    const {
      name,
      business_type,
      requirements,
      rules,
      total_worker,
      hiring,
    } = req.body;

    if (!name || !business_type) {
      return res.status(400).json({ success: false, error: 'Name and business_type are required' });
    }

    const id = uuidv4();
    const hiringFlag = hiring ? 1 : 0;
    const totalWorkerVal = Number.isFinite(Number(total_worker)) ? Number(total_worker) : 0;

    await query(
      `INSERT INTO business_cards (id, name, business_type, requirements, rules, total_worker, hiring)
       VALUES (?, ?, ?, ?, ?, ?, ?)` ,
      [id, name, business_type, requirements || null, rules || null, totalWorkerVal, hiringFlag]
    );

    const [created] = await query('SELECT * FROM business_cards WHERE id = ?', [id]);
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update business card
router.put('/:id', async (req, res) => {
  try {
    const {
      name,
      business_type,
      requirements,
      rules,
      total_worker,
      hiring,
    } = req.body;

    const [existing] = await query('SELECT * FROM business_cards WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Business not found' });
    }

    const hiringFlag = hiring !== undefined ? (hiring ? 1 : 0) : existing.hiring;
    const totalWorkerVal = total_worker !== undefined
      ? (Number.isFinite(Number(total_worker)) ? Number(total_worker) : existing.total_worker)
      : existing.total_worker;

    await query(
      `UPDATE business_cards
       SET name = ?, business_type = ?, requirements = ?, rules = ?, total_worker = ?, hiring = ?
       WHERE id = ?`,
      [
        name ?? existing.name,
        business_type ?? existing.business_type,
        requirements ?? existing.requirements,
        rules ?? existing.rules,
        totalWorkerVal,
        hiringFlag,
        req.params.id,
      ]
    );

    const [updated] = await query('SELECT * FROM business_cards WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete business card
router.delete('/:id', async (req, res) => {
  try {
    await query('DELETE FROM business_cards WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Business deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
