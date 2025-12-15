import express from 'express';
import {
  parsePanelSheet,
  parseEmployeeSheet,
  parseCashSheet,
  parseLoadSheet,
  parseUnloadSheet,
  parseAllSheets,
} from '../../services/sheetsDataParser.js';
import { writeToSheet } from '../../services/googleSheetsService.js';

const router = express.Router();

/**
 * GET /api/sheets/test
 * Simple test endpoint
 */
router.get('/test', async (req, res) => {
  try {
    res.json({
      success: true,
      message: 'Sheets route is working!',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error in test endpoint:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/sheets/panel
 * Get PANEL sheet data (bank, plantSales, warehouse)
 */
router.get('/panel', async (req, res) => {
  try {
    const panelData = await parsePanelSheet();
    res.json({
      success: true,
      source: 'Google Sheets',
      data: panelData,
    });
  } catch (error) {
    console.error('Error fetching panel data:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      data: null,
    });
  }
});

/**
 * GET /api/sheets/employee
 * Get EMPLOYEE sheet data (employee details + plant records)
 */
router.get('/employee', async (req, res) => {
  try {
    const employeeData = await parseEmployeeSheet();
    res.json({
      success: true,
      source: 'Google Sheets',
      data: employeeData,
    });
  } catch (error) {
    console.error('Error fetching employee data:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      data: null,
    });
  }
});

// Update EMPLOYEE plant records (A17 for start date, B17:E46 for daily records)
router.post('/employee/plant-records', async (req, res) => {
  try {
    const { startDate, rows } = req.body || {};

    // Update A17 (start date) only if provided
    if (startDate) {
      await writeToSheet('EMPLOYEE', 'A17', [[startDate]]);
    }

    // Prepare 30 rows for B17:E46 (Pagi, Siang, Sore, Malam)
    const maxRows = 30;
    const values = [];
    for (let i = 0; i < maxRows; i++) {
      const row = Array.isArray(rows) && rows[i] ? rows[i] : {};
      values.push([
        row.pagi ?? '',
        row.siang ?? '',
        row.sore ?? '',
        row.malam ?? '',
      ]);
    }

    await writeToSheet('EMPLOYEE', 'B17:E46', values);

    res.json({ success: true, message: 'Plant records updated successfully' });
  } catch (error) {
    console.error('Error updating employee plant records:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/sheets/cash
 * Get CASH sheet data (transactions)
 */
router.get('/cash', async (req, res) => {
  try {
    const cashData = await parseCashSheet();
    res.json({
      success: true,
      source: 'Google Sheets',
      data: cashData,
    });
  } catch (error) {
    console.error('Error fetching cash data:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      data: null,
    });
  }
});

/**
 * GET /api/sheets/load
 * Get LOAD sheet data (inbound inventory)
 */
router.get('/load', async (req, res) => {
  try {
    const loadData = await parseLoadSheet();
    res.json({
      success: true,
      source: 'Google Sheets',
      data: loadData,
    });
  } catch (error) {
    console.error('Error fetching load data:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      data: null,
    });
  }
});

/**
 * GET /api/sheets/unload
 * Get UNLOAD sheet data (outbound inventory)
 */
router.get('/unload', async (req, res) => {
  try {
    const unloadData = await parseUnloadSheet();
    res.json({
      success: true,
      source: 'Google Sheets',
      data: unloadData,
    });
  } catch (error) {
    console.error('Error fetching unload data:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      data: null,
    });
  }
});

/**
 * GET /api/sheets/all
 * Get ALL sheet data at once (panel, employee, cash, load, unload)
 */
router.get('/all', async (req, res) => {
  try {
    const allData = await parseAllSheets();
    res.json({
      success: true,
      source: 'Google Sheets',
      data: allData,
    });
  } catch (error) {
    console.error('Error fetching all sheets data:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      data: null,
    });
  }
});

export default router;
