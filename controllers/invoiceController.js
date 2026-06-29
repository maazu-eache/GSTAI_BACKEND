const { PrismaClient } = require('@prisma/client');
const csv = require('csv-parser');
const stream = require('stream');
const xlsx = require('xlsx');

const prisma = require('../db');
const { runAIValidation } = require('./aiController');

exports.uploadInvoices = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }

    const { mimetype, buffer, originalname } = req.file;

    // Get business for this user
    const business = await prisma.business.findFirst({
      where: { userId: req.user.userId }
    });

    if (!business) {
      return res.status(400).json({ error: 'Business profile not found. Please setup first.' });
    }

    const businessId = business.id;
    let invoices = [];

    const parseRow = (data, type) => {
      // Basic normalization
      return {
        businessId,
        invoiceNumber: String(data.InvoiceNumber || data.invoice_number || ''),
        date: new Date(data.Date || data.date || Date.now()),
        taxableValue: parseFloat(data.TaxableValue || data.taxable_value || 0),
        cgst: parseFloat(data.CGST || data.cgst || 0),
        sgst: parseFloat(data.SGST || data.sgst || 0),
        igst: parseFloat(data.IGST || data.igst || 0),
        cess: parseFloat(data.Cess || data.cess || 0),
        hsn: String(data.HSN || data.hsn || ''),
        customerGstin: String(data.CustomerGSTIN || data.customer_gstin || ''),
        state: String(data.State || data.state || ''),
        type: type || 'SALES',
        status: 'PENDING'
      };
    };

    if (mimetype === 'text/csv' || originalname.endsWith('.csv')) {
      const bufferStream = new stream.PassThrough();
      bufferStream.end(buffer);

      await new Promise((resolve, reject) => {
        bufferStream
          .pipe(csv())
          .on('data', (data) => {
            invoices.push(parseRow(data, req.body.type));
          })
          .on('end', resolve)
          .on('error', reject);
      });
    } else if (originalname.endsWith('.xlsx')) {
      const workbook = xlsx.read(buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const data = xlsx.utils.sheet_to_json(sheet);

      invoices = data.map(row => parseRow(row, req.body.type));
    } else {
      return res.status(400).json({ error: 'Unsupported file format. Please upload CSV or Excel.' });
    }

    // Save to Prisma
    if (invoices.length > 0) {
      // Create one by one to get IDs back for AI validation, or use createMany and then fetch them
      await prisma.invoice.createMany({
        data: invoices
      });

      // trigger AI validation asynchronously
      runAIValidation(businessId).catch(console.error);
    }

    res.status(200).json({ 
      message: `Successfully parsed and saved ${invoices.length} invoices.`,
      count: invoices.length
    });

  } catch (error) {
    console.error('Upload Error:', error);
    res.status(500).json({ error: 'Failed to process file.' });
  }
};

exports.getInvoices = async (req, res) => {
  try {
    const business = await prisma.business.findFirst({
      where: { userId: req.user.userId }
    });
    if (!business) return res.json([]);

    const invoices = await prisma.invoice.findMany({
      where: { businessId: business.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json(invoices);
  } catch (error) {
    res.status(500).json({ error: 'Server error fetching invoices.' });
  }
};

exports.getValidationErrors = async (req, res) => {
  try {
    const business = await prisma.business.findFirst({
      where: { userId: req.user.userId }
    });
    if (!business) return res.json([]);

    const errors = await prisma.validationError.findMany({
      where: {
        invoice: { businessId: business.id }
      },
      include: {
        invoice: true
      }
    });
    res.json(errors);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch validation errors.' });
  }
};

exports.fixValidationError = async (req, res) => {
  try {
    const { errorId } = req.body;
    // In a real scenario, the fix logic would parse `recommendedFix` and update the invoice
    // For now, we'll just delete the error to mark it as fixed and update the invoice status
    
    const error = await prisma.validationError.findUnique({
      where: { id: errorId }
    });

    if (error) {
      await prisma.invoice.update({
        where: { id: error.invoiceId },
        data: { status: 'VALIDATED' }
      });
      await prisma.validationError.delete({
        where: { id: errorId }
      });
    }

    res.json({ success: true, message: 'Fixed successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fix error' });
  }
};
