const { GoogleGenAI } = require('@google/genai');
const prisma = require('../db');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

exports.runAIValidation = async (businessId) => {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { businessId, status: 'PENDING' },
      take: 50 // Limit to 50 for prompt size for demo
    });

    if (invoices.length === 0) return;

    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'your-gemini-api-key') {
      console.warn("No Gemini API key found. Skipping real AI validation.");
      return;
    }

    const prompt = `
    You are an expert Indian Chartered Accountant and GST Auditor.
    Analyze the following JSON array of invoices and find any GST compliance errors.
    Look for:
    1. Inter-state transactions (different states) using CGST/SGST instead of IGST.
    2. Missing HSN codes for B2B.
    
    Invoices:
    ${JSON.stringify(invoices)}
    
    Return a JSON array of errors with the following keys:
    - invoiceId: The exact 'id' field of the invoice
    - issue: Short title of the issue
    - severity: 'High', 'Medium', or 'Low'
    - description: What is wrong
    - aiExplanation: A plain English explanation of why this is a GST violation
    - fix: The recommended action
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });

    const aiValidationResult = JSON.parse(response.text);

    if (aiValidationResult && Array.isArray(aiValidationResult)) {
      const errors = aiValidationResult.map(err => ({
        invoiceId: err.invoiceId,
        issue: err.issue,
        severity: err.severity,
        description: String(err.description),
        recommendedFix: String(err.fix),
        // adding a custom field to store AI explanation in description for now or combine them
      }));
      
      // We will combine aiExplanation into description since schema doesn't have aiExplanation
      const mappedErrors = aiValidationResult.filter(err => err.invoiceId).map(err => ({
        invoiceId: err.invoiceId,
        issue: err.issue,
        severity: err.severity,
        description: err.description + '\\n\\nAI Insight: ' + err.aiExplanation,
        recommendedFix: err.fix
      }));

      if (mappedErrors.length > 0) {
        await prisma.validationError.createMany({
          data: mappedErrors
        });

        // Update invoice statuses
        const invoiceIdsWithError = mappedErrors.map(e => e.invoiceId);
        await prisma.invoice.updateMany({
          where: { id: { in: invoiceIdsWithError } },
          data: { status: 'ERROR' }
        });
      }

      // Mark the rest as VALIDATED
      const validInvoiceIds = invoices
        .filter(inv => !aiValidationResult.find(e => e.invoiceId === inv.id))
        .map(inv => inv.id);

      if (validInvoiceIds.length > 0) {
        await prisma.invoice.updateMany({
          where: { id: { in: validInvoiceIds } },
          data: { status: 'VALIDATED' }
        });
      }
    }

  } catch (error) {
    console.error('AI Validation Error:', error);
  }
};

exports.validateInvoices = async (req, res) => {
  // Manual trigger if needed
  res.json({ message: 'Use background validation' });
};
