const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { verifyToken } = require('../middleware/auth');

router.get('/summary', verifyToken, async (req, res) => {
  try {
    const business = await prisma.business.findFirst({
      where: { userId: req.user.userId }
    });

    if (!business) {
      return res.status(404).json({ error: 'Business not found' });
    }

    const invoices = await prisma.invoice.findMany({
      where: { businessId: business.id },
      orderBy: { date: 'desc' }
    });

    const totalSales = invoices.filter(i => i.type === 'SALES').reduce((acc, i) => acc + i.taxableValue, 0);
    const totalPurchases = invoices.filter(i => i.type === 'PURCHASE').reduce((acc, i) => acc + i.taxableValue, 0);
    const pendingErrors = await prisma.validationError.count({
      where: { invoice: { businessId: business.id } }
    });

    res.json({
      totalSales,
      totalPurchases,
      totalInvoices: invoices.length,
      pendingErrors,
      recentInvoices: invoices.slice(0, 10)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch reports summary' });
  }
});

module.exports = router;
