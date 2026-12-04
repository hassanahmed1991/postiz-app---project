import { Period, SubscriptionTier } from '@prisma/client';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class WorkspacePlanDto {
  @IsEnum(SubscriptionTier)
  tier: SubscriptionTier;

  @IsEnum(Period)
  period: Period;

  @IsInt()
  @Min(1)
  @Max(10000)
  channelLimit: number;
}

export class WorkspaceOwnerDto {
  @IsEmail()
  @Length(3, 254)
  ownerEmail: string;
}

export class CreateWorkspaceDto extends WorkspacePlanDto {
  @IsString()
  @Length(2, 100)
  name: string;

  @Matches(
    /^(?![0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$)[a-z0-9]+(?:-[a-z0-9]+)*$/
  )
  @Length(2, 48)
  slug: string;

  @IsEmail()
  @Length(3, 254)
  ownerEmail: string;
}

export class WorkspaceAccessDto {
  @IsBoolean()
  suspended: boolean;
}

export class AcceptWorkspaceOwnerDto {
  @Matches(/^[a-f0-9]{64}$/)
  token: string;

  @IsOptional()
  @IsString()
  @Length(12, 72)
  password?: string;
}
