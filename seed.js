const bcrypt = require('bcrypt');
const prisma = require('./db');

async function main() {
  const email = 'user@demo.com';
  const plainPassword = 'password123';
  const passwordHash = await bcrypt.hash(plainPassword, 10);

  // Check if user exists
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: 'Demo User',
      },
    });
    console.log('Created user:', user.email);
  } else {
    console.log('User already exists:', user.email);
  }

  // Check if business exists
  const gstin = '27AADCB2230M1Z2';
  let business = await prisma.business.findUnique({ where: { gstin } });
  if (!business) {
    business = await prisma.business.create({
      data: {
        userId: user.id,
        legalName: 'Demo Solutions Pvt Ltd',
        tradeName: 'Demo Solutions',
        gstin,
        pan: 'AADCB2230M',
        businessType: 'Private Limited Company',
        address: '123 Tech Park, Mumbai',
        state: 'Maharashtra',
        financialYear: '2025-26',
      },
    });
    console.log('Created business:', business.gstin);
  } else {
    console.log('Business already exists:', business.gstin);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
