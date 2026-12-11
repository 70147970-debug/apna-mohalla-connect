import mysql from 'mysql2/promise';
import { dbOptions } from './dbOptions.js';

const pool = mysql.createPool({
  ...dbOptions,
  database: process.env.DB_NAME || 'apna_mohalla',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
});

export default pool;
