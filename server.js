require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./src/config/db');

// Connect to Database
connectDB();

const app = express();

// CORS: allow the production website and configured frontend/admin origins.
const allowedOrigins = new Set([
  'https://theneuravia.com',
  'https://www.theneuravia.com',
  'https://admin.theneuravia.com',
  ...(process.env.FRONTEND_URL || '').split(',').map((origin) => origin.trim()),
  ...(process.env.ADMIN_PANEL_URL || '').split(',').map((origin) => origin.trim())
].filter(Boolean));

const corsOptions = {
  origin(origin, callback) {
    // Requests without Origin (health checks, server-to-server calls) are allowed.
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Health Check route
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Neuravia Backend API is operational',
    timestamp: new Date().toISOString()
  });
});

// Serve static uploaded files
const path = require('path');
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Mount Routes
app.use((req, res, next) => {
  if (req.method === 'GET' && /^\/api\/(plans|blogs|seo|specialities)/.test(req.path)) {
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  }
  next();
});
app.use('/api/upload', require('./src/routes/uploadRoutes'));
app.use('/api/auth', require('./src/routes/authRoutes'));
app.use('/api/customer', require('./src/routes/customerAuthRoutes'));
app.use('/api/customer', require('./src/routes/customerAppRoutes'));
app.use('/api/therapists', require('./src/routes/therapistRoutes'));
app.use('/api/specialities', require('./src/routes/specialityRoutes'));
app.use('/api/bookings', require('./src/routes/bookingRoutes'));
app.use('/api/enquiries', require('./src/routes/enquiryRoutes'));
app.use('/api/plans', require('./src/routes/planRoutes'));
app.use('/api/dashboard', require('./src/routes/dashboardRoutes'));
app.use('/api/blogs', require('./src/routes/blogRoutes'));
app.use('/api/seo', require('./src/routes/seoRoutes'));
app.use('/api/indexnow', require('./src/routes/indexNowRoutes'));
app.use('/api/enrollments', require('./src/routes/enrollmentRoutes'));

// 404 Route
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'API Route not found' });
});

// Error Handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Neuravia Backend Server running on port ${PORT}`);
});
