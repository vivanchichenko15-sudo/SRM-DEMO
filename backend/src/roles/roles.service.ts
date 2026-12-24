import { Injectable } from '@nestjs/common';

export interface Role {
  id: string;
  name: string;
  displayName: string;
  description: string;
  permissions: string[];
}

@Injectable()
export class RolesService {
  // Статический список ролей (в будущем можно вынести в БД)
  private readonly roles: Role[] = [
    {
      id: 'admin',
      name: 'admin',
      displayName: 'Администратор',
      description: 'Полный доступ ко всем функциям системы',
      permissions: [
        'users.read', 'users.create', 'users.update', 'users.delete', 'users.approve',
        'roles.read', 'roles.create', 'roles.update', 'roles.delete',
        'projects.read', 'projects.create', 'projects.update', 'projects.delete',
        'nodes.read', 'nodes.create', 'nodes.update', 'nodes.delete',
        'items.read', 'items.create', 'items.update', 'items.delete',
        'suppliers.read', 'suppliers.create', 'suppliers.update', 'suppliers.delete',
        'purchase_orders.read', 'purchase_orders.create', 'purchase_orders.update', 'purchase_orders.delete',
        'quotations.read', 'quotations.create', 'quotations.update', 'quotations.delete',
        'waves.read', 'waves.create', 'waves.update', 'waves.delete',
        'production_plans.read', 'production_plans.create', 'production_plans.update', 'production_plans.delete',
        'settings.read', 'settings.update',
        'import.execute', 'export.execute',
      ],
    },
    {
      id: 'production_head',
      name: 'production_head',
      displayName: 'Руководитель производства',
      description: 'Управление производством, проектами и узлами',
      permissions: [
        'projects.read', 'projects.create', 'projects.update', 'projects.delete',
        'nodes.read', 'nodes.create', 'nodes.update', 'nodes.delete',
        'items.read', 'items.create', 'items.update', 'items.delete',
        'suppliers.read',
        'purchase_orders.read', 'purchase_orders.create', 'purchase_orders.update',
        'quotations.read',
        'waves.read', 'waves.create', 'waves.update',
        'production_plans.read', 'production_plans.create', 'production_plans.update',
        'import.execute', 'export.execute',
      ],
    },
    {
      id: 'project_manager',
      name: 'project_manager',
      displayName: 'Менеджер проектов',
      description: 'Управление проектами и контроль закупок',
      permissions: [
        'projects.read', 'projects.create', 'projects.update',
        'nodes.read', 'nodes.create', 'nodes.update',
        'items.read',
        'suppliers.read',
        'purchase_orders.read', 'purchase_orders.create', 'purchase_orders.update',
        'quotations.read',
        'waves.read', 'waves.create', 'waves.update',
        'production_plans.read', 'production_plans.update',
        'export.execute',
      ],
    },
    {
      id: 'procurement_manager',
      name: 'procurement_manager',
      displayName: 'Менеджер по закупкам',
      description: 'Управление закупками, производителями и заказами',
      permissions: [
        'projects.read',
        'nodes.read',
        'items.read',
        'suppliers.read', 'suppliers.create', 'suppliers.update', 'suppliers.delete',
        'purchase_orders.read', 'purchase_orders.create', 'purchase_orders.update', 'purchase_orders.delete',
        'quotations.read', 'quotations.create', 'quotations.update', 'quotations.delete',
        'waves.read', 'waves.create', 'waves.update', 'waves.delete',
        'export.execute',
      ],
    },
    {
      id: 'procurement_specialist',
      name: 'procurement_specialist',
      displayName: 'Специалист по закупкам',
      description: 'Базовые операции закупок',
      permissions: [
        'projects.read',
        'nodes.read',
        'items.read',
        'suppliers.read',
        'purchase_orders.read', 'purchase_orders.create', 'purchase_orders.update',
        'quotations.read', 'quotations.create',
        'waves.read',
      ],
    },
    {
      id: 'warehouse_head',
      name: 'warehouse_head',
      displayName: 'Руководитель склада',
      description: 'Управление складом и комплектацией',
      permissions: [
        'projects.read',
        'nodes.read',
        'items.read',
        'purchase_orders.read',
        'warehouse.read', 'warehouse.create', 'warehouse.update',
        'export.execute',
      ],
    },
    {
      id: 'warehouse_worker',
      name: 'warehouse_worker',
      displayName: 'Кладовщик',
      description: 'Базовые складские операции',
      permissions: [
        'projects.read',
        'items.read',
        'purchase_orders.read',
        'warehouse.read', 'warehouse.create',
      ],
    },
    {
      id: 'viewer',
      name: 'viewer',
      displayName: 'Наблюдатель',
      description: 'Только просмотр данных',
      permissions: [
        'projects.read',
        'nodes.read',
        'items.read',
        'suppliers.read',
        'purchase_orders.read',
        'quotations.read',
        'waves.read',
      ],
    },
  ];

  /**
   * Получить все роли
   */
  async findAll() {
    return this.roles;
  }

  /**
   * Получить роль по ID
   */
  async findOne(id: string) {
    const role = this.roles.find(r => r.id === id);
    return role || null;
  }

  /**
   * Получить разрешения для роли
   */
  async getPermissions(roleName: string) {
    const role = this.roles.find(r => r.name === roleName);
    return role ? role.permissions : [];
  }

  /**
   * Проверить, есть ли у роли разрешение
   */
  async hasPermission(roleName: string, permission: string) {
    const permissions = await this.getPermissions(roleName);
    return permissions.includes(permission);
  }

  /**
   * Получить список всех разрешений
   */
  async getAllPermissions() {
    const allPermissions = new Set<string>();
    this.roles.forEach(role => {
      role.permissions.forEach(permission => allPermissions.add(permission));
    });
    return Array.from(allPermissions).sort();
  }

  /**
   * Получить матрицу прав (роли × разрешения)
   */
  async getPermissionsMatrix() {
    const allPermissions = await this.getAllPermissions();
    
    return this.roles.map(role => ({
      roleId: role.id,
      roleName: role.name,
      displayName: role.displayName,
      permissions: allPermissions.map(permission => ({
        permission,
        hasPermission: role.permissions.includes(permission),
      })),
    }));
  }
}
