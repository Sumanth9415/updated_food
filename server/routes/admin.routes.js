const express = require('express');
const router = express.Router();
const {
  getAllUsers,
  deleteUser,
  getPlatformStats,
  updateUserStatus,
  getUserDetails,
  getPlatformReports,
} = require('../controllers/admin.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

// All routes in this file are protected and for Admins only
router.use(protect, authorize('Admin'));

router.route('/users').get(getAllUsers);
router.route('/users/:id').delete(deleteUser);
router.route('/users/:id').get(getUserDetails);
router.route('/users/:id/status').patch(updateUserStatus);
router.route('/stats').get(getPlatformStats);
router.route('/reports').get(getPlatformReports);

module.exports = router;






// ... rest of the code