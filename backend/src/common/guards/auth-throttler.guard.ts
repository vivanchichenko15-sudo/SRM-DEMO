import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerException } from '@nestjs/throttler';
import { Request } from 'express';

@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Request): Promise<string> {
    // Используем IP адрес как трекер
    return req.ips.length ? req.ips[0] : (req.ip || 'unknown');
  }

  protected async throwThrottlingException(): Promise<void> {
    throw new ThrottlerException(
      'Слишком много попыток. Пожалуйста, подождите перед повторной попыткой.'
    );
  }
}
