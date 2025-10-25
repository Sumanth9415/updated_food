const express = require('express');
const router = express.Router();
const { 
  createDonation, 
  getAvailableDonations, 
  getMyDonations, 
  getMyClaimedDonations,
  claimDonation,
  acceptDelivery,
  updateDeliveryStatus,
  getOpenDeliveries,
  getMyDeliveries,
  getTrackingData,
  updateLocation,
  getAnalytics,
  submitFeedback
} = require('../controllers/donation.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

// Route for a Donor to create a new donation
router.post(
  '/',
  protect, // First, ensure user is logged in
  authorize('Donor'), // Then, ensure user has the 'Donor' role
  createDonation
);

// Route for NGOs and Admins to see available donations
router.get(
  '/available',
  protect,
  authorize('NGO', 'Admin'),
  getAvailableDonations
);

// Route for Donors to see their own donations
router.get(
  '/mydonations',
  protect,
  authorize('Donor'),
  getMyDonations
);

// Route for NGOs to see their claimed donations
router.get(
  '/myclaimed',
  protect,
  authorize('NGO'),
  getMyClaimedDonations
);

// Route for NGOs to claim a donation
router.put(
  '/:id/claim',
  protect,
  authorize('NGO'),
  claimDonation
);

// Route for Volunteers to accept a delivery
router.put(
  '/:id/accept',
  protect,
  authorize('Volunteer'),
  acceptDelivery
);

// Route for Volunteers to update delivery status
router.patch(
  '/:id/status',
  protect,
  authorize('Volunteer'),
  updateDeliveryStatus
);

// Route for Volunteers to see open deliveries
router.get(
  '/deliveries/open',
  protect,
  authorize('Volunteer'),
  getOpenDeliveries
);

// Route for Volunteers to see their accepted deliveries
router.get(
  '/deliveries/my',
  protect,
  authorize('Volunteer'),
  getMyDeliveries
);

// Route for real-time tracking
router.get(
  '/:id/tracking',
  protect,
  authorize('Donor', 'NGO', 'Volunteer', 'Admin'),
  getTrackingData
);

// Route for updating location during delivery
router.post(
  '/:id/location',
  protect,
  authorize('Volunteer'),
  updateLocation
);

// Route for analytics (Admin only)
router.get(
  '/analytics',
  protect,
  authorize('Admin'),
  getAnalytics
);

// Route for submitting feedback
router.post(
  '/:id/feedback',
  protect,
  authorize('Donor', 'NGO', 'Volunteer'),
  submitFeedback
);

module.exports = router;