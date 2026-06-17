const mysql = require("mysql2");
require("dotenv").config();

// Create a connection pool (better than single connection)
// const pool = mysql.createPool({
//   host: process.env.DB_HOST,
//   user: process.env.DB_USER,
//   password: process.env.DB_PASSWORD,
//   database: process.env.DB_NAME,
//   waitForConnections: true,
//   connectionLimit: 10,   // max connections in pool
//   queueLimit: 0
// });
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,

  ssl: {
    rejectUnauthorized: false
  },

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// ✅ Promise wrapper (important for async/await)
const db = pool.promise();

// Test connection
(async () => {
  try {
    const conn = await db.getConnection();
    console.log("✅ Connected to MySQL Database");
    conn.release();
  } catch (err) {
    console.error("❌ MySQL connection error:", err);
    process.exit(1);
  }
})();

module.exports = db;






// const mysql = require("mysql2");
// require("dotenv").config();

// const db = mysql.createConnection({
//   host: process.env.DB_HOST,
//   user: process.env.DB_USER,
//   password: process.env.DB_PASSWORD,
//   database: process.env.DB_NAME,
// });

// db.connect((err) => {
//   if (err) {
//     console.error("❌ MySQL connection error:", err);
//     process.exit(1);
//   }
//   console.log("✅ Connected to MySQL Database");
// });

// module.exports = db;
