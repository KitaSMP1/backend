#!/usr/bin/env node
/**
 * Test script for Google Sheets connection
 * Run with: node server/tests/testGoogleSheets.js
 */

import { runAllTests } from '../services/googleSheetsDebug.js';

console.log('\n' + '='.repeat(60));
console.log('🌾 MINERAL FARM - Google Sheets Connection Test');
console.log('='.repeat(60));

runAllTests().catch(error => {
  console.error('\n❌ Test failed with error:');
  console.error(error);
  process.exit(1);
});
