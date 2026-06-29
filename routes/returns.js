const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { verifyToken } = require('../middleware/auth');

router.get('/summary', verifyToken, async (req, res) => {
  try {
    const { month } = req.query; // e.g. "2026-05"
    const business = await prisma.business.findFirst({
      where: { userId: req.user.userId }
    });

    if (!business) {
      return res.status(404).json({ error: 'Business not found' });
    }

    const invoices = await prisma.invoice.findMany({
      where: { businessId: business.id }
    });
    // In a real app we'd filter by month here using the date field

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

    res.json({
      month,
      outputTax,
      itc,
      netPayable: Math.max(0, outputTax - itc)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch return summary' });
  }
});

router.post('/file', verifyToken, async (req, res) => {
  try {
    const { month, returnType } = req.body;
    const business = await prisma.business.findFirst({
      where: { userId: req.user.userId }
    });

    if (!business) {
      return res.status(404).json({ error: 'Business not found' });
    }

    const gstReturn = await prisma.gSTReturn.create({
      data: {
        businessId: business.id,
        month: month || '2026-05',
        returnType: returnType || 'GSTR-3B',
        status: 'FILED',
        paymentDate: new Date(),
        arn: 'AA290526' + Math.floor(Math.random() * 10000000),
        cin: 'HDFC' + Math.floor(Math.random() * 10000000)
      }
    });

    res.json(gstReturn);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to file return' });
  }
});

router.get('/', verifyToken, async (req, res) => {
  try {
    const business = await prisma.business.findFirst({
      where: { userId: req.user.userId }
    });
    if (!business) return res.status(404).json({ error: 'Business not found' });
    
    const returns = await prisma.gSTReturn.findMany({
      where: { businessId: business.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json(returns);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch returns' });
  }
});

module.exports = router;
