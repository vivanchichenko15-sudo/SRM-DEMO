import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { ContractsService } from './contracts.service';
import { CreateContractDto, UpdateContractDto } from './dto/contracts.dto';

@ApiTags('contracts')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('contracts')
export class ContractsController {
  constructor(private readonly service: ContractsService) {}

  @Get()
  @RequirePermissions('waves.read')
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  @RequirePermissions('waves.read')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @RequirePermissions('waves.update')
  create(@Body() dto: CreateContractDto, @Req() req: Request & { user?: { id?: string } }) {
    return this.service.create(dto, req.user?.id);
  }

  @Put(':id')
  @RequirePermissions('waves.update')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateContractDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.update(id, dto, req.user?.id);
  }

  @Delete(':id')
  @RequirePermissions('waves.delete')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }

  @Post(':id/files')
  @RequirePermissions('waves.update')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  attachFile(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.attachFile(id, file, req.user?.id);
  }
}
