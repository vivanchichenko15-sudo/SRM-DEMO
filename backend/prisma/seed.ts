import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

function resolvePassword(envName: string): { password: string; generated: boolean } {
  const fromEnv = process.env[envName];
  if (fromEnv) {
    return { password: fromEnv, generated: false };
  }
  const password = `Aa1!${randomBytes(9).toString('base64url')}`;
  return { password, generated: true };
}

async function main() {
  console.log('Начинаем заполнение базы данных...');

  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@robotics-erp.com';
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });

  if (existingAdmin) {
    console.log(`Администратор уже существует: ${existingAdmin.email}`);
  } else {
    const adminPassword = resolvePassword('SEED_ADMIN_PASSWORD');
    const admin = await prisma.user.create({
      data: {
        email: adminEmail,
        password: await bcrypt.hash(adminPassword.password, 12),
        firstName: 'Админ',
        lastName: 'Системы',
        role: 'admin',
        isApproved: true,
        isActive: true,
      },
    });
    console.log(`Создан администратор: ${admin.email}`);
    if (adminPassword.generated) {
      console.log(`Сгенерированный пароль администратора: ${adminPassword.password}`);
      console.log('Сохраните его и смените после первого входа.');
    }
  }

  const managerEmail = process.env.SEED_MANAGER_EMAIL || 'manager@robotics-erp.com';
  const existingManager = await prisma.user.findUnique({ where: { email: managerEmail } });

  if (!existingManager) {
    const managerPassword = resolvePassword('SEED_MANAGER_PASSWORD');
    const manager = await prisma.user.create({
      data: {
        email: managerEmail,
        password: await bcrypt.hash(managerPassword.password, 12),
        firstName: 'Иван',
        lastName: 'Петров',
        role: 'procurement_manager',
        isApproved: true,
        isActive: true,
      },
    });
    console.log(`Создан менеджер по закупкам: ${manager.email}`);
    if (managerPassword.generated) {
      console.log(`Сгенерированный пароль менеджера: ${managerPassword.password}`);
    }
  }

  let project = await prisma.project.findUnique({ where: { code: 'AR' } });
  if (!project) {
    project = await prisma.project.create({
      data: {
        name: 'Антропоморфный робот AR4.1',
        code: 'AR',
        description: 'Антропоморфный робот с двумя руками и системой зрения',
        status: 'active',
      },
    });
    const generation = await prisma.modelGeneration.create({
      data: { projectId: project.id, code: '4', name: 'Модель AR4' },
    });
    await prisma.model.create({
      data: {
        projectId: project.id,
        generationId: generation.id,
        name: 'AR4.1 базовая версия',
        code: '1',
        description: 'Базовая версия для закупок первой волны',
        status: 'planning',
      },
    });
  }

  console.log(`Создан тестовый проект: ${project.name}`);
  console.log('Заполнение базы данных завершено.');
}

main()
  .catch((e) => {
    console.error('Ошибка при заполнении базы данных:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
