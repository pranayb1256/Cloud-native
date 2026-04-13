const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { auth } = require('express-oauth2-jwt-bearer');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Rate limiter for all API routes (100 requests per 15 minutes per IP)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api/', apiLimiter);

// 1. DBaaS: Connect to MongoDB Atlas
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('Connected to MongoDB Atlas'))
  .catch(err => console.error('MongoDB connection error:', err));

// NexusFlow: Kanban Card Schema
// status reflects which swim-lane column the card lives in
const VALID_STATUSES = ['backlog', 'sprint', 'in-progress', 'review', 'done'];
const VALID_PRIORITIES = ['low', 'medium', 'high', 'critical'];

const cardSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  userId: { type: String, required: true },
  status: { type: String, enum: VALID_STATUSES, default: 'backlog' },
  priority: { type: String, enum: VALID_PRIORITIES, default: 'medium' },
  dueDate: { type: Date, default: null },
  tags: { type: [String], default: [] },
  attachmentUrl: { type: String, default: null },
  attachmentKey: { type: String, default: null },
  order: { type: Number, default: 0 }
}, { timestamps: true });

const Card = mongoose.model('Card', cardSchema);

// 2. SECaaS / Authentication: Auth0 Middleware
const checkJwt = auth({
  audience: process.env.AUTH0_AUDIENCE,
  issuerBaseURL: process.env.AUTH0_ISSUER_URL,
});

// 3. STaaS: AWS S3 Client for generating pre-signed upload URLs
const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});

// ── Helper: escape special regex characters to prevent ReDoS ─────────────
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ── Health Check (useful for AWS ALB / EC2 health probes) ──────────────────
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'Healthy', message: 'NexusFlow API is running on AWS EC2' });
});

// ── GET /api/cards  – fetch all cards for the authenticated user ────────────
app.get('/api/cards', checkJwt, async (req, res) => {
  try {
    const userId = req.auth.payload.sub;
    const { status, priority, search } = req.query;

    const filter = { userId };
    if (status && VALID_STATUSES.includes(status)) filter.status = status;
    if (priority && VALID_PRIORITIES.includes(priority)) filter.priority = priority;
    if (search) {
      // Coerce to string in case the query param is repeated (array form)
      const searchStr = Array.isArray(search) ? search[0] : String(search);
      const safeSearch = escapeRegex(searchStr.slice(0, 200));
      filter.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { description: { $regex: safeSearch, $options: 'i' } },
        { tags: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    const cards = await Card.find(filter).sort({ status: 1, order: 1, createdAt: -1 });
    res.json(cards);
  } catch (err) {
    res.status(500).json({ error: 'Error fetching cards' });
  }
});

// ── POST /api/cards  – create a new card ──────────────────────────────────
app.post('/api/cards', checkJwt, async (req, res) => {
  try {
    const userId = req.auth.payload.sub;
    const { title, description, status, priority, dueDate, tags } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const safeStatus = VALID_STATUSES.includes(status) ? status : 'backlog';
    const countInStatus = await Card.countDocuments({ userId, status: safeStatus });
    const newCard = new Card({
      title: title.trim(),
      description: description || '',
      userId,
      status: safeStatus,
      priority: VALID_PRIORITIES.includes(priority) ? priority : 'medium',
      dueDate: dueDate || null,
      tags: Array.isArray(tags) ? tags : [],
      order: countInStatus
    });

    const saved = await newCard.save();
    res.status(201).json(saved);
  } catch (err) {
    res.status(500).json({ error: 'Error creating card' });
  }
});

// ── PUT /api/cards/:id  – update a card (including status/column change) ──
app.put('/api/cards/:id', checkJwt, async (req, res) => {
  try {
    const userId = req.auth.payload.sub;

    // Whitelist only the fields that are allowed to be updated
    const { title, description, status, priority, dueDate, tags, attachmentUrl, attachmentKey, order } = req.body;
    const updates = {};
    if (title !== undefined) updates.title = String(title).trim();
    if (description !== undefined) updates.description = String(description);
    if (status !== undefined && VALID_STATUSES.includes(status)) updates.status = status;
    if (priority !== undefined && VALID_PRIORITIES.includes(priority)) updates.priority = priority;
    if (dueDate !== undefined) updates.dueDate = dueDate || null;
    if (tags !== undefined) updates.tags = Array.isArray(tags) ? tags : [];
    if (attachmentUrl !== undefined) updates.attachmentUrl = attachmentUrl || null;
    if (attachmentKey !== undefined) updates.attachmentKey = attachmentKey || null;
    if (order !== undefined) updates.order = Number(order) || 0;

    if (updates.title !== undefined && !updates.title) {
      return res.status(400).json({ error: 'Title cannot be empty' });
    }

    const updated = await Card.findOneAndUpdate(
      { _id: req.params.id, userId },
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: 'Card not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Error updating card' });
  }
});

// ── DELETE /api/cards/:id  – delete a card ────────────────────────────────
app.delete('/api/cards/:id', checkJwt, async (req, res) => {
  try {
    const userId = req.auth.payload.sub;
    const deleted = await Card.findOneAndDelete({ _id: req.params.id, userId });
    if (!deleted) return res.status(404).json({ error: 'Card not found' });
    res.json({ message: 'Card deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Error deleting card' });
  }
});

// ── GET /api/stats  – sprint statistics for the authenticated user ─────────
app.get('/api/stats', checkJwt, async (req, res) => {
  try {
    const userId = req.auth.payload.sub;
    const now = new Date();

    const [total, done, overdue, byCols] = await Promise.all([
      Card.countDocuments({ userId }),
      Card.countDocuments({ userId, status: 'done' }),
      Card.countDocuments({ userId, status: { $ne: 'done' }, dueDate: { $lt: now } }),
      Card.aggregate([
        { $match: { userId } },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ])
    ]);

    const columns = {};
    VALID_STATUSES.forEach(s => { columns[s] = 0; });
    byCols.forEach(({ _id, count }) => { columns[_id] = count; });

    res.json({
      total,
      done,
      overdue,
      completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
      columns
    });
  } catch (err) {
    res.status(500).json({ error: 'Error fetching stats' });
  }
});

// ── GET /api/upload-url  – S3 pre-signed upload URL (STaaS pattern) ────────
app.get('/api/upload-url', checkJwt, async (req, res) => {
  try {
    const { fileName, fileType } = req.query;
    if (!fileName || !fileType) {
      return res.status(400).json({ error: 'fileName and fileType are required' });
    }
    // Sanitize filename: strip path traversal, allow only safe chars, block double extensions
    const baseName = path.basename(fileName);
    const safeFileName = baseName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 200);
    const key = `nexusflow/${req.auth.payload.sub}/${Date.now()}-${safeFileName}`;
    const command = new PutObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET_NAME,
      Key: key,
      ContentType: fileType
    });
    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
    res.json({ uploadUrl, key });
  } catch (err) {
    res.status(500).json({ error: 'Error generating upload URL' });
  }
});

// ── Generic JSON error handler ─────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error'
  });
});

app.listen(PORT, () => {
  console.log(`NexusFlow API running on port ${PORT}`);
});
