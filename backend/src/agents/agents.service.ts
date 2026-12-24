import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AgentsService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.agent.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    return this.prisma.agent.findUnique({
      where: { id },
    });
  }

  async create(data: { name: string; contactPerson?: string; email?: string; phone?: string; address?: string; rating?: number; notes?: string }) {
    return this.prisma.agent.create({ data });
  }

  async update(id: string, data: Partial<{ name: string; contactPerson: string; email: string; phone: string; address: string; rating: number; notes: string }>) {
    return this.prisma.agent.update({ where: { id }, data });
  }

  async remove(id: string) {
    return this.prisma.agent.delete({ where: { id } });
  }
}
