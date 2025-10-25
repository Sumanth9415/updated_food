const mongoose = require('mongoose');

const donationSchema = new mongoose.Schema({
  donorId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'User',
  },
  itemName: { type: String, required: true },
  description: String,
  quantity: { type: String, required: true },
  weight: { type: Number }, // Weight in kg for analytics
  expiryDate: { type: Date, required: true },
  pickupLocation: {
    address: { type: String, required: true },
    coordinates: {
      lat: Number,
      lng: Number
    },
    instructions: String // Special pickup instructions
  },
  deliveryLocation: {
    address: String,
    coordinates: {
      lat: Number,
      lng: Number
    },
    instructions: String
  },
  images: [{ type: String }], // Multiple images
  foodType: {
    type: String,
    enum: ['Perishable', 'Non-Perishable'],
    required: true,
  },
  category: {
    type: String,
    enum: ['Vegetables', 'Fruits', 'Grains', 'Dairy', 'Meat', 'Baked Goods', 'Prepared Food', 'Beverages', 'Other'],
    required: true
  },
  status: {
    type: String,
    enum: ['Uploaded', 'Claimed', 'Accepted', 'On The Way', 'Delivered', 'Cancelled', 'Expired'],
    default: 'Uploaded',
  },
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  // AI matching and recommendations
  aiRecommendations: [{
    ngoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    score: Number,
    reasons: [String]
  }],
  // Tracking and delivery
  claimedByNGO: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  claimedAt: Date,
  deliveryBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  acceptedAt: Date,
  startedAt: Date,
  deliveredAt: Date,
  // Real-time tracking
  tracking: {
    currentLocation: {
      lat: Number,
      lng: Number,
      timestamp: Date
    },
    route: [{
      lat: Number,
      lng: Number,
      timestamp: Date
    }],
    estimatedDelivery: Date
  },
  // Feedback and ratings
  donorFeedback: {
    rating: { type: Number, min: 1, max: 5 },
    comment: String
  },
  ngoFeedback: {
    rating: { type: Number, min: 1, max: 5 },
    comment: String
  },
  volunteerFeedback: {
    rating: { type: Number, min: 1, max: 5 },
    comment: String
  },
  // Analytics data
  carbonFootprintSaved: { type: Number, default: 0 }, // CO2 saved in kg
  peopleFed: { type: Number, default: 0 }, // Estimated number of people this donation can feed
  // Urgency and priority
  urgency: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Critical'],
    default: 'Medium'
  },
  priority: { type: Number, default: 0 }, // Calculated based on expiry, urgency, etc.
  // Additional metadata
  tags: [String],
  isVerified: { type: Boolean, default: false },
  verificationNotes: String
}, {
  timestamps: true,
});

const Donation = mongoose.model('Donation', donationSchema);
module.exports = Donation;