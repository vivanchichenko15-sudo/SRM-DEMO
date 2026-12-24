import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PasswordValidator } from '../src/common/validators/password.validator';

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2] || process.env.CHANGE_PASSWORD_EMAIL;
  const newPassword = process.argv[3] || process.env.CHANGE_PASSWORD_NEW;

  if (!email || !newPassword) {
    console.error('Использование: ts-node prisma/change-password.ts <email> <newPassword>');
    console.error('Либо задайте CHANGE_PASSWORD_EMAIL и CHANGE_PASSWORD_NEW в окружении.');
    process.exit(1);
  }

  PasswordValidator.validateOrThrow(newPassword);

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`Пользователь ${email} не найден.`);
    process.exit(1);
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashedPassword },
  });

  console.log(`Пароль пользователя ${email} успешно изменен.`);
}

main()
  .catch((e) => {
    console.error('Ошибка при изменении пароля:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
