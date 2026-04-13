const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { auth } = require('express-oauth2-jwt-bearer');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// 1. DBaaS: Connect to MongoDB Atlas
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('Connected to MongoDB Atlas'))
  .catch(err => console.error('MongoDB connection error:', err));

const noteSchema = new mongoose.Schema({
  title: String,
  content: String,
  userId: String,
  attachmentUrl: String,
  tags: [String],
  color: { type: String, default: '#ffffff' },
  x: { type: Number, default: 100 },
  y: { type: Number, default: 100 }
}, { timestamps: true });
const Note = mongoose.model('Note', noteSchema);

// 2. SECaaS / Authentication: Auth0 Middleware
const checkJwt = auth({
  audience: process.env.AUTH0_AUDIENCE,
  issuerBaseURL: process.env.AUTH0_ISSUER_URL,
});

// 3. STaaS: AWS S3 Client setup for generating upload URLs
const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});

// Health Check Endpoint (Useful for AWS Health Checks)
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'Healthy', message: 'CloudNotes API is running on AWS EC2' });
});

// Mock Notes Endpoint (Requires a Valid Auth0 JWT)
app.get('/api/notes', checkJwt, async (req, res) => {
    // req.auth.payload.sub is the unique User ID from Auth0
    const userId = req.auth.payload.sub;
    const notes = await Note.find({ userId });
    res.json(notes);
});

// Create note Endpoint
app.post('/api/notes', checkJwt, async (req, res) => {
    const userId = req.auth.payload.sub;
    const newNote = new Note({ ...req.body, userId });
    const savedNote = await newNote.save();
    res.status(201).json(savedNote);
});

// Update note Endpoint
app.put('/api/notes/:id', checkJwt, async (req, res) => {
    try {
        const userId = req.auth.payload.sub;
        const updatedNote = await Note.findOneAndUpdate(
            { _id: req.params.id, userId },
            req.body,
            { new: true }
        );
        if (!updatedNote) return res.status(404).json({ error: 'Note not found' });
        res.json(updatedNote);
    } catch (err) {
        res.status(500).json({ error: 'Error updating note' });
    }
});

// Delete note Endpoint
app.delete('/api/notes/:id', checkJwt, async (req, res) => {
    try {
        const userId = req.auth.payload.sub;
        const deletedNote = await Note.findOneAndDelete({ _id: req.params.id, userId });
        if (!deletedNote) return res.status(404).json({ error: 'Note not found' });
        res.json({ message: 'Note deleted' });
    } catch (err) {
        res.status(500).json({ error: 'Error deleting note' });
    }
});

// Endpoint to generate S3 Pre-Signed Upload URL (Secure STaaS pattern)
app.get('/api/upload-url', checkJwt, async (req, res) => {
    try {
        const { fileName, fileType } = req.query;
        const key = `uploads/${Date.now()}-${fileName}`;
        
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

// Generic JSON Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ 
    message: err.message || 'Internal Server Error' 
  });
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
