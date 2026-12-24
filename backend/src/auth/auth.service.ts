import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordValidator } from '../common/validators/password.validator';
import * as bcrypt from 'bcrypt';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async register(email: string, password: string, firstName: string, lastName: string) {
    const role = 'procurement_specialist';

    // Валидация email
    PasswordValidator.validateEmail(email);

    // Валидация пароля
    PasswordValidator.validateOrThrow(password);

    // Проверить, существует ли пользователь
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new UnauthorizedException('Пользователь с таким email уже существует');
    }

    // Хэшировать пароль с bcrypt (12 раундов для повышенной безопасности)
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Создать пользователя
    const user = await this.prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        firstName,
        lastName,
        role,
        isApproved: false, // Требует подтверждения админом
      },
    });

    return {
      message: 'Пользователь зарегистрирован. Ожидайте подтверждения администратора.',
      userId: user.id,
    };
  }

  async login(email: string, password: string) {
    // Найти пользователя
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      this.logger.warn(`Failed login attempt for non-existent email: ${email}`);
      throw new UnauthorizedException('Неверный email или пароль');
    }

    // Проверить, активен ли пользователь
    if (!user.isActive) {
      this.logger.warn(`Login attempt for inactive user: ${email}`);
      throw new UnauthorizedException('Ваш аккаунт деактивирован');
    }

    // Проверить пароль
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      this.logger.warn(`Failed login attempt (wrong password) for: ${email}`);
      throw new UnauthorizedException('Неверный email или пароль');
    }

    // Проверить, подтвержден ли пользователь
    if (!user.isApproved) {
      this.logger.warn(`Login attempt for unapproved user: ${email}`);
      throw new UnauthorizedException('Ваш аккаунт не подтвержден администратором');
    }

    // Обновить lastLogin
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    // Создать JWT токен
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    this.logger.log(`User logged in successfully: ${email}`);

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        isApproved: user.isApproved,
      },
    };
  }

  /**
   * Смена пароля пользователя
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    // Найти пользователя
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('Пользователь не найден');
    }

    // Проверить текущий пароль
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);

    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException('Неверный текущий пароль');
    }

    // Валидация нового пароля
    PasswordValidator.validateOrThrow(newPassword);

    // Хэшировать новый пароль
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Обновить пароль
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    this.logger.log(`Password changed successfully for user: ${user.email}`);

    return {
      message: 'Пароль успешно изменен',
    };
  }

  async validateUser(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        isApproved: true,
      },
    });

    if (!user || !user.isActive) {
      return null;
    }

    return user;
  }
}
