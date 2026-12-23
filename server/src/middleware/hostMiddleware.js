export const requireHost = (req, res, next) => {
  if (!req.user || !['host', 'admin'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Only hosts and administrators can access host tools',
    });
  }
  next();
};
