const User = require('../models/user.model');
const Donation = require('../models/donation.model');
const Analytics = require('../models/analytics.model');
const { generateInsights } = require('../services/ai.service');

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Private (Admin)
const getAllUsers = async (req, res) => {
  try {
    // Find all users and exclude their passwords from the result
    const users = await User.find({}).select('-password');
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Delete a user
// @route   DELETE /api/admin/users/:id
// @access  Private (Admin)
const deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (user) {
      // Optional: You might want to prevent an admin from deleting themselves
      if (user.role === 'Admin') {
          return res.status(400).json({ message: 'Cannot delete an Admin account.' });
      }
      await user.remove();
      res.json({ message: 'User removed successfully' });
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get comprehensive platform analytics/stats
// @route   GET /api/admin/stats
// @access  Private (Admin)
const getPlatformStats = async (req, res) => {
  try {
    // Perform all aggregations in parallel for efficiency
    const [
      userStats,
      donationStats,
      deliveredCount,
      totalDonations,
      supportedNgos,
      totalFoodSaved,
      totalPeopleFed,
      totalCarbonSaved,
      topPerformingNGOs,
      topVolunteers,
      recentDonations,
      geographicDistribution
    ] = await Promise.all([
      // 1. Aggregate users by role
      User.aggregate([
        { $group: { _id: '$role', count: { $sum: 1 } } }
      ]),
      // 2. Aggregate donations by status
      Donation.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
      Donation.countDocuments({ status: 'Delivered' }),
      Donation.countDocuments(),
      Donation.distinct('claimedByNGO', { claimedByNGO: { $ne: null } }),
      // Additional analytics
      Donation.aggregate([
        { $match: { status: 'Delivered' } },
        { $group: { _id: null, totalWeight: { $sum: '$weight' } } }
      ]),
      Donation.aggregate([
        { $match: { status: 'Delivered' } },
        { $group: { _id: null, totalPeople: { $sum: '$peopleFed' } } }
      ]),
      Donation.aggregate([
        { $match: { status: 'Delivered' } },
        { $group: { _id: null, totalCarbon: { $sum: '$carbonFootprintSaved' } } }
      ]),
      // Top performing NGOs
      Donation.aggregate([
        { $match: { status: 'Delivered' } },
        { $group: { _id: '$claimedByNGO', count: { $sum: 1 }, totalWeight: { $sum: '$weight' } } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'ngo' } },
        { $sort: { count: -1 } },
        { $limit: 5 }
      ]),
      // Top volunteers
      Donation.aggregate([
        { $match: { status: 'Delivered' } },
        { $group: { _id: '$deliveryBy', count: { $sum: 1 } } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'volunteer' } },
        { $sort: { count: -1 } },
        { $limit: 5 }
      ]),
      // Recent donations
      Donation.find({ status: 'Delivered' })
        .populate('donorId', 'name')
        .populate('claimedByNGO', 'name')
        .populate('deliveryBy', 'name')
        .sort({ deliveredAt: -1 })
        .limit(10),
      // Geographic distribution
      Donation.aggregate([
        { $match: { status: 'Delivered' } },
        { $group: { _id: '$pickupLocation.address', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ])
    ]);

    // Format the aggregated data
    const usersByRole = userStats.reduce((acc, role) => {
      acc[role._id] = role.count;
      return acc;
    }, {});

    const donationsByStatus = donationStats.reduce((acc, status) => {
      acc[status._id] = status.count;
      return acc;
    }, {});

    // Calculate success rate
    const successRate = totalDonations > 0 ? (deliveredCount / totalDonations) * 100 : 0;
    
    // Get AI insights
    const insightsData = {
      totalDonations,
      deliveredCount,
      totalFoodSaved: totalFoodSaved[0]?.totalWeight || 0,
      totalPeopleFed: totalPeopleFed[0]?.totalPeople || 0,
      totalCarbonSaved: totalCarbonSaved[0]?.totalCarbon || 0,
      successRate,
      topPerformingNGOs,
      topVolunteers
    };

    const aiInsights = await generateInsights(insightsData);
    
    res.json({
      // Basic counts for the summary cards
      users: {
        total: await User.countDocuments(),
        byRole: usersByRole
      },
      donations: {
        total: totalDonations,
        delivered: deliveredCount,
        byStatus: donationsByStatus
      },
      ngosSupported: supportedNgos.length,
      totalFoodSaved: totalFoodSaved[0]?.totalWeight || 0,
      totalPeopleFed: totalPeopleFed[0]?.totalPeople || 0,
      totalCarbonSaved: totalCarbonSaved[0]?.totalCarbon || 0,
      successRate: Math.round(successRate * 100) / 100,
      
      // Chart data
      charts: {
        usersByRole,
        donationsByStatus,
      },
      
      // Additional analytics
      topPerformingNGOs,
      topVolunteers,
      recentDonations,
      geographicDistribution,
      aiInsights
    });

  } catch (error) {
    console.error("Error fetching platform stats:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};


// @desc    Update user status (activate/deactivate)
// @route   PATCH /api/admin/users/:id/status
// @access  Private (Admin)
const updateUserStatus = async (req, res) => {
  try {
    const { isActive } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'Admin') {
      return res.status(400).json({ message: 'Cannot modify admin account status' });
    }

    user.isActive = isActive;
    await user.save();

    res.json({ message: 'User status updated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get user details with comprehensive data
// @route   GET /api/admin/users/:id
// @access  Private (Admin)
const getUserDetails = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get user's donations based on role
    let userDonations = [];
    if (user.role === 'Donor') {
      userDonations = await Donation.find({ donorId: user._id })
        .populate('claimedByNGO', 'name')
        .populate('deliveryBy', 'name')
        .sort({ createdAt: -1 });
    } else if (user.role === 'NGO') {
      userDonations = await Donation.find({ claimedByNGO: user._id })
        .populate('donorId', 'name')
        .populate('deliveryBy', 'name')
        .sort({ createdAt: -1 });
    } else if (user.role === 'Volunteer') {
      userDonations = await Donation.find({ deliveryBy: user._id })
        .populate('donorId', 'name')
        .populate('claimedByNGO', 'name')
        .sort({ createdAt: -1 });
    }

    res.json({
      user,
      donations: userDonations,
      stats: {
        totalDonations: userDonations.length,
        deliveredDonations: userDonations.filter(d => d.status === 'Delivered').length,
        successRate: userDonations.length > 0 ? 
          (userDonations.filter(d => d.status === 'Delivered').length / userDonations.length) * 100 : 0
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get platform reports
// @route   GET /api/admin/reports
// @access  Private (Admin)
const getPlatformReports = async (req, res) => {
  try {
    const { startDate, endDate, reportType } = req.query;
    
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days ago
    const end = endDate ? new Date(endDate) : new Date();

    let reportData = {};

    switch (reportType) {
      case 'donations':
        reportData = await Donation.find({
          createdAt: { $gte: start, $lte: end }
        }).populate('donorId', 'name').populate('claimedByNGO', 'name').populate('deliveryBy', 'name');
        break;
      
      case 'users':
        reportData = await User.find({
          createdAt: { $gte: start, $lte: end }
        }).select('-password');
        break;
      
      case 'performance':
        reportData = await Donation.aggregate([
          { $match: { createdAt: { $gte: start, $lte: end } } },
          { $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalWeight: { $sum: '$weight' },
            totalPeople: { $sum: '$peopleFed' },
            totalCarbon: { $sum: '$carbonFootprintSaved' }
          }}
        ]);
        break;
      
      default:
        return res.status(400).json({ message: 'Invalid report type' });
    }

    res.json({
      reportType,
      dateRange: { start, end },
      data: reportData
    });
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

module.exports = {
  getAllUsers,
  deleteUser,
  getPlatformStats,
  updateUserStatus,
  getUserDetails,
  getPlatformReports,
};