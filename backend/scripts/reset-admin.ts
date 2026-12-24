import { config } from 'dotenv';
import { resolve } from 'path';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PasswordValidator } from '../src/common/validators/password.validator';

config({ path: resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2] || process.env.ADMIN_EMAIL || 'admin@robotics-erp.com';
  const generated = !process.argv[3] && !process.env.ADMIN_PASSWORD;
  const newPassword = process.argv[3] || process.env.ADMIN_PASSWORD || `Aa1!${randomBytes(12).toString('base64url')}`;

  PasswordValidator.validateOrThrow(newPassword);

  const hashedPassword = await bcrypt.hash(newPassword, 12);
  const existingUser = await prisma.user.findUnique({ where: { email } });

  if (!existingUser) {
    await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        firstName: 'Администратор',
        lastName: 'Системы',
        role: 'admin',
        isApproved: true,
        isActive: true,
      },
    });
    console.log(`Администратор ${email} создан.`);
  } else {
    await prisma.user.update({
      where: { email },
      data: { password: hashedPassword, role: 'admin', isApproved: true, isActive: true },
    });
    console.log(`Пароль пользователя ${email} обновлен.`);
  }

  if (generated) {
    console.log(`Сгенерированный пароль: ${newPassword}`);
    console.log('Сохраните его и смените после первого входа.');
  }
}

main()
  .catch((error) => {
    console.error('Ошибка:', error.message || error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
