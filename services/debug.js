#!/usr/bin/env node

/**
 * Debug script untuk test sheetsDataParser
 */

import { parseAllSheets } from './sheetsDataParser.js';

console.log('Testing sheetsDataParser...\n');

try {
  console.log('Calling parseAllSheets()...');
  const data = await parseAllSheets();
  console.log('✅ Success!');
  console.log('Data keys:', Object.keys(data));
  console.log('\nFull response:');
  console.log(JSON.stringify(data, null, 2));
} catch (error) {
  console.error('❌ Error:');
  console.error('Message:', error.message);
  console.error('Stack:', error.stack);
  process.exit(1);
}
