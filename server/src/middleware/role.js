// server/src/middleware/role.js
// Usage: router.get('/admin-only', auth, allowRoles('admin'), handler)
module.exports = function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    next();
  };
};
