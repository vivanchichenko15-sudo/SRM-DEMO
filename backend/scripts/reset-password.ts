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
    console.error('Использование: ts-node scripts/reset-password.ts <email> <newPassword>');
    console.error('Либо задайте ADMIN_EMAIL и ADMIN_PASSWORD в окружении.');
    process.exit(1);
  }

  PasswordValidator.validateOrThrow(password);

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`Пользователь ${email} не найден. Создайте администратора: npx ts-node scripts/create-admin.ts <email> <password>`);
    process.exit(1);
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  await prisma.user.update({ where: { email }, data: { password: hashedPassword } });

  console.log(`Пароль пользователя ${email} успешно сброшен.`);
}

main()
  .catch((error) => {
    console.error('Ошибка:', error.message || error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
