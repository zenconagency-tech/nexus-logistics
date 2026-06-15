const maintenanceGuard = () => {
  return (req, res, next) => {
    if (req.path.startsWith('/api/admin') || req.path === '/api/health') return next();
    next();
  };
};

module.exports = { maintenanceGuard };
