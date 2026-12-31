// Allows only logged-in users (any role)
function requireAuth(req, res, next) {
  if (!req.session.user) {
    // 401: not logged in
    return res.status(401).json({
      success: false,
      message: "Please log in first"
    });
  }

  next(); // Continue to the route handler
}

// Allows only logged-in users with the given role ("patient" or "doctor")
function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({
        success: false,
        message: "Please log in first"
      });
    }

    // 403: logged in, but not allowed to access this
    if (req.session.user.role !== role) {
      return res.status(403).json({
        success: false,
        message: "Access denied"
      });
    }

    next();
  };
}

module.exports = { requireAuth, requireRole };