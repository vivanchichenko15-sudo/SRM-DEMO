import { config } from 'dotenv';
import { resolve } from 'path';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PasswordValidator } from '../src/common/validators/password.validator';

config({ path: resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2] || process.env.ADMIN_EMAIL || 'admin@robotics-erp.com';
  const password = process.argv[3] || process.env.ADMIN_PASSWORD;

  if (!password) {
    console.error('Использование: ts-node scripts/create-admin.ts <email> <password>');
    console.error('Либо задайте ADMIN_EMAIL и ADMIN_PASSWORD в окружении.');
    process.exit(1);
  }

  PasswordValidator.validateEmail(email);
  PasswordValidator.validateOrThrow(password);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Пользователь ${email} уже существует. Для смены пароля используйте scripts/reset-password.ts.`);
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      firstName: process.env.ADMIN_FIRST_NAME || 'Администратор',
      lastName: process.env.ADMIN_LAST_NAME || 'Системы',
      role: 'admin',
      isApproved: true,
      isActive: true,
    },
  });

  console.log(`Администратор создан: ${user.email} (id: ${user.id})`);
}

main()
  .catch((error) => {
    console.error('Ошибка:', error.message || error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
