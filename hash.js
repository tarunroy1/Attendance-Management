const bcrypt = require("bcryptjs");

(async () => {
  const hashed = await bcrypt.hash("2025", 10); // replace 2025 with your desired password
  console.log("Hashed password:", hashed);
})();


