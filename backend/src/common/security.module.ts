import { Global, Module } from '@nestjs/common';
import { PermissionsGuard } from './guards/permissions.guard';
import { RolesModule } from '../roles/roles.module';

@Global()
@Module({
  imports: [RolesModule],
  providers: [PermissionsGuard],
  exports: [PermissionsGuard],
})
export class SecurityModule {}