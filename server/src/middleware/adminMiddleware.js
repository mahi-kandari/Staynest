// Admin gate: runs after `protect`, which attaches req.user.
// No authenticated user -> 401; authenticated non-admin -> 403.
export const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, no token provided',
    });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Only administrators can access the admin panel',
    });
  }
  return next();
};
