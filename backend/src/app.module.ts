import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { RolesModule } from './roles/roles.module';
import { ProjectsModule } from './projects/projects.module';
import { ModelsModule } from './models/models.module';
import { ModelGenerationsModule } from './model-generations/model-generations.module';
import { NodesModule } from './nodes/nodes.module';
import { SubnodesModule } from './subnodes/subnodes.module';
import { ItemsModule } from './items/items.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { AgentsModule } from './agents/agents.module';
import { WavesModule } from './waves/waves.module';
import { QuotationsModule } from './quotations/quotations.module';
import { PurchaseOrdersModule } from './purchase-orders/purchase-orders.module';
import { DeliveryBatchesModule } from './delivery-batches/delivery-batches.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ImportModule } from './import/import.module';
import { SecurityModule } from './common/security.module';
import { SettingsModule } from './settings/settings.module';
import { ProcurementModule } from './procurement/procurement.module';
import { ContractsModule } from './contracts/contracts.module';
import { CoverageModule } from './coverage/coverage.module';
import { AgentBatchesModule } from './purchase-orders/agent-batches.module';

@Module({
  imports: [
    // Config
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Rate Limiting (защита от brute-force атак)
    ThrottlerModule.forRoot([{
      ttl: 60000, // 1 минута
      limit: 100, // 100 запросов в минуту
    }]),

    // Database
    PrismaModule,
    SecurityModule,

    // Auth & Users
    AuthModule,
    UsersModule,
    RolesModule,

    // Структура продукта
    ProjectsModule,
    ModelsModule,
    ModelGenerationsModule,
    NodesModule,
    SubnodesModule,
    ItemsModule,

    // Цепочка закупок
    SuppliersModule,
    AgentsModule,
    WavesModule,
    ProcurementModule,
    ContractsModule,
    CoverageModule,
    QuotationsModule,
    PurchaseOrdersModule,
    AgentBatchesModule,
    DeliveryBatchesModule,

    // Поддержка
    NotificationsModule,
    ImportModule,
    SettingsModule,
  ],
})
export class AppModule {}
