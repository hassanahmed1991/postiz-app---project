import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { PrismaService } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import type { Request } from 'express';

export function workspaceSessionUserId(request: Request): string | undefined {
  const token = request.cookies?.auth || request.headers.auth;
  if (typeof token !== 'string') return;
  try {
    const payload = AuthService.verifyJWT(token);
    if (typeof payload === 'object' && typeof payload.id === 'string') {
      return payload.id;
    }
  } catch {
    return;
  }
}

export interface PlatformAdminRequest extends Request {
  platformAdminId: string;
}

export function assertWorkspaceRequestOrigin(request: Request) {
  const origin = request.headers.origin;
  if (!origin) return;
  const allowed = [process.env.FRONTEND_URL, process.env.MAIN_URL]
    .filter((url): url is string => Boolean(url))
    .map((url) => new URL(url).origin);
  if (!allowed.includes(origin))
    throw new ForbiddenException('Untrusted request origin');
}

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<PlatformAdminRequest>();
    if (request.method !== 'GET') assertWorkspaceRequestOrigin(request);
    const id = workspaceSessionUserId(request);
    if (!id) throw new UnauthorizedException();
    if (request.cookies?.impersonate || request.headers.impersonate) {
      throw new ForbiddenException(
        'Exit impersonation before managing workspaces'
      );
    }
    const admin = await this.prisma.user.findFirst({
      where: { id, activated: true, deletedAt: null, isSuperAdmin: true },
      select: { id: true },
    });
    if (!admin)
      throw new ForbiddenException('Platform administrator access is required');
    request.platformAdminId = admin.id;
    return true;
  }
}
