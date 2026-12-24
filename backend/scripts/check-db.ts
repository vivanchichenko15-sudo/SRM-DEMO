import { config } from 'dotenv';
import { resolve } from 'path';
import { PrismaClient } from '@prisma/client';

// Загружаем переменные окружения из .env файла
config({ path: resolve(__dirname, '../.env') });

console.log('🔍 Диагностика базы данных...\n');

// Проверяем переменные окружения
console.log('📋 Проверка переменных окружения:');
console.log('  DATABASE_URL:', process.env.DATABASE_URL ? '✅ Найдена' : '❌ НЕ НАЙДЕНА');

if (!process.env.DATABASE_URL) {
  console.error('\n❌ ОШИБКА: Переменная DATABASE_URL не найдена!');
  console.error('💡 Убедитесь, что файл backend/.env существует');
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  try {
    // Подключаемся к базе данных
    console.log('\n🔌 Подключение к базе данных...');
    await prisma.$connect();
    console.log('✅ Подключение успешно!\n');

    // Проверяем таблицы
    console.log('📊 Статистика базы данных:');
    
    const usersCount = await prisma.user.count();
    console.log(`  👥 Пользователи: ${usersCount}`);
    
    const projectsCount = await prisma.project.count();
    console.log(`  🏗️  Проекты: ${projectsCount}`);
    
    const nodesCount = await prisma.node.count();
    console.log(`  🔗 Узлы: ${nodesCount}`);
    
    const itemsCount = await prisma.item.count();
    console.log(`  📦 Элементы: ${itemsCount}`);
    
    const suppliersCount = await prisma.supplier.count();
    console.log(`  🏢 Производители: ${suppliersCount}`);
    
    const ordersCount = await prisma.purchaseOrder.count();
    console.log(`  📋 Заказы: ${ordersCount}`);

    console.log('\n✅ База данных работает корректно!\n');

    // Показываем список пользователей
    if (usersCount > 0) {
      console.log('👥 Список пользователей:');
      const users = await prisma.user.findMany({
        select: {
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          isApproved: true,
          isActive: true,
        },
      });
      
      users.forEach((user, index) => {
        console.log(`  ${index + 1}. ${user.email} (${user.role}) - ${user.isApproved ? '✅' : '⏳'} ${user.isActive ? '🟢' : '🔴'}`);
      });
      console.log('');
    } else {
      console.log('⚠️  В базе данных нет пользователей!');
      console.log('💡 Создайте администратора:');
      console.log('   Команда: npx ts-node scripts/create-admin.ts');
      console.log('');
    }

  } catch (error) {
    console.error('\n❌ ОШИБКА:', error.message);
    console.error('\n💡 Возможные причины:');
    console.error('   1. PostgreSQL не запущен');
    console.error('   2. База данных robot_erp_db не существует');
    console.error('   3. Миграции не применены');
    console.error('   4. Неправильные данные подключения в .env файле');
    
    if (error.code === 'P1001') {
      console.error('\n🔧 Решение: Проверьте, что PostgreSQL запущен');
      console.error('   Команда: net start postgresql-x64-17');
    } else if (error.code === 'P1003') {
      console.error('\n🔧 Решение: База данных не существует');
      console.error('   Выполните миграции: npx prisma migrate dev');
    }
    
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
