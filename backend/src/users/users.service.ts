import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordValidator } from '../common/validators/password.validator';
import * as bcrypt from 'bcrypt';

interface CreateUserInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: string;
}

interface UpdateUserInput {
  email?: string;
  firstName?: string;
  lastName?: string;
  role?: string;
  isApproved?: boolean;
  isActive?: boolean;
}

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  /**
   * Получить всех пользователей
   */
  async findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isApproved: true,
        isActive: true,
        lastLogin: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Получить пользователя по ID
   */
  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isApproved: true,
        isActive: true,
        lastLogin: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    return user;
  }

  /**
   * Создать нового пользователя
   */
  async create(data: CreateUserInput) {
    // Валидация email
    PasswordValidator.validateEmail(data.email);

    // Валидация пароля
    PasswordValidator.validateOrThrow(data.password);

    // Проверка существования пользователя
    const existingUser = await this.prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existingUser) {
      throw new ConflictException('Пользователь с таким email уже существует');
    }

    // Хэширование пароля
    const hashedPassword = await bcrypt.hash(data.password, 12);

    // Создание пользователя
    const user = await this.prisma.user.create({
      data: {
        email: data.email,
        password: hashedPassword,
        firstName: data.firstName,
        lastName: data.lastName,
        role: data.role,
        isApproved: true, // Админ создает уже подтвержденных пользователей
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isApproved: true,
        isActive: true,
        createdAt: true,
      },
    });

    return user;
  }

  /**
   * Обновить пользователя
   */
  async update(id: string, data: UpdateUserInput) {
    // Проверка существования пользователя
    const existingUser = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      throw new NotFoundException('Пользователь не найден');
    }

    // Если меняется email, проверяем уникальность
    if (data.email && data.email !== existingUser.email) {
      PasswordValidator.validateEmail(data.email);
      
      const userWithNewEmail = await this.prisma.user.findUnique({
        where: { email: data.email },
      });

      if (userWithNewEmail) {
        throw new ConflictException('Пользователь с таким email уже существует');
      }
    }

    // Обновление пользователя
    const user = await this.prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isApproved: true,
        isActive: true,
        lastLogin: true,
        createdAt: true,
      },
    });

    return user;
  }

  /**
   * Удалить пользователя
   */
  async remove(id: string) {
    // Проверка существования пользователя
    const existingUser = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      throw new NotFoundException('Пользователь не найден');
    }

    // Нельзя удалить последнего админа
    if (existingUser.role === 'admin') {
      const adminCount = await this.prisma.user.count({
        where: { role: 'admin' },
      });

      if (adminCount === 1) {
        throw new BadRequestException('Нельзя удалить последнего администратора');
      }
    }

    await this.prisma.user.delete({
      where: { id },
    });

    return { message: 'Пользователь удален' };
  }

  /**
   * Подтвердить пользователя
   */
  async approve(id: string) {
    const user = await this.prisma.user.update({
      where: { id },
      data: { isApproved: true },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isApproved: true,
        isActive: true,
      },
    });

    return user;
  }

  /**
   * Отклонить пользователя
   */
  async reject(id: string) {
    const user = await this.prisma.user.update({
      where: { id },
      data: { isApproved: false },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isApproved: true,
        isActive: true,
      },
    });

    return user;
  }

  /**
   * Деактивировать пользователя
   */
  async deactivate(id: string) {
    const user = await this.prisma.user.update({
      where: { id },
      data: { isActive: false },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isApproved: true,
        isActive: true,
      },
    });

    return user;
  }

  /**
   * Активировать пользователя
   */
  async activate(id: string) {
    const user = await this.prisma.user.update({
      where: { id },
      data: { isActive: true },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isApproved: true,
        isActive: true,
      },
    });

    return user;
  }

  /**
   * Сбросить пароль пользователя
   */
  async resetPassword(id: string, newPassword: string) {
    // Валидация пароля
    PasswordValidator.validateOrThrow(newPassword);

    // Проверка существования пользователя
    const existingUser = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!existingUser) {
      throw new NotFoundException('Пользователь не найден');
    }

    // Хэширование нового пароля
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    await this.prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });

    return { message: 'Пароль успешно сброшен' };
  }

  /**
   * Получить статистику по пользователям
   */
  async getStatistics() {
    const [total, approved, pending, active, inactive] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isApproved: true } }),
      this.prisma.user.count({ where: { isApproved: false } }),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: { isActive: false } }),
    ]);

    return {
      total,
      approved,
      pending,
      active,
      inactive,
    };
  }
}
