const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { verifyToken } = require('../middleware/auth');

router.get('/stats', verifyToken, async (req, res) => {
  try {
    const business = await prisma.business.findFirst({
      where: { userId: req.user.userId }
    });

    if (!business) {
      return res.status(404).json({ error: 'No business profile found' });
    }

    const invoices = await prisma.invoice.findMany({
      where: { businessId: business.id }
    });

    let outputTax = 0;
    let itc = 0;

    invoices.forEach(inv => {
      const tax = inv.cgst + inv.sgst + inv.igst + inv.cess;
      if (inv.type === 'SALES') {
        outputTax += tax;
      } else if (inv.type === 'PURCHASE') {
        itc += tax;
      }
    });

    // Mock chart data for now, or calculate based on invoices by month
    const chartData = [
      { name: 'Jan', outputTax: outputTax * 0.1, itc: itc * 0.1 },
      { name: 'Feb', outputTax: outputTax * 0.2, itc: itc * 0.2 },
      { name: 'Mar', outputTax: outputTax * 0.15, itc: itc * 0.15 },
      { name: 'Apr', outputTax: outputTax * 0.25, itc: itc * 0.25 },
      { name: 'May', outputTax: outputTax * 0.2, itc: itc * 0.2 },
      { name: 'Jun', outputTax: outputTax * 0.1, itc: itc * 0.1 },
    ];

    res.json({
      currentLiability: outputTax,
      itc: itc,
      netPayable: Math.max(0, outputTax - itc),
      complianceScore: 92, // Mocked for now
      chartData
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

module.exports = router;
