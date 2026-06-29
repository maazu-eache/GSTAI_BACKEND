const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');

// Validate invoices using AI
router.post('/validate', aiController.validateInvoices);

module.exports = router;
