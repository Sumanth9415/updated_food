
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ['Donor', 'NGO', 'Volunteer', 'Admin'],
    required: true,
  },
  // Additional fields for enhanced functionality
  phone: { type: String },
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: { type: String, default: 'India' },
    coordinates: {
      lat: Number,
      lng: Number
    }
  },
  // NGO specific fields
  ngoDetails: {
    registrationNumber: String,
    description: String,
    website: String,
    capacity: Number, // Maximum donations they can handle
    specialties: [String], // Types of food they specialize in
    isVerified: { type: Boolean, default: false }
  },
  // Volunteer specific fields
  volunteerDetails: {
    vehicleType: { type: String, enum: ['Bike', 'Car', 'Van', 'Truck', 'Walking'] },
    maxDistance: { type: Number, default: 10 }, // Maximum distance willing to travel (km)
    availability: {
      monday: { start: String, end: String, available: Boolean },
      tuesday: { start: String, end: String, available: Boolean },
      wednesday: { start: String, end: String, available: Boolean },
      thursday: { start: String, end: String, available: Boolean },
      friday: { start: String, end: String, available: Boolean },
      saturday: { start: String, end: String, available: Boolean },
      sunday: { start: String, end: String, available: Boolean }
    },
    rating: { type: Number, default: 5.0, min: 0, max: 5 },
    totalDeliveries: { type: Number, default: 0 }
  },
  // Donor specific fields
  donorDetails: {
    businessType: { type: String, enum: ['Restaurant', 'Supermarket', 'Individual', 'Catering', 'Other'] },
    businessName: String,
    isVerified: { type: Boolean, default: false }
  },
  // Common fields
  profileImage: String,
  isActive: { type: Boolean, default: true },
  lastLogin: Date,
  preferences: {
    notifications: { type: Boolean, default: true },
    emailUpdates: { type: Boolean, default: true }
  }
}, {
  timestamps: true,
});

// Hash password before saving user to the database
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Method to compare entered password with the hashed password
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', userSchema);
module.exports = User;