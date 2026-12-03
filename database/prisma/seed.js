const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
require('dotenv').config();

// Prisma 7 requires explicit adapter connection
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.adminUser.deleteMany({});
  const hashedPassword = await bcrypt.hash('admin123', 10); 

  const admin = await prisma.adminUser.create({
    data: {
      username: 'admin',
      passwordHash: hashedPassword,
    },
  });

  console.log('✅ Database seeded successfully with fixed AdminUser.');
  console.log(`Username: ${admin.username} | Password: admin123`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end(); // Close the native pool connection
  });