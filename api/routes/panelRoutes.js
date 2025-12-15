import express from 'express';
import { query } from '../../config/database.js';

const router = express.Router();

// Get panel data (aggregated bank + stats)
router.get('/', async (req, res) => {
  try {
    // Get farm_id from query or use default
    const farmId = req.query.farm_id || 'default-farm';
    
    // Get bank panel data
    const [bankData] = await query(
      'SELECT * FROM bank_panel WHERE farm_id = ?',
      [farmId]
    );

    // Get stats summary
    const [stats] = await query(
      `SELECT 
        COUNT(DISTINCT id) as total_employees,
        COUNT(DISTINCT CASE WHEN status = 'Active' THEN id END) as active_employees
       FROM employees 
       WHERE farm_id = ?`,
      [farmId]
    );

    const panelData = {
      bank: {
        pemasukan: bankData?.pemasukan || 0,
        pengeluaran: bankData?.pengeluaran || 0,
        bersih: bankData?.bersih || 0,
        pendapatan_owner: bankData?.pendapatan_owner || 0,
        pendapatan_manager: bankData?.pendapatan_manager || 0,
      },
      stats: {
        total_employees: stats?.total_employees || 0,
        active_employees: stats?.active_employees || 0,
      }
    };

    res.json({ success: true, data: panelData });
  } catch (error) {
    console.error('Error in /panel:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message,
      data: {
        bank: {
          pemasukan: 0,
          pengeluaran: 0,
          bersih: 0,
          pendapatan_owner: 0,
          pendapatan_manager: 0,
        },
        stats: {
          total_employees: 0,
          active_employees: 0,
        }
      }
    });
  }
});

export default router;
