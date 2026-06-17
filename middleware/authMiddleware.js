const jwt = require("jsonwebtoken");

// Middleware to verify JWT token
function authMiddleware(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; // Expect: "Bearer <token>"

  if (!token) {
    return res.status(401).json({ error: "No token, authorization denied" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // save decoded payload { id, role } in req.user
    next();
  } catch (err) {
    console.error("❌ Invalid token:", err.message);
    return res.status(403).json({ error: "Invalid or expired token" });
  }
}

module.exports = authMiddleware;



// const jwt = require("jsonwebtoken");

// function authMiddleware(req, res, next) {
//   const token = req.header("Authorization")?.replace("Bearer ", "");
//   if (!token) {
//     return res.status(401).json({ error: "No token provided" });
//   }

//   try {
//     const decoded = jwt.verify(token, process.env.JWT_SECRET);
//     req.user = decoded;
//     next();
//   } catch (err) {
//     console.error("❌ Token verification failed:", err);
//     res.status(401).json({ error: "Invalid or expired token" });
//   }
// }

// module.exports = authMiddleware;
