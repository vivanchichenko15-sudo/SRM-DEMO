import { IsOptional, IsString, Length, Matches } from 'class-validator';
import { NUMERIC_CODE_RE } from '../../common/model-structure';

export class CreateModelGenerationDto {
  @IsString()
  @Length(1, 100)
  projectId: string;

  @IsString()
  @Length(1, 20)
  @Matches(NUMERIC_CODE_RE, { message: 'Код модели должен состоять только из цифр' })
  code: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateModelGenerationDto {
  @IsOptional()
  @IsString()
  @Length(1, 20)
  @Matches(NUMERIC_CODE_RE, { message: 'Код модели должен состоять только из цифр' })
  code?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;
}
