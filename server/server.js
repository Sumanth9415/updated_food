const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const connectDB = require('./config/db');
const path = require('path');
const { createServer } = require('http');
const { Server } = require('socket.io');
// Load env vars
dotenv.config();

// Connect to database
connectDB();

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Body parser
app.use(express.json());

// Enable CORS
app.use(cors());

// Make the 'uploads' folder static
app.use('/uploads', express.static(path.join(__dirname, '/uploads')));
// Health check route
app.get('/', (req, res) => {
  res.send('ReFoodLink API is running...');
});

// Mount routers (we will create these soon)
// Mount routers
const authRoutes = require('./routes/auth.routes');
const donationRoutes = require('./routes/donation.routes');
const adminRoutes = require('./routes/admin.routes'); // Add this line
const postRoutes = require('./routes/post.routes');
const uploadRoutes = require('./routes/upload.routes'); 

app.use('/api/auth', authRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/admin', adminRoutes); // And this line
app.use('/api/posts', postRoutes);
app.use('/api/upload', uploadRoutes);

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join delivery room for real-time tracking
  socket.on('join-delivery', (deliveryId) => {
    socket.join(`delivery-${deliveryId}`);
    console.log(`User ${socket.id} joined delivery room: delivery-${deliveryId}`);
  });

  // Leave delivery room
  socket.on('leave-delivery', (deliveryId) => {
    socket.leave(`delivery-${deliveryId}`);
    console.log(`User ${socket.id} left delivery room: delivery-${deliveryId}`);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// Make io available to other modules
app.set('io', io);

const PORT = process.env.PORT || 5001;

server.listen(PORT, () => console.log(`Server running on port ${PORT}`));