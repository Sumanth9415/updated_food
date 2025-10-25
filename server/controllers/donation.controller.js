const Donation = require('../models/donation.model');
const User = require('../models/user.model');
const Analytics = require('../models/analytics.model');
const { categorizeFood, matchDonationToNGOs, matchDeliveryToVolunteers, generateInsights } = require('../services/ai.service');
const mongoose = require('mongoose');

// @desc    Create a new donation with AI-powered categorization and matching
// @route   POST /api/donations
// @access  Private (Donors only)
const createDonation = async (req, res) => {
  const { 
    itemName, 
    description, 
    quantity, 
    weight,
    expiryDate, 
    pickupLocation, 
    images,
    category,
    urgency 
  } = req.body;

  if (!itemName || !quantity || !expiryDate || !pickupLocation || !pickupLocation.address || pickupLocation.address.trim() === '') {
    return res.status(400).json({ message: 'Please provide all required fields including a valid pickup location address' });
  }

  try {
    // 1. Get comprehensive AI analysis with fallback
    let aiAnalysis;
    try {
      aiAnalysis = await categorizeFood(itemName, description, expiryDate);
    } catch (aiError) {
      console.error('AI categorization error:', aiError);
      // Fallback analysis if AI fails
      aiAnalysis = {
        foodType: 'Perishable',
        category: 'Other',
        urgency: 'Medium',
        shelfLifeHours: 24,
        peopleFed: 1,
        carbonSaved: 0.5,
        tags: ['food'],
        nutritionalValue: 'Medium',
        storageRequirements: 'Room Temperature',
        bestUseCases: ['Regular']
      };
    }
    
    // 2. Calculate urgency based on expiry date
    const now = new Date();
    const expiry = new Date(expiryDate);
    const hoursUntilExpiry = (expiry - now) / (1000 * 60 * 60);
    
    let calculatedUrgency = 'Medium';
    if (hoursUntilExpiry < 6) calculatedUrgency = 'Critical';
    else if (hoursUntilExpiry < 24) calculatedUrgency = 'High';
    else if (hoursUntilExpiry < 72) calculatedUrgency = 'Medium';
    else calculatedUrgency = 'Low';

    // 3. Create the new donation with enhanced data
    const donation = new Donation({
      donorId: req.user._id,
      itemName,
      description,
      quantity,
      weight: weight || aiAnalysis.peopleFed * 0.5, // Estimate weight if not provided
      expiryDate,
      pickupLocation: {
        ...pickupLocation,
        coordinates: pickupLocation.coordinates || { lat: 0, lng: 0 }
      },
      images: images || [],
      foodType: aiAnalysis.foodType || 'Perishable',
      category: category || aiAnalysis.category || 'Other',
      urgency: urgency || calculatedUrgency,
      tags: aiAnalysis.tags || [],
      peopleFed: aiAnalysis.peopleFed || 1,
      carbonFootprintSaved: aiAnalysis.carbonSaved || 0.5,
      priority: calculatePriority(calculatedUrgency, hoursUntilExpiry, aiAnalysis.nutritionalValue)
    });

    const createdDonation = await donation.save();

    // 4. Generate AI recommendations for NGOs
    const availableNGOs = await User.find({ 
      role: 'NGO', 
      isActive: true,
      'ngoDetails.capacity': { $gt: 0 }
    });
    
    if (availableNGOs.length > 0) {
      const recommendations = await matchDonationToNGOs(createdDonation, availableNGOs);
      createdDonation.aiRecommendations = recommendations;
      await createdDonation.save();
    }

    // 5. Update analytics
    await updateAnalytics('donation_created', createdDonation);

    res.status(201).json(createdDonation);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server Error while creating donation' });
  }
};

// Helper function to calculate priority
const calculatePriority = (urgency, hoursUntilExpiry, nutritionalValue) => {
  let priority = 0;
  
  // Urgency weight
  switch (urgency) {
    case 'Critical': priority += 100; break;
    case 'High': priority += 75; break;
    case 'Medium': priority += 50; break;
    case 'Low': priority += 25; break;
  }
  
  // Time factor
  if (hoursUntilExpiry < 6) priority += 50;
  else if (hoursUntilExpiry < 24) priority += 30;
  else if (hoursUntilExpiry < 72) priority += 10;
  
  // Nutritional value
  if (nutritionalValue === 'High') priority += 20;
  else if (nutritionalValue === 'Medium') priority += 10;
  
  return Math.min(priority, 100);
};

// Helper function to update analytics
const updateAnalytics = async (event, data) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    let analytics = await Analytics.findOne({ date: today });
    if (!analytics) {
      analytics = new Analytics({ date: today });
    }

    switch (event) {
      case 'donation_created':
        analytics.metrics.totalDonations += 1;
        analytics.metrics.totalFoodSaved += data.weight || 1;
        analytics.metrics.totalPeopleFed += data.peopleFed || 1;
        analytics.metrics.totalCarbonSaved += data.carbonFootprintSaved || 0.5;
        break;
      case 'donation_claimed':
        // No specific metrics to update for claimed donations
        break;
      case 'donation_delivered':
        analytics.metrics.totalDelivered += 1;
        break;
      case 'user_registered':
        if (data.role === 'Donor') analytics.metrics.activeDonors += 1;
        else if (data.role === 'NGO') analytics.metrics.activeNGOs += 1;
        else if (data.role === 'Volunteer') analytics.metrics.activeVolunteers += 1;
        break;
    }

    await analytics.save();
  } catch (error) {
    console.error('Analytics update error:', error);
  }
};

// @desc    Get all available donations with AI recommendations
// @route   GET /api/donations/available
// @access  Private (NGOs and Admins)
const getAvailableDonations = async (req, res) => {
  try {
    // Find donations that have been uploaded but not yet claimed
    const donations = await Donation.find({ status: 'Uploaded' })
      .populate('donorId', 'name email address')
      .populate('aiRecommendations.ngoId', 'name ngoDetails')
      .sort({ priority: -1, createdAt: -1 }); // Sort by priority and newest first

    res.json(donations);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server Error' });
  }
};
// ... existing functions (createDonation, getAvailableDonations)

// @desc    Get donations created by the logged-in donor
// @route   GET /api/donations/mydonations
// @access  Private (Donor)
const getMyDonations = async (req, res) => {
  try {
    const donations = await Donation.find({ donorId: req.user._id })
      .populate('claimedByNGO', 'name')
      .populate('deliveryBy', 'name')
      .sort({ createdAt: -1 });
    res.json(donations);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get donations claimed by the current NGO
// @route   GET /api/donations/myclaimed
// @access  Private (NGO)
const getMyClaimedDonations = async (req, res) => {
  try {
    const donations = await Donation.find({ claimedByNGO: req.user._id })
      .populate('donorId', 'name')
      .populate('deliveryBy', 'name')
      .sort({ createdAt: -1 });
    res.json(donations);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    NGO claims a donation with enhanced tracking
// @route   PUT /api/donations/:id/claim
// @access  Private (NGO)
const claimDonation = async (req, res) => {
  // Validate object id early to avoid obscure CastErrors
  const id = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    console.warn(`Invalid donation id received in claimDonation: ${id}`);
    return res.status(400).json({ message: 'Invalid donation id' });
  }

  try {
    console.log(`NGO ${req.user && req.user._id} attempting to claim donation ${id}`);
    // Read raw MongoDB document to avoid Mongoose casting when the stored value has wrong type
  const rawDoc = await Donation.collection.findOne({ _id: new mongoose.Types.ObjectId(id) });

    if (!rawDoc) {
      console.warn(`Donation not found for id ${id}`);
      return res.status(404).json({ message: 'Donation not found' });
    }

    if (rawDoc.status !== 'Uploaded') {
      console.warn(`Donation ${id} cannot be claimed; current status: ${rawDoc.status}`);
      return res.status(400).json({ message: 'Donation has already been claimed' });
    }

    // Build update object
    const update = {
      status: 'Claimed',
      progress: 25,
      claimedByNGO: new mongoose.Types.ObjectId(req.user._id),
      claimedAt: new Date()
    };

    // If quantity stored as an object in DB, normalize it and set in update to fix the stored document
  if (rawDoc.quantity && typeof rawDoc.quantity === 'object') {
      try {
        if ('amount' in rawDoc.quantity && 'unit' in rawDoc.quantity) {
          update.quantity = `${rawDoc.quantity.amount} ${rawDoc.quantity.unit}`;
        } else {
          update.quantity = JSON.stringify(rawDoc.quantity);
        }
        console.log(`Will normalize stored donation.quantity for id ${id} to string via atomic update`);
      } catch (normalizeErr) {
        console.warn('Failed to prepare normalization for donation.quantity:', normalizeErr);
      }
    }

    // Perform atomic update using native collection to avoid hydration errors
    const resUpdate = await Donation.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $set: update }
    );

    if (resUpdate.modifiedCount === 0 && resUpdate.matchedCount === 0) {
      console.error(`Failed to update donation ${id} via collection.updateOne`, resUpdate);
      return res.status(500).json({ message: 'Failed to claim donation' });
    }

    // Re-query via Mongoose now that stored types are normalized
    const updatedDonation = await Donation.findById(id)
      .populate('donorId', 'name')
      .populate('claimedByNGO', 'name');

    return res.json(updatedDonation);
  } catch (error) {
    // Log full stack for server-side debugging
    console.error('Unexpected error in claimDonation:', error && error.stack ? error.stack : error);
    // Return a clearer message without leaking internals
    res.status(500).json({ message: 'Server Error while claiming donation', error: error.message });
  }
};

// @desc    Volunteer accepts a delivery with AI matching
// @route   PUT /api/donations/:id/accept
// @access  Private (Volunteer)
const acceptDelivery = async (req, res) => {
  try {
    const donation = await Donation.findById(req.params.id);

    if (!donation) {
      return res.status(404).json({ message: 'Donation not found' });
    }

    if (donation.status !== 'Claimed') {
      return res.status(400).json({ message: 'Delivery is not available for acceptance' });
    }

    // Update donation status and tracking
    donation.status = 'Accepted';
    donation.progress = 50;
    donation.deliveryBy = req.user._id;
    donation.acceptedAt = new Date();

    // Initialize tracking data
    donation.tracking = {
      currentLocation: donation.pickupLocation.coordinates,
      route: [{
        ...donation.pickupLocation.coordinates,
        timestamp: new Date()
      }],
      estimatedDelivery: new Date(Date.now() + 2 * 60 * 60 * 1000) // 2 hours from now
    };

    const updatedDonation = await donation.save();
    
    // Update volunteer stats
    await User.findByIdAndUpdate(req.user._id, {
      $inc: { 'volunteerDetails.totalDeliveries': 1 }
    });
    
    res.json(updatedDonation);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Volunteer updates delivery status with real-time tracking
// @route   PATCH /api/donations/:id/status
// @access  Private (Volunteer)
const updateDeliveryStatus = async (req, res) => {
  const { status, location } = req.body;
  const allowedStatuses = ['On The Way', 'Delivered'];

  if (!status || !allowedStatuses.includes(status)) {
    return res.status(400).json({ message: 'Invalid status update' });
  }

  try {
    const donation = await Donation.findById(req.params.id);

    if (!donation) {
      return res.status(404).json({ message: 'Donation not found' });
    }

    // Ensure the request is made by the assigned volunteer
    if (donation.deliveryBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'User not authorized to update this delivery' });
    }

    // Update status and progress
    donation.status = status;
    
    if (status === 'On The Way') {
      donation.progress = 75;
      donation.startedAt = new Date();
      
      // Update tracking with current location
      if (location) {
        donation.tracking.currentLocation = location;
        donation.tracking.route.push({
          ...location,
          timestamp: new Date()
        });
      }
    } else if (status === 'Delivered') {
      donation.progress = 100;
      donation.deliveredAt = new Date();
      
      // Update analytics
      await updateAnalytics('donation_delivered', donation);
    }

    const updatedDonation = await donation.save();
    res.json(updatedDonation);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get a list of claimed donations for volunteers to accept
// @route   GET /api/donations/deliveries/open
// @access  Private (Volunteer)
const getOpenDeliveries = async (req, res) => {
    try {
        const openDeliveries = await Donation.find({ status: 'Claimed' })
            .populate('donorId', 'name')
            .populate('claimedByNGO', 'name')
            .sort({ createdAt: 'desc' });
        res.json(openDeliveries);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
};

// @desc    Get deliveries accepted by the logged-in volunteer
// @route   GET /api/donations/deliveries/my
// @access  Private (Volunteer)
const getMyDeliveries = async (req, res) => {
    try {
        const myDeliveries = await Donation.find({ 
            deliveryBy: req.user._id,
            status: { $in: ['Accepted', 'On The Way', 'Delivered'] }
        })
            .populate('donorId', 'name')
            .populate('claimedByNGO', 'name')
            .sort({ createdAt: 'desc' });
        res.json(myDeliveries);
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
};


// @desc    Get real-time tracking data for a donation
// @route   GET /api/donations/:id/tracking
// @access  Private (Donor, NGO, Volunteer, Admin)
const getTrackingData = async (req, res) => {
  try {
    const donation = await Donation.findById(req.params.id)
      .populate('donorId', 'name')
      .populate('claimedByNGO', 'name')
      .populate('deliveryBy', 'name');

    if (!donation) {
      return res.status(404).json({ message: 'Donation not found' });
    }

    // Check if user has permission to view tracking
    const user = req.user;
    const canView = user.role === 'Admin' || 
                   (donation.donorId && donation.donorId._id.toString() === user._id.toString()) ||
                   (donation.claimedByNGO && donation.claimedByNGO._id.toString() === user._id.toString()) ||
                   (donation.deliveryBy && donation.deliveryBy._id.toString() === user._id.toString());

    if (!canView) {
      return res.status(403).json({ message: 'Not authorized to view tracking data' });
    }

    res.json({
      donation: {
        id: donation._id,
        itemName: donation.itemName,
        status: donation.status,
        progress: donation.progress
      },
      tracking: donation.tracking || {
        currentLocation: null,
        route: [],
        estimatedDelivery: null
      },
      participants: {
        donor: donation.donorId ? donation.donorId.name : 'Unknown',
        ngo: donation.claimedByNGO ? donation.claimedByNGO.name : 'Not claimed',
        volunteer: donation.deliveryBy ? donation.deliveryBy.name : 'Not assigned'
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update real-time location during delivery
// @route   POST /api/donations/:id/location
// @access  Private (Volunteer)
const updateLocation = async (req, res) => {
  try {
    const { lat, lng } = req.body;
    
    if (!lat || !lng) {
      return res.status(400).json({ message: 'Latitude and longitude are required' });
    }

    const donation = await Donation.findById(req.params.id);

    if (!donation) {
      return res.status(404).json({ message: 'Donation not found' });
    }

    if (donation.deliveryBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update location' });
    }

    // Update current location and add to route
    const timestamp = new Date();
    donation.tracking.currentLocation = { lat, lng, timestamp };
    donation.tracking.route.push({ lat, lng, timestamp });

    await donation.save();

    // Broadcast location update to all participants via WebSocket
    const io = req.app.get('io');
    if (io) {
      io.to(`delivery-${donation._id}`).emit('location-update', {
        donationId: donation._id,
        location: { lat, lng, timestamp },
        status: donation.status,
        progress: donation.progress
      });
    }

    res.json({ message: 'Location updated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get analytics and insights
// @route   GET /api/donations/analytics
// @access  Private (Admin)
const getAnalytics = async (req, res) => {
  try {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    
    // Get analytics data
    const analytics = await Analytics.find({ date: { $gte: startOfMonth } })
      .sort({ date: -1 });

    // Get additional stats
    const totalDonations = await Donation.countDocuments();
    const deliveredDonations = await Donation.countDocuments({ status: 'Delivered' });
    const activeUsers = await User.countDocuments({ isActive: true });
    
    // Get top performing NGOs
    const topNGOs = await Donation.aggregate([
      { $match: { status: 'Delivered' } },
      { $group: { _id: '$claimedByNGO', count: { $sum: 1 } } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'ngo' } },
      { $sort: { count: -1 } },
      { $limit: 5 }
    ]);

    // Get top volunteers
    const topVolunteers = await Donation.aggregate([
      { $match: { status: 'Delivered' } },
      { $group: { _id: '$deliveryBy', count: { $sum: 1 } } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'volunteer' } },
      { $sort: { count: -1 } },
      { $limit: 5 }
    ]);

    // Generate AI insights
    const insightsData = {
      totalDonations,
      deliveredDonations,
      activeUsers,
      topNGOs,
      topVolunteers,
      analytics
    };

    const aiInsights = await generateInsights(insightsData);

    res.json({
      ...insightsData,
      aiInsights
    });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Submit feedback for a donation
// @route   POST /api/donations/:id/feedback
// @access  Private (Donor, NGO, Volunteer)
const submitFeedback = async (req, res) => {
  try {
    const { rating, comment, feedbackType } = req.body;
    const user = req.user;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5' });
    }

    const donation = await Donation.findById(req.params.id);

    if (!donation) {
      return res.status(404).json({ message: 'Donation not found' });
    }

    // Check if user can provide feedback
    let canProvideFeedback = false;
    if (user.role === 'Donor' && donation.donorId.toString() === user._id.toString()) {
      canProvideFeedback = true;
    } else if (user.role === 'NGO' && donation.claimedByNGO.toString() === user._id.toString()) {
      canProvideFeedback = true;
    } else if (user.role === 'Volunteer' && donation.deliveryBy.toString() === user._id.toString()) {
      canProvideFeedback = true;
    }

    if (!canProvideFeedback) {
      return res.status(403).json({ message: 'Not authorized to provide feedback for this donation' });
    }

    // Update feedback based on user role
    const feedbackData = { rating, comment };
    
    if (user.role === 'Donor') {
      donation.donorFeedback = feedbackData;
    } else if (user.role === 'NGO') {
      donation.ngoFeedback = feedbackData;
    } else if (user.role === 'Volunteer') {
      donation.volunteerFeedback = feedbackData;
    }

    await donation.save();
    res.json({ message: 'Feedback submitted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// Make sure to export all the new functions
module.exports = {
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
  submitFeedback,
};

