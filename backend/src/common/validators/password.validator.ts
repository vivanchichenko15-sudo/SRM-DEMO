import { BadRequestException } from '@nestjs/common';
import * as z from 'zod';

// Схема валидации пароля
const passwordSchema = z
  .string()
  .min(12, 'Пароль должен содержать минимум 12 символов')
  .max(128, 'Пароль не должен превышать 128 символов')
  .regex(/[A-Z]/, 'Пароль должен содержать хотя бы одну заглавную букву')
  .regex(/[a-z]/, 'Пароль должен содержать хотя бы одну строчную букву')
  .regex(/[0-9]/, 'Пароль должен содержать хотя бы одну цифру')
  .regex(/[^A-Za-z0-9]/, 'Пароль должен содержать хотя бы один спецсимвол');

// Схема валидации email
const emailSchema = z
  .string()
  .email('Некорректный формат email')
  .max(255, 'Email не должен превышать 255 символов');

// Список распространенных паролей (топ-100)
const COMMON_PASSWORDS = new Set([
  'password', '123456', '12345678', 'qwerty', 'abc123', 'monkey', '1234567',
  'letmein', 'trustno1', 'dragon', 'baseball', 'iloveyou', 'master', 'sunshine',
  'ashley', 'michael', 'shadow', '123123', '654321', 'superman', 'qazwsx',
  'admin123', 'welcome', 'login', 'princess', 'starwars', 'passw0rd',
]);

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  strength: 'weak' | 'medium' | 'strong' | 'very_strong';
  suggestions: string[];
}

export class PasswordValidator {
  /**
   * Валидация пароля по требованиям безопасности
   */
  static validate(password: string): ValidationResult {
    const errors: string[] = [];
    const suggestions: string[] = [];

    // Проверка на распространенные пароли
    if (COMMON_PASSWORDS.has(password.toLowerCase())) {
      errors.push('Этот пароль слишком распространен и легко угадываем');
      suggestions.push('Используйте уникальную комбинацию символов');
    }

    // Проверка длины
    if (password.length < 12) {
      errors.push('Пароль должен содержать минимум 12 символов');
      suggestions.push('Добавьте еще несколько символов для усиления пароля');
    } else if (password.length < 16) {
      suggestions.push('Рекомендуется использовать пароль длиной 16+ символов');
    }

    // Проверка наличия заглавных букв
    if (!/[A-Z]/.test(password)) {
      errors.push('Пароль должен содержать хотя бы одну заглавную букву');
      suggestions.push('Добавьте заглавные буквы (A-Z)');
    }

    // Проверка наличия строчных букв
    if (!/[a-z]/.test(password)) {
      errors.push('Пароль должен содержать хотя бы одну строчную букву');
      suggestions.push('Добавьте строчные буквы (a-z)');
    }

    // Проверка наличия цифр
    if (!/[0-9]/.test(password)) {
      errors.push('Пароль должен содержать хотя бы одну цифру');
      suggestions.push('Добавьте цифры (0-9)');
    }

    // Проверка наличия спецсимволов
    if (!/[^A-Za-z0-9]/.test(password)) {
      errors.push('Пароль должен содержать хотя бы один спецсимвол');
      suggestions.push('Добавьте спецсимволы (!@#$%^&*()_+-=)');
    }

    // Проверка на последовательности
    if (/(.)\1{2,}/.test(password)) {
      suggestions.push('Избегайте повторяющихся символов (например, aaa, 111)');
    }

    // Проверка на последовательности клавиатуры
    const keyboardPatterns = ['qwerty', 'asdf', 'zxcv', '1234', 'abcd'];
    if (keyboardPatterns.some(pattern => password.toLowerCase().includes(pattern))) {
      suggestions.push('Избегайте последовательностей клавиатуры');
    }

    // Оценка силы пароля
    let strength: 'weak' | 'medium' | 'strong' | 'very_strong' = 'weak';
    
    if (errors.length === 0) {
      if (password.length >= 16 && /[^A-Za-z0-9]/.test(password)) {
        strength = 'very_strong';
      } else if (password.length >= 14) {
        strength = 'strong';
      } else if (password.length >= 12) {
        strength = 'medium';
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      strength,
      suggestions,
    };
  }

  /**
   * Генерация надежного пароля
   */
  static generate(length: number = 16): string {
    const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lowercase = 'abcdefghijklmnopqrstuvwxyz';
    const numbers = '0123456789';
    const symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?';
    
    const allChars = uppercase + lowercase + numbers + symbols;
    
    let password = '';
    
    // Гарантируем наличие каждого типа символов
    password += uppercase[Math.floor(Math.random() * uppercase.length)];
    password += lowercase[Math.floor(Math.random() * lowercase.length)];
    password += numbers[Math.floor(Math.random() * numbers.length)];
    password += symbols[Math.floor(Math.random() * symbols.length)];
    
    // Заполняем оставшуюся длину
    for (let i = password.length; i < length; i++) {
      password += allChars[Math.floor(Math.random() * allChars.length)];
    }
    
    // Перемешиваем символы
    return password.split('').sort(() => Math.random() - 0.5).join('');
  }

  /**
   * Проверка пароля с выбросом исключения при невалидности
   */
  static validateOrThrow(password: string): void {
    const result = this.validate(password);
    
    if (!result.isValid) {
      throw new BadRequestException({
        message: 'Пароль не соответствует требованиям безопасности',
        errors: result.errors,
        suggestions: result.suggestions,
      });
    }
  }

  /**
   * Валидация email
   */
  static validateEmail(email: string): void {
    const result = emailSchema.safeParse(email);
    
    if (!result.success) {
      throw new BadRequestException({
        message: 'Некорректный формат email',
        errors: result.error.errors.map(e => e.message),
      });
    }
  }
}
