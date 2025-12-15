import express from 'express';
import { readFromSheet, writeToSheet } from '../../services/googleSheetsService.js';
import { query } from '../../config/database.js';

const router = express.Router();

// Debug middleware
router.use((req, res, next) => {
  console.log(`[WorkerRoutes] ${req.method} ${req.path}`, req.body);
  next();
});

/**
 * Update worker in Google Sheets EMPLOYEE sheet
 * Workers are stored in rows 4-7 (4 workers total)
 * 
 * Logic:
 * - If shift changes: Move worker data (name, IP, SSRP) to new shift row, clear old row
 * - If shift unchanged: Update only sent fields (name, IP, SSRP)
 * - Fields SHIFT, SEEDS, PLANT, SALARY are always preserved (read-only)
 */
router.put('/sheets/:workerIndex', async (req, res) => {
  try {
    const { workerIndex } = req.params;
    const index = parseInt(workerIndex);
    
    // Validate worker index (1-4 for 4 workers)
    if (isNaN(index) || index < 1 || index > 4) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid worker index. Must be 1-4' 
      });
    }
    
    const { name, shift, infractionPoints, ssrpStatus } = req.body;
    
    console.log('[WorkerRoutes] Update request:', { name, shift, infractionPoints, ssrpStatus, index });
    
    // Read current worker data
    const currentData = await readFromSheet('EMPLOYEE', `A${index + 3}:G${index + 3}`);
    const currentRow = currentData[0] || [];
    const currentShift = currentRow[1] || '';
    
    console.log('[WorkerRoutes] Current row before update:', currentRow);
    
    // Map shift names to row indices (1-4)
    const shiftToRow = {
      'Pagi (06:00 - 12:00)': 1,
      'Siang (12:00 - 18:00)': 2,
      'Sore (18:00 - 00:00)': 3,
      'Malam (00:00 - 06:00)': 4,
    };

    // Determine target row index (if any) based on requested shift
    const targetRowIndex = shift ? shiftToRow[shift] : null;

    // Check if shift is actually changing to a DIFFERENT row
    // This avoids treating a simple "fill vacant slot" in the same row as a move,
    // which previously caused the row to be cleared again.
    const isShiftChanging =
      !!shift &&
      shift !== '' &&
      !!targetRowIndex &&
      targetRowIndex !== index;

    if (isShiftChanging) {
      // === SHIFT CHANGE: Move worker to new shift row ===
      if (!targetRowIndex) {
        return res.status(400).json({ 
          success: false, 
          error: 'Invalid shift value' 
        });
      }
      
      // Read target shift row
      const targetData = await readFromSheet('EMPLOYEE', `A${targetRowIndex + 3}:G${targetRowIndex + 3}`);
      const targetRow = targetData[0] || [];
      
      // Update target row - only update specific cells to preserve formulas
      const targetUpdates = [
        // Move name to target row
        writeToSheet('EMPLOYEE', `A${targetRowIndex + 3}`, [[name ?? currentRow[0] ?? '']]),
        // Move IP to target row
        writeToSheet('EMPLOYEE', `D${targetRowIndex + 3}`, [[infractionPoints ?? currentRow[3] ?? 0]]),
        // Move SSRP to target row
        writeToSheet('EMPLOYEE', `E${targetRowIndex + 3}`, [[
          ssrpStatus !== undefined ? (ssrpStatus ? 'Yes' : 'No') : (currentRow[4] ?? '')
        ]]),
      ];
      
      // Clear source row - only clear name, IP, SSRP
      const sourceUpdates = [
        writeToSheet('EMPLOYEE', `A${index + 3}`, [['']]),  // Clear name
        writeToSheet('EMPLOYEE', `D${index + 3}`, [[0]]),    // Clear IP
        writeToSheet('EMPLOYEE', `E${index + 3}`, [['']]),   // Clear SSRP
      ];
      
      // Execute all updates in parallel
      await Promise.all([...targetUpdates, ...sourceUpdates]);
      
      // Read updated target row for response
      const updatedTargetData = await readFromSheet('EMPLOYEE', `A${targetRowIndex + 3}:G${targetRowIndex + 3}`);
      const updatedTargetRow = updatedTargetData[0] || targetRow;
      
      // Return updated worker data (from target row)
      res.json({
        success: true,
        message: 'Worker moved to new shift',
        data: {
          index: targetRowIndex,
          oldIndex: index,
          name: updatedTargetRow[0],
          shift: updatedTargetRow[1],
          seeds: updatedTargetRow[2],
          infractionPoints: updatedTargetRow[3],
          ssrpStatus: String(updatedTargetRow[4] || '').toLowerCase() === 'yes',
          totalPlants: updatedTargetRow[5],
          salary: updatedTargetRow[6],
        }
      });
      
    } else {
      // === NO SHIFT CHANGE: Update only sent fields ===
      // Only update specific cells to avoid overwriting formulas in SEEDS, PLANT, SALARY columns
      const updates = [];
      
      // Update Name (A column) if provided
      if (name !== undefined) {
        updates.push(
          writeToSheet('EMPLOYEE', `A${index + 3}`, [[name]])
        );
      }
      
      // Update Infraction Points (D column) if provided
      if (infractionPoints !== undefined) {
        updates.push(
          writeToSheet('EMPLOYEE', `D${index + 3}`, [[infractionPoints]])
        );
      }
      
      // Update SSRP Status (E column) if provided
      if (ssrpStatus !== undefined) {
        updates.push(
          writeToSheet('EMPLOYEE', `E${index + 3}`, [[ssrpStatus ? 'Yes' : 'No']])
        );
      }
      
      // Execute all updates in parallel
      await Promise.all(updates);
      
      console.log('[WorkerRoutes] Updates completed. Reading updated row...');
      
      // Read updated row for response
      const updatedData = await readFromSheet('EMPLOYEE', `A${index + 3}:G${index + 3}`);
      const updatedRow = updatedData[0] || currentRow;
      
      console.log('[WorkerRoutes] Row after update:', updatedRow);
      
      // Return updated worker data
      res.json({
        success: true,
        data: {
          index: index,
          name: updatedRow[0],
          shift: updatedRow[1],
          seeds: updatedRow[2],
          infractionPoints: updatedRow[3],
          ssrpStatus: String(updatedRow[4] || '').toLowerCase() === 'yes',
          totalPlants: updatedRow[5],
          salary: updatedRow[6],
        }
      });
    }
    
  } catch (error) {
    console.error('Error updating worker in sheets:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

/**
 * Get worker by index from Google Sheets
 */
router.get('/sheets/:workerIndex', async (req, res) => {
  try {
    const { workerIndex } = req.params;
    const index = parseInt(workerIndex);
    
    if (isNaN(index) || index < 1 || index > 4) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid worker index. Must be 1-4' 
      });
    }
    
    const data = await readFromSheet('EMPLOYEE', `A${index + 3}:G${index + 3}`);
    const row = data[0] || [];
    
    res.json({
      success: true,
      data: {
        index: index,
        name: row[0] || '',
        shift: row[1] || '',
        seeds: row[2] || 0,
        infractionPoints: row[3] || 0,
        ssrpStatus: String(row[4] || '').toLowerCase() === 'yes',
        totalPlants: row[5] || 0,
        salary: row[6] || 0,
      }
    });
    
  } catch (error) {
    console.error('Error getting worker from sheets:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

export default router;

// Retire a worker slot: mark DB employee/user as retired and clear plant records for that slot
router.post('/retire-slot', async (req, res) => {
  try {
    const { workerIndex, name } = req.body || {};
    const index = parseInt(workerIndex, 10);

    if (isNaN(index) || index < 1 || index > 4) {
      return res.status(400).json({ success: false, error: 'Invalid worker index. Must be 1-4' });
    }

    // Clear plant records column for this worker (EMPLOYEE!B17-B46 / C / D / E)
    const colLetters = ['B', 'C', 'D', 'E'];
    const col = colLetters[index - 1];
    const maxRows = 30; // rows 17-46 (inclusive)
    const values = [];
    for (let i = 0; i < maxRows; i++) {
      values.push(['']);
    }

    await writeToSheet('EMPLOYEE', `${col}17:${col}46`, values);

    // Mark corresponding employee & user as retired in DB (if name provided)
    if (name) {
      try {
        // Get employee IDs matching this name
        const employees = await query('SELECT id FROM employees WHERE name = ?', [name]);

        if (Array.isArray(employees) && employees.length) {
          const employeeIds = employees.map((e) => e.id);

          // Set employee status to Retired
          await query("UPDATE employees SET status = 'Retired' WHERE id IN (?)", [employeeIds]);

          // Set linked user role to retired
          await query("UPDATE users SET role = 'retired' WHERE username = ?", [name]);

          // Remove from SSRP schedule so they never menerima jadwal/notif lagi,
          // tetapi BIARKAN ssrp_logs tetap ada sebagai archive riwayat.
          await query('DELETE FROM ssrp_schedule WHERE employee_id IN (?)', [employeeIds]);
        }
      } catch (dbErr) {
        console.error('Failed to mark employee/user as retired or clean SSRP data:', dbErr);
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error retiring worker slot:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});
