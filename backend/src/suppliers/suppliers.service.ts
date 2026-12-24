import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SuppliersService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.supplier.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    return this.prisma.supplier.findUnique({
      where: { id },
    });
  }

  async create(data: { name: string; contactPerson?: string; email?: string; phone?: string; address?: string; country?: string; isForeign?: boolean; rating?: number; leadTimeDays?: number; notes?: string }) {
    return this.prisma.supplier.create({ data });
  }

  async update(id: string, data: Partial<{ name: string; contactPerson: string; email: string; phone: string; address: string; country: string; isForeign: boolean; rating: number; leadTimeDays: number | null; notes: string }>) {
    return this.prisma.supplier.update({ where: { id }, data });
  }

  async remove(id: string) {
    return this.prisma.supplier.delete({ where: { id } });
  }
}
