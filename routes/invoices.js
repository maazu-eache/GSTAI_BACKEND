const express = require('express');
const router = express.Router();
const multer = require('multer');
const invoiceController = require('../controllers/invoiceController');

const { verifyToken } = require('../middleware/auth');

// Configure multer for file uploads (memory storage for easy parsing)
const upload = multer({ storage: multer.memoryStorage() });

// Upload invoices
router.post('/upload', verifyToken, upload.single('file'), invoiceController.uploadInvoices);

// Get all invoices
router.get('/', verifyToken, invoiceController.getInvoices);

// Get validation errors
router.get('/errors', verifyToken, invoiceController.getValidationErrors);

// Fix a validation error
router.post('/fix', verifyToken, invoiceController.fixValidationError);

module.exports = router;
