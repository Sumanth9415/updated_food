const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema({
  date: { type: Date, default: Date.now },
  metrics: {
    totalDonations: { type: Number, default: 0 },
    totalDelivered: { type: Number, default: 0 },
    totalFoodSaved: { type: Number, default: 0 }, // in kg
    totalPeopleFed: { type: Number, default: 0 },
    totalCarbonSaved: { type: Number, default: 0 }, // in kg CO2
    activeDonors: { type: Number, default: 0 },
    activeNGOs: { type: Number, default: 0 },
    activeVolunteers: { type: Number, default: 0 },
    averageDeliveryTime: { type: Number, default: 0 }, // in hours
    successRate: { type: Number, default: 0 } // percentage
  },
  donationsByCategory: {
    vegetables: { type: Number, default: 0 },
    fruits: { type: Number, default: 0 },
    grains: { type: Number, default: 0 },
    dairy: { type: Number, default: 0 },
    meat: { type: Number, default: 0 },
    bakedGoods: { type: Number, default: 0 },
    preparedFood: { type: Number, default: 0 },
    beverages: { type: Number, default: 0 },
    other: { type: Number, default: 0 }
  },
  donationsByStatus: {
    uploaded: { type: Number, default: 0 },
    claimed: { type: Number, default: 0 },
    accepted: { type: Number, default: 0 },
    onTheWay: { type: Number, default: 0 },
    delivered: { type: Number, default: 0 },
    cancelled: { type: Number, default: 0 },
    expired: { type: Number, default: 0 }
  },
  topPerformingNGOs: [{
    ngoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    donationsReceived: { type: Number, default: 0 },
    rating: { type: Number, default: 0 }
  }],
  topVolunteers: [{
    volunteerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    deliveriesCompleted: { type: Number, default: 0 },
    rating: { type: Number, default: 0 }
  }],
  geographicDistribution: {
    city: String,
    state: String,
    donationsCount: { type: Number, default: 0 }
  }
}, {
  timestamps: true,
});

const Analytics = mongoose.model('Analytics', analyticsSchema);
module.exports = Analytics;
