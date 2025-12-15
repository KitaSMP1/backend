import express from 'express';
import { query } from '../../config/database.js';
import { 
  syncToGoogleSheets, 
  syncFromGoogleSheets 
} from '../../services/googleSheetsService.js';

const router = express.Router();

// Sync all data TO Google Sheets
router.post('/to-sheets', async (req, res) => {
  try {
    const results = {};

    // Sync Users
    const users = await query('SELECT * FROM users');
    results.users = await syncToGoogleSheets('users', users);

    // Sync Employees
    const employees = await query('SELECT * FROM employees');
    results.employees = await syncToGoogleSheets('employees', employees);

    // Sync Vacancies
    const vacancies = await query('SELECT * FROM vacancies');
    results.vacancies = await syncToGoogleSheets('vacancies', vacancies);

    // Sync Applications
    const applications = await query('SELECT * FROM applications');
    results.applications = await syncToGoogleSheets('applications', applications);

    // Log sync
    await query(
      `INSERT INTO sync_log (sync_type, entity_type, sync_status, sync_direction) 
       VALUES (?, ?, ?, ?)`,
      ['full_sync', 'all', 'success', 'to_sheets']
    );

    res.json({ 
      success: true, 
      message: 'Data synced to Google Sheets successfully',
      results 
    });
  } catch (error) {
    await query(
      `INSERT INTO sync_log (sync_type, entity_type, sync_status, sync_direction, error_message) 
       VALUES (?, ?, ?, ?, ?)`,
      ['full_sync', 'all', 'failed', 'to_sheets', error.message]
    );
    res.status(500).json({ success: false, error: error.message });
  }
});

// Sync specific entity TO Google Sheets
router.post('/to-sheets/:entity', async (req, res) => {
  try {
    const { entity } = req.params;
    
    if (!['users', 'employees', 'vacancies', 'applications'].includes(entity)) {
      return res.status(400).json({ success: false, error: 'Invalid entity type' });
    }

    // If data is provided in request body, use it (for partial sync)
    // Otherwise fetch all from database
    let data;
    if (req.body && Array.isArray(req.body)) {
      data = req.body;
    } else if (req.body && typeof req.body === 'object') {
      data = [req.body];
    } else {
      data = await query(`SELECT * FROM ${entity}`);
    }

    const result = await syncToGoogleSheets(entity, data);

    await query(
      `INSERT INTO sync_log (sync_type, entity_type, sync_status, sync_direction) 
       VALUES (?, ?, ?, ?)`,
      ['entity_sync', entity, 'success', 'to_sheets']
    );

    res.json({ 
      success: true, 
      message: `${entity} synced to Google Sheets successfully`,
      result 
    });
  } catch (error) {
    await query(
      `INSERT INTO sync_log (sync_type, entity_type, sync_status, sync_direction, error_message) 
       VALUES (?, ?, ?, ?, ?)`,
      ['entity_sync', req.params.entity, 'failed', 'to_sheets', error.message]
    );
    res.status(500).json({ success: false, error: error.message });
  }
});

// Sync FROM Google Sheets (import)
router.post('/from-sheets/:entity', async (req, res) => {
  try {
    const { entity } = req.params;
    
    if (!['users', 'employees', 'vacancies', 'applications'].includes(entity)) {
      return res.status(400).json({ success: false, error: 'Invalid entity type' });
    }

    const sheetData = await syncFromGoogleSheets(entity);

    // Note: You'll need to implement the logic to insert/update database from sheet data
    // This is a placeholder

    res.json({ 
      success: true, 
      message: `Data imported from Google Sheets`,
      count: sheetData.length 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get sync history
router.get('/history', async (req, res) => {
  try {
    const history = await query(
      'SELECT * FROM sync_log ORDER BY synced_at DESC LIMIT 50'
    );
    res.json({ success: true, data: history });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
